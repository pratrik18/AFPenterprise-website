const scrollbar = document.querySelector('[data-scroll-car-cursor]');
const track = scrollbar?.querySelector('[data-scroll-car-track]');
const thumb = scrollbar?.querySelector('[data-scroll-car-thumb]');
const canvas = scrollbar?.querySelector('[data-scroll-car-canvas]');

if (scrollbar && track && thumb && canvas) {
  const modelUrl = canvas.dataset.modelSrc;
  const threeModuleUrl = 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js';
  let renderer;
  let resizeHandler;
  let contextLostHandler;
  let positionFrame = 0;
  let loadStarted = false;
  let modelReady = false;
  let modelFailed = false;
  let isDragging = false;
  let activePointerId = null;
  let dragOffset = 0;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const getScrollRange = () => Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight
  );

  const updatePosition = () => {
    positionFrame = 0;

    const scrollRange = getScrollRange();
    const trackInset = Math.max(36, window.innerHeight * 0.12);
    const trackHeight = Math.max(0, window.innerHeight - trackInset * 2);
    const thumbHeight = thumb.getBoundingClientRect().height;
    const travel = Math.max(0, trackHeight - thumbHeight);
    const progress = scrollRange > 0
      ? clamp(window.scrollY / scrollRange, 0, 1)
      : 0;

    track.style.top = `${trackInset}px`;
    track.style.height = `${trackHeight}px`;
    thumb.style.transform = `translate3d(0, ${trackInset + travel * progress}px, 0)`;
    scrollbar.classList.toggle('is-scrollable', scrollRange > 0 && (modelReady || modelFailed));
    scrollbar.classList.toggle('is-model-ready', modelReady);
    scrollbar.classList.toggle('is-model-fallback', modelFailed);
    scrollbar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
    scrollbar.setAttribute('aria-valuetext', `${Math.round(progress * 100)}%`);
  };

  const schedulePositionUpdate = () => {
    if (positionFrame) return;
    positionFrame = window.requestAnimationFrame(updatePosition);
  };

  const setScrollFromThumbTop = (thumbTop) => {
    const trackRect = track.getBoundingClientRect();
    const thumbHeight = thumb.getBoundingClientRect().height;
    const travel = Math.max(1, trackRect.height - thumbHeight);
    const progress = clamp(thumbTop / travel, 0, 1);
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;

    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, progress * getScrollRange());
    root.style.scrollBehavior = previousBehavior;
  };

  const removeModel = () => {
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    if (contextLostHandler) canvas.removeEventListener('webglcontextlost', contextLostHandler);
    renderer?.dispose();
    renderer = null;
    modelReady = false;
    modelFailed = true;
    canvas.remove();
    schedulePositionUpdate();
  };

  const renderModel = async () => {
    let context;
    try {
      context = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'low-power'
      });
    } catch {
      context = null;
    }

    if (!context) {
      removeModel();
      return;
    }

    try {
      const [THREE, { GLTFLoader }] = await Promise.all([
        import(threeModuleUrl),
        import('three/addons/loaders/GLTFLoader.js')
      ]);

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
      camera.position.set(0, 12, 0);
      camera.up.set(0, 0, 1);
      camera.lookAt(0, 0, 0);

      scene.add(new THREE.AmbientLight(0xffffff, 2.4));

      const topLight = new THREE.DirectionalLight(0xffffff, 3.2);
      topLight.position.set(-3, 8, 4);
      scene.add(topLight);

      const fillLight = new THREE.DirectionalLight(0xc8bdd4, 1.6);
      fillLight.position.set(3, 5, -4);
      scene.add(fillLight);

      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power'
      });
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;

      let modelViewHeight = 1;
      const resize = () => {
        const width = Math.max(1, canvas.clientWidth);
        const height = Math.max(1, canvas.clientHeight);
        const aspect = width / height;
        renderer.setSize(width, height, false);

        const viewHeight = modelViewHeight * 1.16;
        camera.left = -viewHeight * aspect / 2;
        camera.right = viewHeight * aspect / 2;
        camera.top = viewHeight / 2;
        camera.bottom = -viewHeight / 2;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      };

      const loader = new GLTFLoader();
      loader.load(modelUrl, (gltf) => {
        const model = gltf.scene;
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        model.position.sub(center);

        // Keep the car aligned with the vertical scroll path, viewed from above.
        if (size.x > size.z) model.rotation.y = Math.PI / 2;
        modelViewHeight = Math.max(size.x, size.z, 0.001);

        scene.add(model);
        resize();
        modelReady = true;
        modelFailed = false;
        schedulePositionUpdate();
      }, undefined, removeModel);

      resizeHandler = resize;
      window.addEventListener('resize', resizeHandler, { passive: true });
      contextLostHandler = removeModel;
      canvas.addEventListener('webglcontextlost', contextLostHandler, { once: true });
    } catch {
      removeModel();
    }
  };

  const startLoading = () => {
    if (loadStarted) return;
    loadStarted = true;

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(renderModel, { timeout: 1200 });
    } else {
      window.setTimeout(renderModel, 0);
    }
  };

  const onPointerDown = (event) => {
    if (event.pointerType === 'touch' || (event.pointerType === 'mouse' && event.button !== 0)) return;

    if (thumb.contains(event.target)) {
      const thumbRect = thumb.getBoundingClientRect();
      dragOffset = event.clientY - thumbRect.top;
      isDragging = true;
      activePointerId = event.pointerId;
      scrollbar.classList.add('is-dragging');
      document.documentElement.classList.add('scrollbar-dragging');
      thumb.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }

    if (track.contains(event.target)) {
      const trackRect = track.getBoundingClientRect();
      setScrollFromThumbTop(event.clientY - trackRect.top - thumb.offsetHeight / 2);
      event.preventDefault();
    }
  };

  const onPointerMove = (event) => {
    if (!isDragging || event.pointerId !== activePointerId) return;
    const trackRect = track.getBoundingClientRect();
    setScrollFromThumbTop(event.clientY - trackRect.top - dragOffset);
  };

  const stopDragging = (event) => {
    if (!isDragging || (event && event.pointerId !== activePointerId)) return;
    if (activePointerId !== null && thumb.hasPointerCapture(activePointerId)) {
      thumb.releasePointerCapture(activePointerId);
    }
    isDragging = false;
    activePointerId = null;
    scrollbar.classList.remove('is-dragging');
    document.documentElement.classList.remove('scrollbar-dragging');
  };

  const onKeyDown = (event) => {
    const current = window.scrollY;
    const max = getScrollRange();
    const lineStep = Math.max(48, window.innerHeight * 0.1);
    let next;

    switch (event.key) {
      case 'ArrowDown': next = current + lineStep; break;
      case 'ArrowUp': next = current - lineStep; break;
      case 'PageDown': next = current + window.innerHeight * 0.9; break;
      case 'PageUp': next = current - window.innerHeight * 0.9; break;
      case 'Home': next = 0; break;
      case 'End': next = max; break;
      default: return;
    }

    event.preventDefault();
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, clamp(next, 0, max));
    root.style.scrollBehavior = previousBehavior;
  };

  scrollbar.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', stopDragging, { passive: true });
  window.addEventListener('pointercancel', stopDragging, { passive: true });
  scrollbar.addEventListener('keydown', onKeyDown);
  window.addEventListener('scroll', schedulePositionUpdate, { passive: true });
  window.addEventListener('resize', schedulePositionUpdate, { passive: true });
  window.addEventListener('pageshow', schedulePositionUpdate, { passive: true });
  schedulePositionUpdate();
  startLoading();
}
