// Scroll effects that play only once.
//
// A finished effect stays in its final state, so it no longer needs its long
// scroll distance. This module takes that distance out of the page together
// with the same part of the scroll position, so nothing visible moves. It also
// remembers the finished effects for a return with the back button.
import { whenStill } from './viewport.js';

let byVisitor = false; // false: the page moves by itself, for example to a link
let byWheel = false; // project-scroll.js moves the page and accepts a shift
let held = false;
let release = () => {};
let waiting = Promise.resolve();

const setMove = (visitor, wheel) => {
  byVisitor = visitor;
  byWheel = wheel;
};
const hold = (isHeld) => {
  held = isHeld;
  if (!held) release();
};
const options = { capture: true, passive: true };

window.addEventListener('wheel', () => {
  setMove(true, !window.matchMedia('(pointer: coarse)').matches);
}, options);
window.addEventListener('keydown', () => setMove(true, false), options);
window.addEventListener('pointerdown', () => { setMove(true, false); hold(true); }, options);
['pointerup', 'pointercancel'].forEach((type) => {
  window.addEventListener(type, (event) => {
    // A finger that starts to scroll cancels its pointer but still holds the page.
    if (event.pointerType !== 'touch') hold(false);
  }, options);
});
window.addEventListener('touchstart', () => { setMove(true, false); hold(true); }, options);
['touchend', 'touchcancel'].forEach((type) => {
  window.addEventListener(type, (event) => hold(event.touches.length > 0), options);
});
document.addEventListener('click', (event) => {
  if (event.target.closest?.('a[href*="#"]')) setMove(false, false);
}, options);

// An effect that was only skipped on the way to a link has not been seen yet.
export const isMovedByVisitor = () => byVisitor;

const shorten = (anchor, change) => {
  const root = document.documentElement;
  const position = window.scrollY;
  const top = anchor.getBoundingClientRect().top;

  // The browser must not correct the position as well.
  root.style.overflowAnchor = 'none';
  change();
  const moved = anchor.getBoundingClientRect().top - top;
  if (moved) window.scrollBy({ top: moved, behavior: 'instant' });

  const shift = window.scrollY - position;
  if (shift) window.dispatchEvent(new CustomEvent('scrollshift', { detail: shift }));
  window.ScrollTrigger?.refresh();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.style.overflowAnchor = '';
  }));
};

// A busy phone reports the scrolling late, so the position is compared as well.
const standsStill = () => new Promise((resolve) => {
  const position = window.scrollY;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    resolve(!held && window.scrollY === position);
  }));
});

// change() shortens the page, anchor is the element that must not move by it.
// Except for the wheel, the page has to stand still first.
export const shortenPage = (anchor, change) => {
  waiting = waiting.then(async () => {
    let ready = false;
    while (!ready) {
      if (held) await new Promise((resolve) => { release = resolve; });
      await whenStill(() => byWheel && !held);
      ready = !held && (byWheel || await standsStill());
    }
    shorten(anchor, change);
  });
  return waiting;
};

// Each entry of the browser history keeps the effects finished on its page.
// Only a return to it uses them; otherwise the page starts from the beginning.
const isReturn = performance.getEntriesByType?.('navigation')?.[0]?.type === 'back_forward';
const finished = new Set((isReturn && window.history.state?.finishedEffects) || []);

const saveFinished = () => {
  window.history.replaceState({ ...window.history.state, finishedEffects: [...finished] }, '');
};
if (!isReturn && window.history.state?.finishedEffects) saveFinished();
window.addEventListener('hashchange', saveFinished);

export const wasFinished = (name) => finished.has(name);

export const rememberFinished = (name) => {
  finished.add(name);
  saveFinished();
};
