import { isTouchDevice, onLayoutResize, usesNativeScrollEffects } from './viewport.js';

document.addEventListener('DOMContentLoaded', () => {
  const stage = document.querySelector('#portfolioScrollStage');
  const viewport = stage?.querySelector('[data-gallery-viewport]');
  const track = stage?.querySelector('[data-scroll-gallery]');
  const panels = Array.from(track?.querySelectorAll('.accordion-gallery__panel') || []);
  const titleReveal = stage?.querySelector('[data-gallery-title-reveal]');

  if (!stage || !viewport || !track || !panels.length) return;

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const isMobileGallery = window.matchMedia('(max-width: 760px)');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isDesktop = window.matchMedia('(min-width: 761px)').matches;
  const animateTitleOnScroll = isDesktop &&
    Boolean(gsap && ScrollTrigger && !prefersReducedMotion.matches);
  const nativeScroll = usesNativeScrollEffects();
  const animateTitleWithPageScroll = !isDesktop && !prefersReducedMotion.matches;
  let activeIndex = -1;
  let scrollTriggerInstance = null;
  let galleryDistance = 0;
  let panelCenters = [];

  const getStickyOffset = () => {
    if (window.innerWidth <= 420) return 56;
    if (window.innerWidth <= 760) return 72;
    if (window.innerWidth <= 960) return 116;
    return 84;
  };

  const measureGallery = () => {
    panelCenters = panels.map((panel) => panel.offsetLeft + panel.offsetWidth / 2);
    galleryDistance = Math.max(0, track.scrollWidth - viewport.clientWidth);
    return galleryDistance;
  };

  const syncGalleryDistance = () => {
    measureGallery();
    if (stage.classList.contains('portfolio-scroll-stage--driven')) {
      stage.style.setProperty(
        '--portfolio-gallery-scroll-distance',
        `${galleryDistance + getStickyOffset()}px`
      );
      stage.style.setProperty('--portfolio-gallery-distance', `${galleryDistance}px`);
    }
    return galleryDistance;
  };

  const updateGalleryArc = (progress) => {
    const viewportCenter = viewport.clientWidth / 2;
    const maxDistance = Math.max(viewportCenter, 1);
    const horizontalOffset = galleryDistance * Math.max(0, Math.min(1, progress));

    panels.forEach((panel, index) => {
      const panelCenter = panelCenters[index] - horizontalOffset;
      const signedDistance = Math.max(-1, Math.min(1, (panelCenter - viewportCenter) / maxDistance));
      const distanceFromCenter = Math.abs(signedDistance);
      const easedDistance = distanceFromCenter * distanceFromCenter * (3 - 2 * distanceFromCenter);
      const mobile = isMobileGallery.matches;
      const scale = (mobile ? 0.97 : 0.92) + easedDistance * (mobile ? 0.025 : 0.06);
      const verticalOffset = (1 - easedDistance) * (mobile ? 5 : 12);

      panel.style.transform =
        `translate3d(0, ${verticalOffset.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    });
  };

  const updateGalleryState = (progress) => {
    const clampedProgress = Math.max(0, Math.min(1, progress));
    const nextIndex = Math.min(
      panels.length - 1,
      Math.round(clampedProgress * (panels.length - 1))
    );

    if (titleReveal && animateTitleOnScroll) {
      const revealProgress = Math.min(1, clampedProgress / 0.18);
      const easedReveal = revealProgress * revealProgress * (3 - 2 * revealProgress);
      titleReveal.style.setProperty('--gallery-title-reveal', `${(easedReveal * 100).toFixed(2)}%`);
    }

    updateGalleryArc(clampedProgress);

    if (nextIndex === activeIndex) return;
    activeIndex = nextIndex;

    panels.forEach((panel, index) => {
      if (index === activeIndex) {
        panel.setAttribute('aria-current', 'true');
      } else {
        panel.removeAttribute('aria-current');
      }
    });
  };

  const updatePageScrollTitle = () => {
    if (!titleReveal || !animateTitleWithPageScroll) return;

    const revealStart = window.innerHeight * 0.88;
    const revealEnd = window.innerHeight * 0.54;
    const revealProgress = Math.max(0, Math.min(1,
      (revealStart - stage.getBoundingClientRect().top) / (revealStart - revealEnd)
    ));
    const easedReveal = revealProgress * revealProgress * (3 - 2 * revealProgress);
    titleReveal.style.setProperty('--gallery-title-reveal', `${(easedReveal * 100).toFixed(2)}%`);
  };

  // Photos beyond the edge of the horizontal gallery would otherwise load only
  // once they slide into view. Start them all shortly before the section.
  if ('IntersectionObserver' in window) {
    const imageLoader = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      track.querySelectorAll('img[loading="lazy"]').forEach((image) => {
        image.loading = 'eager';
      });
      imageLoader.disconnect();
    }, { rootMargin: '1200px 0px' });
    imageLoader.observe(stage);
  }

  measureGallery();

  viewport.addEventListener('scroll', () => {
    if (stage.classList.contains('portfolio-scroll-stage--driven')) return;

    updateGalleryState(galleryDistance > 0 ? viewport.scrollLeft / galleryDistance : 0);
  }, { passive: true });

  onLayoutResize(() => {
    syncGalleryDistance();
    if (nativeScroll) return;
    if (!scrollTriggerInstance) {
      updateGalleryState(galleryDistance > 0 ? viewport.scrollLeft / galleryDistance : 0);
    }
  }, { passive: true });

  panels.forEach((panel, index) => {
    panel.addEventListener('focus', () => {
      if (!scrollTriggerInstance || !panel.matches(':focus-visible')) return;

      const progress = panels.length > 1 ? index / (panels.length - 1) : 0;
      const targetScroll = scrollTriggerInstance.start +
        (scrollTriggerInstance.end - scrollTriggerInstance.start) * progress;

      window.scrollTo({
        top: targetScroll,
        behavior: prefersReducedMotion.matches ? 'auto' : 'smooth'
      });
    });

    panel.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;

      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = Math.max(0, Math.min(panels.length - 1, index + direction));
      panels[nextIndex].focus();
    });
  });

  if (titleReveal && (animateTitleOnScroll || animateTitleWithPageScroll)) {
    titleReveal.style.setProperty('--gallery-title-reveal', '0%');
  }

  if (animateTitleWithPageScroll && isTouchDevice() && 'IntersectionObserver' in window) {
    // One transition instead of a recalculation on every scroll of the page.
    const titleObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      titleReveal?.classList.add('portfolio-gallery-heading--revealed');
      titleReveal?.style.setProperty('--gallery-title-reveal', '100%');
      titleObserver.disconnect();
    }, { rootMargin: '0px 0px -25% 0px' });
    titleObserver.observe(stage);
  } else if (animateTitleWithPageScroll) {
    window.addEventListener('scroll', updatePageScrollTitle, { passive: true });
    window.addEventListener('resize', updatePageScrollTitle, { passive: true });
    updatePageScrollTitle();
  }

  if (nativeScroll) {
    // The browser moves the photos itself, see portfolio.css.
    stage.classList.add('portfolio-scroll-stage--driven', 'portfolio-scroll-stage--native');
    syncGalleryDistance();
    scrollTriggerInstance = {
      get start() { return stage.getBoundingClientRect().top + window.scrollY; },
      get end() { return this.start + galleryDistance; }
    };
    return;
  }

  updateGalleryState(0);

  if (!gsap || !ScrollTrigger || prefersReducedMotion.matches) return;

  gsap.registerPlugin(ScrollTrigger);

  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    measureGallery();
    stage.classList.add('portfolio-scroll-stage--driven');
    syncGalleryDistance();

    let galleryTween;
    galleryTween = gsap.to(track, {
      x: () => -syncGalleryDistance(),
      ease: 'none',
      onUpdate: () => {
        if (galleryTween) updateGalleryState(galleryTween.progress());
      },
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: () => `+=${Math.max(syncGalleryDistance(), 1)}`,
        scrub: true,
        invalidateOnRefresh: true,
        onRefreshInit: syncGalleryDistance,
        onRefresh: () => {
          if (galleryTween) updateGalleryState(galleryTween.progress());
        }
      }
    });

    scrollTriggerInstance = galleryTween.scrollTrigger;

    return () => {
      scrollTriggerInstance = null;
      stage.classList.remove('portfolio-scroll-stage--driven');
      stage.style.removeProperty('--portfolio-gallery-scroll-distance');
      updateGalleryState(0);
    };
  });

});
