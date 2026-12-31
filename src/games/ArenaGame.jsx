import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import Joystick from '../components/Joystick.jsx';
import './arena.css';

const BOUNDS = 26.2;
const EYE = 1.7;
const PILLAR_RADIUS = 1.3;
const PLAYER_RADIUS = 0.55;
const WALK_SPEED = 7.5;
const JUMP_SPEED = 6.5;
const GRAVITY = 18;
const SENSITIVITY = 0.0022;
const TOUCH_SENS = 0.0062;
const ARENA_SIZE = BOUNDS * 2;
const MAX_PITCH = 1.35;

// Must match the server's pillar list.
const PILLARS = [
  [-10, -8], [10, -8], [-10, 8], [10, 8],
  [0, 0], [-17, 0], [17, 0], [0, -15], [0, 15],
];
const PILLAR_ACCENTS = ['#FF5C9A', '#11B5A4', '#FFC83D', '#6C4CF1', '#FF7A3D', '#3FA9FF'];
const CONFETTI_COLORS = ['#FF5C9A', '#FFC83D', '#11B5A4', '#6C4CF1', '#FF7A3D', '#3FA9FF'];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function makeLabelSprite(text, color) {
  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 96;
  const ctx = cvs.getContext('2d');
  const label = String(text || '').toUpperCase();
  let fontSize = 38;
  const font = (px) => `600 ${px}px Fredoka, Nunito, sans-serif`;
  ctx.font = font(fontSize);
  while (ctx.measureText(label).width > 436 && fontSize > 18) {
    fontSize -= 2;
    ctx.font = font(fontSize);
  }
  const textW = Math.min(ctx.measureText(label).width, 440);
  const padX = 28;
  const w = Math.min(500, textW + padX * 2);
  const h = 72;
  const x = (512 - w) / 2;
  const y = 12;
  const r = 26;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#2B1B5A';
  ctx.stroke();
  ctx.font = font(fontSize);
  ctx.fillStyle = '#2B1B5A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, y + h / 2 + 2);
  // Small colour dot on the left of the pill.
  ctx.beginPath();
  ctx.arc(x + 6, y + h / 2, 3, 0, Math.PI * 2);
  ctx.fillStyle = color || '#FF5C9A';
  ctx.fill();

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.4, 0.64, 1);
  return sprite;
}

function disposeScene(scene) {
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
  scene.clear();
}

export default function ArenaGame({ room, me, state, send }) {
  const mountRef = useRef(null);
  const canvasRef = useRef(null);
  const crosshairRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sendRef = useRef(send);
  sendRef.current = send;
  const meRef = useRef(me);
  meRef.current = me;
  // Touch controller state, shared with the render loop.
  const touchRef = useRef({ moveX: 0, moveY: 0, fire: false, jump: false });
  const apiRef = useRef({ shoot: null });

  const [locked, setLocked] = useState(false);
  const [lockError, setLockError] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [touchOnly] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;
  });

  const requestLock = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLockError(false);
    try {
      const res = canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => setLockError(true));
      }
    } catch {
      setLockError(true);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setShowIntro(false), 3200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const myId = meRef.current.id;
    const initMe = stateRef.current?.combatants?.find((c) => c.id === myId);
    const touchMode = window.matchMedia
      ? window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches
      : false;
    const touch = touchRef.current;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      const fallback = document.createElement('div');
      fallback.className = 'arena-gl-fallback';
      fallback.textContent = 'This browser could not start 3D, so Laser Tag cannot draw the arena. Try another browser.';
      mount.appendChild(fallback);
      return () => fallback.remove();
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 800, mount.clientHeight || 500, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const canvas = renderer.domElement;
    canvas.className = 'arena-canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    mount.appendChild(canvas);
    canvasRef.current = canvas;

    // ------------------------------------------------------------------ scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffe9c4);
    scene.fog = new THREE.Fog(0xffe9c4, 60, 190);

    const camera = new THREE.PerspectiveCamera(75, (mount.clientWidth || 800) / (mount.clientHeight || 500), 0.08, 420);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xffd9a8, 1.15);
    scene.add(hemi);
    const keyLight = new THREE.PointLight(0xffc83d, 180, 130, 1.2);
    keyLight.position.set(10, 22, 8);
    scene.add(keyLight);
    const pinkLight = new THREE.PointLight(0xff5c9a, 130, 90, 1.4);
    pinkLight.position.set(-20, 8, -20);
    scene.add(pinkLight);
    const tealLight = new THREE.PointLight(0x11b5a4, 130, 90, 1.4);
    tealLight.position.set(20, 8, 20);
    scene.add(tealLight);

    // Party confetti floating far beyond the platform.
    const confettiCount = 340;
    const confettiPos = new Float32Array(confettiCount * 3);
    const confettiCol = new Float32Array(confettiCount * 3);
    const baseCols = CONFETTI_COLORS.map((c) => new THREE.Color(c));
    for (let i = 0; i < confettiCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const radius = 72 + Math.random() * 95;
      confettiPos[i * 3] = Math.cos(theta) * radius;
      confettiPos[i * 3 + 1] = 5 + Math.random() * 60;
      confettiPos[i * 3 + 2] = Math.sin(theta) * radius;
      const col = baseCols[i % baseCols.length];
      confettiCol[i * 3] = col.r;
      confettiCol[i * 3 + 1] = col.g;
      confettiCol[i * 3 + 2] = col.b;
    }
    const confettiGeo = new THREE.BufferGeometry();
    confettiGeo.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
    confettiGeo.setAttribute('color', new THREE.BufferAttribute(confettiCol, 3));
    const confettiMat = new THREE.PointsMaterial({
      size: 1.7, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, fog: false,
    });
    const confettiCloud = new THREE.Points(confettiGeo, confettiMat);
    scene.add(confettiCloud);

    // Floor — sunny sand with a soft dotted grid.
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xf3ecff, roughness: 0.85, metalness: 0.02 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const gridPts = [];
    const half = ARENA_SIZE / 2;
    for (let v = -half; v <= half; v += 4) {
      gridPts.push(v, 0.02, -half, v, 0.02, half);
      gridPts.push(-half, 0.02, v, half, 0.02, v);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
    const gridMat = new THREE.LineBasicMaterial({ color: 0x6c4cf1, transparent: true, opacity: 0.26, depthWrite: false });
    scene.add(new THREE.LineSegments(gridGeo, gridMat));

    // Centre ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x11b5a4, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide,
    });
    const centreRing = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.5, 64), ringMat);
    centreRing.rotation.x = -Math.PI / 2;
    centreRing.position.y = 0.03;
    scene.add(centreRing);

    // Edge walls
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xff5c9a, emissive: 0xff5c9a, emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.1,
    });
    const railH = 0.55;
    const railT = 0.35;
    const railDefs = [
      [ARENA_SIZE + railT, railH, railT, 0, railH / 2, half],
      [ARENA_SIZE + railT, railH, railT, 0, railH / 2, -half],
      [railT, railH, ARENA_SIZE + railT, half, railH / 2, 0],
      [railT, railH, ARENA_SIZE + railT, -half, railH / 2, 0],
    ];
    for (const [w, h, d, x, y, z] of railDefs) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
      rail.position.set(x, y, z);
      scene.add(rail);
    }

    // Pillars — white blocks with candy-coloured rings.
    PILLARS.forEach(([px, pz], idx) => {
      const accent = new THREE.Color(PILLAR_ACCENTS[idx % PILLAR_ACCENTS.length]);
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xfffdf7, roughness: 0.7, metalness: 0.05, emissive: 0xe9e1ff, emissiveIntensity: 0.25,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: accent, emissive: accent, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.1,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(PILLAR_RADIUS, PILLAR_RADIUS, 5.2, 20), bodyMat);
      body.position.y = 2.6;
      group.add(body);
      for (const y of [0.65, 2.6, 4.55]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(PILLAR_RADIUS + 0.03, 0.075, 8, 30), trimMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
        group.add(band);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(PILLAR_RADIUS + 0.08, PILLAR_RADIUS + 0.08, 0.22, 20), trimMat);
      cap.position.y = 5.22;
      group.add(cap);

      const haloMat = new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.CircleGeometry(PILLAR_RADIUS + 0.85, 36), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.035;
      group.add(halo);

      group.position.set(px, 0, pz);
      scene.add(group);
    });

    // First-person blaster view model
    const gun = new THREE.Group();
    const gunBodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a7a, metalness: 0.45, roughness: 0.4, emissive: 0x1b1240, emissiveIntensity: 0.25,
    });
    const gunTrimMat = new THREE.MeshStandardMaterial({
      color: 0xffc83d, emissive: 0xffc83d, emissiveIntensity: 1.1, roughness: 0.35, metalness: 0.15,
    });
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.5), gunBodyMat);
    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.046, 0.42, 10), gunTrimMat);
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, 0.025, -0.43);
    const gunFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.3), gunTrimMat);
    gunFin.position.set(0, 0.115, 0.02);
    const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.14), gunBodyMat);
    gunGrip.position.set(0, -0.14, 0.14);
    gunGrip.rotation.x = 0.25;
    gun.add(gunBody, gunBarrel, gunFin, gunGrip);
    gun.position.set(0.3, -0.27, -0.6);
    gun.rotation.set(0.03, -0.06, 0);
    camera.add(gun);
    const muzzleMat = new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    });
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), muzzleMat);
    muzzle.position.set(0, 0.025, -0.7);
    muzzle.visible = false;
    gun.add(muzzle);

    // ------------------------------------------------------------------ input state
    const p = {
      x: initMe?.x ?? 0,
      y: initMe?.y ?? 0,
      z: initMe?.z ?? -22,
      vy: 0,
      yaw: initMe?.yaw ?? Math.PI,
      pitch: initMe?.pitch ?? 0,
      grounded: (initMe?.y ?? 0) <= 0.01,
      lastAlive: initMe?.alive ?? true,
      lastShot: 0,
      mouseDown: false,
      moveAcc: 0,
      recoil: 0,
      kick: 0,
      gunBob: 0,
      tilt: 0,
    };
    let aliveNow = p.lastAlive;
    let syncedOnce = Boolean(initMe);
    let muzzleFlash = 0;
    const keys = Object.create(null);

    const isLockedNow = () => document.pointerLockElement === canvas;
    const isTyping = (e) => {
      const t = e.target;
      return Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
    };

    const tryShoot = () => {
      if (!aliveNow) return;
      const now = performance.now();
      // Local limiter mirrors the server's 0.28 s fire cooldown so muzzle flash and beams stay in step.
      if (now - p.lastShot < 290) return;
      const meNow = stateRef.current?.combatants?.find((c) => c.id === myId);
      if (meNow && meNow.fireCooldown > 0.06) return;
      p.lastShot = now;
      sendRef.current({ type: 'shoot' });
      p.recoil = Math.min(0.08, p.recoil + 0.04);
      p.kick = 1;
      muzzleFlash = 1;
    };
    apiRef.current = { shoot: tryShoot };

    const onKeyDown = (e) => {
      if (isTyping(e)) return;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
      ) {
        e.preventDefault();
      }
      keys[e.code] = true;
      if (e.code === 'Space' && aliveNow && p.grounded) {
        p.vy = JUMP_SPEED;
        p.grounded = false;
      }
    };
    const onKeyUp = (e) => {
      keys[e.code] = false;
    };
    const onMouseMove = (e) => {
      if (!isLockedNow()) return;
      p.yaw -= e.movementX * SENSITIVITY;
      p.pitch = clamp(p.pitch - e.movementY * SENSITIVITY, -MAX_PITCH, MAX_PITCH);
    };
    const onMouseDown = (e) => {
      if (e.button !== 0 || !isLockedNow()) return;
      p.mouseDown = true;
      tryShoot();
    };
    const onMouseUp = (e) => {
      if (e.button === 0) p.mouseDown = false;
    };
    const onBlur = () => {
      p.mouseDown = false;
      for (const k of Object.keys(keys)) keys[k] = false;
      touch.fire = false;
      touch.moveX = 0;
      touch.moveY = 0;
    };
    const onContextMenu = (e) => e.preventDefault();
    const onLockChange = () => {
      const isLocked = isLockedNow();
      setLocked(isLocked);
      if (!isLocked) p.mouseDown = false;
    };
    const onLockError = () => setLockError(true);
    const onCanvasClick = () => {
      if (touchMode) return;
      if (!isLockedNow() && !document.pointerLockElement) requestLock();
    };

    // Touch look-drag: swipe anywhere on the 3D view to turn.
    let dragId = null;
    let dragX = 0;
    let dragY = 0;
    const onPointerDown = (e) => {
      if (e.pointerType === 'mouse' || touchMode === false) return;
      dragId = e.pointerId;
      dragX = e.clientX;
      dragY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* capture can be unavailable */
      }
    };
    const onPointerMove = (e) => {
      if (e.pointerId !== dragId) return;
      const dx = e.clientX - dragX;
      const dy = e.clientY - dragY;
      dragX = e.clientX;
      dragY = e.clientY;
      p.yaw -= dx * TOUCH_SENS;
      p.pitch = clamp(p.pitch - dy * TOUCH_SENS, -MAX_PITCH, MAX_PITCH);
    };
    const onPointerUp = (e) => {
      if (e.pointerId === dragId) dragId = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('click', onCanvasClick);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);

    // ------------------------------------------------------------------ remotes + beams
    const remotes = new Map();
    const beams = [];
    const seenShots = new Set();

    const createRemote = (c) => {
      const group = new THREE.Group();
      const color = new THREE.Color(c.color || '#FF5C9A');
      const bodyMat = new THREE.MeshStandardMaterial({
        color, roughness: 0.55, metalness: 0.05, emissive: color.clone().multiplyScalar(0.18), emissiveIntensity: 1,
      });
      const inkMat = new THREE.MeshStandardMaterial({ color: 0x2b1b5a, roughness: 0.5, metalness: 0.1 });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffdf7, roughness: 0.6, metalness: 0.05 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.78, 5, 12), bodyMat);
      body.position.y = 1.02;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), bodyMat);
      head.position.y = 1.84;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.14), inkMat);
      visor.position.set(0, 1.86, -0.28);
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.045, 8, 24), creamMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.86;
      const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 8, 28), creamMat);
      hoverRing.rotation.x = Math.PI / 2;
      hoverRing.position.y = 0.14;
      const label = makeLabelSprite(c.name + (c.isBot ? ' · BOT' : ''), c.color || '#FF5C9A');
      label.position.y = 2.62;
      group.add(body, head, visor, belt, hoverRing, label);
      group.position.set(c.x, c.y, c.z);
      group.rotation.y = c.yaw || 0;
      scene.add(group);
      return { group };
    };

    const spawnBeam = (shot, now) => {
      if (!shot?.from || !shot?.to) return;
      const from = new THREE.Vector3(shot.from[0], shot.from[1], shot.from[2]);
      const to = new THREE.Vector3(shot.to[0], shot.to[1], shot.to[2]);
      const dir = to.clone().sub(from);
      const len = dir.length();
      if (len < 0.05) return;
      const geo = new THREE.CylinderGeometry(0.055, 0.055, len, 6, 1, true);
      geo.translate(0, len / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(shot.color || '#FF5C9A'), transparent: true, opacity: 1, depthWrite: false, toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(from);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      scene.add(mesh);
      beams.push({ mesh, geo, mat, born: now, ttl: 240 });
    };

    // ------------------------------------------------------------------ resize
    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(mount);
    } else {
      window.addEventListener('resize', resize);
    }

    // ------------------------------------------------------------------ loop
    let raf = 0;
    let lastFrame = performance.now();
    let lastCrossKick = -1;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;

      const s = stateRef.current;
      let my = null;
      if (s?.combatants) {
        for (const c of s.combatants) {
          if (c.id === myId) {
            my = c;
            break;
          }
        }
      }

      if (my && !syncedOnce) {
        syncedOnce = true;
        p.x = my.x;
        p.y = my.y;
        p.z = my.z;
        p.yaw = my.yaw;
        p.pitch = my.pitch;
        p.vy = 0;
        p.grounded = my.y <= 0.01;
        p.lastAlive = my.alive;
      }

      const serverAlive = my ? my.alive : true;
      if (serverAlive && !p.lastAlive && my) {
        // Respawn: snap to the server spawn point.
        p.x = my.x;
        p.y = my.y;
        p.z = my.z;
        p.vy = 0;
        p.grounded = my.y <= 0.01;
        p.yaw = my.yaw;
        p.pitch = my.pitch;
        p.recoil = 0;
        p.mouseDown = false;
      }
      p.lastAlive = serverAlive;
      aliveNow = serverAlive;

      // ---------------- local movement
      let moving = false;
      if (aliveNow) {
        let f = 0;
        let r = 0;
        if (keys.KeyW || keys.ArrowUp) f += 1;
        if (keys.KeyS || keys.ArrowDown) f -= 1;
        if (keys.KeyD || keys.ArrowRight) r += 1;
        if (keys.KeyA || keys.ArrowLeft) r -= 1;
        if (Math.abs(touch.moveY) > 0.06) f += -touch.moveY;
        if (Math.abs(touch.moveX) > 0.06) r += touch.moveX;
        f = clamp(f, -1, 1);
        r = clamp(r, -1, 1);
        const mag = Math.hypot(f, r);
        if (mag > 0.02) {
          moving = true;
          const nf = f / Math.max(1, mag);
          const nr = r / Math.max(1, mag);
          const sinY = Math.sin(p.yaw);
          const cosY = Math.cos(p.yaw);
          // forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)
          p.x += (-sinY * nf + cosY * nr) * WALK_SPEED * dt;
          p.z += (-cosY * nf - sinY * nr) * WALK_SPEED * dt;
        }

        if (touch.jump) {
          touch.jump = false;
          if (p.grounded) {
            p.vy = JUMP_SPEED;
            p.grounded = false;
          }
        }

        if (!p.grounded) {
          p.vy -= GRAVITY * dt;
          p.y += p.vy * dt;
          if (p.y <= 0) {
            p.y = 0;
            p.vy = 0;
            p.grounded = true;
          }
        }

        const minD = PILLAR_RADIUS + PLAYER_RADIUS;
        for (const [px, pz] of PILLARS) {
          const ox = p.x - px;
          const oz = p.z - pz;
          const od = Math.hypot(ox, oz);
          if (od < minD) {
            if (od < 1e-4) {
              p.x = px + minD;
            } else {
              p.x = px + (ox / od) * minD;
              p.z = pz + (oz / od) * minD;
            }
          }
        }
        p.x = clamp(p.x, -BOUNDS, BOUNDS);
        p.z = clamp(p.z, -BOUNDS, BOUNDS);

        if (p.mouseDown && isLockedNow()) tryShoot();
        if (touch.fire) tryShoot();

        p.moveAcc += dt;
        if (p.moveAcc >= 0.05) {
          p.moveAcc = 0;
          sendRef.current({
            type: 'move',
            x: Math.round(p.x * 1000) / 1000,
            y: Math.round(p.y * 1000) / 1000,
            z: Math.round(p.z * 1000) / 1000,
            yaw: Math.round(p.yaw * 10000) / 10000,
            pitch: Math.round(p.pitch * 10000) / 10000,
          });
        }
      } else {
        p.mouseDown = false;
        touch.fire = false;
      }

      // ---------------- camera + weapon
      p.recoil = Math.max(0, p.recoil - dt * 0.42);
      p.kick = Math.max(0, p.kick - dt * 7);
      const targetTilt = aliveNow ? 0 : 0.42;
      p.tilt += (targetTilt - p.tilt) * Math.min(1, dt * 6);

      camera.position.set(p.x, p.y + EYE, p.z);
      camera.rotation.y = p.yaw;
      camera.rotation.x = p.pitch + p.recoil;
      camera.rotation.z = p.tilt;

      p.gunBob += dt * (moving ? 9 : 2.4);
      const bobAmp = moving ? 0.012 : 0.003;
      gun.position.x = 0.3 + Math.sin(p.gunBob * 0.5) * bobAmp;
      gun.position.y = -0.27 + Math.abs(Math.sin(p.gunBob)) * bobAmp - p.recoil * 0.55;
      gun.position.z = -0.6 + p.recoil * 1.7;
      gun.visible = aliveNow;
      if (muzzleFlash > 0) {
        muzzleFlash = Math.max(0, muzzleFlash - dt * 15);
        muzzle.visible = muzzleFlash > 0.01;
        muzzleMat.opacity = muzzleFlash;
      } else if (muzzle.visible) {
        muzzle.visible = false;
      }

      if (p.kick !== lastCrossKick && crosshairRef.current) {
        lastCrossKick = p.kick;
        crosshairRef.current.style.transform = `translate(-50%, -50%) scale(${1 + p.kick * 0.5})`;
      }

      // ---------------- remote combatants
      if (s?.combatants) {
        for (const c of s.combatants) {
          if (c.id === myId) continue;
          let rem = remotes.get(c.id);
          if (!rem) {
            rem = createRemote(c);
            remotes.set(c.id, rem);
          }
          const g = rem.group;
          g.visible = Boolean(c.alive);
          if (!c.alive) continue;
          const k = 1 - Math.exp(-dt * 13);
          g.position.x += (c.x - g.position.x) * k;
          g.position.y += (c.y - g.position.y) * k;
          g.position.z += (c.z - g.position.z) * k;
          let dy = (c.yaw || 0) - g.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          g.rotation.y += dy * (1 - Math.exp(-dt * 14));
        }
      }

      // ---------------- shot beams
      if (s?.shots) {
        for (const shot of s.shots) {
          if (seenShots.has(shot.id)) continue;
          seenShots.add(shot.id);
          spawnBeam(shot, now);
        }
        if (seenShots.size > 400) seenShots.clear();
      }
      for (let i = beams.length - 1; i >= 0; i -= 1) {
        const b = beams[i];
        const k = 1 - (now - b.born) / b.ttl;
        if (k <= 0) {
          scene.remove(b.mesh);
          b.geo.dispose();
          b.mat.dispose();
          beams.splice(i, 1);
        } else {
          b.mat.opacity = k;
        }
      }

      // ---------------- ambience
      confettiCloud.rotation.y += dt * 0.006;
      keyLight.intensity = 180 + Math.sin(now / 700) * 18;
      centreRing.rotation.z += dt * 0.12;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    // ------------------------------------------------------------------ cleanup
    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          /* ignore */
        }
      }
      apiRef.current = { shoot: null };
      touch.fire = false;
      touch.moveX = 0;
      touch.moveY = 0;
      remotes.clear();
      beams.length = 0;
      seenShots.clear();
      disposeScene(scene);
      renderer.dispose();
      if (canvas.parentNode === mount) mount.removeChild(canvas);
      if (canvasRef.current === canvas) canvasRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------ HUD
  if (!state || !Array.isArray(state.combatants)) {
    return (
      <div className="g-root arena-root">
        <div className="arena-mount" ref={mountRef} />
      </div>
    );
  }

  const myC = state.combatants.find((c) => c.id === me.id);
  const alive = myC ? myC.alive : true;
  const hp = myC ? clamp(myC.hp, 0, 100) : 100;
  const timeLeft = Math.max(0, Math.ceil(state.timeLeft ?? 0));
  const mm = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const ss = String(timeLeft % 60).padStart(2, '0');
  const respawn = myC ? Math.max(0, myC.respawnIn || 0).toFixed(1) : '0.0';
  const board = [...state.combatants].sort(
    (a, b) => b.kills - a.kills || a.deaths - b.deaths || (a.isBot ? 1 : 0) - (b.isBot ? 1 : 0)
  );
  const myRank = Math.max(1, board.findIndex((c) => c.id === me.id) + 1);
  const feed = [...(state.killFeed || [])].reverse().slice(0, 4);
  const killsToWin = state.killsToWin || 15;

  return (
    <div className={`g-root arena-root ${locked ? 'is-locked' : ''} ${touchOnly ? 'is-touch' : ''}`}>
      <div className="arena-mount" ref={mountRef} />
      <div className={`arena-vignette ${hp <= 34 && alive ? 'is-low' : ''}`} aria-hidden="true" />

      <div className="arena-hud">
        <div className="arena-topleft">
          <div className="arena-hp-card">
            <div className="arena-hp-head">
              <span className="arena-hp-name">
                <i style={{ background: me.color }} />
                {me.name}
              </span>
              <span className="arena-hp-kd">{myC ? `${myC.kills} TAGS` : ''}</span>
            </div>
            <div
              className="arena-hp-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(hp)}
            >
              <i className={hp <= 34 ? 'is-low' : ''} style={{ width: `${hp}%` }} />
            </div>
            <div className="arena-hp-foot">
              <span>{alive ? 'HEALTH' : 'TAGGED OUT'}</span>
              <span>
                {Math.round(hp)} HP · #{myRank}
              </span>
            </div>
          </div>
        </div>

        <div className="arena-topright">
          <div className="arena-timer-card">
            <span className="micro">TIME LEFT</span>
            <span className={`arena-timer ${timeLeft <= 10 ? 'is-low' : ''}`}>
              {mm}:{ss}
            </span>
            <span className="arena-timer-sub">FIRST TO {killsToWin} TAGS</span>
          </div>
          <div className="arena-kf">
            {feed.map((k) => (
              <div key={k.id} className="arena-kf-item">
                <b style={{ color: k.killerColor }}>{k.killerName}</b>
                <span>💥</span>
                <b style={{ color: k.victimColor }}>{k.victimName}</b>
              </div>
            ))}
          </div>
        </div>

        <div className={`arena-crosshair ${alive ? '' : 'is-dead'}`} ref={crosshairRef} aria-hidden="true">
          <span />
        </div>

        {showIntro ? (
          <div className="arena-intro">
            <span className="arena-intro-kicker">GET READY</span>
            <h1>LASER TAG</h1>
            <p>
              First to {killsToWin} tags · {Math.round(state.duration || 90)} seconds · bots are in the game too
            </p>
          </div>
        ) : null}

        {!alive ? (
          <div className="arena-respawn">
            <span className="micro">TAGGED OUT</span>
            <b key={respawn}>BACK IN {respawn}s</b>
          </div>
        ) : null}

        {!touchOnly ? (
          <div className="arena-bottomleft">
            <span>
              <span className="arena-key">W A S D</span> MOVE
            </span>
            <span>
              <span className="arena-key">SPACE</span> JUMP
            </span>
            <span>
              <span className="arena-key">CLICK</span> FIRE
            </span>
            <span>
              <span className="arena-key">ESC</span> RELEASE
            </span>
          </div>
        ) : null}

        <div className="arena-board">
          <span className="arena-board-title">SCOREBOARD</span>
          <ol>
            {board.slice(0, 6).map((c, i) => (
              <li key={c.id} className={c.id === me.id ? 'is-me' : ''}>
                <span className="arena-board-rank">{i + 1}</span>
                <i className="arena-board-dot" style={{ background: c.color }} />
                <span className="arena-board-name">
                  {c.name}
                  {c.isBot ? <em>BOT</em> : c.id === me.id ? <em>YOU</em> : null}
                </span>
                <span className="arena-board-kills" key={c.kills}>
                  {c.kills}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {touchOnly ? (
        <div className="arena-controls">
          <div className="arena-joy">
            <Joystick
              color={me.color || '#FF5C9A'}
              label="MOVE"
              onChange={(x, y) => {
                touchRef.current.moveX = x;
                touchRef.current.moveY = y;
              }}
            />
          </div>
          <div className="arena-actions">
            <button
              type="button"
              className="arena-jump"
              onPointerDown={(event) => {
                event.preventDefault();
                touchRef.current.jump = true;
              }}
              aria-label="Jump"
            >
              JUMP
            </button>
            <button
              type="button"
              className="arena-fire"
              onPointerDown={(event) => {
                event.preventDefault();
                try {
                  event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                  /* ok */
                }
                touchRef.current.fire = true;
                apiRef.current.shoot?.();
              }}
              onPointerUp={() => {
                touchRef.current.fire = false;
              }}
              onPointerCancel={() => {
                touchRef.current.fire = false;
              }}
              onLostPointerCapture={() => {
                touchRef.current.fire = false;
              }}
              onContextMenu={(event) => event.preventDefault()}
              aria-label="Fire laser"
            >
              FIRE
            </button>
          </div>
          <span className="arena-look-hint">Drag the view to look around</span>
        </div>
      ) : !locked ? (
        <div className="arena-overlay" onClick={requestLock} role="presentation">
          <div className="arena-lock-card glass">
            <span className="arena-lock-emoji" aria-hidden="true">
              🎯
            </span>
            <span className="micro">LASER TAG</span>
            <h2>{alive ? 'READY TO TAG?' : 'BACK IN A MOMENT…'}</h2>
            <p>Click the arena to lock your mouse, then run around and tag the other players.</p>
            <div className="arena-lock-keys">
              <span>
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd> move
              </span>
              <span>
                <kbd>SPACE</kbd> jump
              </span>
              <span>
                <kbd>CLICK</kbd> fire
              </span>
              <span>
                <kbd>ESC</kbd> release mouse
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={(event) => {
                event.stopPropagation();
                requestLock();
              }}
            >
              LET&apos;S PLAY
            </button>
            {lockError ? (
              <p className="arena-lock-error">
                The browser blocked mouse lock. Click again, or open the page in its own tab.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

ArenaGame.gameId = 'arena';
