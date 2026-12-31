import { getViewportHeight, onLayoutResize, usesNativeScrollEffects } from './viewport.js';

const scrollbar = document.querySelector('[data-scroll-car-cursor]');
const track = scrollbar?.querySelector('[data-scroll-car-track]');
const thumb = scrollbar?.querySelector('[data-scroll-car-thumb]');

if (scrollbar && track && thumb) {
  const nativeScroll = usesNativeScrollEffects();
  let positionFrame = 0;
  let isDragging = false;
  let activePointerId = null;
  let dragOffset = 0;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const getScrollRange = () => Math.max(
    0,
    document.documentElement.scrollHeight - getViewportHeight()
  );

  const updatePosition = () => {
    positionFrame = 0;

    const scrollRange = getScrollRange();
    const viewportHeight = getViewportHeight();
    const trackInset = Math.max(36, viewportHeight * 0.12);
    const trackHeight = Math.max(0, viewportHeight - trackInset * 2);
    const thumbHeight = thumb.getBoundingClientRect().height;
    const travel = Math.max(0, trackHeight - thumbHeight);
    const progress = scrollRange > 0
      ? clamp(window.scrollY / scrollRange, 0, 1)
      : 0;

    track.style.top = `${trackInset}px`;
    track.style.height = `${trackHeight}px`;
    if (nativeScroll) {
      // The browser moves the car itself, see navbar.css.
      scrollbar.style.setProperty('--car-start', `${trackInset}px`);
      scrollbar.style.setProperty('--car-end', `${trackInset + travel}px`);
      scrollbar.classList.add('scroll-car-cursor--native');
    } else {
      thumb.style.transform = `translate3d(0, ${trackInset + travel * progress}px, 0)`;
    }
    scrollbar.classList.toggle('is-scrollable', scrollRange > 0);
    scrollbar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    scrollbar.setAttribute('aria-valuetext', `${Math.round(progress * 100)}%`);
  };

  // The page got shorter, so the same place is elsewhere on the track. The car
  // drives there instead of jumping.
  const onScrollShift = ({ detail }) => {
    updatePosition();
    const range = getScrollRange();
    const travel = track.offsetHeight - thumb.offsetHeight;
    const before = clamp((window.scrollY - detail) / (range - detail), 0, 1);
    const distance = (before - clamp(window.scrollY / range, 0, 1)) * travel;
    if (!Number.isFinite(distance)) return;
    thumb.animate(
      [{ translate: `0 ${distance}px` }, { translate: '0 0' }],
      { duration: 700, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', composite: 'add' }
    );
  };

  const schedulePositionUpdate = () => {
    if (positionFrame) return;
    positionFrame = window.requestAnimationFrame(updatePosition);
  };

  const setScrollFromThumbTop = (thumbTop) => {
    const trackRect = track.getBoundingClientRect();
    const thumbHeight = thumb.getBoundingClientRect().height;
    const travel = Math.max(1, trackRect.height - thumbHeight);
    const progress = clamp(thumbTop / travel, 0, 1);
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;

    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, progress * getScrollRange());
    root.style.scrollBehavior = previousBehavior;
  };

  const onPointerDown = (event) => {
    if (event.pointerType === 'touch' || (event.pointerType === 'mouse' && event.button !== 0)) return;

    if (thumb.contains(event.target)) {
      const thumbRect = thumb.getBoundingClientRect();
      dragOffset = event.clientY - thumbRect.top;
      isDragging = true;
      activePointerId = event.pointerId;
      scrollbar.classList.add('is-dragging');
      document.documentElement.classList.add('scrollbar-dragging');
      thumb.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }

    if (track.contains(event.target)) {
      const trackRect = track.getBoundingClientRect();
      setScrollFromThumbTop(event.clientY - trackRect.top - thumb.offsetHeight / 2);
      event.preventDefault();
    }
  };

  const onPointerMove = (event) => {
    if (!isDragging || event.pointerId !== activePointerId) return;
    const trackRect = track.getBoundingClientRect();
    setScrollFromThumbTop(event.clientY - trackRect.top - dragOffset);
  };

  const stopDragging = (event) => {
    if (!isDragging || (event && event.pointerId !== activePointerId)) return;
    if (activePointerId !== null && thumb.hasPointerCapture(activePointerId)) {
      thumb.releasePointerCapture(activePointerId);
    }
    isDragging = false;
    activePointerId = null;
    scrollbar.classList.remove('is-dragging');
    document.documentElement.classList.remove('scrollbar-dragging');
  };

  const onKeyDown = (event) => {
    const current = window.scrollY;
    const max = getScrollRange();
    const lineStep = Math.max(48, window.innerHeight * 0.1);
    let next;

    switch (event.key) {
      case 'ArrowDown': next = current + lineStep; break;
      case 'ArrowUp': next = current - lineStep; break;
      case 'PageDown': next = current + window.innerHeight * 0.9; break;
      case 'PageUp': next = current - window.innerHeight * 0.9; break;
      case 'Home': next = 0; break;
      case 'End': next = max; break;
      default: return;
    }

    event.preventDefault();
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, clamp(next, 0, max));
    root.style.scrollBehavior = previousBehavior;
  };

  scrollbar.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', stopDragging, { passive: true });
  window.addEventListener('pointercancel', stopDragging, { passive: true });
  scrollbar.addEventListener('keydown', onKeyDown);
  // With the native version only the value for screen readers needs updating.
  window.addEventListener(nativeScroll ? 'scrollend' : 'scroll', schedulePositionUpdate, { passive: true });
  window.addEventListener('scrollshift', onScrollShift);
  onLayoutResize(schedulePositionUpdate);
  window.addEventListener('pageshow', schedulePositionUpdate, { passive: true });
  schedulePositionUpdate();
}
