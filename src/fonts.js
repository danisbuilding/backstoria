// Load a Google Fonts stylesheet once. index.html starts the right one early;
// these helpers cover moves between the homepage and the app.
const BASE = 'https://fonts.googleapis.com/css2?family=';
export const FONT_APP = { id: 'bs-font-app', href: BASE + 'Space+Grotesk:wght@500;600;700&display=swap' };
export const FONT_LANDING = { id: 'bs-font-landing', href: BASE + 'Fraunces:opsz,wght@9..144,600&family=Inter+Tight:wght@700&display=swap' };
export function ensureFont({ id, href }) {
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const l = document.createElement('link');
  l.id = id; l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}
