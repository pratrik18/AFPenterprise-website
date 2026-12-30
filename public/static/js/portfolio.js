// ============================================================
// PORTFOLIO VIDEO INTERACTIONS
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

  const portfolioVideos = Array.from(document.querySelectorAll('.portfolio-video'));
  const videoVisibilityObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.intersectionRatio >= 0.1) return;
          const video = entry.target;
          if (!video.paused) video.pause();
        });
      }, { threshold: [0, 0.1] })
    : null;

  const pauseVideosOutsideViewport = () => {
    portfolioVideos.forEach((card) => {
      const video = card.querySelector('video');
      if (!video || video.paused) return;

      const rect = video.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) video.pause();
    });
  };

  portfolioVideos.forEach((card) => {
    const video = card.querySelector('video');
    const playButton = card.querySelector('.portfolio-video__play');

    if (!video || !playButton) return;
    videoVisibilityObserver?.observe(video);

    playButton.addEventListener('click', async () => {
      playButton.disabled = true;

      try {
        await video.play();
      } catch {
        playButton.disabled = false;
      }
    });

    video.addEventListener('play', () => {
      video.controls = true;
      card.classList.add('is-color', 'has-started');

      if (document.activeElement === playButton) {
        video.focus({ preventScroll: true });
      }

      document.querySelectorAll('.portfolio-video video').forEach((otherVideo) => {
        if (otherVideo !== video && !otherVideo.paused) {
          otherVideo.pause();
        }
      });
    });
  });

  if (!videoVisibilityObserver) {
    window.addEventListener('scroll', pauseVideosOutsideViewport, { passive: true });
    window.addEventListener('resize', pauseVideosOutsideViewport, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      portfolioVideos.forEach((card) => {
        const video = card.querySelector('video');
        if (video && !video.paused) video.pause();
      });
    }
  });

});
