/* LawVault V10 — real-time Blender library (HD adaptive rendering).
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
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
    depth: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.09;
  // Static shadow map on medium too: one render, then free depth cueing
  // for every scroll frame (autoUpdate stays off below).
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The hall and lights are static; render the shadow map once instead
  // of paying for it on every scroll frame.
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06100c);
  scene.fog = new THREE.FogExp2(0x06100c, 0.0062);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 140);

  // Warm practical light against the emerald window glow. Point-light
  // intensities are physical in Three r160, hence the larger values.
  scene.add(new THREE.HemisphereLight(0xd8ffe9, 0x241207, 1.02));
  scene.add(new THREE.AmbientLight(0xffe2b8, 0.26));

  // Tiny procedural environment so brass/gold/marble have something to
  // reflect; without it metals render flat and dark. Generated once.
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a1a12);
    const panel = (color, intensity, w, h, pos) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }),
      );
      m.position.copy(pos); m.lookAt(0, 0, 0); envScene.add(m);
    };
    panel(0xb9ffd9, 5.0, 14, 10, new THREE.Vector3(0, 4, -12));   // window glow
    panel(0xffb45e, 3.2, 10, 5, new THREE.Vector3(-10, 7, 6));    // warm lamps
    panel(0xffd28a, 2.4, 10, 5, new THREE.Vector3(10, 7, 6));
    panel(0xfff3dd, 1.1, 16, 8, new THREE.Vector3(0, 12, 0));     // ceiling bounce
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
  } catch (e) { /* environment is polish only; lights still carry the scene */ }

  const windowLight = new THREE.DirectionalLight(0xb9ffd9, tier === 'high' ? 2.35 : 2.18);
  windowLight.position.set(0, 9, -17);
  windowLight.target.position.set(0, 2.4, 10);
  scene.add(windowLight, windowLight.target);
  {
    windowLight.castShadow = true;
    const shadowSize = tier === 'high' ? 2048 : 1024;
    windowLight.shadow.mapSize.set(shadowSize, shadowSize);
    windowLight.shadow.camera.left = -17;
    windowLight.shadow.camera.right = 17;
    windowLight.shadow.camera.top = 16;
    windowLight.shadow.camera.bottom = -4;
    windowLight.shadow.camera.near = 1;
    windowLight.shadow.camera.far = 55;
    windowLight.shadow.bias = -0.00035;
    windowLight.shadow.normalBias = 0.02;
    windowLight.shadow.radius = 2.5;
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
  let lastPlayhead = -1;
  let prevPlayheadForRoll = 0;
  let roll = 0;
  // Adaptive resolution: start at an HD cap and only step down if real
  // frame pacing proves the device cannot hold it; step back up when
  // there is headroom. Never a permanently low cap.
  const dprCap = tier === 'high' ? 2.25 : 2.0;
  const dprFloor = tier === 'high' ? 1.5 : 1.25;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, dprCap);
  const initialPixelRatio = pixelRatio;
  let frameMsEma = 16.7;
  let renderMsEma = 4;
  let framesRendered = 0;
  let adaptations = 0;
  let lastAdaptAt = 0;
  let lastFrameAt = 0;
  let lastU = -1;
  const pointer = new THREE.Vector2(0, 0);
  const pointerTarget = new THREE.Vector2(0, 0);
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  function applySize() {
    const width = Math.max(1, film.clientWidth || window.innerWidth);
    const height = Math.max(1, film.clientHeight || window.innerHeight);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.72 ? 61 : camera.aspect < 1.08 ? 54 : 46;
    camera.updateProjectionMatrix();
  }
  function resize() {
    // A viewport change (rotation) re-earns the HD cap; adaptation
    // will trim again only if pacing demands it.
    pixelRatio = Math.min(window.devicePixelRatio || 1, dprCap);
    applySize();
  }
  function adaptResolution(now, frameMs, renderMs) {
    frameMsEma += (frameMs - frameMsEma) * 0.08;
    renderMsEma += (renderMs - renderMsEma) * 0.08;
    // Give the first ~1.5s (model upload, shader compile) a pass.
    if (framesRendered < 8 || now - lastAdaptAt < 500) return;
    const struggling = frameMsEma > 20.5 || renderMsEma > 13;
    const headroom = frameMsEma < 17.4 && renderMsEma < 7;
    if (struggling && pixelRatio > dprFloor + 0.01) {
      pixelRatio = Math.max(dprFloor, pixelRatio - 0.25);
    } else if (headroom && pixelRatio < Math.min(window.devicePixelRatio || 1, dprCap) - 0.01) {
      pixelRatio = Math.min(window.devicePixelRatio || 1, dprCap, pixelRatio + 0.15);
    } else {
      return;
    }
    adaptations += 1;
    lastAdaptAt = now;
    applySize();
    // Resizing clears the drawing buffer; repaint immediately so a
    // resolution step never shows a black flash.
    if (model) renderer.render(scene, camera);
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

  // The GLB has no UVs or textures, so surface detail is procedural:
  // a world-space value-noise/grain term injected into selected
  // materials. It reads as wood grain / paper fibre / stone variation
  // at HD resolution without growing the model file.
  const DETAIL = {
    DarkWood: 0.16, WarmWood: 0.15, FloorWood: 0.18, FloorWoodAlt: 0.18,
    Paper: 0.07, PaperShadow: 0.08, Marble: 0.12, InkWall: 0.10,
    DeepGreen: 0.10, RugBurgundy: 0.14, RugEmerald: 0.14,
    BookBrown: 0.10, BookBurgundy: 0.10, BookCream: 0.09,
    BookEmerald: 0.10, BookNavy: 0.10, BookPlum: 0.10, BookTan: 0.10,
  };
  function addMicroDetail(material, strength) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.lvStrength = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLvWorldPos;')
        .replace('#include <project_vertex>',
          '#include <project_vertex>\nvLvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vLvWorldPos;
          uniform float lvStrength;
          float lvHash(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          float lvNoise(vec3 p) {
            vec3 i = floor(p); vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(lvHash(i), lvHash(i + vec3(1,0,0)), f.x),
                  mix(lvHash(i + vec3(0,1,0)), lvHash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(lvHash(i + vec3(0,0,1)), lvHash(i + vec3(1,0,1)), f.x),
                  mix(lvHash(i + vec3(0,1,1)), lvHash(i + vec3(1,1,1)), f.x), f.y),
              f.z);
          }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float lvN = lvNoise(vLvWorldPos * 7.0);
            float lvGrain = 0.5 + 0.5 * sin((vLvWorldPos.x + vLvWorldPos.z) * 14.0
                      + lvN * 9.0 + vLvWorldPos.y * 2.0);
            float lvDetail = (lvN - 0.5) * 1.35 + (lvGrain - 0.5) * 0.55;
            diffuseColor.rgb *= 1.0 + lvDetail * lvStrength;
          }`);
    };
    material.customProgramCacheKey = () => 'lv-detail';
  }

  const beamParts = [];
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false; // merged hall geometry spans the whole room
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((material) => {
        if (!material) return;
        material.envMapIntensity = 0.38;
        if (DETAIL[material.name]) addMicroDetail(material, DETAIL[material.name]);
        if (material.name === 'WindowGlass') {
          material.transparent = true;
          material.opacity = 0.74;
          material.depthWrite = false;
          material.emissiveIntensity = 0.78;
          obj.castShadow = false;
        } else if (material.name === 'EmeraldGlass') {
          material.emissiveIntensity = 0.9;
          material.envMapIntensity = 0.7;
        } else if (material.name === 'WarmBulb') {
          material.emissiveIntensity = 1.6;
        } else if (material.name === 'Gold') {
          material.metalness = 0.92;
          material.roughness = 0.22;
          material.envMapIntensity = 1.15;
        } else if (material.name === 'Brass') {
          material.metalness = 0.94;
          material.roughness = 0.24;
          material.envMapIntensity = 1.05;
        } else if (material.name === 'Marble') {
          material.roughness = 0.3;
          material.envMapIntensity = 0.75;
        } else if (material.name === 'Paper') {
          material.side = THREE.DoubleSide;
          material.roughness = 0.72;
        } else if (/Wood/.test(material.name || '')) {
          material.roughness = Math.min(material.roughness, 0.52);
          material.envMapIntensity = 0.5;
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
  const dustCount = tier === 'high' ? 360 : 180;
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
    size: tier === 'high' ? 0.03 : 0.034,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(dust);

  renderer.shadowMap.needsUpdate = true;
  try { renderer.compile(scene, camera); } catch (e) { /* first frame compiles instead */ }
  onProgress(1);
  onState('ready');
  resize();

  const cameraPos = new THREE.Vector3();
  const lookPos = new THREE.Vector3();

  function render(playhead, u, activeCard = -1, activeAmount = 0, now = performance.now()) {
    if (disposed || contextLost || !model) return false;

    // Every animation frame renders while the camera/scroll is moving,
    // on medium too — alternate-frame skipping read as choppiness.
    // Resolution adapts instead (see adaptResolution). When settled,
    // only the dust/scales sway needs a low-rate refresh.
    const dtSec = lastFrameAt ? Math.min(0.05, (now - lastFrameAt) / 1000) : 0.016;
    pointer.lerp(pointerTarget, 1 - Math.exp(-dtSec * 4.5));
    const cameraMoving = Math.abs(playhead - lastPlayhead) > 0.0002 ||
      Math.abs(u - lastU) > 0.0002 ||
      pointer.distanceToSquared(pointerTarget) > 0.00004;
    if (!cameraMoving && now - lastRenderAt < 82) return true;
    const frameMs = lastFrameAt ? now - lastFrameAt : 16.7;
    lastFrameAt = now;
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
    // Gentle banking while the camera travels between beats; settles
    // to level on every hold. Proportional to playhead velocity.
    const playheadVel = dtSec > 0 ? (playhead - prevPlayheadForRoll) / dtSec : 0;
    prevPlayheadForRoll = playhead;
    roll += (clamp(playheadVel * 0.016, -0.02, 0.02) - roll) *
      (1 - Math.exp(-dtSec * 3.2));
    camera.rotateZ(roll);

    if (scalesBeam) {
      scalesBeam.rotation.z = Math.sin(now * 0.00055) * 0.018;
    }
    if (dust) {
      dust.rotation.y = Math.sin(now * 0.000035) * 0.012;
      dust.position.y = Math.sin(now * 0.00022) * 0.08;
    }

    const renderStart = performance.now();
    renderer.render(scene, camera);
    framesRendered += 1;
    if (cameraMoving) adaptResolution(now, frameMs, performance.now() - renderStart);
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
    get stats() {
      return {
        tier, pixelRatio, initialPixelRatio, dprCap, dprFloor,
        canvasWidth: canvas.width, canvasHeight: canvas.height,
        framesRendered, adaptations,
        frameMsEma: Math.round(frameMsEma * 10) / 10,
        renderMsEma: Math.round(renderMsEma * 10) / 10,
        antialias: true, shadows: renderer.shadowMap.enabled,
      };
    },
  };
}
