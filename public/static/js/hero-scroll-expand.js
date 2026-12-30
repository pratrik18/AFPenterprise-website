import { getViewportHeight, isTouchDevice, onLayoutResize } from './viewport.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const smoothstep = (start, end, value) => {
  const amount = clamp((value - start) / (end - start || 0.000001), 0, 1);
  return amount * amount * (3 - 2 * amount);
};

const parseHexColor = (value, fallback) => {
  const match = value.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (!match) return fallback;

  const hex = match[1].length === 3
    ? match[1].split('').map((digit) => digit + digit).join('')
    : match[1];

  return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
};

const mixRgb = (from, to, amount) => {
  const channels = from.map((channel, index) =>
    Math.round(channel + (to[index] - channel) * amount)
  );
  return `rgb(${channels.join(' ')})`;
};

// The logo in the corner turns dark over white parts of the page.
const watchLightAreas = () => {
  const pageLogo = document.querySelector('[data-page-logo]');
  if (!pageLogo || !('IntersectionObserver' in window)) return;

  const under = new Set();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (isIntersecting) under.add(target);
      else under.delete(target);
    });
    pageLogo.classList.toggle('page-logo--on-light', under.size > 0);
  }, { rootMargin: '-5% 0px -94% 0px' }); // a strip at the height of the logo
  document.querySelectorAll('[data-light-area]').forEach((area) => observer.observe(area));
};

// Without the animation the logo of the hero stays in place and the one in the
// corner appears after it.
const showLogoAfterHero = (hero) => {
  const pageLogo = document.querySelector('[data-page-logo]');
  if (!pageLogo || !('IntersectionObserver' in window)) return;

  new IntersectionObserver(([entry]) => {
    pageLogo.style.opacity = entry.isIntersecting ? '0' : '1';
    pageLogo.inert = entry.isIntersecting;
  }, { rootMargin: '-30% 0px 0px 0px' }).observe(hero);
};

document.addEventListener('DOMContentLoaded', () => {
  watchLightAreas();

  const hero = document.querySelector('[data-scroll-expand]');
  if (!hero) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showLogoAfterHero(hero);
    return;
  }

  const stage = hero.querySelector('.hero__stage');
  const frame = hero.querySelector('.hero__frame');
  const media = hero.querySelector('.molten-metal-bg');
  const brand = hero.querySelector('.hero__brand');
  const logo = brand?.querySelector('img');
  const pageLogo = document.querySelector('[data-page-logo]');
  const overlay = hero.querySelector('.hero__overlay');
  const navbar = document.querySelector('[data-site-header]');
  const slogan = hero.querySelector('[data-hero-scroll-text]');
  const hint = hero.querySelector('.hero__scroll-hint');
  if (!stage || !frame || !media || !logo || !pageLogo || !overlay || !hint) return;

  const scrollDistance = 1;
  const holdDistance = 0.75;
  const mediaZoom = 1.25;
  const mobileLayout = window.matchMedia('(max-width: 600px)');
  const rootStyles = window.getComputedStyle(document.documentElement);
  const introBackground = parseHexColor(rootStyles.getPropertyValue('--text'), [244, 242, 237]);
  const pageBackground = parseHexColor(rootStyles.getPropertyValue('--bg'), [18, 19, 22]);

  let stageHeight = 0;
  let flight = { x: 0, y: 0, scale: 1 }; // from the logo of the hero to the corner
  let currentProgress = 0;
  let heroNearby = true;
  let sloganTimeline = null;

  const setupSloganAnimation = () => {
    const gsap = window.gsap;
    const phrase = slogan?.textContent.trim();
    if (!gsap || !phrase) return;

    const segments = phrase.match(/\s+|[^\s]+/gu) || [];
    const fragment = document.createDocumentFragment();
    segments.forEach((segment) => {
      if (/^\s+$/u.test(segment)) {
        fragment.append(document.createTextNode(segment));
        return;
      }

      const word = document.createElement('span');
      word.className = 'scroll-float-word';
      Array.from(segment).forEach((character) => {
        const char = document.createElement('span');
        char.className = 'scroll-float-char';
        char.textContent = character;
        word.append(char);
      });
      fragment.append(word);
    });

    slogan.replaceChildren(fragment);
    const characters = Array.from(slogan.querySelectorAll('.scroll-float-char'));
    if (!characters.length) return;

    const stretch = 2.3;
    gsap.set(characters, {
      willChange: 'opacity, transform',
      opacity: 0,
      yPercent: 120,
      scaleY: stretch,
      scaleX: stretch ** -0.43,
      transformOrigin: '50% 0%'
    });

    sloganTimeline = gsap.timeline({ paused: true }).to(characters, {
      duration: 1,
      stagger: 0.03,
      ease: 'back.inOut(2)',
      opacity: 1,
      yPercent: 0,
      scaleY: 1,
      scaleX: 1
    });
  };

  hero.classList.add('hero--scroll-expand');

  const measure = () => {
    stageHeight = Math.max(getViewportHeight('lvh'), 1);
    hero.style.setProperty('--hero-stage-height', `${stageHeight}px`);
    hero.style.setProperty(
      '--hero-track-height',
      `${stageHeight * (1 + scrollDistance + holdDistance)}px`
    );

    logo.style.transform = 'none';
    pageLogo.style.transform = 'none';
    const stageTop = stage.getBoundingClientRect().top;
    const from = logo.getBoundingClientRect();
    const to = pageLogo.getBoundingClientRect();
    flight = {
      x: to.left + to.width / 2 - from.left - from.width / 2,
      y: to.top + to.height / 2 - (from.top - stageTop) - from.height / 2,
      scale: from.width ? to.width / from.width : 1
    };
  };

  const readScrollState = () => {
    const heroBounds = hero.getBoundingClientRect();
    const scrollSpan = stageHeight * scrollDistance;
    return clamp(-heroBounds.top / scrollSpan, 0, 1 + holdDistance);
  };

  const applyProgress = (progress) => {
    const expanded = smoothstep(0, 1, progress);
    const backgroundProgress = smoothstep(0.35, 0.68, progress);
    const background = mixRgb(introBackground, pageBackground, backgroundProgress);
    stage.style.backgroundColor = background;
    // Visible under the stage while the mobile address bar is hidden.
    hero.style.backgroundColor = background;
    const startWidth = mobileLayout.matches ? 84 : 42;
    const startHeight = mobileLayout.matches ? 60 : 58;
    const width = startWidth + (100 - startWidth) * expanded;
    const height = startHeight + (100 - startHeight) * expanded;
    const insetX = Math.max(0, (100 - width) / 2);
    const insetY = Math.max(0, (100 - height) / 2);
    const radius = (mobileLayout.matches ? 18 : 24) * (1 - expanded);

    frame.style.clipPath = `inset(${insetY}% ${insetX}% round ${radius}px)`;
    media.style.transform = `scale(${mediaZoom + (1 - mediaZoom) * expanded})`;

    // The logo flies to the corner of the page and stays there. On the way the
    // thin one turns into the bolder one, which keeps its place after the hero.
    const flown = smoothstep(0.36, 1, progress);
    const swapped = smoothstep(0.15, 0.5, flown);
    const size = flight.scale ** flown;
    const rest = 1 - flown;
    // The thin one leaves only when it is covered, or the logo would fade.
    logo.style.opacity = `${1 - smoothstep(0.5, 0.75, flown)}`;
    logo.style.transform =
      `translate3d(${flight.x * flown}px, ${flight.y * flown}px, 0) scale(${size})`;
    pageLogo.style.opacity = `${swapped}`;
    pageLogo.style.transform = flown < 1
      ? `translate3d(${-flight.x * rest}px, ${-flight.y * rest}px, 0) scale(${size / flight.scale})`
      : 'none';
    pageLogo.inert = flown < 1;

    const hintExit = smoothstep(0, 0.12, progress);
    hint.style.opacity = `${1 - hintExit}`;
    hint.style.transform = `translate3d(0, ${8 * hintExit}px, 0)`;

    const overlayEnter = smoothstep(0.68, 1, progress);
    sloganTimeline?.progress(smoothstep(0.42, 1 + holdDistance, progress));
    const darkNavbar = progress >= 0.68;
    navbar?.classList.toggle('site-header--on-dark', darkNavbar);
    document.documentElement.classList.toggle('home-gradient-visible', darkNavbar);
    overlay.style.opacity = `${overlayEnter}`;
    overlay.style.transform = `translate3d(0, ${18 * (1 - overlayEnter)}px, 0)`;
    overlay.style.pointerEvents = overlayEnter > 0.95 ? 'auto' : 'none';
    overlay.inert = overlayEnter <= 0.95;
    overlay.setAttribute('aria-hidden', overlayEnter > 0.95 ? 'false' : 'true');
  };

  // A finger moves the page in uneven steps. Touch devices follow it smoothly
  // on every frame instead of jumping from step to step.
  const smoothingMs = 70;
  let targetProgress = 0;
  let smoothingFrame = 0;
  let previousTime = 0;

  const smoothProgress = (time) => {
    const elapsed = Math.max(0, Math.min(time - previousTime, 50));
    previousTime = time;
    currentProgress += (targetProgress - currentProgress) * (1 - Math.exp(-elapsed / smoothingMs));

    const settled = Math.abs(targetProgress - currentProgress) < 0.0005;
    if (settled) currentProgress = targetProgress;
    applyProgress(currentProgress);
    smoothingFrame = settled ? 0 : requestAnimationFrame(smoothProgress);
  };

  const onScroll = () => {
    if (!heroNearby) return;
    const progress = readScrollState();

    if (isTouchDevice()) {
      targetProgress = progress;
      if (!smoothingFrame && Math.abs(targetProgress - currentProgress) >= 0.0001) {
        previousTime = performance.now();
        smoothingFrame = requestAnimationFrame(smoothProgress);
      }
      return;
    }

    if (Math.abs(progress - currentProgress) < 0.0001) return;

    currentProgress = progress;
    applyProgress(progress);
  };

  const onResize = () => {
    measure();
    currentProgress = readScrollState();
    applyProgress(currentProgress);
  };

  // Browsers restore the previous scroll position after the initial page scripts
  // run. Re-read it after pageshow so the pinned hero starts at the right progress.
  const syncToRestoredScroll = () => {
    measure();
    currentProgress = readScrollState();
    applyProgress(currentProgress);
  };

  const scheduleRestoredScrollSync = () => {
    requestAnimationFrame(() => requestAnimationFrame(syncToRestoredScroll));
  };

  setupSloganAnimation();
  measure();
  currentProgress = readScrollState();
  applyProgress(currentProgress);

  if ('IntersectionObserver' in window) {
    // Do nothing while the visitor scrolls through the rest of the page.
    new IntersectionObserver(([entry]) => {
      heroNearby = true;
      onScroll();
      heroNearby = entry.isIntersecting;
    }, { rootMargin: '50% 0px' }).observe(hero);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onLayoutResize(onResize);
  window.addEventListener('pageshow', scheduleRestoredScrollSync);
  window.addEventListener('load', scheduleRestoredScrollSync, { once: true });
  if (!logo.complete) logo.addEventListener('load', syncToRestoredScroll, { once: true });
  scheduleRestoredScrollSync();
});
