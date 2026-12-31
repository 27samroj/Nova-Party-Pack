// TURBO DASH 3D — three.js renderer for the kart race (host big screen + phone chase cam).
// The server still owns the physics in track space (t along the lap, u across the road).
// This module turns that into a bright Mario-Kart-style 3D world: a glossy track ribbon,
// curbs, checkered arch, trees, hills, clouds, balloons, boost pads, cones and karts.
import * as THREE from 'three';
import { frameAt, TRACK_HALF_WIDTH } from '../../shared/racing.js';

const S = 0.07;
const HALF = TRACK_HALF_WIDTH * S;
const ROAD_Y = 0.04;
const SAMPLES = 320;
const INK = 0x2b1b5a;
const FONT = '"Fredoka", "Nunito", system-ui, sans-serif';
const ROAD_COLOR = 0x5b4b86;
const CURB_A = 0xffc83d;
const CURB_B = 0xff5c9a;

/* ------------------------------------------------------------------ helpers */

function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Track-space point → three.js world position. t: 0..1, u: -1..1 lane. */
export function trackPoint(t, u = 0) {
  const f = frameAt(t);
  return {
    x: (f.x + f.nx * u * TRACK_HALF_WIDTH) * S,
    z: (f.y + f.ny * u * TRACK_HALF_WIDTH) * S,
    tx: f.tx,
    tz: f.ty,
    nx: f.nx,
    nz: f.ny,
    heading: f.heading,
  };
}

function makeCanvas(w, h, draw) {
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSkyTexture() {
  return makeCanvas(16, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3f22b8');
    g.addColorStop(0.3, '#8a3fe0');
    g.addColorStop(0.55, '#e65cc0');
    g.addColorStop(0.76, '#ff7e9e');
    g.addColorStop(0.9, '#ffab63');
    g.addColorStop(1, '#ffd48a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeSunTexture() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.22, 'rgba(255,240,170,0.95)');
    g.addColorStop(0.5, 'rgba(255,196,110,0.45)');
    g.addColorStop(1, 'rgba(255,160,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makePadTexture() {
  return makeCanvas(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#10b3a3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2b1b5a';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#e9fffb';
    ctx.lineWidth = 20;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      const x = 52 + i * 54;
      ctx.beginPath();
      ctx.moveTo(x, 38);
      ctx.lineTo(x + 36, h / 2);
      ctx.lineTo(x, h - 38);
      ctx.stroke();
    }
  });
}

function makeBannerTexture(text) {
  return makeCanvas(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#2b1b5a';
    ctx.fillRect(0, 0, w, h);
    const cell = 40;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
          ctx.fillStyle = '#fffdf7';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    // centre plaque
    const pw = 620;
    const ph = 118;
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    ctx.fillStyle = '#ffc83d';
    ctx.strokeStyle = '#2b1b5a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 34);
    ctx.fill();
    ctx.stroke();
    ctx.font = `700 78px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#2b1b5a';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, w / 2, h / 2 + 4);
    ctx.fillStyle = '#ff5c9a';
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

function makeBalloonTexture(c1, c2, c3) {
  return makeCanvas(128, 128, (ctx, w, h) => {
    const cols = [c1, c2, c3, c2, c1, c3];
    const bw = w / cols.length;
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(i * bw, 0, bw + 1, h);
    });
  });
}

function makeLabelTexture(text, isMe, color) {
  return makeCanvas(512, 112, (ctx, w, h) => {
    const label = String(text || '').toUpperCase().slice(0, 14);
    let size = 46;
    const font = (px) => `700 ${px}px ${FONT}`;
    ctx.font = font(size);
    while (ctx.measureText(label).width > 370 && size > 20) {
      size -= 2;
      ctx.font = font(size);
    }
    const tw = Math.min(ctx.measureText(label).width, 380);
    const pad = 30;
    const bw = Math.min(486, tw + pad * 2 + 26);
    const bh = 76;
    const x = (w - bw) / 2;
    const y = (h - bh) / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 34);
    ctx.fillStyle = isMe ? '#ffc83d' : '#fffdf7';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#2b1b5a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 34, h / 2, 14, 0, Math.PI * 2);
    ctx.fillStyle = color || '#ff5c9a';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.font = font(size);
    ctx.fillStyle = '#2b1b5a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 58, h / 2 + 2);
  });
}

/** Flat ribbon between lane offsets u0 and u1, raised to y. Optional alternating block colours. */
function buildRibbonGeo(u0, u1, y, colorA, colorB, blockSize) {
  const pos = [];
  const col = [];
  const idx = [];
  const cA = colorA != null ? new THREE.Color(colorA) : null;
  const cB = colorB != null ? new THREE.Color(colorB) : null;
  const cMix = cA && cB ? new THREE.Color() : null;
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = i / SAMPLES;
    const f = frameAt(t);
    for (const u of [u0, u1]) {
      pos.push((f.x + f.nx * u * TRACK_HALF_WIDTH) * S, y, (f.y + f.ny * u * TRACK_HALF_WIDTH) * S);
      if (cA && cB) {
        const block = blockSize ? Math.floor(i / blockSize) % 2 : 0;
        cMix.copy(block ? cB : cA);
        col.push(cMix.r, cMix.g, cMix.b);
      }
    }
    if (i < SAMPLES) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (cA && cB) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildCheckerGeo() {
  const cols = 16;
  const rows = 3;
  const along = 0.75;
  const pos = [];
  const col = [];
  const idx = [];
  const black = new THREE.Color(INK);
  const white = new THREE.Color(0xfffdf7);
  const f = frameAt(0);
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c <= cols; c += 1) {
      const lat = (-1 + (c / cols) * 2) * TRACK_HALF_WIDTH;
      const al = ((r / rows) - 0.5) * along;
      pos.push(
        (f.x + f.nx * lat + f.tx * al) * S,
        ROAD_Y + 0.035,
        (f.y + f.ny * lat + f.ty * al) * S
      );
      const cc = (r + c) % 2 === 0 ? white : black;
      col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ kart factory */

function createKartKit() {
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 12);
  wheelGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.3, 1.3, 8);
  flameGeo.rotateZ(Math.PI / 2);
  return {
    body: new THREE.BoxGeometry(2.3, 0.52, 1.28),
    nose: new THREE.BoxGeometry(0.85, 0.34, 1.0),
    cabin: new THREE.BoxGeometry(0.95, 0.5, 0.92),
    spoiler: new THREE.BoxGeometry(0.22, 0.1, 1.4),
    strut: new THREE.BoxGeometry(0.14, 0.4, 0.14),
    wheel: wheelGeo,
    head: new THREE.SphereGeometry(0.36, 14, 10),
    cap: new THREE.SphereGeometry(0.43, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    flame: flameGeo,
    blob: new THREE.CircleGeometry(1.3, 18),
  };
}

function createKart(kit, car, isMe, labelMode, shared) {
  const group = new THREE.Group();
  const color = new THREE.Color(car.color || '#ff5c9a');
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.12, emissive: color, emissiveIntensity: 0.08 });
  const smat = (key, make) => {
    if (!shared[key]) shared[key] = make();
    return shared[key];
  };
  const wheelMat = smat('wheel', () => new THREE.MeshStandardMaterial({ color: 0x241744, roughness: 0.8 }));
  const inkMat = smat('ink', () => new THREE.MeshStandardMaterial({ color: 0x2b1b5a, roughness: 0.7 }));
  const headMat = smat('head', () => new THREE.MeshStandardMaterial({ color: 0xffd9a8, roughness: 0.7 }));
  const whiteMat = smat('white', () => new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.6 }));
  const blobMat = smat('blob', () => new THREE.MeshBasicMaterial({ color: 0x1a0f3a, transparent: true, opacity: 0.22, depthWrite: false }));

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };

  add(kit.body, bodyMat, 0, 0.62, 0);
  add(kit.nose, bodyMat, 1.16, 0.52, 0);
  add(kit.nose, whiteMat, 1.42, 0.52, 0).scale.set(0.2, 1.15, 1.15);
  add(kit.cabin, inkMat, -0.32, 1.0, 0);
  add(kit.spoiler, bodyMat, -1.24, 1.14, 0);
  add(kit.strut, inkMat, -1.18, 0.92, 0.46);
  add(kit.strut, inkMat, -1.18, 0.92, -0.46);
  add(kit.head, headMat, -0.3, 1.44, 0);
  add(kit.cap, bodyMat, -0.3, 1.5, 0);

  const wheels = [];
  for (const [wx, wz] of [
    [0.84, 0.74],
    [0.84, -0.74],
    [-0.84, 0.74],
    [-0.84, -0.74],
  ]) {
    const w = add(kit.wheel, wheelMat, wx, 0.44, wz);
    wheels.push(w);
  }

  const flameMat = new THREE.MeshBasicMaterial({ color: 0x5fd0ff, transparent: true, opacity: 0.95 });
  const flame = add(kit.flame, flameMat, -1.95, 0.62, 0);
  flame.visible = false;

  const blob = add(kit.blob, blobMat, 0, 0.02, 0);
  blob.rotation.x = -Math.PI / 2;

  // Name pill above the kart (host sees every kart, phone sees the others).
  let label = null;
  if (labelMode && (labelMode === 'all' || !isMe)) {
    const tex = makeLabelTexture(isMe ? 'YOU' : car.name, isMe, car.color);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    label = new THREE.Sprite(mat);
    label.center.set(0.5, 0.5);
    const w = labelMode === 'all' ? 4.4 : 3.0;
    label.scale.set(w, w * 0.22, 1);
    label.position.set(0, 3.0, 0);
    group.add(label);
  }

  return { group, wheels, flame, flameMat, label, bodyMat, ownColor: color };
}

/* ------------------------------------------------------------------ main view */

export function createRaceView(mount, opts = {}) {
  const mode = opts.mode === 'host' ? 'host' : 'player';
  const meId = opts.meId || null;

  const showFallback = (text) => {
    let el = mount.querySelector('.rg-gl-fallback');
    if (!el) {
      el = document.createElement('div');
      el.className = 'rg-gl-fallback';
      mount.appendChild(el);
    }
    el.textContent = text;
    el.style.display = 'flex';
    return el;
  };
  const hideFallback = () => {
    const el = mount.querySelector('.rg-gl-fallback');
    if (el) el.style.display = 'none';
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    showFallback('This browser could not start 3D, so the race cannot draw. Try another browser.');
    return { ok: false, render() {}, resize() {}, dispose() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mode === 'host' ? 1.6 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', opts.label || 'Turbo Dash 3D race track');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';
  mount.appendChild(canvas);

  let contextLost = false;
  const onLost = (event) => {
    event.preventDefault();
    contextLost = true;
    showFallback('The 3D view flickered. Waiting for it to come back…');
  };
  const onRestored = () => {
    contextLost = false;
    hideFallback();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  /* ---------------- scene + lights */
  const scene = new THREE.Scene();
  const skyTex = makeSkyTexture();
  scene.background = skyTex;
  scene.fog = new THREE.Fog(0xffa98a, 130, 430);

  const hemi = new THREE.HemisphereLight(0xfff2ff, 0x7bc62d, 1.35);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.5);
  sunLight.position.set(70, 110, 50);
  scene.add(sunLight);
  const rim = new THREE.DirectionalLight(0xff8ad0, 0.7);
  rim.position.set(-80, 40, -70);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(mode === 'host' ? 50 : 62, 16 / 9, 0.4, 900);
  scene.add(camera);

  /* ---------------- world: ground, track, finish */
  const world = new THREE.Group();
  scene.add(world);

  const groundMat = new THREE.MeshStandardMaterial({ color: 0x86cf4e, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(340, 56), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  world.add(ground);

  // Soft colour patches on the grass for depth.
  const patchCols = [0x9be05e, 0x74bf45, 0xa7e86a, 0x8ad957];
  const patchGeo = new THREE.CircleGeometry(1, 22);
  for (let i = 0; i < 26; i += 1) {
    const rnd = seeded(500 + i * 17);
    const t = rnd();
    const side = rnd() < 0.5 ? 1 : -1;
    const dist = HALF + 12 + rnd() * 55;
    const p = trackPoint(t, 0);
    const patch = new THREE.Mesh(
      patchGeo,
      new THREE.MeshStandardMaterial({ color: patchCols[i % patchCols.length], roughness: 1 })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(p.x + p.nx * side * dist, -0.1, p.z + p.nz * side * dist);
    patch.scale.set(6 + rnd() * 12, 6 + rnd() * 12, 1);
    world.add(patch);
  }

  // Road, curbs, lane lines, dashes.
  const road = new THREE.Mesh(
    buildRibbonGeo(-1, 1, ROAD_Y, null, null),
    new THREE.MeshStandardMaterial({ color: ROAD_COLOR, roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide })
  );
  world.add(road);

  const curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  world.add(new THREE.Mesh(buildRibbonGeo(1.0, 1.16, 0.26, CURB_A, CURB_B, 4), curbMat));
  world.add(new THREE.Mesh(buildRibbonGeo(-1.0, -1.16, 0.26, CURB_B, CURB_A, 4), curbMat));

  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfffdf7, side: THREE.DoubleSide });
  world.add(new THREE.Mesh(buildRibbonGeo(0.9, 0.94, ROAD_Y + 0.02, null, null), edgeMat));
  world.add(new THREE.Mesh(buildRibbonGeo(-0.94, -0.9, ROAD_Y + 0.02, null, null), edgeMat));

  // dashed centre line
  {
    const pos = [];
    const idx = [];
    let v = 0;
    for (let i = 0; i < SAMPLES; i += 5) {
      const t0 = i / SAMPLES;
      const t1 = (i + 2.2) / SAMPLES;
      const f0 = frameAt(t0);
      const f1 = frameAt(t1);
      for (const f of [f0, f1]) {
        for (const u of [-0.045, 0.045]) {
          pos.push((f.x + f.nx * u * TRACK_HALF_WIDTH) * S, ROAD_Y + 0.025, (f.y + f.ny * u * TRACK_HALF_WIDTH) * S);
        }
      }
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      v += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const dashes = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfffdf7, side: THREE.DoubleSide }));
    world.add(dashes);
  }

  // Checkered start / finish strip on the road.
  world.add(
    new THREE.Mesh(
      buildCheckerGeo(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    )
  );

  // Start / finish arch with banner.
  {
    const f0 = frameAt(0);
    const archMat = new THREE.MeshStandardMaterial({ color: 0x2b1b5a, roughness: 0.6 });
    const postGeo = new THREE.CylinderGeometry(0.45, 0.55, 7.4, 12);
    const across = 2 * HALF + 3.4;
    for (const side of [-1, 1]) {
      const px = (f0.x + f0.nx * side * (TRACK_HALF_WIDTH + 34)) * S;
      const pz = (f0.y + f0.ny * side * (TRACK_HALF_WIDTH + 34)) * S;
      const post = new THREE.Mesh(postGeo, archMat);
      post.position.set(px, 3.7, pz);
      world.add(post);
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.4, emissive: 0xffc83d, emissiveIntensity: 0.25 })
      );
      knob.position.set(post.position.x, 7.7, post.position.z);
      world.add(knob);
    }
    const bannerTex = makeBannerTexture('TURBO DASH');
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(across, across * 0.16), bannerMat);
    banner.position.set(f0.x * S, 6.5, f0.y * S);
    // Face the oncoming karts so the title reads the right way round.
    banner.rotation.y = Math.atan2(-f0.tx, -f0.ty);
    world.add(banner);
  }

  /* ---------------- scenery: hills, trees, clouds, balloons, sun */
  {
    const rnd = seeded(2207);
    const hillCols = [0x9be05e, 0x69c7b0, 0xf59ac4, 0x8f7bf0, 0xffc06b];
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + rnd() * 0.4;
      const r = 150 + rnd() * 90;
      const h = 14 + rnd() * 24;
      const rad = 26 + rnd() * 28;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 7),
        new THREE.MeshStandardMaterial({ color: hillCols[i % hillCols.length], roughness: 0.95, flatShading: true })
      );
      hill.position.set(Math.cos(a) * r, h / 2 - 1.5, Math.sin(a) * r * 0.86);
      hill.rotation.y = rnd() * 3;
      world.add(hill);
    }
  }

  // Trees (instanced trunks + canopies).
  {
    const rnd = seeded(8811);
    const COUNT = 90;
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.44, 2.1, 7);
    const canopyGeo = new THREE.ConeGeometry(1.7, 4.0, 8);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.9 }), COUNT);
    const canopies = new THREE.InstancedMesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      COUNT
    );
    const canopyCols = ['#2fb87a', '#7bc62d', '#ff5c9a', '#11b5a4', '#ffc83d', '#3fa9ff', '#9b5de5'].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    for (let i = 0; i < COUNT; i += 1) {
      const t = rnd();
      const side = rnd() < 0.5 ? 1 : -1;
      const dist = HALF + 6 + rnd() * 38;
      const p = trackPoint(t, 0);
      const x = p.x + p.nx * side * dist;
      const z = p.z + p.nz * side * dist;
      const s = 0.85 + rnd() * 0.9;
      m.compose(new THREE.Vector3(x, 1.05 * s, z), q, sc.set(s, s, s));
      trunks.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(x, 4.4 * s, z), q, sc.set(s, s, s));
      canopies.setMatrixAt(i, m);
      canopies.setColorAt(i, canopyCols[i % canopyCols.length]);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    world.add(trunks, canopies);
  }

  // Clouds.
  const clouds = [];
  {
    const rnd = seeded(31337);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffe9f4, emissiveIntensity: 0.28, fog: false });
    const puff = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 9; i += 1) {
      const g = new THREE.Group();
      const n = 3 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j += 1) {
        const s = 4.5 + rnd() * 4.5;
        const mesh = new THREE.Mesh(puff, cloudMat);
        mesh.position.set((j - n / 2) * 5.2, rnd() * 2, (rnd() - 0.5) * 5);
        mesh.scale.set(s * 1.25, s, s);
        g.add(mesh);
      }
      const a = rnd() * Math.PI * 2;
      const r = 70 + rnd() * 130;
      g.position.set(Math.cos(a) * r, 44 + rnd() * 26, Math.sin(a) * r);
      g.userData = { baseX: g.position.x, phase: rnd() * 6, speed: 0.5 + rnd() };
      world.add(g);
      clouds.push(g);
    }
  }

  // Hot-air balloons.
  const balloons = [];
  {
    const rnd = seeded(4242);
    const palettes = [
      ['#ff5c9a', '#fffdf7', '#ffc83d'],
      ['#11b5a4', '#fffdf7', '#3fa9ff'],
      ['#ff7a3d', '#fffdf7', '#9b5de5'],
      ['#7bc62d', '#fffdf7', '#ff5c9a'],
    ];
    const sphere = new THREE.SphereGeometry(3.2, 18, 14);
    const basket = new THREE.BoxGeometry(1.5, 1.0, 1.5);
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x9a6239, roughness: 0.9 });
    for (let i = 0; i < 4; i += 1) {
      const g = new THREE.Group();
      const pal = palettes[i % palettes.length];
      const tex = makeBalloonTexture(pal[0], pal[1], pal[2]);
      const env = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
      env.scale.set(1, 1.18, 1);
      env.position.y = 5;
      g.add(env);
      const b = new THREE.Mesh(basket, basketMat);
      b.position.y = 0;
      g.add(b);
      const a = rnd() * Math.PI * 2;
      const r = 100 + rnd() * 70;
      g.position.set(Math.cos(a) * r, 26 + rnd() * 16, Math.sin(a) * r);
      g.userData = { baseY: g.position.y, phase: rnd() * 6 };
      world.add(g);
      balloons.push(g);
    }
  }

  // Glowing sun sprite far away.
  {
    const sun = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeSunTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false })
    );
    sun.scale.set(150, 150, 1);
    sun.position.set(-150, 110, -210);
    scene.add(sun);
  }

  /* ---------------- track items: boost pads + cones */
  const padTex = makePadTexture();
  const padGeo = new THREE.PlaneGeometry(3.6, 2.3);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({
    map: padTex,
    emissive: 0x16c9b8,
    emissiveIntensity: 0.55,
    roughness: 0.4,
    metalness: 0.1,
  });
  const coneGeo = new THREE.ConeGeometry(0.48, 1.15, 12);
  const baseGeo = new THREE.BoxGeometry(1.05, 0.14, 1.05);
  const ringGeo = new THREE.TorusGeometry(0.27, 0.075, 8, 16);
  ringGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff7a3d, roughness: 0.45, emissive: 0xff5a1a, emissiveIntensity: 0.2 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x2b1b5a, roughness: 0.6 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.4 });

  const itemViews = new Map();
  let itemsSeen = '';
  function syncItems(items) {
    const sig = (items || []).map((it) => `${it.kind}${it.t.toFixed(3)}${it.u.toFixed(2)}`).join('|');
    if (sig === itemsSeen) return;
    itemsSeen = sig;
    for (const v of itemViews.values()) world.remove(v);
    itemViews.clear();
    for (const item of items || []) {
      const p = trackPoint(item.t, item.u);
      if (item.kind === 'boost') {
        const m = new THREE.Mesh(padGeo, padMat);
        m.position.set(p.x, ROAD_Y + 0.045, p.z);
        m.rotation.y = -p.heading;
        m.userData.itemId = item.id;
        world.add(m);
        itemViews.set(item.id, m);
      } else {
        const g = new THREE.Group();
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.y = 0.72;
        const base = new THREE.Mesh(baseGeo, coneBaseMat);
        base.position.y = 0.1;
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.66;
        g.add(cone, base, ring);
        g.position.set(p.x, 0.03, p.z);
        g.rotation.y = -p.heading;
        world.add(g);
        itemViews.set(item.id, g);
      }
    }
  }

  /* ---------------- karts */
  const kit = createKartKit();
  const labelMode = mode === 'host' ? 'all' : 'others';
  const kartViews = new Map();
  const sharedMats = {};

  function syncKarts(cars) {
    if (!Array.isArray(cars)) return;
    const alive = new Set();
    for (const car of cars) {
      alive.add(car.id);
      if (!kartViews.has(car.id)) {
        const kv = createKart(kit, car, car.id === meId, labelMode, sharedMats);
        scene.add(kv.group);
        kartViews.set(car.id, kv);
      }
    }
    for (const [id, kv] of [...kartViews]) {
      if (!alive.has(id)) {
        // A new round can send a different roster; drop stale karts.
        scene.remove(kv.group);
        kv.group.traverse((o) => {
          if (o.isSprite && o.material) {
            if (o.material.map) o.material.map.dispose();
            o.material.dispose();
          }
        });
        kv.flameMat.dispose();
        kartViews.delete(id);
      }
    }
  }

  /* ---------------- interpolation */
  const display = new Map();
  function updateDisplay(state, dt) {
    const cars = state?.cars;
    if (!Array.isArray(cars)) return;
    const k = 1 - Math.exp(-dt * 16);
    for (const car of cars) {
      const p = trackPoint(car.t, car.u);
      let e = display.get(car.id);
      if (!e) {
        e = { x: p.x, z: p.z, tx: p.tx, tz: p.tz, yaw: -p.heading, prevU: car.u, tilt: 0, spin: 0, prevT: car.t };
        display.set(car.id, e);
      } else {
        e.x += (p.x - e.x) * k;
        e.z += (p.z - e.z) * k;
        const tk = 1 - Math.exp(-dt * 10);
        e.tx += (p.tx - e.tx) * tk;
        e.tz += (p.tz - e.tz) * tk;
        const tl = Math.hypot(e.tx, e.tz) || 1;
        e.tx /= tl;
        e.tz /= tl;
        e.yaw = -Math.atan2(e.tz, e.tx);
        const du = (car.u - e.prevU) / Math.max(dt, 0.001);
        e.tilt += (clamp(du * 0.06, -0.2, 0.2) - e.tilt) * (1 - Math.exp(-dt * 8));
        e.prevU = car.u;
        let dtStep = car.t - e.prevT;
        if (dtStep < -0.5) dtStep = 0; // wrapped after finishing
        if (dtStep > 0) e.spin += dtStep * 900;
        e.prevT = car.t;
      }
    }
    for (const id of [...display.keys()]) {
      if (!cars.some((c) => c.id === id)) display.delete(id);
    }
  }

  /* ---------------- cameras */
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camReady = false;
  let curFov = camera.fov;
  const tmpV = new THREE.Vector3();
  const tmpL = new THREE.Vector3();

  function updateHostCamera(state, cars, dt, time) {
    if (!cars.length) return;
    // Anchor on the mean of the pack so every kart stays in view.
    let cx = 0;
    let cz = 0;
    let n = 0;
    let leader = cars[0];
    for (const c of cars) {
      const d = display.get(c.id);
      if (!d) continue;
      cx += d.x;
      cz += d.z;
      n += 1;
      if ((c.t || 0) > (leader.t || 0)) leader = c;
    }
    if (!n) return;
    // Chase the race leader so the front kart is always on screen.
    const ld = display.get(leader.id);
    if (ld) {
      cx = ld.x;
      cz = ld.z;
    } else {
      cx /= n;
      cz /= n;
    }
    const lp = trackPoint(clamp(leader.t || 0, 0, 1), 0);
    let tx = lp.tx;
    let tz = lp.tz;
    let nx = lp.nx;
    let nz = lp.nz;
    const countdown = state?.phase === 'countdown';
    // Gentle orbit during the countdown so the grid looks alive.
    if (countdown) {
      const ang = (time || 0) * 0.22;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const rtx = tx * cs - tz * sn;
      const rtz = tx * sn + tz * cs;
      tx = rtx;
      tz = rtz;
      nx = -tz;
      nz = tx;
    }
    const back = countdown ? 52 : 46;
    const up = countdown ? 36 : 30;
    const side = countdown ? 22 : 9;
    tmpV.set(cx - tx * back + nx * side, up, cz - tz * back + nz * side);
    tmpL.set(cx + tx * 6, 1.2, cz + tz * 6);
    if (!camReady) {
      camPos.copy(tmpV);
      camLook.copy(tmpL);
      camReady = true;
    } else {
      const kp = 1 - Math.exp(-dt * 3.4);
      const kl = 1 - Math.exp(-dt * 5);
      camPos.lerp(tmpV, kp);
      camLook.lerp(tmpL, kl);
    }
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - 50) > 0.05) {
      camera.fov = 50;
      camera.updateProjectionMatrix();
    }
  }

  function updatePlayerCamera(state, cars, dt, time) {
    if (!cars.length) return;
    const own = cars.find((c) => c.id === meId) || cars[0];
    const d = display.get(own.id);
    if (!d) return;
    const speedFrac = Math.min(1, (own.speed || 0) / 610);
    const countdown = state?.phase === 'countdown';
    const finished = own.finished;
    const back = countdown ? 10.5 : 7.4;
    const up = countdown ? 5.4 : 3.35;
    if (finished) {
      // Slow victory orbit once the player crosses the line.
      const a = time * 0.7;
      tmpV.set(d.x - Math.cos(a) * 7.5, 3.4, d.z - Math.sin(a) * 7.5);
      tmpL.set(d.x, 1.1, d.z);
    } else {
      tmpV.set(d.x - d.tx * back, up, d.z - d.tz * back);
      tmpL.set(d.x + d.tx * 5.2, 1.15, d.z + d.tz * 5.2);
    }
    if (!camReady) {
      camPos.copy(tmpV);
      camLook.copy(tmpL);
      camReady = true;
    } else {
      const kp = 1 - Math.exp(-dt * (finished ? 3 : 9));
      const kl = 1 - Math.exp(-dt * 12);
      camPos.lerp(tmpV, kp);
      camLook.lerp(tmpL, kl);
    }
    camera.position.copy(camPos);
    // Lean the horizon a touch when steering hard (boost adds a tiny shake).
    const roll = -d.tilt * 0.5;
    const shake = own.boosting ? Math.sin((time || 0) * 47) * 0.03 : 0;
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.position.y += shake;
    camera.lookAt(camLook);
    const targetFov = finished ? 56 : 60 + speedFrac * 16 + (own.boosting ? 5 : 0);
    curFov += (targetFov - curFov) * (1 - Math.exp(-dt * 4));
    if (Math.abs(curFov - camera.fov) > 0.03) {
      camera.fov = curFov;
      camera.updateProjectionMatrix();
    }
  }

  /* ---------------- per-frame state → scene */
  function render(state, dt, time) {
    if (contextLost || renderer.getContext().isContextLost()) return;
    const cars = Array.isArray(state?.cars) ? state.cars : [];
    syncItems(state?.items);
    syncKarts(cars);
    updateDisplay(state, dt);

    const tNow = time || 0;
    for (const car of cars) {
      const kv = kartViews.get(car.id);
      const d = display.get(car.id);
      if (!kv || !d) continue;
      const g = kv.group;
      g.position.set(d.x, ROAD_Y + 0.03, d.z);
      g.rotation.y = d.yaw;
      // Lean into the turn, bounce on the throttle, wobble when stunned.
      const lean = d.tilt * 0.55;
      const stunWob = car.stun > 0 ? Math.sin(tNow * 36) * 0.22 * Math.min(1, car.stun / 0.6) : 0;
      g.rotation.z = lean + stunWob;
      const bob = car.boosting ? Math.sin(tNow * 32 + d.x) * 0.05 : Math.sin(tNow * 9 + d.z) * 0.015;
      g.position.y = ROAD_Y + 0.03 + bob;
      g.visible = !car.offline || car.id === meId;

      // Wheels roll with distance; front wheels also turn with steering.
      for (let i = 0; i < kv.wheels.length; i += 1) {
        const w = kv.wheels[i];
        w.rotation.z = -d.spin;
        if (i < 2) w.rotation.y = -d.tilt * 1.5;
      }

      // Exhaust flame while boosting (or a small puff at speed).
      const flameOn = Boolean(car.boosting) && car.speed > 40;
      kv.flame.visible = flameOn;
      if (flameOn) {
        const f = 0.9 + Math.sin(tNow * 44 + d.x * 3) * 0.22;
        kv.flame.scale.set(f, 1, 1);
        kv.flameMat.color.set(car.boosting ? 0x5fd0ff : 0xffc83d);
      }
      if (kv.label) {
        kv.label.position.y = 3.0 + Math.sin(tNow * 4 + d.z) * 0.06;
      }
      if (kv.bodyMat) kv.bodyMat.emissiveIntensity = car.boosting ? 0.4 : 0.08;
    }

    // Animate pads, cones and scenery.
    for (const item of state?.items || []) {
      const v = itemViews.get(item.id);
      if (!v) continue;
      if (item.kind === 'boost') {
        const pulse = 0.86 + 0.14 * Math.sin(tNow * 5 + item.id * 1.3);
        v.scale.set(pulse, 1, pulse);
        v.position.y = ROAD_Y + 0.05 + Math.sin(tNow * 4 + item.id) * 0.02;
      }
    }
    for (const c of clouds) {
      c.position.x = c.userData.baseX + Math.sin(tNow * 0.05 * c.userData.speed + c.userData.phase) * 14;
    }
    for (const b of balloons) {
      b.position.y = b.userData.baseY + Math.sin(tNow * 0.5 + b.userData.phase) * 2.2;
      b.rotation.y = Math.sin(tNow * 0.2 + b.userData.phase) * 0.3;
    }

    if (mode === 'host') updateHostCamera(state, cars, dt, tNow);
    else updatePlayerCamera(state, cars, dt, tNow);

    renderer.render(scene, camera);
  }

  /* ---------------- sizing */
  function resize() {
    const w = Math.max(1, mount.clientWidth || 1);
    const h = Math.max(1, mount.clientHeight || 1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(resize);
    ro.observe(mount);
  }
  window.addEventListener('resize', resize);

  function dispose() {
    if (ro) ro.disconnect();
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
    skyTex.dispose();
    padTex.dispose();
    renderer.dispose();
    if (canvas.parentNode === mount) mount.removeChild(canvas);
    const el = mount.querySelector('.rg-gl-fallback');
    if (el) el.remove();
  }

  return { ok: true, render, resize, dispose };
}

export default createRaceView;
