document.addEventListener('DOMContentLoaded', () => {
  const cards = Array.from(document.querySelectorAll('.work-project-media--video'));
  if (!cards.length) return;

  const videos = cards.map((card) => card.querySelector('video')).filter(Boolean);

  const setFrameAspectRatio = (video) => {
    if (!video.videoWidth || !video.videoHeight) return;

    const frame = video.closest('.work-project-media__frame');
    if (frame) frame.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  };

  const pauseOtherVideos = (activeVideo) => {
    videos.forEach((video) => {
      if (video !== activeVideo && !video.paused) video.pause();
    });
  };

  const visibilityObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.intersectionRatio >= 0.1) return;
          const video = entry.target;
          if (!video.paused) video.pause();
        });
      }, { threshold: [0, 0.1] })
    : null;

  cards.forEach((card) => {
    const video = card.querySelector('video');
    const playButton = card.querySelector('.work-project-media__play');
    if (!video || !playButton) return;

    video.addEventListener('loadedmetadata', () => setFrameAspectRatio(video), { once: true });
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) setFrameAspectRatio(video);
    visibilityObserver?.observe(video);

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
      pauseOtherVideos(video);
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) videos.forEach((video) => video.pause());
  });
});
