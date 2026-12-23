// Stable viewport size for scroll-driven sections.
//
// Mobile browsers hide and show the address bar while the page scrolls. Every
// time, window.innerHeight changes and a resize event fires. Layout derived
// from them would move the page under the visitor's finger, so on touch
// devices heights come from fixed CSS units and only a change of width (such
// as rotating the phone) counts as a resize.

const touchDevice = window.matchMedia('(pointer: coarse)');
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

export const onLayoutResize = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

window.addEventListener('resize', () => {
  if (touchDevice.matches && window.innerWidth === lastWidth) return;

  lastWidth = window.innerWidth;
  heights.clear();
  listeners.forEach((listener) => listener());
}, { passive: true });
