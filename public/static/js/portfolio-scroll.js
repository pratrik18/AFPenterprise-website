// Portfolio: printed photos held together by a paper clip.
//
// While the page scrolls, the clip slides off, the photos come loose and leave
// the pile one by one. Each turns over, shows its back and uncovers the next.
// Without scripts or with reduced motion the photos are a simple swipeable row.
import { isTouchDevice, onLayoutResize, usesNativeScrollEffects } from './viewport.js';

// The scroll distance is divided into steps. One photo takes one step.
const CLIP_OFF = [0.15, 1.45];
const LOOSEN = [0.7, 1.3];
const FIRST_LIFT = 1.5;
const LIFT_LENGTH = 0.8; // the rest of the step belongs to the uncovered photo
const LAST_PHOTO = 4.3; // time for the last photo and the motto
const MOVE_ASIDE = [0.85, 1.35]; // the last photo makes room, counted from the last lift
// The motto by it, counted from the last lift: it appears, "atmosféru"
// turns into "adetail", the "a" separates from "detail" and in the end
// "Spájame a" turns into "atmosféra" and a bent paper clip instead of "and".
const MOTTO = [1.3, 1.65];
const MOTTO_TURN = [2, 2.95];
const MOTTO_SPLIT = [3.15, 3.55];
const MOTTO_END = [3.95, 4.8];
const MOTTO_END_MOVE = [3.95, 4.4]; // makes room for the longer word
const LETTER_TURN = 0.4; // how long one letter turns

const CLIP_SEAT = 0.76; // part of the clip that lies over the photos
const CLIP_TILT = -5; // degrees

// How every photo lies in the loose pile: rotation in degrees, shift in
// percent of its size. The first one is on the top.
const LOOSE = [
  [-2, 0, 0], [7, 4, -2], [-9, -5, 1], [12, 6, 3], [-5, -4, -4],
  [9, 3, 4], [-13, -6, 2], [5, 5, -3], [-8, -3, 4], [3, 0, 0]
];

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (amount) => amount * amount * (3 - 2 * amount);
const mix = (from, to, amount) => from + (to - from) * amount;

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.querySelector('[data-photo-stage]');
  const view = stage?.querySelector('[data-photo-view]');
  const pile = stage?.querySelector('[data-photo-pile]');
  const photos = Array.from(pile?.querySelectorAll('[data-photo]') || []);
  const clips = Array.from(stage?.querySelectorAll('[data-photo-clip]') || []);
  const heading = stage?.querySelector('[data-gallery-title-reveal]');
  if (!stage || !view || !pile || !photos.length) return;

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

  const steps = FIRST_LIFT + photos.length - 1 + LAST_PHOTO;
  const lastLift = FIRST_LIFT + photos.length - 2;
  const besideMessage = window.matchMedia('(min-width: 900px)'); // same as in portfolio.css
  const message = stage.querySelector('[data-photo-message]');
  const state = { progress: 0 };
  let animations = [];

  stage.classList.add('photo-stage--driven');
  photos.forEach((photo, index) => {
    photo.style.zIndex = String(photos.length - index);
  });

  const getDistance = () => stage.offsetHeight - view.offsetHeight;

  // The same functions in the same order, so the browser can blend them.
  const transform = ({ x = 0, y = 0, z = 0, turn = 0, tilt = 0, perspective }) =>
    `perspective(${perspective}px) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) ` +
    `rotateX(${turn.toFixed(2)}deg) rotateZ(${tilt.toFixed(2)}deg)`;

  const buildPhotoFrames = (index, size, exitHeight) => {
    const [tilt, shiftX, shiftY] = LOOSE[index % LOOSE.length];
    const perspective = size * 2.6;
    const lying = (amount) => transform({
      perspective,
      x: size * shiftX / 100 * amount,
      y: size * shiftY / 100 * amount,
      tilt: tilt * amount
    });
    const frames = [];
    const add = (step, value, easing = 'linear') => {
      frames.push({ offset: clamp01(step / steps), transform: value, easing });
    };

    add(0, lying(0.2));
    const lift = FIRST_LIFT + index;
    if (index > 0) {
      add(LOOSEN[0], lying(0.2), 'ease-out');
      add(LOOSEN[1], lying(1));
      // It straightens while the photo above it is leaving.
      add(lift - 0.8, lying(1), 'ease-in-out');
      add(lift - 0.35, lying(0.12));
    }

    if (index === photos.length - 1) {
      // The motto is beside the photo, on phones below it.
      let aside = transform({ perspective, x: -size * 0.56, tilt: -2 });
      if (!besideMessage.matches) {
        const space = message.offsetTop - 24;
        const scale = Math.max(0.4, Math.min(0.9, (space - 26) / size));
        const middle = pile.offsetTop + size / 2;
        // Smaller means farther away here, which also shortens the shift.
        aside = transform({
          perspective,
          y: (space / 2 - middle) / scale,
          z: perspective * (1 - 1 / scale),
          tilt: -1.5
        });
      }
      add(lastLift + MOVE_ASIDE[0], lying(0.12), 'ease-in-out');
      add(lastLift + MOVE_ASIDE[1], aside);
      add(steps, aside);
      return frames;
    }

    const direction = index % 2 ? 1 : -1;
    const resting = index > 0 ? 0.12 : 0.2;
    const samples = 14;
    for (let i = 0; i <= samples; i += 1) {
      const time = i / samples;
      const leaving = clamp01((time - 0.45) / 0.55);
      add(lift + time * LIFT_LENGTH, transform({
        perspective,
        x: size * (shiftX / 100 * resting + direction * 0.3 * time * time),
        y: size * (shiftY / 100 * resting - 0.42 * smooth(clamp01(time / 0.6))) -
          exitHeight * leaving ** 1.7,
        z: size * 0.32 * Math.sin(Math.PI * clamp01(time / 0.9)),
        turn: 180 * smooth(clamp01(time / 0.68)),
        tilt: mix(tilt * resting, direction * -9, smooth(time))
      }));
    }
    frames.push({ ...frames.at(-1), offset: 1 });
    return frames;
  };

  const buildClipFrames = (height, exitHeight) => {
    const at = (up, tilt, x = 0) =>
      `translate3d(${x.toFixed(1)}px, ${(-up).toFixed(1)}px, 0) rotate(${tilt}deg)`;
    const [start, end] = CLIP_OFF;
    const free = mix(start, end, 0.5);
    return [
      { offset: 0, transform: at(0, CLIP_TILT) },
      { offset: start / steps, transform: at(0, CLIP_TILT), easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { offset: free / steps, transform: at(height * CLIP_SEAT, CLIP_TILT), easing: 'ease-out' },
      { offset: end / steps, transform: at(exitHeight + height, 34, height * 0.5) },
      { offset: 1, transform: at(exitHeight + height, 34, height * 0.5) }
    ];
  };

  const buildMottoFrames = () => {
    const start = (lastLift + MOTTO[0]) / steps;
    const end = (lastLift + MOTTO[1]) / steps;
    return [
      { offset: 0, opacity: 0, transform: 'translateY(28px)' },
      { offset: start, opacity: 0, transform: 'translateY(28px)', easing: 'ease-out' },
      { offset: end, opacity: 1, transform: 'translateY(0)' },
      { offset: 1, opacity: 1, transform: 'translateY(0)' }
    ];
  };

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
      const begin = lastLift + start + index * lag + (isNew ? half : 0);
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
      frames.push(frame(lastLift + start, position), frame(lastLift + end, distance));
      position = distance;
    });
    return element.animate([...frames, frame(steps, position)], options);
  };

  const animateMotto = (options) => {
    const part = (name) => message.querySelector(`[data-motto-${name}]`);
    const width = (name) => part(name).offsetWidth;
    const fontSize = parseFloat(getComputedStyle(message).fontSize);
    const gap = fontSize * 0.28; // like a space
    const closer = fontSize * 0.08; // the paper clip needs less room around it
    // The end differs from the text before it in the width of both new parts.
    const longerWord = width('end') - width('lead') - closer;
    const longerSign = width('sign') - width('shared') - closer;

    // Under the photo the text is centred, so the line moves back to the
    // middle whenever its length changes.
    const shorter = besideMessage.matches ? 0 : width('from') - width('to') - gap;
    const shorterEnd = besideMessage.matches ? 0 : shorter - longerWord - longerSign;

    return [
      message.animate(buildMottoFrames(), options),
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

    const size = pile.offsetWidth;
    const exitHeight = view.offsetHeight;
    const clipHeight = clips[0]?.offsetHeight || 0;
    const options = nativeScroll
      ? {
        fill: 'both',
        timeline: new window.ViewTimeline({ subject: stage, axis: 'block' }),
        rangeStart: 'exit-crossing 0px',
        rangeEnd: `exit-crossing ${getDistance()}px`
      }
      : { duration: 1000, fill: 'both' };

    animations = [
      ...photos.map((photo, index) =>
        photo.animate(buildPhotoFrames(index, size, exitHeight), options)),
      ...clips.map((clip) => clip.animate(buildClipFrames(clipHeight, exitHeight), options)),
      ...animateMotto(options)
    ];
    if (nativeScroll) return;
    animations.forEach((animation) => animation.pause());
    showProgress();
  };

  build();
  onLayoutResize(build);

  if (!nativeScroll) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.to(state, {
      progress: 1,
      ease: 'none',
      onUpdate: showProgress,
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: 'bottom bottom',
        // Wheel scrolling is already smooth, a finger moves in uneven steps.
        scrub: isTouchDevice() ? 0.3 : true
      }
    });
  }

  // Load all photos shortly before the section, not when they are uncovered.
  if ('IntersectionObserver' in window) {
    const imageLoader = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      pile.querySelectorAll('img[loading="lazy"]').forEach((image) => {
        image.loading = 'eager';
        // Decoded ahead, so that no print is blank when it is uncovered.
        image.decode?.().catch(() => {});
      });
      imageLoader.disconnect();
    }, { rootMargin: '1200px 0px' });
    imageLoader.observe(stage);
  }

  // Keyboard: a focused photo comes to the top of the pile.
  const buttons = photos.map((photo) => photo.querySelector('button'));
  buttons.forEach((button, index) => {
    button.addEventListener('focus', () => {
      if (!button.matches(':focus-visible')) return;
      const step = index === 0 ? 0 : FIRST_LIFT + index - 0.05;
      window.scrollTo({
        top: stage.getBoundingClientRect().top + window.scrollY + getDistance() * step / steps,
        behavior: 'smooth'
      });
    });
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const next = index + (event.key === 'ArrowRight' ? 1 : -1);
      buttons[Math.max(0, Math.min(buttons.length - 1, next))].focus({ preventScroll: true });
    });
  });
});
