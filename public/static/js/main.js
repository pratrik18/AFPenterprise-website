import { isTouchDevice, onLayoutResize } from './viewport.js';
import './navbar.js';
import './contact.js';
import './contact-logo.js';
import './portfolio.js';
import './portfolio-scroll.js';
import './camera-scroll.js';
import './hero-scroll-expand.js';
import './project-scroll.js';
import './holo-choices.js';
import './reveal.js';
import './clip-transition.js';

import './effects/magic-bento.js';
import './effects/specular-button.js';
import './effects/molten-metal.js';

// ScrollTrigger recalculates its positions by moving the page to the top and
// back. Done during a touch, that makes the page jump, so the automatic runs
// (window resize, return to the tab) are off and this function decides.
window.ScrollTrigger?.config({ autoRefreshEvents: 'DOMContentLoaded' });

// For the measuring the page must be at the top at once. ScrollTrigger turns the
// smooth scrolling off, but the browser may apply it only after the jump. The
// page would still be on its way and all positions wrong, for example after
// returning to it with the back button. Reading the style applies it in time.
const root = document.documentElement;
window.ScrollTrigger?.addEventListener('refreshInit', () => {
  root.style.scrollBehavior = 'auto';
  getComputedStyle(root).getPropertyValue('scroll-behavior');
});
window.ScrollTrigger?.addEventListener('refresh', () => {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.style.scrollBehavior = '';
  }));
});

let refreshedHeight = 0;
let touching = false;
window.ScrollTrigger?.addEventListener('refresh', () => {
  refreshedHeight = document.documentElement.scrollHeight;
});

const refreshScrollEffects = () => {
  const { ScrollTrigger } = window;
  if (!ScrollTrigger) return;

  if (isTouchDevice()) {
    if (document.documentElement.scrollHeight === refreshedHeight) return;
    if (touching || ScrollTrigger.isScrolling()) {
      window.setTimeout(refreshScrollEffects, 400);
      return;
    }
  }
  ScrollTrigger.refresh();
};

['touchstart', 'touchend', 'touchcancel'].forEach((type) => {
  window.addEventListener(type, (event) => {
    touching = event.touches.length > 0;
  }, { passive: true });
});

// Browsers restore a saved position on refresh/back navigation, and fonts and
// images settle the layout only after the scripts have started.
const refreshRestoredScrollEffects = () => {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.dispatchEvent(new Event('scroll'));
    refreshScrollEffects();
  }));
};

window.addEventListener('load', refreshRestoredScrollEffects);
window.addEventListener('pageshow', refreshRestoredScrollEffects);
document.fonts?.ready.then(refreshRestoredScrollEffects);
onLayoutResize(refreshRestoredScrollEffects);


// Diagnostics of scroll jumps for testing on a phone: open the page with ?debug.
if (new URLSearchParams(window.location.search).has('debug')) {
  window.addEventListener('load', () => import('./scroll-debug.js'));
}


// Reviews carousel loops endlessly. Desktop shows three cards; mobile is swipeable.
document.addEventListener('DOMContentLoaded', () => {
  const track = document.querySelector('#reviewsTrack');
  const previousButton = document.querySelector('[data-reviews-prev]');
  const nextButton = document.querySelector('[data-reviews-next]');

  if (!track) return;

  const originals = Array.from(track.querySelectorAll('.review-card'));
  originals.forEach((card, index) => {
    card.dataset.review = String(index);
  });

  // Highlight the review crossing the middle of the carousel, or of the screen
  // when a few reviews are only stacked. Its loop copies change with it, so the
  // highlight does not blink when the loop returns to the start.
  let activeReview = '0';
  let activeObserver = null;

  const showActiveReview = () => {
    track.querySelectorAll('.review-card').forEach((card) => {
      card.classList.toggle('review-card--active', card.dataset.review === activeReview);
    });
  };

  const observeActiveReview = (options) => {
    showActiveReview();
    if (!('IntersectionObserver' in window)) return;

    activeObserver?.disconnect();
    activeObserver = new IntersectionObserver((entries) => {
      const shown = entries.find((entry) => entry.isIntersecting);
      if (!shown || shown.target.dataset.review === activeReview) return;
      activeReview = shown.target.dataset.review;
      showActiveReview();
    }, options);
    track.querySelectorAll('.review-card').forEach((card) => activeObserver.observe(card));
  };

  if (!previousButton || !nextButton || originals.length <= 3) {
    observeActiveReview({ rootMargin: '-49% 0px -49% 0px' });
    return;
  }

  let loopStep = 0;
  let loopLength = 0;
  let normalizationTimer;
  let moveWatchdog;
  let queuedMoves = 0;
  let isMoving = false;
  let leadingClones = [];
  let trailingClones = [];
  const mobileLayout = window.matchMedia('(max-width: 700px)');

  const removeClones = () => {
    track.querySelectorAll('.review-card--clone').forEach((clone) => clone.remove());
  };

  const jumpWithoutAnimation = (left) => {
    const previousBehavior = track.style.scrollBehavior;
    track.style.scrollBehavior = 'auto';
    track.scrollLeft = left;
    track.style.scrollBehavior = previousBehavior;
  };

  // Offsets, unlike getBoundingClientRect, ignore effects such as scaling.
  const cardScrollPosition = (card) => {
    const cardLeftInTrack = card.offsetLeft - track.offsetLeft;

    if (mobileLayout.matches) {
      return cardLeftInTrack + (card.offsetWidth - track.clientWidth) / 2;
    }

    return cardLeftInTrack;
  };

  const setupLoop = () => {
    removeClones();
    track.scrollLeft = 0;

    const styles = window.getComputedStyle(track);
    const gap = parseFloat(styles.columnGap || styles.gap) || 0;
    loopStep = originals[0].offsetWidth + gap;
    const visibleCards = Math.ceil(track.clientWidth / loopStep);
    const cloneCount = Math.max(visibleCards * 2, visibleCards + 1);
    const makeClone = (review) => {
      const clone = review.cloneNode(true);
      clone.classList.add('review-card--clone');
      clone.setAttribute('aria-hidden', 'true');
      return clone;
    };

    leadingClones = Array.from({ length: cloneCount }, (_, index) => {
      const originalIndex = (originals.length - cloneCount + index + originals.length * cloneCount) % originals.length;
      return makeClone(originals[originalIndex]);
    });
    trailingClones = Array.from({ length: cloneCount }, (_, index) =>
      makeClone(originals[index % originals.length])
    );
    track.prepend(...leadingClones);
    track.append(...trailingClones);

    loopLength = cardScrollPosition(trailingClones[0]) - cardScrollPosition(originals[0]);
    jumpWithoutAnimation(cardScrollPosition(originals[0]));
    activeReview = '0';
    observeActiveReview({ root: track, rootMargin: '0px -49% 0px -49%' });
  };

  const normalizeLoopPosition = () => {
    if (!loopLength) return;

    // Half a card of tolerance. The browser may stop a few pixels beside the
    // first card, and without it the loop would jump there and back for ever.
    const loopStart = cardScrollPosition(originals[0]) - loopStep / 2;
    const loopEnd = loopStart + loopLength;
    let normalizedPosition = track.scrollLeft;

    while (normalizedPosition < loopStart) normalizedPosition += loopLength;
    while (normalizedPosition >= loopEnd) normalizedPosition -= loopLength;

    if (Math.abs(normalizedPosition - track.scrollLeft) > 1) {
      jumpWithoutAnimation(normalizedPosition);
    }
  };

  // Moving the loop back to its start under a finger, or while the browser is
  // still gliding to the nearest review, would stop the motion.
  let trackTouched = false;
  ['touchstart', 'touchend', 'touchcancel'].forEach((type) => {
    track.addEventListener(type, (event) => {
      trackTouched = event.touches.length > 0;
      if (!trackTouched) scheduleNormalization();
    }, { passive: true });
  });

  const isSettled = () => !mobileLayout.matches ||
    Array.from(track.children).some((card) => Math.abs(cardScrollPosition(card) - track.scrollLeft) < 2);

  const finishMove = () => {
    window.clearTimeout(normalizationTimer);
    if (trackTouched) return;
    if (!isSettled()) {
      scheduleNormalization();
      return;
    }
    window.clearTimeout(moveWatchdog);
    normalizeLoopPosition();
    isMoving = false;
    processQueuedMove();
  };

  const scheduleNormalization = () => {
    window.clearTimeout(normalizationTimer);
    normalizationTimer = window.setTimeout(finishMove, mobileLayout.matches ? 220 : 140);
  };

  const processQueuedMove = () => {
    if (isMoving || queuedMoves === 0 || !loopStep) return;

    const direction = Math.sign(queuedMoves);
    queuedMoves -= direction;
    isMoving = true;
    window.clearTimeout(moveWatchdog);
    moveWatchdog = window.setTimeout(finishMove, 1200);
    track.scrollBy({ left: direction * loopStep, behavior: 'smooth' });
  };

  const scrollByOneReview = (direction) => {
    if (!loopStep) return;
    queuedMoves += direction;
    processQueuedMove();
  };

  previousButton.addEventListener('click', () => scrollByOneReview(-1));
  nextButton.addEventListener('click', () => scrollByOneReview(1));
  track.addEventListener('scroll', scheduleNormalization, { passive: true });
  onLayoutResize(() => {
    window.clearTimeout(normalizationTimer);
    window.clearTimeout(moveWatchdog);
    queuedMoves = 0;
    isMoving = false;
    setupLoop();
  });
  setupLoop();
});


// ============================================================
// GLOBAL SPOTLIGHT
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

  const spotlight = document.querySelector('.global-spotlight');

  if (!spotlight) return;

  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  let pointerFrame = 0;
  let latestPointerEvent = null;

  const updateSpotlight = () => {
    pointerFrame = 0;

    if (!latestPointerEvent) return;

    const x = (latestPointerEvent.clientX / Math.max(window.innerWidth, 1) * 100).toFixed(1);
    const y = (latestPointerEvent.clientY / Math.max(window.innerHeight, 1) * 100).toFixed(1);

    spotlight.style.setProperty('--mx', `${x}%`);
    spotlight.style.setProperty('--my', `${y}%`);
    spotlight.style.opacity = '1';
  };

  document.addEventListener('pointermove', (event) => {
    latestPointerEvent = event;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(updateSpotlight);
  }, { passive: true });

  document.addEventListener('mouseleave', () => {

    spotlight.style.opacity = '0';

  });

});

// Highlight the index of the section passing through the viewport center.
document.addEventListener('DOMContentLoaded', () => {

  const sections = document.querySelectorAll('main > .section');

  if (!sections.length || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle(
          'section--current',
          entry.isIntersecting
        );
      });
    },
    {
      rootMargin: '-45% 0px -45% 0px',
      threshold: 0
    }
  );

  sections.forEach((section) => observer.observe(section));

});
