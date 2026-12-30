// Transition from the team section to the contact section.
//
// The contact section rises as a loose stack of paper. A steel paper clip
// falls onto its edge, slides over it and pulls the sheets together.
// ScrollTrigger drives the fall. Fastening runs in real time, because
// a clip that snaps into place looks right only at its own speed. Once it is
// fastened, it stays so: scrolling back does not take it off again.
import { getViewportHeight, isTouchDevice, onLayoutResize, whenStill } from './viewport.js';

// Parts of the scroll distance (0 to 1).
const PAPER_RISE = [0.12, 0.5];
const FALL = [0, 0.72];

const PAPER_EDGE = 0.76; // height of the finished paper edge in the stage
// The front sheet is the contact section itself. The two behind it are made of
// crumpled paper; the colour tints its texture.
const PAPER_COLORS = [0xffffff, 0xffffff, 0xd2cdc6];
const PLAIN_PAPER = [0xffffff, 0xcdc3b5, 0xada598]; // if the texture fails to load
const PAPER_TILE = 620; // px, width of one repeat of the texture
const CLIP_TILT = -0.1; // radians, the fastened clip is not perfectly straight

// Shape of the clip. Its height is 1, the middle is at 0, y points up.
const WIRE = 0.0175;
const OUTER = 0.135; // half the width of the big loop
const INNER = 0.085; // half the width of the small loop
const SEAT = 0.26; // where the paper edge ends up on the clip
const DEPTH = WIRE * 1.7; // the small loop goes behind the paper, the big one in front

// The clip must fit on the paper above the end of the stage.
const getClipSize = (height) => Math.min(230, Math.max(130, height * 0.27));

// Height of the dark area above the fastened clip, without a small margin.
const getEmptyHeight = (height) => Math.max(0, Math.floor(
  height * PAPER_EDGE - getClipSize(height) * (0.5 - SEAT) - 70
));

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const part = (value, [from, to]) => clamp01((value - from) / (to - from));
const smooth = (amount) => amount * amount * (3 - 2 * amount);
const mix = (from, to, amount) => from + (to - from) * amount;

// The wire as evenly spaced points, from the end of the small loop to the end
// of the big one.
const createWirePoints = (THREE) => {
  const topRadius = (OUTER + INNER) / 2;
  const topX = (INNER - OUTER) / 2;
  const topY = 0.5 - WIRE - topRadius;
  const outerY = -0.5 + WIRE + OUTER;
  const innerY = outerY + 0.085;
  const points = [];

  const line = (x, fromY, toY, z) => {
    const count = Math.ceil(Math.abs(toY - fromY) / 0.012);
    for (let i = 0; i < count; i += 1) {
      points.push(new THREE.Vector3(x, mix(fromY, toY, i / count), z));
    }
  };
  const arc = (x, y, radius, from, to, fromZ, toZ) => {
    const count = 40;
    for (let i = 0; i < count; i += 1) {
      const angle = mix(from, to, i / count);
      points.push(new THREE.Vector3(
        x + Math.cos(angle) * radius,
        y + Math.sin(angle) * radius,
        mix(fromZ, toZ, smooth(i / count))
      ));
    }
  };

  line(-INNER, 0.2, innerY, -DEPTH);
  arc(0, innerY, INNER, Math.PI, Math.PI * 2, -DEPTH, -DEPTH);
  line(INNER, innerY, topY, -DEPTH);
  arc(topX, topY, topRadius, 0, Math.PI, -DEPTH, DEPTH);
  line(-OUTER, topY, outerY, DEPTH);
  arc(0, outerY, OUTER, Math.PI, Math.PI * 2, DEPTH, DEPTH);
  line(OUTER, outerY, 0.2, DEPTH);
  points.push(new THREE.Vector3(OUTER, 0.2, DEPTH));
  return points;
};

// Steel shows only what it reflects. This studio around the clip has a large
// lamp, a dark band and a pale wall behind, which draw light and dark lines
// along the wire.
const createStudio = (THREE) => {
  const sphere = new THREE.SphereGeometry(5, 96, 64);
  const position = sphere.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const direction = new THREE.Vector3();
  const lamp = new THREE.Vector3(-0.55, 0.5, 0.67).normalize();
  const sideLamp = new THREE.Vector3(0.9, -0.25, 0.1).normalize();

  for (let i = 0; i < position.count; i += 1) {
    direction.fromBufferAttribute(position, i).normalize();
    const front = direction.z;
    let brightness = front > 0
      ? 0.03 + 0.3 * smooth(clamp01((front - 0.1) / 0.8))
      : 0.03 + 0.28 * smooth(clamp01((-front - 0.35) / 0.4));
    brightness += 3.4 * smooth(clamp01((direction.dot(lamp) - 0.84) / 0.1));
    brightness += 0.9 * smooth(clamp01((direction.dot(sideLamp) - 0.86) / 0.1));
    colors.fill(brightness, i * 3, i * 3 + 3);
  }
  sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, toneMapped: false
  })));
  return studio;
};

const createScene = async (canvas, ready) => {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) throw new Error('WebGL 2 is not available');

  const THREE = await import('three');
  const paper = await new THREE.TextureLoader().loadAsync(canvas.dataset.paper).catch(() => null);
  await ready();

  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 10);

  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(createStudio(THREE)).texture;
  generator.dispose();

  const steel = new THREE.MeshStandardMaterial({
    color: 0xe4e6ea, metalness: 1, roughness: 0.14
  });
  const points = createWirePoints(THREE);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 420, WIRE, 14),
    steel
  );
  const tip = new THREE.SphereGeometry(WIRE, 14, 10);
  const clip = new THREE.Group();
  clip.add(wire);
  [points[0], points.at(-1)].forEach((end) => {
    const cap = new THREE.Mesh(tip, steel);
    cap.position.copy(end);
    clip.add(cap);
  });
  clip.children.forEach((mesh) => { mesh.castShadow = true; });
  scene.add(clip);

  const light = new THREE.DirectionalLight(0xffffff, 0.6);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.radius = 5;
  scene.add(light, light.target);

  // The top edge of every sheet lies at y = 0 of its group.
  const sheetShape = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const sheets = (paper ? PAPER_COLORS : PLAIN_PAPER).map((color, index) => {
    const material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    if (paper && index > 0) {
      material.map = paper.clone();
      material.map.colorSpace = THREE.SRGBColorSpace;
      material.map.wrapS = THREE.RepeatWrapping;
      material.map.wrapT = THREE.MirroredRepeatWrapping;
    }
    const sheet = new THREE.Mesh(sheetShape, material);
    sheet.position.z = -index;
    scene.add(sheet);
    return sheet;
  });
  const shadow = new THREE.Mesh(sheetShape, new THREE.ShadowMaterial({ opacity: 0.28 }));
  shadow.receiveShadow = true;
  shadow.position.z = 0.1;
  scene.add(shadow);

  // Prepared ahead, so the first frame does not hold up the scrolling.
  await renderer.compileAsync(scene, camera);

  let size = { width: 1, height: 1, clip: 200 };

  return {
    renderer,
    resize(width, height) {
      size = {
        width,
        height,
        clip: getClipSize(height)
      };
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);

      // One unit of the scene is one CSS pixel at the paper.
      const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.aspect = width / height;
      camera.position.z = distance;
      camera.near = distance - size.clip * 1.5;
      camera.far = distance + size.clip * 1.5;
      camera.updateProjectionMatrix();

      sheets.forEach(({ material: { map } }, index) => {
        if (!map) return;
        const tileHeight = PAPER_TILE * paper.image.height / paper.image.width;
        map.repeat.set(width * 1.2 / PAPER_TILE, height / tileHeight);
        // Each sheet shows another part of the texture along its top edge.
        map.offset.set(index * 0.37, index * 0.41 - map.repeat.y);
      });

      clip.scale.setScalar(size.clip);
      const reach = size.clip * 0.8;
      Object.assign(light.shadow.camera, {
        left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: size.clip * 5
      });
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.normalBias = 0.2;
    },

    // progress: position in the scroll. fastened, aligned, push: see below.
    draw(progress, { fastened, aligned, push }) {
      const { width, height } = size;
      const rise = smooth(part(progress, PAPER_RISE));
      const edgeFromTop = mix(height * 1.08, height * PAPER_EDGE, rise) + push;
      const edge = height / 2 - edgeFromTop;

      sheets.forEach((sheet, index) => {
        const loose = 1 - aligned;
        sheet.scale.set(width * 1.2, height, 1);
        sheet.position.x = 0;
        sheet.position.y = edge + index * (3 + 17 * loose);
        sheet.rotation.z = [0, 0.019, -0.027][index] * loose;
      });
      shadow.scale.copy(sheets[0].scale);
      shadow.position.y = edge;

      const fall = part(progress, FALL);
      const calm = 1 - smooth(clamp01(fall / 0.94));
      const waiting = height / 2 + size.clip * 0.6;
      const touching = edge + size.clip * 0.5;
      clip.position.set(
        Math.sin(fall * Math.PI * 2) * Math.min(width * 0.05, 60) * calm,
        mix(waiting, touching, fall ** 1.3) - fastened * size.clip * (0.5 + SEAT),
        0
      );
      clip.rotation.set(-1.5 * calm, 4.4 * calm, CLIP_TILT + 2.5 * calm);

      light.target.position.copy(clip.position);
      light.position.set(
        clip.position.x - size.clip * 1.3,
        clip.position.y + size.clip * 1.6,
        size.clip * 1.8
      );
      renderer.render(scene, camera);
    }
  };
};

document.addEventListener('DOMContentLoaded', () => {
  const section = document.querySelector('[data-clip-transition]');
  const canvas = section?.querySelector('canvas');
  const { gsap, ScrollTrigger } = window;
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (!gsap || !ScrollTrigger || !('IntersectionObserver' in window)) {
    section.hidden = true;
    return;
  }

  const state = { progress: 0 };
  // fastened: how far the clip slid over the paper, aligned: how well the
  // sheets lie on each other, push: how far the paper gave way, in pixels.
  const snap = { fastened: 0, aligned: 0, push: 0 };
  let scene = null;
  let loading = false;
  let visible = false;
  let frame = 0;
  let fastened = false; // for good, the effect is over
  let cut = 0; // px of the empty space already taken away
  const root = document.documentElement;

  const render = () => {
    frame = 0;
    if (scene && visible && !document.hidden) scene.draw(fastened ? 1 : state.progress, snap);
  };
  const requestRender = () => {
    if (!frame && visible) frame = requestAnimationFrame(render);
  };

  const measure = () => {
    if (isTouchDevice()) {
      section.style.setProperty('--clip-stage-height', `${getViewportHeight('lvh')}px`);
    } else {
      section.style.removeProperty('--clip-stage-height');
    }
    if (cut) {
      cut = getEmptyHeight(canvas.clientHeight);
      section.style.setProperty('--clip-cut', `${cut}px`);
    }
    scene?.resize(canvas.clientWidth, canvas.clientHeight);
    requestRender();
  };
  measure();

  gsap.registerPlugin(ScrollTrigger);

  let touching = false;
  ['touchstart', 'touchend', 'touchcancel'].forEach((type) => {
    window.addEventListener(type, (event) => {
      touching = event.touches.length > 0;
    }, { passive: true });
  });

  // The finished effect needs neither its long scroll distance nor the empty
  // space above the clip; the way back to the team would lead through nothing.
  // Both are taken out together with the same part of the scroll position, and
  // of the empty space only what is above the screen, so nothing visible moves.
  const shorten = () => {
    const stage = canvas.parentElement;
    const box = stage.getBoundingClientRect();
    const spare = getEmptyHeight(canvas.clientHeight);
    const isBelowScreen = section.getBoundingClientRect().top >= window.innerHeight;
    const hidden = isBelowScreen ? spare : Math.floor(Math.max(0, -box.top));

    const position = window.scrollY;

    cut = Math.min(spare, cut + hidden);
    section.style.setProperty('--clip-scroll-distance', '0px');
    section.style.setProperty('--clip-cut', `${cut}px`);
    if (!isBelowScreen) {
      const moved = stage.getBoundingClientRect().bottom - box.bottom;
      if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
    }
    // Wheel scrolling in progress continues from the new position. Near the end
    // of the page the browser itself moved it too, when the page got shorter.
    const shift = window.scrollY - position;
    if (shift) window.dispatchEvent(new CustomEvent('scrollshift', { detail: shift }));
    return cut >= spare;
  };

  const removeEmptySpace = () => {
    let timer = 0;
    fallTween.scrollTrigger?.kill();
    // The browser must not correct the position as well.
    root.style.overflowAnchor = 'none';

    const attempt = () => {
      if (touching || !shorten()) return;
      window.clearTimeout(timer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('touchend', schedule);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        root.style.overflowAnchor = '';
      }));
    };
    // A page moved by a finger must not be corrected before it stops.
    const schedule = () => {
      window.clearTimeout(timer);
      if (isTouchDevice()) timer = window.setTimeout(attempt, 140);
      else attempt();
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('touchend', schedule, { passive: true });
    schedule();
  };

  const finish = () => {
    fastened = true;
    requestRender();
    removeEmptySpace();
  };

  const snapTimeline = gsap.timeline({ paused: true, onUpdate: requestRender, onComplete: finish })
    .to(snap, { fastened: 1, duration: 0.5, ease: 'back.out(1.5)' }, 0)
    .to(snap, { push: 14, duration: 0.13, ease: 'power2.out' }, 0.05)
    .to(snap, { aligned: 1, duration: 0.5, ease: 'back.out(1.8)' }, 0.1)
    .to(snap, { push: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }, 0.18);

  let landed = false;
  const update = () => {
    if (fastened) return;
    const lands = state.progress >= FALL[1];
    if (lands !== landed) {
      landed = lands;
      if (landed) snapTimeline.timeScale(1).play();
      else snapTimeline.timeScale(2.5).reverse();
    }
    requestRender();
  };

  const fallTween = gsap.to(state, {
    progress: 1,
    ease: 'none',
    onUpdate: update,
    scrollTrigger: {
      trigger: section,
      start: 'top 20%',
      end: 'bottom bottom',
      // Wheel scrolling is already smooth, a finger moves in uneven steps.
      scrub: isTouchDevice() ? 0.3 : true
    }
  });

  const load = async () => {
    if (loading) return;
    loading = true;
    try {
      scene = await createScene(
        canvas,
        () => whenStill(() => section.getBoundingClientRect().top < window.innerHeight * 1.5)
      );
      measure();
      scene.draw(fastened ? 1 : state.progress, snap);
    } catch (error) {
      console.warn('Paper clip transition is off:', error);
      fallTween.scrollTrigger?.kill();
      // Never shorten the page above the visitor, it would jump.
      if (section.getBoundingClientRect().top > 0) {
        section.hidden = true;
        ScrollTrigger.refresh();
      }
    }
  };

  // Prepare the scene ahead of time, draw it only while it can be seen.
  const loader = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    loader.disconnect();
    load();
  }, { rootMargin: '600% 0px' });
  loader.observe(section);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    requestRender();
  }, { rootMargin: '10% 0px' }).observe(section);

  onLayoutResize(measure);
  document.addEventListener('visibilitychange', requestRender);
  canvas.addEventListener('webglcontextrestored', requestRender);
});
