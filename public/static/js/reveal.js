// Phones: content of sections without their own scroll animation fades in as
// it comes into view. Each element is animated once, only with opacity and
// translate, which the browser handles without recalculating the layout.
import { isTouchDevice } from './viewport.js';

const REVEALED = [
  '#ponuka .section__head',
  '#ponuka .service-card',
  '.portfolio-videos__head',
  '.portfolio-video',
  '#recenzie .section__head',
  '.reviews-carousel',
  '#tim .section__head',
  '.team-card',
  '#kontakt .kontakt__grid > div',
  '.contact-form > .magic-bento-form-card',
  '.site-footer__inner'
].join(',');

const STAGGER_MS = 90;

const setupReveal = () => {
  if (
    !isTouchDevice() ||
    !('IntersectionObserver' in window) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) return;

  const show = (element, delay) => {
    element.style.animationDelay = `${delay}ms`;
    element.classList.add('reveal--shown');
    element.addEventListener('animationend', (event) => {
      if (event.target !== element) return;
      element.classList.remove('reveal', 'reveal--shown');
      element.style.animationDelay = '';
    });
  };

  const observer = new IntersectionObserver((entries) => {
    let position = 0;
    entries.forEach(({ isIntersecting, boundingClientRect, target }) => {
      const passed = boundingClientRect.bottom <= 0;
      if (!isIntersecting && !passed) return;

      observer.unobserve(target);
      if (passed) {
        target.classList.remove('reveal');
        return;
      }
      show(target, position * STAGGER_MS);
      position += 1;
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  document.querySelectorAll(REVEALED).forEach((element) => {
    // Never hide what the visitor already sees, e.g. after a page reload.
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    element.classList.add('reveal');
    observer.observe(element);
  });
};

document.addEventListener('DOMContentLoaded', setupReveal);
