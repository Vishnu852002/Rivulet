use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TaskKind {
    Download,
    Media,
    Export,
    Transfer,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Queued,
    Running,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundTask {
    pub id: String,
    pub kind: TaskKind,
    pub title: String,
    pub status: TaskStatus,
    pub progress: f64,
    pub detail: Option<String>,
    pub output_path: Option<String>,
    pub error: Option<String>,
    pub created_at: u64,
    pub updated_at: u64,
}

pub struct TaskManager {
    tasks: Mutex<HashMap<String, BackgroundTask>>,
    order: Mutex<Vec<String>>,
    cancel_flags: Mutex<HashMap<String, Arc<AtomicBool>>>,
    seq: AtomicU64,
    store_path: PathBuf,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

impl TaskManager {
    pub fn load(app: &AppHandle) -> Self {
        let dir = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
        let _ = fs::create_dir_all(&dir);
        let store_path = dir.join("tasks.json");

        let mut map = HashMap::new();
        let mut order = Vec::new();
        if let Ok(raw) = fs::read_to_string(&store_path) {
            if let Ok(list) = serde_json::from_str::<Vec<BackgroundTask>>(&raw) {
                for mut t in list {
                    // Any task left Running/Queued across an app restart is no longer executing
                    if matches!(t.status, TaskStatus::Running | TaskStatus::Queued) {
                        t.status = TaskStatus::Cancelled;
                        t.error = Some("Interrupted by app restart".to_string());
                        t.updated_at = now_ms();
                    }
                    order.push(t.id.clone());
                    map.insert(t.id.clone(), t);
                }
            }
        }

        Self {
            tasks: Mutex::new(map),
            order: Mutex::new(order),
            cancel_flags: Mutex::new(HashMap::new()),
            seq: AtomicU64::new(1),
            store_path,
        }
    }

    fn persist_locked(&self, tasks: &HashMap<String, BackgroundTask>, order: &[String]) {
        let list: Vec<&BackgroundTask> = order.iter().filter_map(|id| tasks.get(id)).collect();
        if let Ok(json_str) = serde_json::to_string_pretty(&list) {
            let _ = fs::write(&self.store_path, json_str);
        }
    }

    fn emit_task(app: &AppHandle, task: &BackgroundTask) {
        let _ = app.emit("task:updated", task);
    }

    pub fn create(
        &self,
        app: &AppHandle,
        custom_id: Option<String>,
        kind: TaskKind,
        title: impl Into<String>,
    ) -> BackgroundTask {
        let id = custom_id.unwrap_or_else(|| {
            let n = self.seq.fetch_add(1, Ordering::SeqCst);
            format!("task-{}-{}", now_ms(), n)
        });
        let ts = now_ms();
        let task = BackgroundTask {
            id: id.clone(),
            kind,
            title: title.into(),
            status: TaskStatus::Running,
            progress: 0.0,
            detail: None,
            output_path: None,
            error: None,
            created_at: ts,
            updated_at: ts,
        };

        self.cancel_flags
            .lock()
            .unwrap()
            .insert(id.clone(), Arc::new(AtomicBool::new(false)));

        {
            let mut tasks = self.tasks.lock().unwrap();
            let mut order = self.order.lock().unwrap();
            if !tasks.contains_key(&id) {
                order.push(id.clone());
            }
            tasks.insert(id, task.clone());

            // Cap stored task history at 200 entries
            while order.len() > 200 {
                let oldest = order.remove(0);
                tasks.remove(&oldest);
            }
            self.persist_locked(&tasks, &order);
        }

        Self::emit_task(app, &task);
        task
    }

    pub fn update_progress(
        &self,
        app: &AppHandle,
        id: &str,
        progress: f64,
        detail: Option<String>,
    ) {
        let updated = {
            let mut tasks = self.tasks.lock().unwrap();
            if let Some(t) = tasks.get_mut(id) {
                if !matches!(t.status, TaskStatus::Running | TaskStatus::Queued) {
                    return;
                }
                t.status = TaskStatus::Running;
                t.progress = progress.clamp(0.0, 100.0);
                if detail.is_some() {
                    t.detail = detail;
                }
                t.updated_at = now_ms();
                Some(t.clone())
            } else {
                None
            }
        };
        if let Some(t) = updated {
            Self::emit_task(app, &t);
        }
    }

    pub fn complete(
        &self,
        app: &AppHandle,
        id: &str,
        output_path: Option<String>,
        detail: Option<String>,
    ) {
        let updated = {
            let mut tasks = self.tasks.lock().unwrap();
            let order = self.order.lock().unwrap();
            if let Some(t) = tasks.get_mut(id) {
                if t.status == TaskStatus::Cancelled {
                    return;
                }
                t.status = TaskStatus::Completed;
                t.progress = 100.0;
                t.output_path = output_path;
                if detail.is_some() {
                    t.detail = detail;
                }
                t.updated_at = now_ms();
                let clone = t.clone();
                self.persist_locked(&tasks, &order);
                Some(clone)
            } else {
                None
            }
        };
        self.cancel_flags.lock().unwrap().remove(id);
        if let Some(t) = updated {
            Self::emit_task(app, &t);
        }
    }

    pub fn fail(&self, app: &AppHandle, id: &str, error: impl Into<String>) {
        let updated = {
            let mut tasks = self.tasks.lock().unwrap();
            let order = self.order.lock().unwrap();
            if let Some(t) = tasks.get_mut(id) {
                if t.status == TaskStatus::Cancelled {
                    return;
                }
                t.status = TaskStatus::Failed;
                t.error = Some(error.into());
                t.updated_at = now_ms();
                let clone = t.clone();
                self.persist_locked(&tasks, &order);
                Some(clone)
            } else {
                None
            }
        };
        self.cancel_flags.lock().unwrap().remove(id);
        if let Some(t) = updated {
            Self::emit_task(app, &t);
        }
    }

    pub fn cancel(&self, app: &AppHandle, id: &str) -> bool {
        if let Some(flag) = self.cancel_flags.lock().unwrap().get(id) {
            flag.store(true, Ordering::SeqCst);
        }
        let updated = {
            let mut tasks = self.tasks.lock().unwrap();
            let order = self.order.lock().unwrap();
            if let Some(t) = tasks.get_mut(id) {
                if matches!(t.status, TaskStatus::Running | TaskStatus::Queued) {
                    t.status = TaskStatus::Cancelled;
                    t.updated_at = now_ms();
                    let clone = t.clone();
                    self.persist_locked(&tasks, &order);
                    Some(clone)
                } else {
                    None
                }
            } else {
                None
            }
        };
        if let Some(t) = updated {
            Self::emit_task(app, &t);
            return true;
        }
        false
    }

    pub fn is_cancelled(&self, id: &str) -> bool {
        self.cancel_flags
            .lock()
            .unwrap()
            .get(id)
            .map(|f| f.load(Ordering::SeqCst))
            .unwrap_or(false)
    }

    pub fn list(&self) -> Vec<BackgroundTask> {
        let tasks = self.tasks.lock().unwrap();
        let order = self.order.lock().unwrap();
        order
            .iter()
            .rev()
            .filter_map(|id| tasks.get(id).cloned())
            .collect()
    }

    pub fn clear_finished(&self) -> usize {
        let mut tasks = self.tasks.lock().unwrap();
        let mut order = self.order.lock().unwrap();
        let before = order.len();
        order.retain(|id| {
            let keep = tasks
                .get(id)
                .map(|t| matches!(t.status, TaskStatus::Running | TaskStatus::Queued))
                .unwrap_or(false);
            if !keep {
                tasks.remove(id);
            }
            keep
        });
        let removed = before.saturating_sub(order.len());
        if removed > 0 {
            self.persist_locked(&tasks, &order);
        }
        removed
    }
}
