import React, { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { X } from 'lucide-react';
import './StaggeredMenu.css';

export default function StaggeredMenu({ open, onClose, items = [], footer = null }) {
  const rootRef = useRef(null);
  const pre1Ref = useRef(null);
  const pre2Ref = useRef(null);
  const panelRef = useRef(null);
  const backdropRef = useRef(null);

  useEffect(() => {
    if (!rootRef.current) return;
    const ctx = gsap.context(() => {
      const layers = [pre1Ref.current, pre2Ref.current, panelRef.current].filter(Boolean);
      const itemEls = rootRef.current.querySelectorAll('.sm-item-label');
      if (open) {
        gsap.set(rootRef.current, { pointerEvents: 'auto', visibility: 'visible' });
        gsap.to(backdropRef.current, { opacity: 1, duration: 0.22, ease: 'power2.out' });
        gsap.fromTo(
          layers,
          { xPercent: 105 },
          { xPercent: 0, duration: 0.42, ease: 'power4.out', stagger: 0.055 }
        );
        gsap.fromTo(
          itemEls,
          { yPercent: 110, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.45, ease: 'power3.out', stagger: 0.05, delay: 0.16 }
        );
      } else {
        gsap.to(backdropRef.current, { opacity: 0, duration: 0.2, ease: 'power2.in' });
        gsap.to(layers.slice().reverse(), {
          xPercent: 105,
          duration: 0.28,
          ease: 'power3.in',
          stagger: 0.03,
          onComplete: () => {
            if (rootRef.current) {
              gsap.set(rootRef.current, { pointerEvents: 'none', visibility: 'hidden' });
            }
          },
        });
      }
    }, rootRef);
    return () => ctx.revert();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div ref={rootRef} className="sm-root" aria-hidden={!open}>
      <div ref={backdropRef} className="sm-backdrop" onClick={onClose} />
      <div ref={pre1Ref} className="sm-prelayer sm-prelayer--soft" aria-hidden="true" />
      <div ref={pre2Ref} className="sm-prelayer sm-prelayer--accent" aria-hidden="true" />
      <aside ref={panelRef} className="sm-panel" aria-label="Navigation Menu">
        <div className="sm-panel-header">
          <span className="sm-panel-title">Menu</span>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close Menu">
            <X size={16} />
          </button>
        </div>
        <nav className="sm-list">
          {items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id || idx}
                type="button"
                className="sm-item"
                onClick={item.onClick}
              >
                <span className="sm-item-num">0{idx + 1}</span>
                <span className="sm-item-label">
                  {Icon && <Icon size={18} className="sm-item-icon" />}
                  <span>{item.text}</span>
                </span>
                {item.hint && <span className="sm-item-hint">{item.hint}</span>}
              </button>
            );
          })}
        </nav>
        {footer && <div className="sm-footer">{footer}</div>}
      </aside>
    </div>
  );
}
