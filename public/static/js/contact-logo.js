// Contact section: the signature logo writes itself once it is in view. Then
// comes the note "sign here too" with an arrow to the name field.
const LOGO_MS = 2300;
const NOTE_MS = 1700;
const ARROW_MS = 750;

const SVG = 'http://www.w3.org/2000/svg';

const getLength = (stroke) => {
  if (stroke instanceof SVGPathElement) return stroke.getTotalLength();
  let sum = 0;
  for (let i = 1; i < stroke.points.length; i += 1) {
    const from = stroke.points[i - 1];
    const to = stroke.points[i];
    sum += Math.hypot(to.x - from.x, to.y - from.y);
  }
  return sum;
};

// Draws the strokes one after another. Every stroke has pathLength 1.
const write = async (strokes, time, penLift) => {
  // A hand writes long strokes faster, so the time grows slower than the length.
  const weights = strokes.map((stroke) => getLength(stroke) ** 0.75);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let delay = penLift;
  const animations = strokes.map((stroke, index) => {
    const duration = time * weights[index] / total;
    const animation = stroke.animate(
      [
        { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 },
        { strokeDasharray: '1 1', strokeDashoffset: 0.98, opacity: 1, offset: 0.02 },
        { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 }
      ],
      { delay, duration, easing: 'cubic-bezier(0.45, 0.1, 0.45, 0.95)', fill: 'forwards' }
    );
    delay += duration + penLift;
    return animation;
  });
  await Promise.allSettled(animations.map((animation) => animation.finished));
  return () => animations.forEach((animation) => animation.cancel());
};

// A hand-drawn curve with a loop, from the note to the name field.
const drawArrow = (arrow, note, field) => {
  const origin = arrow.getBoundingClientRect();
  const from = note.getBoundingClientRect();
  const to = field.getBoundingClientRect();
  const below = to.top > from.bottom;

  const start = {
    x: from.right - origin.left + 12,
    y: from.top - origin.top + from.height * 0.42
  };
  // Beside the form it points at the side of the field, above it at the top.
  const end = below
    ? { x: Math.min(to.right - 40, Math.max(start.x + 6, to.left + to.width * 0.72)) - origin.left, y: to.top - origin.top - 7 }
    : { x: to.left - origin.left - 9, y: to.top - origin.top + to.height * 0.55 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  let line;
  let approach; // the point the arrow comes to its end from
  if (below) {
    approach = { x: end.x + 8, y: end.y - Math.max(34, dy * 0.45) };
    line = `M${start.x} ${start.y} C${start.x + Math.max(26, dx * 0.6)} ${start.y - 8} ` +
      `${approach.x + 10} ${approach.y - 20} ${end.x} ${end.y}`;
    approach = { x: approach.x + 10, y: approach.y - 20 };
  } else {
    const loop = { x: start.x + dx * 0.56, y: start.y + dy * 0.24 };
    const size = Math.min(34, Math.max(16, dx * 0.14));
    approach = { x: end.x - Math.max(36, dx * 0.24), y: end.y + 26 };
    line = `M${start.x} ${start.y} ` +
      `C${start.x + dx * 0.24} ${start.y + 14} ${loop.x + size * 1.1} ${start.y + 6} ${loop.x + size * 0.7} ${loop.y} ` +
      `C${loop.x + size * 0.4} ${loop.y - size * 1.5} ${loop.x - size * 1.3} ${loop.y - size * 1.1} ${loop.x - size * 0.8} ${loop.y + size * 0.1} ` +
      `C${loop.x - size * 0.2} ${loop.y + size * 1.3} ${loop.x + size * 1.2} ${loop.y - size * 0.4} ${loop.x + size * 1.1} ${loop.y - size * 2} ` +
      `C${loop.x + size} ${loop.y + (end.y - loop.y) * 0.75} ${approach.x} ${approach.y} ${end.x} ${end.y}`;
  }

  const angle = Math.atan2(end.y - approach.y, end.x - approach.x);
  const side = (turn, length) =>
    `${end.x - Math.cos(angle + turn) * length} ${end.y - Math.sin(angle + turn) * length}`;
  const head = `M${side(0.62, 15)} L${end.x} ${end.y} L${side(-0.5, 17)}`;

  [line, head].forEach((data, index) => {
    let path = arrow.children[index];
    if (!path) {
      path = document.createElementNS(SVG, 'path');
      path.setAttribute('pathLength', '1');
      arrow.append(path);
    }
    path.setAttribute('d', data);
  });
};

document.addEventListener('DOMContentLoaded', () => {
  const logo = document.querySelector('[data-contact-logo]');
  const picture = logo?.querySelector('image');
  const note = document.querySelector('[data-contact-note]');
  const arrow = document.querySelector('[data-contact-arrow]');
  const field = document.querySelector('#contactForm [name="name"]');
  if (!picture || !note || !arrow || !field) return;

  const updateArrow = () => drawArrow(arrow, note, field);
  updateArrow();
  if ('ResizeObserver' in window) new ResizeObserver(updateArrow).observe(arrow.parentElement);
  document.fonts?.ready.then(updateArrow);

  if (
    !('IntersectionObserver' in window) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) return;

  // Only what the pen has already passed is visible.
  logo.classList.add('contact-logo--waiting');
  picture.setAttribute('mask', 'url(#contactLogoInk)');
  [note, arrow].forEach((drawing) => drawing.classList.add('is-unwritten'));

  const writeDrawing = async (drawing, time, penLift) => {
    const clean = await write(Array.from(drawing.querySelectorAll('path')), time, penLift);
    drawing.classList.remove('is-unwritten');
    clean();
  };

  const observer = new IntersectionObserver(async (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    await write(Array.from(logo.querySelectorAll('polyline')), LOGO_MS, 90);
    picture.removeAttribute('mask');
    await writeDrawing(note, NOTE_MS, 35);
    updateArrow();
    await writeDrawing(arrow, ARROW_MS, 70);
  }, { threshold: 0.7 });
  observer.observe(logo);
});
