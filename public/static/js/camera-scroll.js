import { getViewportHeight, isTouchDevice, onLayoutResize } from './viewport.js';
import {
  isMovedByVisitor, rememberFinished, shortenPage, wasFinished
} from './page-shortening.js';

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
  const messageBackdrop = messageSection?.querySelector('.camera-message__backdrop');

  if (!section || !viewport || !canvas || !loadingMessage) return;

  let webglContext;
  try {
    webglContext = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
  } catch {
    webglContext = null;
  }

  if (!webglContext) {
    section.remove();
    messageSection?.remove();
    return;
  }

  const modelUrl = window.matchMedia('(pointer: coarse)').matches
    ? canvas.dataset.modelMobileSrc
    : canvas.dataset.modelSrc;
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
  let cameraTrigger;
  let messageTrigger;
  let cameraObserver;
  let stopLayoutResize;
  let visibilityHandler;
  let isLoading = false;
  let finished = false; // for good, only the message stays
  let cameraVisible = !('IntersectionObserver' in window);
  let messageCoversCamera = false;
  let messageRevealProgress = 0;
  const messageViewport = messageSection?.querySelector('.camera-message__viewport');
  const rotationState = { y: Math.PI };
  const zoomState = { progress: 0 };
  const initialCameraDistance = 3.6;
  const zoomCameraDistance = 0.72;
  // A finger moves the page in uneven steps. On touch devices the animation
  // catches up over a moment, which fills in the frames between the steps.
  const scrollScrub = isTouchDevice() ? 0.3 : true;
  const postRotationHold = 1.35;

  const stopCamera = () => {
    cameraTrigger?.kill();
    messageTrigger?.kill();
    cameraObserver?.disconnect();
    window.removeEventListener('scroll', updateFromPageScroll);
    window.removeEventListener('resize', updateFromPageScroll);
    window.removeEventListener('scroll', updateMessageOcclusion);
    stopLayoutResize?.();
    if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
  };

  const releaseGraphics = () => {
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    scene = null;
  };

  const removeCameraExperience = () => {
    stopCamera();
    renderer?.dispose();
    section.remove();
    messageSection?.remove();
  };

  // The camera is shown only once. Scrolling back leads to the finished message:
  // it takes over the place of the camera at once and gives up the scroll
  // distance as soon as the page can be shortened.
  const finishCamera = (characters, isReturn = false) => {
    finished = true;
    stopCamera();
    // Without the styles of the animation the message looks as at its end.
    gsap.set([messageBackdrop, messageText, ...characters], { clearProps: 'all' });

    const height = section.getBoundingClientRect().height;
    section.remove();
    messageSection.classList.add('camera-message-section--final');
    if (isReturn) return;

    rememberFinished('camera');
    messageSection.style.height = `${height}px`;
    shortenPage(messageViewport, () => { messageSection.style.height = ''; })
      .then(() => window.setTimeout(releaseGraphics, 1000));
  };

  // Removing the section shortens the page by several screens. Do it only
  // while the whole section is still below the visitor; otherwise keep its
  // space, so the page never jumps.
  const handleLoadFailure = () => {
    if (finished) return;
    if (section.getBoundingClientRect().top > window.innerHeight) {
      removeCameraExperience();
      return;
    }
    loadingMessage.hidden = true;
    canvas.style.visibility = 'hidden';
  };

  const getRotationDistance = () => prefersReducedMotion.matches
    ? 0
    : Math.round(getViewportHeight() * 2.2);

  const getSectionDistance = () => prefersReducedMotion.matches
    ? 0
    : getRotationDistance() + Math.round(getViewportHeight() * postRotationHold);

  const syncSectionHeight = () => {
    section.style.setProperty('--camera-scroll-distance', `${getSectionDistance()}px`);
  };

  const render = (prepareOffscreenFrame = false) => {
    if (
      (cameraVisible || prepareOffscreenFrame) &&
      !messageCoversCamera &&
      !document.hidden &&
      renderer && scene && camera
    ) {
      renderer.render(scene, camera);
    }
  };

  const updateMessageOcclusion = () => {
    if (!messageViewport || !cameraVisible) return;

    const bounds = messageViewport.getBoundingClientRect();
    const cameraBounds = viewport.getBoundingClientRect();
    const coversCamera = messageRevealProgress >= 0.999 &&
      bounds.top <= cameraBounds.top + 1 &&
      bounds.bottom >= cameraBounds.bottom - 1;
    if (coversCamera === messageCoversCamera) return;

    messageCoversCamera = coversCamera;
    if (!messageCoversCamera) render();
  };

  const observeCameraVisibility = () => {
    if (!('IntersectionObserver' in window)) return;

    cameraObserver = new IntersectionObserver((entries) => {
      cameraVisible = entries.some((entry) => entry.isIntersecting);
      if (!cameraVisible) return;
      updateMessageOcclusion();
      render();
    });

    cameraObserver.observe(viewport);
    visibilityHandler = () => {
      if (!document.hidden && cameraVisible) render();
    };
    document.addEventListener('visibilitychange', visibilityHandler);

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
      const visibleWidth = initialCameraDistance * 2 * Math.tan(verticalFov / 2) * camera.aspect;
      const modelWidth = Math.max(modelBoundsSize.x, modelBoundsSize.z, 0.001);
      const widthFitScale = visibleWidth * 0.84 / modelWidth;
      rotatingGroup.scale.setScalar(Math.min(baseModelScale, widthFitScale));
    }

    render();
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
    camera.position.z = initialCameraDistance +
      (zoomCameraDistance - initialCameraDistance) * zoomState.progress;
    render();
  };

  const applyCameraProgress = (progress) => {
    const distance = getSectionDistance();
    const scrolledDistance = Math.max(0, Math.min(1, progress)) * distance;
    const rotationDistance = getRotationDistance();
    const zoomDistance = Math.max(1, distance - rotationDistance);
    const rotationProgress = rotationDistance > 0
      ? Math.max(0, Math.min(1, scrolledDistance / rotationDistance))
      : 1;

    rotationState.y = Math.PI * (1 - rotationProgress);
    const rawZoomProgress = Math.max(0, Math.min(1, (scrolledDistance - rotationDistance) / zoomDistance));
    // Ease the dolly in and out so the approach to the lens reads as one deliberate move.
    zoomState.progress = rawZoomProgress * rawZoomProgress * (3 - 2 * rawZoomProgress);
    applyRotation();
  };

  const updateFromPageScroll = () => {
    const distance = getSectionDistance();
    const progress = distance > 0
      ? Math.max(0, Math.min(1, -section.getBoundingClientRect().top / distance))
      : 0;
    applyCameraProgress(progress);
  };

  const setupMessageAnimation = () => {
    if (!messageSection || !messageViewport || !messageBackdrop || !messageText || !messageAccessibleText) return;
    if (prefersReducedMotion.matches || !gsap || !ScrollTrigger) {
      messageBackdrop.style.opacity = '1';
      messageRevealProgress = 1;
      updateMessageOcclusion();
      return;
    }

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
    const textRevealStart = 0.56;
    const textRevealDuration = 1 - textRevealStart;
    const backgroundRevealStart = 0.76;
    const backgroundRevealDuration = 1 - backgroundRevealStart;
    const backgroundColorStart = 0.82;
    const backgroundColorDuration = 1 - backgroundColorStart;
    const finalBackgroundColor = getComputedStyle(messageSection)
      .getPropertyValue('--camera-message-final-color')
      .trim();
    const characterStagger = Math.min(0.008, textRevealDuration / Math.max(1, characters.length));
    const characterDuration = textRevealDuration - (characters.length - 1) * characterStagger;

    gsap.set(messageBackdrop, { opacity: 0 });
    gsap.set(messageText, { scale: 0.06, transformOrigin: '50% 50%' });
    gsap.set(characters, {
      willChange: 'opacity, transform',
      opacity: 0,
      yPercent: 40,
      scaleY: stretch,
      scaleX: squeeze,
      transformOrigin: '50% 0%'
    });

    const textTimeline = gsap.timeline({
      scrollTrigger: {
        trigger: messageSection,
        start: 'top top',
        end: () => `+=${Math.round(getViewportHeight() * postRotationHold)}`,
        scrub: scrollScrub,
        invalidateOnRefresh: true
      }
    });

    textTimeline.to(messageBackdrop, {
      opacity: 1,
      duration: backgroundRevealDuration,
      ease: 'power2.inOut'
    }, backgroundRevealStart);

    textTimeline.to(messageBackdrop, {
      backgroundColor: finalBackgroundColor,
      duration: backgroundColorDuration,
      ease: 'power2.inOut'
    }, backgroundColorStart);

    textTimeline.to(messageText, {
      scale: 1,
      duration: textRevealDuration,
      ease: 'power2.inOut'
    }, textRevealStart);

    textTimeline.to(characters, {
      duration: characterDuration,
      stagger: characterStagger,
      ease: 'power2.inOut',
      opacity: 1,
      yPercent: 0,
      scaleY: 1,
      scaleX: 1
    }, textRevealStart);

    textTimeline.eventCallback('onUpdate', () => {
      if (finished) return;
      messageRevealProgress = textTimeline.progress();
      updateMessageOcclusion();
      if (messageRevealProgress < 1 || !isMovedByVisitor()) return;
      // GSAP applies the last styles only after this callback.
      requestAnimationFrame(() => {
        if (!finished) finishCamera(characters);
      });
    });

    messageTrigger = textTimeline.scrollTrigger;
    if (wasFinished('camera')) finishCamera(characters, true);
  };

  const setupScrollAnimation = () => {
    syncSectionHeight();

    if (gsap && ScrollTrigger && !prefersReducedMotion.matches) {
      gsap.registerPlugin(ScrollTrigger);
      const cameraScrollState = { progress: 0 };
      const cameraTween = gsap.to(cameraScrollState, {
        progress: 1,
        ease: 'none',
        onUpdate: () => applyCameraProgress(cameraScrollState.progress),
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => `+=${getSectionDistance()}`,
          scrub: scrollScrub,
          invalidateOnRefresh: true,
          onRefreshInit: syncSectionHeight
        }
      });

      cameraTrigger = cameraTween.scrollTrigger;
      return;
    }

    if (!prefersReducedMotion.matches) {
      window.addEventListener('scroll', updateFromPageScroll, { passive: true });
      window.addEventListener('resize', updateFromPageScroll, { passive: true });
      updateFromPageScroll();
    }
  };

  const loadCamera = async () => {
    if (isLoading || finished) return;
    isLoading = true;
    syncSectionHeight();

    try {
      const [threeModule, { GLTFLoader }] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js')
      ]);
      if (finished) return;
      THREE = threeModule;

      scene = new THREE.Scene();
      scene.background = null;

      camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0, initialCameraDistance);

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
        context: webglContext,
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
          if (finished) return;
          const modelScene = gltf.scene;
          modelScene.traverse((object) => {
            if (!object.isMesh || !object.material) return;

            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];

            materials.forEach((material) => {
              material.transparent = false;
              material.opacity = 1;
              material.depthWrite = true;
              material.depthTest = true;
              material.side = THREE.FrontSide;
              material.needsUpdate = true;
            });
          });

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
        handleLoadFailure
      );
    } catch (error) {
      handleLoadFailure();
    }
  };

  // Phones may take the graphics memory away. three.js sets itself up again
  // once it is returned; then only the picture has to be redrawn.
  canvas.addEventListener('webglcontextrestored', () => requestAnimationFrame(() => render()));
  observeCameraVisibility();
  window.addEventListener('scroll', updateMessageOcclusion, { passive: true });
  updateMessageOcclusion();
  setupScrollAnimation();
  setupMessageAnimation();

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(loadCamera, { timeout: 1200 });
  } else {
    window.setTimeout(loadCamera, 0);
  }

  if (finished) return;
  stopLayoutResize = onLayoutResize(() => {
    syncSectionHeight();
    resizeRenderer();
    updateMessageOcclusion();
  });
});
