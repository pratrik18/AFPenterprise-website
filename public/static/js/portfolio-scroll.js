// Portfolio: projects in rows of two.
//
// The section stays pinned while the projects move through it with the scroll.
// The list ends with a card that leads to all projects and stays. The motto to
// the right starts with the last two projects; on phones it is below the list,
// so it waits until the list stops. Once finished, all stays as it is at the
// end: scrolling back does not play it again.
// Without scripts or with reduced motion the projects are a plain grid.
import { isTouchDevice, onLayoutResize, usesNativeScrollEffects } from './viewport.js';
import {
  isMovedByVisitor, rememberFinished, shortenPage, wasFinished
} from './page-shortening.js';

// The scroll distance is divided into steps, each about half a screen high.
const STEPS = 6.4;
const ROWS = [0.15, 4.25]; // the list moves from the first row to the last card
const PHONE_DELAY = 1.35; // of the motto and of the end
// The motto: it appears, "atmosféru" turns into "adetail", the "a" separates
// from "detail" and in the end "Spájame a" turns into "atmosféra" and a bent
// paper clip instead of "and".
const MOTTO = [2.9, 3.25];
const MOTTO_TURN = [3.5, 4.35];
const MOTTO_SPLIT = [4.5, 4.85];
const MOTTO_END = [5.1, 5.9];
const MOTTO_END_MOVE = [5.1, 5.5]; // makes room for the longer word
const LETTER_TURN = 0.4; // how long one letter turns

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.querySelector('[data-portfolio-stage]');
  const view = stage?.querySelector('[data-portfolio-view]');
  const frame = stage?.querySelector('[data-portfolio-window]');
  const list = stage?.querySelector('[data-portfolio-projects]');
  const motto = stage?.querySelector('[data-portfolio-motto]');
  const heading = stage?.querySelector('[data-gallery-title-reveal]');
  const allProjects = stage?.querySelector('[data-portfolio-all]');
  const projects = Array.from(list?.children || []).filter((item) => item !== allProjects);
  if (!view || !frame || !motto || !allProjects || !projects.length) return;

  const { gsap, ScrollTrigger } = window;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (heading && 'IntersectionObserver' in window) {
    heading.style.setProperty('--gallery-title-reveal', '0%');
    const titleObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      heading.classList.add('portfolio-gallery-heading--revealed');
      heading.style.setProperty('--gallery-title-reveal', '100%');
      titleObserver.disconnect();
    }, { rootMargin: '0px 0px -25% 0px' });
    titleObserver.observe(stage);
  }

  const nativeScroll = usesNativeScrollEffects() && 'ViewTimeline' in window;
  if (!nativeScroll && (!gsap || !ScrollTrigger)) return;

  const isBeside = window.matchMedia('(min-width: 900px)'); // same as in portfolio.css
  const rows = Math.ceil(projects.length / 2); // the card for all follows them
  let delay = 0;
  let steps = STEPS;
  const state = { progress: 0 };
  let finished = false;
  let animations = [];

  stage.classList.add('portfolio-stage--driven');

  const getDistance = () => stage.offsetHeight - view.offsetHeight;

  const animateProjects = (options) => {
    const height = projects[0].offsetHeight;
    const lastTop = allProjects.offsetTop;
    const centre = (frame.clientHeight - height) / 2;
    const start = isBeside.matches ? centre : Math.min(20, Math.max(0, centre));

    // At the end the last card stands in the middle beside the motto, on phones
    // in the middle of the space above it.
    const end = isBeside.matches
      ? centre - lastTop
      : Math.max(8, (motto.offsetTop - height) / 2) - lastTop;
    const at = (y) => `translate3d(0, ${y.toFixed(1)}px, 0)`;

    return [
      list.animate([
        { offset: 0, transform: at(start) },
        { offset: ROWS[0] / steps, transform: at(start) },
        { offset: ROWS[1] / steps, transform: at(end) },
        { offset: 1, transform: at(end) }
      ], options),
      // What is left of the rows above would disturb the motto.
      ...projects.map((project) => project.animate([
        { offset: 0, opacity: 1, visibility: 'visible' },
        { offset: (ROWS[1] - 0.3) / steps, opacity: 1, visibility: 'visible' },
        { offset: ROWS[1] / steps, opacity: 0, visibility: 'hidden' },
        { offset: 1, opacity: 0, visibility: 'hidden' }
      ], options))
    ];
  };

  const buildMottoFrames = () => [
    { offset: 0, opacity: 0, transform: 'translateY(28px)' },
    { offset: (MOTTO[0] + delay) / steps, opacity: 0, transform: 'translateY(28px)', easing: 'ease-out' },
    { offset: (MOTTO[1] + delay) / steps, opacity: 1, transform: 'translateY(0)' },
    { offset: 1, opacity: 1, transform: 'translateY(0)' }
  ];

  // Every old letter turns away to its edge and the new one continues from
  // there, one letter after another.
  const turnLetters = (oldPart, newPart, [start, end], options) => {
    const count = Math.max(oldPart.children.length, newPart.children.length);
    const lag = (end - start - LETTER_TURN) / Math.max(1, count - 1);
    const angle = (degrees) => `perspective(500px) rotateX(${degrees}deg)`;
    const half = LETTER_TURN / 2;

    return [oldPart, newPart].flatMap((part) => Array.from(part.children, (letter, index) => {
      const isNew = part === newPart;
      const [from, to] = isNew ? [90, 0] : [0, -90];
      const begin = delay + start + index * lag + (isNew ? half : 0);
      const before = { transform: angle(from), opacity: isNew ? 0 : 1 };
      const after = { transform: angle(to), opacity: isNew ? 1 : 0 };
      return letter.animate([
        { ...before, offset: 0 },
        { ...before, offset: begin / steps },
        { ...before, offset: begin / steps, opacity: 1, easing: isNew ? 'ease-out' : 'ease-in' },
        { ...after, offset: (begin + half) / steps, opacity: 1 },
        { ...after, offset: (begin + half) / steps },
        { ...after, offset: 1 }
      ], options);
    }));
  };

  // Moves an element sideways in steps: [[start, end], distance].
  const slide = (element, moves, options) => {
    const frame = (step, x) => ({
      offset: step / steps, transform: `translateX(${x.toFixed(1)}px)`, easing: 'ease-in-out'
    });
    const frames = [frame(0, 0)];
    let position = 0;
    moves.forEach(([[start, end], distance]) => {
      frames.push(frame(delay + start, position), frame(delay + end, distance));
      position = distance;
    });
    return element.animate([...frames, frame(steps, position)], options);
  };

  const animateMotto = (options) => {
    const part = (name) => motto.querySelector(`[data-motto-${name}]`);
    const width = (name) => part(name).offsetWidth;
    const fontSize = parseFloat(getComputedStyle(motto).fontSize);
    const gap = fontSize * 0.28; // like a space
    const closer = fontSize * 0.08; // the paper clip needs less room around it
    // The end differs from the text before it in the width of both new parts.
    const longerWord = width('end') - width('lead') - closer;
    const longerSign = width('sign') - width('shared') - closer;

    // Under the projects the text is centred, so the line moves back to the
    // middle whenever its length changes.
    const shorter = isBeside.matches ? 0 : width('from') - width('to') - gap;
    const shorterEnd = isBeside.matches ? 0 : shorter - longerWord - longerSign;

    return [
      motto.animate(buildMottoFrames(), options),
      ...turnLetters(part('from'), part('to'), MOTTO_TURN, options),
      ...turnLetters(part('lead'), part('end'), MOTTO_END, options),
      ...turnLetters(part('shared'), part('sign'), MOTTO_END, options),
      slide(part('to'), [[MOTTO_SPLIT, gap], [MOTTO_END_MOVE, gap + longerSign]], options),
      slide(part('word'), [[MOTTO_END_MOVE, longerWord]], options),
      slide(part('line'), [[MOTTO_SPLIT, shorter / 2], [MOTTO_END_MOVE, shorterEnd / 2]], options)
    ];
  };

  const showProgress = () => {
    animations.forEach((animation) => { animation.currentTime = state.progress * 1000; });
  };

  const build = () => {
    animations.forEach((animation) => animation.cancel());
    delay = isBeside.matches ? 0 : PHONE_DELAY;
    steps = STEPS + delay;

    const followsScroll = nativeScroll && !finished;
    const options = followsScroll
      ? {
        fill: 'both',
        timeline: new window.ViewTimeline({ subject: stage, axis: 'block' }),
        rangeStart: 'exit-crossing 0px',
        rangeEnd: `exit-crossing ${getDistance()}px`
      }
      : { duration: 1000, fill: 'both' };

    animations = [...animateProjects(options), ...animateMotto(options)];
    if (followsScroll) return;
    animations.forEach((animation) => animation.pause());
    showProgress();
  };

  let stopWatching = () => {};

  const finish = (isReturn = false) => {
    finished = true;
    stopWatching();
    state.progress = 1;
    build();

    const shorten = () => stage.classList.add('portfolio-stage--final');
    if (isReturn) {
      shorten();
      return;
    }
    rememberFinished('portfolio');
    shortenPage(view, shorten);
  };

  build();
  onLayoutResize(build);

  if (wasFinished('portfolio')) {
    finish(true);
  } else if (nativeScroll) {
    // Finished when the end of the section is reached from above.
    let wasBefore = false;
    const watch = () => {
      const isBefore = -stage.getBoundingClientRect().top < getDistance();
      if (wasBefore && !isBefore && isMovedByVisitor()) finish();
      wasBefore = isBefore;
    };
    window.addEventListener('scroll', watch, { passive: true });
    stopWatching = () => window.removeEventListener('scroll', watch);
  } else {
    gsap.registerPlugin(ScrollTrigger);
    const tween = gsap.to(state, {
      progress: 1,
      ease: 'none',
      onUpdate: () => {
        showProgress();
        if (state.progress === 1 && !finished && isMovedByVisitor()) finish();
      },
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: 'bottom bottom',
        // Wheel scrolling is already smooth, a finger moves in uneven steps.
        scrub: isTouchDevice() ? 0.3 : true
      }
    });
    stopWatching = () => tween.scrollTrigger?.kill();
  }

  // Load the photos shortly before the section, not when they come into view.
  if ('IntersectionObserver' in window) {
    const imageLoader = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      stage.querySelectorAll('img[loading="lazy"]').forEach((image) => {
        image.loading = 'eager';
        image.decode?.().catch(() => {});
      });
      imageLoader.disconnect();
    }, { rootMargin: '1200px 0px' });
    imageLoader.observe(stage);
  }

  // Keyboard: the page scrolls to the row of the focused project.
  [...projects, allProjects].forEach((project, index) => {
    project.addEventListener('focus', () => {
      if (!project.matches(':focus-visible')) return;
      const row = project === allProjects ? rows : Math.floor(index / 2);
      const step = ROWS[0] + (ROWS[1] - ROWS[0]) * row / rows;
      window.scrollTo({
        top: stage.getBoundingClientRect().top + window.scrollY + getDistance() * step / steps,
        behavior: 'smooth'
      });
    });
  });
});
