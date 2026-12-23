// Stable viewport size for scroll-driven sections.
//
// Mobile browsers hide and show the address bar while the page scrolls. Every
// time, window.innerHeight changes and a resize event fires. Layout derived
// from them would move the page under the visitor's finger. Some browsers
// (Chrome on iPhone, browsers inside apps) even change the svh and lvh units.
// On touch devices the height is therefore measured once, shared with the
// stylesheets as --svh, and measured again only when the width changes, such
// as after rotating the phone.

export const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
const heights = new Map();
const listeners = new Set();
let lastWidth = window.innerWidth;

// unit: 'svh' = address bar visible, 'lvh' = address bar hidden.
export const getViewportHeight = (unit = 'svh') => {
  if (!heights.has(unit)) {
    const probe = document.createElement('div');
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    probe.style.height = `100${unit}`;
    document.documentElement.append(probe);
    heights.set(unit, probe.offsetHeight || window.innerHeight);
    probe.remove();
  }
  return heights.get(unit);
};

// True when the browser can move elements along with a touch scroll by itself
// (CSS scroll-driven animations). Scripts always run slightly behind the
// finger, so phones use the CSS version wherever it exists.
export const usesNativeScrollEffects = () => isTouchDevice() &&
  CSS.supports('animation-timeline: scroll()') &&
  CSS.supports('animation-range: exit-crossing 0px exit-crossing 1px') &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const onLayoutResize = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Demanding preparations hold the page up for a moment. This waits until the
// visitor stops scrolling, or until isUrgent() says there is no time left.
export const whenStill = (isUrgent) => new Promise((resolve) => {
  let timer = 0;
  const finish = () => {
    window.clearTimeout(timer);
    window.removeEventListener('scroll', wait);
    resolve();
  };
  const wait = () => {
    window.clearTimeout(timer);
    if (isUrgent()) finish();
    else timer = window.setTimeout(finish, 140);
  };
  window.addEventListener('scroll', wait, { passive: true });
  wait();
});

const freezeStylesheetHeight = () => {
  const rootStyle = document.documentElement.style;
  if (isTouchDevice()) rootStyle.setProperty('--svh', `${getViewportHeight('svh') / 100}px`);
  else rootStyle.removeProperty('--svh');
};

freezeStylesheetHeight();

window.addEventListener('resize', () => {
  if (isTouchDevice() && window.innerWidth === lastWidth) return;

  lastWidth = window.innerWidth;
  heights.clear();
  freezeStylesheetHeight();
  listeners.forEach((listener) => listener());
}, { passive: true });
