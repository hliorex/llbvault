/* LawVault V9 — real-time Blender library.
   Loaded only on cinematic tiers. The GLB was modelled procedurally in
   Blender (see the V9 asset build script) and is rendered locally with
   vendored Three.js r160; there is no runtime CDN dependency. */

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

const MODEL_URL = new URL('../models/lawvault-library.glb', import.meta.url).href;

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

export async function createLibrary3D(options) {
  const {
    canvas,
    film,
    tier = 'medium',
    onProgress = () => {},
    onState = () => {},
  } = options;

  if (!canvas || !film) throw new Error('3D stage elements are missing');

  const params = new URLSearchParams(window.location.search);
  if (params.get('model') === 'off' || params.get('model') === 'fallback') {
    throw new Error('3D model disabled for fallback');
  }

  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) throw new Error('WebGL is unavailable');
  const loseProbe = gl.getExtension('WEBGL_lose_context');
  if (loseProbe) loseProbe.loseContext();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: tier === 'high',
    alpha: false,
    powerPreference: tier === 'high' ? 'high-performance' : 'default',
    stencil: false,
    depth: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = tier === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The hall and lights are static; render the shadow map once instead
  // of paying for it on every scroll frame.
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06100c);
  scene.fog = new THREE.FogExp2(0x06100c, 0.0105);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 140);

  // Warm practical light against the emerald window glow. Point-light
  // intensities are physical in Three r160, hence the larger values.
  scene.add(new THREE.HemisphereLight(0xd8ffe9, 0x241207, 0.92));
  scene.add(new THREE.AmbientLight(0xffe2b8, 0.22));

  const windowLight = new THREE.DirectionalLight(0xb9ffd9, tier === 'high' ? 2.25 : 1.9);
  windowLight.position.set(0, 9, -17);
  windowLight.target.position.set(0, 2.4, 10);
  scene.add(windowLight, windowLight.target);
  if (tier === 'high') {
    windowLight.castShadow = true;
    windowLight.shadow.mapSize.set(1024, 1024);
    windowLight.shadow.camera.left = -17;
    windowLight.shadow.camera.right = 17;
    windowLight.shadow.camera.top = 16;
    windowLight.shadow.camera.bottom = -4;
    windowLight.shadow.camera.near = 1;
    windowLight.shadow.camera.far = 55;
    windowLight.shadow.bias = -0.00035;
  }

  const warmA = new THREE.PointLight(0xffb45e, 150, 34, 1.85);
  warmA.position.set(0, 8.6, 8);
  const warmB = new THREE.PointLight(0xffb45e, 150, 34, 1.85);
  warmB.position.set(0, 8.6, -5);
  const scalesSpot = new THREE.SpotLight(0xffd28a, 210, 24, Math.PI / 6.5, 0.55, 1.55);
  scalesSpot.position.set(0, 7.5, 1.5);
  scalesSpot.target.position.set(0, 2.4, -6.2);
  const bookSpot = new THREE.SpotLight(0xffcf8f, 155, 20, Math.PI / 6, 0.6, 1.5);
  bookSpot.position.set(0, 5.8, 11.5);
  bookSpot.target.position.set(0, 1.15, 5.6);
  scene.add(warmA, warmB, scalesSpot, scalesSpot.target, bookSpot, bookSpot.target);

  // Camera and look-target paths. Blender's Y depth becomes -Z in glTF.
  // Playhead t: 0 hero, 1 shelves, 2 scales, 3 open book, then rewind.
  const cameraPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.65, 17.4),
    new THREE.Vector3(-8.7, 3.65, 8.9),
    new THREE.Vector3(0, 2.65, 1.65),
    new THREE.Vector3(0, 2.45, 10.75),
  ], false, 'centripetal', 0.35);
  const lookPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.05, -10),
    new THREE.Vector3(-14.2, 3.9, -2.2),
    new THREE.Vector3(0, 2.55, -6.2),
    new THREE.Vector3(0, 1.12, 5.55),
  ], false, 'centripetal', 0.35);

  let model = null;
  let scalesBeam = null;
  let dust = null;
  let disposed = false;
  let contextLost = false;
  let lastRenderAt = 0;
  let frameParity = 0;
  let lastPlayhead = -1;
  let lastU = -1;
  const pointer = new THREE.Vector2(0, 0);
  const pointerTarget = new THREE.Vector2(0, 0);
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  function resize() {
    const width = Math.max(1, film.clientWidth || window.innerWidth);
    const height = Math.max(1, film.clientHeight || window.innerHeight);
    const dprCap = tier === 'high' ? 1.8 : 1.35;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.72 ? 64 : camera.aspect < 1.08 ? 55 : 46;
    camera.updateProjectionMatrix();
  }

  function onPointerMove(event) {
    if (!finePointer) return;
    pointerTarget.set(
      clamp((event.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1),
      clamp((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1),
    );
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    onState('fallback');
  }

  canvas.addEventListener('webglcontextlost', onContextLost, false);
  if (finePointer) window.addEventListener('pointermove', onPointerMove, { passive: true });
  resize();

  onState('loading');
  onProgress(0.04);

  const gltf = await new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('3D library load timed out'));
      }
    }, 25000);
    loader.load(
      MODEL_URL,
      (loaded) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(loaded);
      },
      (event) => {
        if (event.total > 0) onProgress(clamp(event.loaded / event.total));
        else onProgress(0.35);
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(error instanceof Error ? error : new Error('3D library failed to load'));
      },
    );
  });

  if (disposed || contextLost) throw new Error('3D stage was disposed during load');

  model = gltf.scene;
  model.name = 'LawVaultBlenderLibrary';

  const beamParts = [];
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = tier === 'high';
      obj.receiveShadow = tier === 'high';
      obj.frustumCulled = false; // merged hall geometry spans the whole room
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((material) => {
        if (!material) return;
        if (material.name === 'WindowGlass') {
          material.transparent = true;
          material.opacity = 0.78;
          material.depthWrite = false;
          material.emissiveIntensity = 0.72;
        } else if (material.name === 'EmeraldGlass') {
          material.emissiveIntensity = 0.82;
        } else if (material.name === 'WarmBulb') {
          material.emissiveIntensity = 1.45;
        } else if (material.name === 'Gold') {
          material.metalness = 0.88;
          material.roughness = 0.27;
        } else if (material.name === 'Paper') {
          material.side = THREE.DoubleSide;
        }
      });
    }
    if (obj.name && obj.name.startsWith('ScalesBeam_')) beamParts.push(obj);
  });

  if (beamParts.length) {
    scalesBeam = new THREE.Group();
    scalesBeam.name = 'ScalesBeamPivot';
    scalesBeam.position.set(0, 3.02, -6.2);
    scene.add(scalesBeam);
    beamParts.forEach((part) => scalesBeam.attach(part));
  }
  scene.add(model);

  // A restrained dust field gives the hall depth without post-processing.
  const dustCount = tier === 'high' ? 420 : 240;
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 24;
    positions[i * 3 + 1] = 0.5 + Math.random() * 9.5;
    positions[i * 3 + 2] = -17 + Math.random() * 33;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    color: 0xffe0ae,
    size: tier === 'high' ? 0.038 : 0.045,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(dust);

  if (tier === 'high') renderer.shadowMap.needsUpdate = true;
  onProgress(1);
  onState('ready');
  resize();

  const cameraPos = new THREE.Vector3();
  const lookPos = new THREE.Vector3();

  function render(playhead, u, activeCard = -1, activeAmount = 0, now = performance.now()) {
    if (disposed || contextLost || !model) return false;

    // Medium tier renders at roughly 30 fps while scrolling; the DOM
    // cards and copy continue on every animation frame. When the camera
    // is settled, only the dust/scales sway needs a low-rate refresh.
    frameParity += 1;
    pointer.lerp(pointerTarget, 0.045);
    const cameraMoving = Math.abs(playhead - lastPlayhead) > 0.00035 ||
      Math.abs(u - lastU) > 0.00035 ||
      pointer.distanceToSquared(pointerTarget) > 0.00004;
    if (!cameraMoving && now - lastRenderAt < 82) return true;
    if (tier !== 'high' && cameraMoving && frameParity % 2 === 1 && now - lastRenderAt < 24) {
      return true;
    }
    lastPlayhead = playhead;
    lastU = u;
    lastRenderAt = now;

    const t = clamp(playhead / 3);
    cameraPath.getPoint(t, cameraPos);
    lookPath.getPoint(t, lookPos);

    // Outro lift: the rewind settles a little higher than the opening.
    if (u > 0.93) cameraPos.y += clamp((u - 0.93) / 0.07) * 0.55;

    // Beat framing. On phones the chapter card occupies the lower
    // three-fifths, so raise the scales/book into the visible film strip
    // by moving back/up and looking slightly below each subject.
    const scalesWeight = Math.exp(-Math.pow(playhead - 2, 2) / 0.18);
    const bookWeight = Math.exp(-Math.pow(playhead - 3, 2) / 0.18);
    cameraPos.z += scalesWeight * 0.9;
    if (window.innerWidth < 768) {
      cameraPos.y += scalesWeight * 1.25 + bookWeight * 1.15;
      cameraPos.z += scalesWeight * 2.4 + bookWeight * 2.2;
      lookPos.y -= scalesWeight * 2.6 + bookWeight * 1.85;
    }

    // Keep the subject in the part of the film not covered by a card.
    if (activeCard >= 0 && activeAmount > 0) {
      const side = activeCard === 1 ? 1 : -1; // card 02 is on the right
      if (window.innerWidth >= 768) {
        lookPos.x += side * activeAmount * 1.15;
        cameraPos.x -= side * activeAmount * 0.28;
      } else {
        lookPos.y -= activeAmount * 0.38;
        cameraPos.y += activeAmount * 0.22;
      }
    }

    if (finePointer) {
      cameraPos.x += pointer.x * 0.28;
      cameraPos.y -= pointer.y * 0.16;
      lookPos.x += pointer.x * 0.18;
      lookPos.y -= pointer.y * 0.10;
    }

    camera.position.copy(cameraPos);
    camera.lookAt(lookPos);

    if (scalesBeam) {
      scalesBeam.rotation.z = Math.sin(now * 0.00055) * 0.018;
    }
    if (dust) {
      dust.rotation.y = Math.sin(now * 0.000035) * 0.012;
      dust.position.y = Math.sin(now * 0.00022) * 0.08;
    }

    renderer.render(scene, camera);
    return true;
  }

  function dispose() {
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onContextLost, false);
    if (finePointer) window.removeEventListener('pointermove', onPointerMove);
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((material) => material && material.dispose && material.dispose());
    });
    renderer.dispose();
  }

  return {
    render,
    resize,
    dispose,
    renderer,
    scene,
    camera,
    get contextLost() { return contextLost; },
    get drawCalls() { return renderer.info.render.calls; },
    get triangles() { return renderer.info.render.triangles; },
  };
}
