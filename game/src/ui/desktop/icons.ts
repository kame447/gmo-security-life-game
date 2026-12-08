/** パソコン画面のアイコン（ゲーム内で描いた汎用の図形。実在の製品のロゴは使わない）。 */
export type DesktopIconId =
  | 'start' | 'browser' | 'mail' | 'folder' | 'explorer' | 'settings' | 'doc' | 'sheet' | 'pdf' | 'image' | 'locked'
  | 'usb' | 'terminal' | 'run' | 'printer' | 'shield' | 'chat' | 'note' | 'auth' | 'user' | 'power' | 'search'
  | 'wifi' | 'volume' | 'trash' | 'cloud' | 'drive' | 'warning' | 'lock' | 'bank' | 'shortcut' | 'exe';

const SVG: Readonly<Record<DesktopIconId, string>> = {
  start: '<rect x="3" y="3" width="8" height="8" rx="1" fill="#3b8eea"/><rect x="13" y="3" width="8" height="8" rx="1" fill="#3b8eea"/><rect x="3" y="13" width="8" height="8" rx="1" fill="#3b8eea"/><rect x="13" y="13" width="8" height="8" rx="1" fill="#3b8eea"/>',
  browser: '<circle cx="12" cy="12" r="9" fill="#2f8f83"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" stroke="#d9fff7" stroke-width="1.4" fill="none"/>',
  mail: '<rect x="2.5" y="5" width="19" height="14" rx="2" fill="#2d6fc2"/><path d="M3 6.5l9 6.5 9-6.5" stroke="#fff" stroke-width="1.6" fill="none"/>',
  folder: '<path d="M2.5 6.5a1.5 1.5 0 0 1 1.5-1.5h5l2 2h9a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18z" fill="#f2c14e"/><path d="M2.5 9h19" stroke="#d9a630"/>',
  explorer: '<path d="M2.5 6.5a1.5 1.5 0 0 1 1.5-1.5h5l2 2h9a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18z" fill="#f2c14e"/><rect x="6" y="11" width="12" height="5" rx="1" fill="#3b8eea"/>',
  settings: '<circle cx="12" cy="12" r="8.5" fill="#6b7685"/><circle cx="12" cy="12" r="3.2" fill="#e8ecf1"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="#e8ecf1" stroke-width="1.6"/>',
  doc: '<path d="M5 2.5h9l5 5v14H5z" fill="#fff" stroke="#2d6fc2"/><path d="M14 2.5v5h5" fill="#cfe0f5" stroke="#2d6fc2"/><path d="M8 12h8M8 15h8M8 18h5" stroke="#2d6fc2" stroke-width="1.3"/>',
  sheet: '<path d="M5 2.5h9l5 5v14H5z" fill="#fff" stroke="#23834f"/><path d="M14 2.5v5h5" fill="#cdebd9" stroke="#23834f"/><path d="M7.5 11h9v8h-9zM7.5 15h9M12 11v8" stroke="#23834f" fill="none"/>',
  pdf: '<path d="M5 2.5h9l5 5v14H5z" fill="#fff" stroke="#c0392b"/><path d="M14 2.5v5h5" fill="#f6d5d1" stroke="#c0392b"/><text x="7" y="18" font-size="6" font-family="sans-serif" font-weight="bold" fill="#c0392b">PDF</text>',
  image: '<rect x="3" y="4" width="18" height="16" rx="1.5" fill="#fff" stroke="#7a5bc4"/><circle cx="8.5" cy="9" r="2" fill="#f2c14e"/><path d="M4 18l5-5 3 3 3-4 5 6" fill="#9b84dc"/>',
  locked: '<path d="M5 2.5h9l5 5v14H5z" fill="#eee" stroke="#8a1f12"/><rect x="8" y="12.5" width="8" height="6.5" rx="1" fill="#8a1f12"/><path d="M9.5 12.5v-2a2.5 2.5 0 0 1 5 0v2" stroke="#8a1f12" stroke-width="1.4" fill="none"/>',
  usb: '<rect x="7" y="9" width="10" height="13" rx="1.5" fill="#4a5563"/><rect x="8.5" y="3" width="7" height="6" fill="#b8c2cc"/><rect x="10" y="5" width="1.4" height="1.6" fill="#4a5563"/><rect x="12.6" y="5" width="1.4" height="1.6" fill="#4a5563"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2" fill="#1e2530"/><path d="M6 9l3 3-3 3M11 15h6" stroke="#e8ecf1" stroke-width="1.6" fill="none"/>',
  run: '<rect x="3" y="5" width="18" height="14" rx="2" fill="#e8ecf1" stroke="#6b7685"/><path d="M7 12h8M12 9l3 3-3 3" stroke="#2d6fc2" stroke-width="1.6" fill="none"/>',
  printer: '<rect x="6" y="3" width="12" height="6" fill="#fff" stroke="#4a5563"/><rect x="3" y="9" width="18" height="8" rx="1.5" fill="#6b7685"/><rect x="7" y="14" width="10" height="7" fill="#fff" stroke="#4a5563"/>',
  shield: '<path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" fill="#2d6fc2"/><path d="M8 12l3 3 5-6" stroke="#fff" stroke-width="1.8" fill="none"/>',
  chat: '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5v9a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4h0.5A2.5 2.5 0 0 1 3 14.5z" fill="#5b5fc7"/><path d="M7 8.5h10M7 12h6" stroke="#fff" stroke-width="1.5"/>',
  note: '<rect x="4" y="3" width="16" height="18" rx="1.5" fill="#fff8d6" stroke="#b39a3a"/><path d="M7 8h10M7 11h10M7 14h7" stroke="#b39a3a" stroke-width="1.3"/>',
  auth: '<rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="#1e2530"/><circle cx="12" cy="11" r="4" fill="#3b8eea"/><path d="M10.5 11l1 1 2-2.5" stroke="#fff" stroke-width="1.3" fill="none"/>',
  user: '<circle cx="12" cy="12" r="10" fill="#9aa7b5"/><circle cx="12" cy="9.5" r="3.6" fill="#eef2f6"/><path d="M5.5 18.5c1.5-3 4-4 6.5-4s5 1 6.5 4" fill="#eef2f6"/>',
  power: '<path d="M12 3v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 6.5a7 7 0 1 0 10 0" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  wifi: '<path d="M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor"/>',
  volume: '<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  trash: '<path d="M5 7h14l-1.2 14H6.2z" fill="#9fb3c8" stroke="#4a5563"/><path d="M3.5 7h17M9 7V4h6v3" stroke="#4a5563" stroke-width="1.4" fill="none"/>',
  cloud: '<path d="M7 19a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 9a5 5 0 0 1-.5 10z" fill="#3b8eea"/>',
  drive: '<rect x="2.5" y="7" width="19" height="10" rx="2" fill="#6b7685"/><circle cx="18" cy="12" r="1.2" fill="#9ef0a6"/><path d="M5 12h8" stroke="#e8ecf1" stroke-width="1.4"/>',
  warning: '<path d="M12 3l10 18H2z" fill="#f2b632"/><path d="M12 9.5v5.5" stroke="#1e2530" stroke-width="2"/><circle cx="12" cy="18" r="1.2" fill="#1e2530"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.6" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke="currentColor" stroke-width="2" fill="none"/>',
  bank: '<path d="M12 3l9 5H3z" fill="#23834f"/><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7" stroke="#23834f" stroke-width="2"/><rect x="3" y="18" width="18" height="2.5" fill="#23834f"/>',
  shortcut: '<rect x="3" y="3" width="18" height="18" rx="3" fill="#e8ecf1" stroke="#6b7685"/><path d="M9 15l6-6M10 9h5v5" stroke="#2d6fc2" stroke-width="1.8" fill="none"/>',
  exe: '<rect x="3" y="4" width="18" height="16" rx="2" fill="#e8ecf1" stroke="#6b7685"/><rect x="3" y="4" width="18" height="4" fill="#6b7685"/><path d="M7 12h10M7 15h6" stroke="#6b7685" stroke-width="1.4"/>',
};

export function desktopIcon(id: DesktopIconId, size = 24): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('desk-icon-svg');
  svg.innerHTML = SVG[id];
  return svg;
}
