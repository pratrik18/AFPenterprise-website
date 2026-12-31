document.addEventListener('DOMContentLoaded', () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return;

  const wheelScale = 0.86;
  const inertiaMs = 340;
  let currentY = window.scrollY;
  let targetY = currentY;
  let animationFrame = 0;
  let previousFrameTime = 0;

  const setScrollPosition = (top) => {
    // The main page uses CSS smooth scrolling for links. Apply each frame
    // instantly so it does not stack a second native animation on top.
    window.scrollTo({ top, behavior: 'instant' });
  };

  const getMaxScroll = () => Math.max(
    0,
    document.scrollingElement.scrollHeight - window.innerHeight
  );

  const stopMotion = () => {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    currentY = window.scrollY;
    targetY = currentY;
  };

  const animateScroll = (time) => {
    const elapsed = Math.min(time - previousFrameTime, 50);
    previousFrameTime = time;
    targetY = Math.max(0, Math.min(targetY, getMaxScroll()));

    const progress = 1 - Math.exp(-elapsed / inertiaMs);
    currentY += (targetY - currentY) * progress;

    if (Math.abs(targetY - currentY) < 0.5) {
      currentY = targetY;
      setScrollPosition(currentY);
      animationFrame = 0;
      return;
    }

    setScrollPosition(currentY);
    animationFrame = requestAnimationFrame(animateScroll);
  };

  // A long message scrolls inside its own field until it reaches the edge.
  const canScrollField = (target, deltaY) => {
    const field = target instanceof Element ? target.closest('textarea, select') : null;
    if (!field) return false;
    return deltaY < 0
      ? field.scrollTop > 0
      : field.scrollTop + field.clientHeight < field.scrollHeight - 1;
  };

  const onWheel = (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.shiftKey ||
      event.deltaY === 0
    ) return;

    if (canScrollField(event.target, event.deltaY)) {
      stopMotion();
      return;
    }

    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? window.innerHeight
        : 1;
    const baseY = animationFrame ? targetY : window.scrollY;
    const nextTarget = Math.max(
      0,
      Math.min(baseY + event.deltaY * multiplier * wheelScale, getMaxScroll())
    );

    if (nextTarget === baseY) {
      // At the page edge the animation may still be finishing. Native
      // scrolling must not run alongside it, or the page jumps back and forth.
      if (animationFrame) event.preventDefault();
      return;
    }
    event.preventDefault();

    if (!animationFrame) {
      currentY = window.scrollY;
      targetY = currentY;
      previousFrameTime = performance.now();
    }

    targetY = nextTarget;
    if (!animationFrame) animationFrame = requestAnimationFrame(animateScroll);
  };

  const onKeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('input, textarea, select, button, a, video, [contenteditable="true"]')) return;
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
      stopMotion();
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('pointerdown', stopMotion, { passive: true });
  window.addEventListener('scroll', () => {
    if (animationFrame) return;
    currentY = targetY = window.scrollY;
  }, { passive: true });
  // The page above the visitor got shorter, see clip-transition.js and
  // page-shortening.js.
  window.addEventListener('scrollshift', ({ detail }) => {
    currentY += detail;
    targetY += detail;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMotion();
  });
});
