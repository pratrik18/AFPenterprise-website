document.addEventListener('DOMContentLoaded', () => {
  const section = document.querySelector('[data-camera-section]');
  const viewport = section?.querySelector('[data-camera-viewport]');
  const canvas = section?.querySelector('[data-camera-canvas]');
  const loadingMessage = section?.querySelector('[data-camera-loading]');
  const loadingLabel = loadingMessage?.querySelector('[data-camera-loading-label]');
  const progressBar = loadingMessage?.querySelector('[data-camera-progress]');
  const progressFill = loadingMessage?.querySelector('[data-camera-progress-fill]');
  const initialLoadingText = loadingLabel?.textContent.trim() || '';
  const messageSection = document.querySelector('[data-camera-message]');
  const messageText = messageSection?.querySelector('[data-scroll-float-text]');
  const messageAccessibleText = messageSection?.querySelector('.scroll-float-sr');

  if (!section || !viewport || !canvas || !loadingMessage) return;

  const modelUrl = canvas.dataset.modelSrc;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let renderer;
  let scene;
  let camera;
  let THREE;
  let rotatingGroup;
  let modelBoundsSize;
  let baseModelScale = 1;
  let galleryTrigger;
  let messageTrigger;
  let isLoading = false;
  let cameraVisible = !('IntersectionObserver' in window);
  const rotationState = { y: Math.PI };
  const scrollScrub = 1;
  const postRotationHold = 1;

  const getRotationDistance = () => prefersReducedMotion.matches
    ? 0
    : Math.round(window.innerHeight * 2.2);

  const getSectionDistance = () => prefersReducedMotion.matches
    ? 0
    : getRotationDistance() + Math.round(window.innerHeight * postRotationHold);

  const syncSectionHeight = () => {
    section.style.setProperty('--camera-scroll-distance', `${getSectionDistance()}px`);
  };

  const render = (prepareOffscreenFrame = false) => {
    if ((cameraVisible || prepareOffscreenFrame) && !document.hidden && renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  };

  const observeCameraVisibility = () => {
    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      cameraVisible = entries.some((entry) => entry.isIntersecting);
      if (cameraVisible) render();
    });

    observer.observe(viewport);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && cameraVisible) render();
    });
  };

  const resizeRenderer = () => {
    if (!renderer || !camera) return;

    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    const maxPixelRatio = window.matchMedia('(max-width: 760px)').matches ? 1.25 : 1.5;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    if (rotatingGroup && modelBoundsSize) {
      const verticalFov = THREE.MathUtils.degToRad(camera.fov);
      const visibleWidth = camera.position.z * 2 * Math.tan(verticalFov / 2) * camera.aspect;
      const modelWidth = Math.max(modelBoundsSize.x, modelBoundsSize.z, 0.001);
      const widthFitScale = visibleWidth * 0.84 / modelWidth;
      rotatingGroup.scale.setScalar(Math.min(baseModelScale, widthFitScale));
    }

    render();
  };

  const showLoadError = () => {
    loadingMessage.hidden = false;
    loadingMessage.classList.add('is-error');
    if (loadingLabel) loadingLabel.textContent = loadingMessage.dataset.errorText;
    if (progressBar) progressBar.dataset.state = 'error';
  };

  const updateLoadingProgress = (event) => {
    if (!progressBar || !progressFill || !loadingLabel) return;

    if (!event.total) {
      progressBar.dataset.state = 'indeterminate';
      progressBar.removeAttribute('aria-valuenow');
      loadingLabel.textContent = initialLoadingText;
      return;
    }

    const progress = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
    progressBar.dataset.state = 'determinate';
    progressBar.setAttribute('aria-valuenow', String(progress));
    progressFill.style.width = `${progress}%`;
    loadingLabel.textContent = loadingMessage.dataset.loadingProgress.replace('{progress}', `${progress}%`);
  };

  const applyRotation = () => {
    if (!rotatingGroup) return;
    rotatingGroup.rotation.y = rotationState.y;
    render();
  };

  const updateFromPageScroll = () => {
    const distance = getRotationDistance();
    const progress = distance > 0
      ? Math.max(0, Math.min(1, -section.getBoundingClientRect().top / distance))
      : 0;
    rotationState.y = Math.PI * (1 - progress);
    applyRotation();
  };

  const setupMessageAnimation = () => {
    if (!messageSection || !messageText || !messageAccessibleText || prefersReducedMotion.matches) return;
    if (!gsap || !ScrollTrigger) return;

    const phrase = messageAccessibleText.textContent.trim();
    const segments = phrase.match(/\s+|[^\s]+/gu) || [];
    const fragment = document.createDocumentFragment();

    segments.forEach((segment) => {
      if (/^\s+$/u.test(segment)) {
        fragment.append(document.createTextNode(segment));
        return;
      }

      const word = document.createElement('span');
      word.className = 'scroll-float-word';
      if (segment.toUpperCase() === 'DETAIL.') {
        word.classList.add('scroll-float-word--accent');
      }

      Array.from(segment).forEach((character) => {
        const char = document.createElement('span');
        char.className = 'scroll-float-char';
        char.textContent = character;
        word.append(char);
      });

      fragment.append(word);
    });

    messageText.replaceChildren(fragment);
    const characters = Array.from(messageText.querySelectorAll('.scroll-float-char'));
    if (!characters.length) return;

    gsap.registerPlugin(ScrollTrigger);
    const stretch = 2.3;
    const squeeze = stretch ** -0.43;

    gsap.set(characters, {
      willChange: 'opacity, transform',
      opacity: 0,
      yPercent: 120,
      scaleY: stretch,
      scaleX: squeeze,
      transformOrigin: '50% 0%'
    });

    const textTimeline = gsap.timeline({
      scrollTrigger: {
        trigger: messageSection,
        start: 'top top',
        end: () => `+=${Math.round(window.innerHeight * 0.9)}`,
        scrub: scrollScrub,
        invalidateOnRefresh: true
      }
    });

    textTimeline.to(characters, {
      duration: 1,
      stagger: 0.03,
      ease: 'back.inOut(2)',
      opacity: 1,
      yPercent: 0,
      scaleY: 1,
      scaleX: 1
    }, 0);

    messageTrigger = textTimeline.scrollTrigger;
  };

  const setupScrollAnimation = () => {
    syncSectionHeight();

    if (gsap && ScrollTrigger && !prefersReducedMotion.matches) {
      gsap.registerPlugin(ScrollTrigger);
      const rotationTween = gsap.to(rotationState, {
        // The camera completes the requested 180° turn before the message section starts.
        y: 0,
        ease: 'none',
        onUpdate: applyRotation,
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => `+=${getRotationDistance()}`,
          scrub: scrollScrub,
          invalidateOnRefresh: true,
          onRefreshInit: syncSectionHeight,
          onUpdate: applyRotation
        }
      });

      galleryTrigger = rotationTween.scrollTrigger;
      return;
    }

    if (!prefersReducedMotion.matches) {
      window.addEventListener('scroll', updateFromPageScroll, { passive: true });
      window.addEventListener('resize', updateFromPageScroll, { passive: true });
      updateFromPageScroll();
    }
  };

  const loadCamera = async () => {
    if (isLoading) return;
    isLoading = true;
    syncSectionHeight();

    try {
      const [threeModule, { GLTFLoader }] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js')
      ]);
      THREE = threeModule;

      scene = new THREE.Scene();
      scene.background = null;

      camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0, 3.6);

      scene.add(new THREE.HemisphereLight(0xe9e9f2, 0x19141b, 2.2));

      const keyLight = new THREE.DirectionalLight(0xffffff, 3.1);
      keyLight.position.set(-3.2, 3.8, 4.5);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xc0a1bc, 1.9);
      fillLight.position.set(3.5, 0.7, -3.2);
      scene.add(fillLight);

      const rimLight = new THREE.PointLight(0x714b69, 16, 8);
      rimLight.position.set(0.3, 1.8, 1.2);
      scene.add(rimLight);

      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'low-power'
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      resizeRenderer();

      const loader = new GLTFLoader();
      loader.load(
        modelUrl,
        (gltf) => {
          const modelScene = gltf.scene;
          const bounds = new THREE.Box3().setFromObject(modelScene);
          const modelSize = bounds.getSize(new THREE.Vector3());
          const modelCenter = bounds.getCenter(new THREE.Vector3());
          const largestDimension = Math.max(modelSize.x, modelSize.y, modelSize.z, 0.001);

          modelScene.position.sub(modelCenter);
          rotatingGroup = new THREE.Group();
          modelBoundsSize = modelSize;
          baseModelScale = 1.72 / largestDimension;
          rotatingGroup.scale.setScalar(baseModelScale);
          rotatingGroup.add(modelScene);
          scene.add(rotatingGroup);
          applyRotation();

          loadingMessage.hidden = true;
          resizeRenderer();
          render(true);
        },
        updateLoadingProgress,
        showLoadError
      );
    } catch (error) {
      showLoadError();
    }
  };

  observeCameraVisibility();
  setupScrollAnimation();
  setupMessageAnimation();

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(loadCamera, { timeout: 1200 });
  } else {
    window.setTimeout(loadCamera, 0);
  }

  window.addEventListener('resize', () => {
    syncSectionHeight();
    resizeRenderer();
    if (ScrollTrigger && (galleryTrigger || messageTrigger)) {
      ScrollTrigger.refresh();
    }
  }, { passive: true });
});
