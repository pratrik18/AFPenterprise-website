// Diagnostics for scroll jumps, opened by adding ?debug to the address.
//
// Watches everything that can move the page and lists what changed, so a
// problem can be identified on a real phone from a single screenshot.
import { getViewportHeight } from './viewport.js';

const VERSION = 1;
const events = [];
const started = performance.now();
let touch = 'nič';

const panel = document.createElement('div');
Object.assign(panel.style, {
  position: 'absolute', left: '8px', right: '8px', zIndex: '2000', padding: '10px',
  borderRadius: '10px', background: 'rgba(0,0,0,.88)', color: '#fff',
  font: '11px/1.45 ui-monospace, Menlo, monospace', whiteSpace: 'pre-wrap', display: 'none'
});

const button = document.createElement('button');
button.type = 'button';
button.textContent = 'Diagnostika';
Object.assign(button.style, {
  position: 'fixed', left: '8px', bottom: '90px', zIndex: '2001', padding: '10px 14px',
  border: '0', borderRadius: '99px', background: '#714B69', color: '#fff', font: '700 13px Arial'
});

// An invisible element pinned to the top reveals when Safari misplaces
// position: fixed elements.
const pinned = document.createElement('div');
Object.assign(pinned.style, {
  position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', pointerEvents: 'none'
});
document.body.append(panel, button, pinned);

const log = (what) => {
  const time = ((performance.now() - started) / 1000).toFixed(1);
  events.push(`${time}s y=${Math.round(window.scrollY)} [${touch}] ${what}`);
  if (events.length > 14) events.shift();
};

const landmarks = ['#ponuka', '#cameraTransition', '#portfolio', '#recenzie', '#kontakt']
  .map((selector) => [selector, document.querySelector(selector)])
  .filter(([, element]) => element);

const measure = () => {
  const y = window.scrollY;
  const view = window.visualViewport;
  const state = {
    'výška stránky': document.documentElement.scrollHeight,
    'výška okna': window.innerHeight,
    'fixed prvok': Math.round(pinned.getBoundingClientRect().top),
    'posun okna': Math.round(view?.offsetTop || 0)
  };
  landmarks.forEach(([name, element]) => {
    state[name] = Math.round(element.getBoundingClientRect().top + y);
  });
  return state;
};

let previous = measure();
let previousY = window.scrollY;
let previousTime = performance.now();

const watch = (now) => {
  const gap = now - previousTime;
  const y = window.scrollY;
  if (gap > 120) log(`zamrznutie ${Math.round(gap)} ms`);
  if (Math.abs(y - previousY) > Math.max(250, gap * 9)) {
    log(`SKOK posunu ${Math.round(previousY)} → ${Math.round(y)}`);
  }

  const state = measure();
  Object.keys(state).forEach((name) => {
    if (Math.abs(state[name] - previous[name]) > 2) log(`${name}: ${previous[name]} → ${state[name]}`);
  });

  previous = state;
  previousY = y;
  previousTime = now;
  requestAnimationFrame(watch);
};
requestAnimationFrame(watch);

window.ScrollTrigger?.addEventListener('refresh', () => log('prepočet animácií'));
document.addEventListener('webglcontextlost', () => log('STRATA GRAFIKY'), true);
window.addEventListener('touchstart', () => { touch = 'prst'; }, { passive: true });
window.addEventListener('touchend', () => { touch = 'pustené'; }, { passive: true });

button.addEventListener('click', () => {
  const open = panel.style.display === 'none';
  panel.style.display = open ? 'block' : 'none';
  panel.style.top = `${window.scrollY + 70}px`;
  const system = navigator.userAgent.match(/OS ([\d_]+)|Android [\d.]+/)?.[0] || '?';
  const browser = navigator.userAgent.match(/(Version|CriOS|FxiOS|Chrome)\/[\d.]+/)?.[0] || '?';
  panel.textContent = [
    `diagnostika v${VERSION} · ${system} · ${browser}`,
    `okno ${window.innerWidth}×${window.innerHeight} · svh ${getViewportHeight('svh')} · lvh ${getViewportHeight('lvh')} · dpr ${window.devicePixelRatio}`,
    '',
    ...(events.length ? events : ['Zatiaľ nič nezaznamenané.'])
  ].join('\n');
});
