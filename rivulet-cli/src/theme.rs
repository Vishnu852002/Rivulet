use ratatui::style::Color;

pub const ACCENT: Color = Color::Rgb(0x22, 0xd3, 0xee); // #22d3ee
pub const PURPLE: Color = Color::Rgb(0xa8, 0x55, 0xf7); // #a855f7
pub const DARK_FG: Color = Color::Rgb(0x0b, 0x0f, 0x14); // #0b0f14

pub const TEXT: Color = Color::Rgb(0xe5, 0xe7, 0xeb);   // #e5e7eb
pub const DIM: Color = Color::Rgb(0x6b, 0x72, 0x80);    // #6b7280
pub const BORDER: Color = Color::Rgb(0x37, 0x41, 0x51); // #374151

pub const SEL_BG: Color = Color::Rgb(0x1e, 0x29, 0x3b); // #1e293b
pub const BAR_BG: Color = Color::Rgb(0x11, 0x18, 0x27); // #111827

pub const OK: Color = Color::Rgb(0x4a, 0xde, 0x80);     // #4ade80
pub const WARN: Color = Color::Rgb(0xfb, 0xbf, 0x24);   // #fbbf24
pub const ERR: Color = Color::Rgb(0xf8, 0x71, 0x71);    // #f87171

// Lerp ACCENT (#22d3ee) -> PURPLE (#a855f7) across 5 rows
pub const LOGO_GRADIENT: [Color; 5] = [
    ACCENT,
    Color::Rgb(0x44, 0xb4, 0xf0),
    Color::Rgb(0x65, 0x94, 0xf3),
    Color::Rgb(0x87, 0x75, 0xf5),
    PURPLE,
];
