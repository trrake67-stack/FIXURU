import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { scrollState } from '../lib/scrollState.ts';

function isSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (!dbg) return false;
  const r = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
  return /swiftshader|llvmpipe|softpipe/i.test(r);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeCivicCardTexture(
  kind: 'pothole' | 'streetlight' | 'drainage' | 'waste' | 'grid',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 640;
  const h = 440;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'grid') {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    roundRect(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle map grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w - 30; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 76);
      ctx.lineTo(x, h - 54);
      ctx.stroke();
    }
    for (let y = 84; y < h - 40; y += 48) {
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(w - 32, y);
      ctx.stroke();
    }

    // Simulated Bengaluru ward nodes & connectors
    const nodes = [
      [140, 175, '#ff3a1d'],
      [250, 138, '#ffffff'],
      [340, 215, '#4f8767'],
      [445, 165, '#ff3a1d'],
      [510, 250, '#ffffff'],
      [285, 290, '#c18a22'],
      [185, 265, '#4f8767'],
    ] as const;

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(nodes[0][0], nodes[0][1]);
    nodes.slice(1).forEach(([nx, ny]) => ctx.lineTo(nx, ny));
    ctx.stroke();

    nodes.forEach(([nx, ny, c]) => {
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.arc(nx, ny, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(nx, ny, 7, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.fillText('LIVE BENGALURU GRID · 369 WARDS', 36, 48);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText('WARD BOUNDARY RAY-ROUTING ACTIVE', 36, h - 24);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    return tex;
  }

  const palette = {
    pothole: { bg: '#16130d', accent: '#e8290b', tag: 'GBA · WARD 293', title: 'POTHOLE RADAR', sub: '100FT RD, INDIRANAGAR' },
    streetlight: { bg: '#131109', accent: '#f0b429', tag: 'BESCOM · WARD 148', title: 'STREETLIGHT GRID', sub: '27TH MAIN, HSR SECTOR 1' },
    drainage: { bg: '#0f1b24', accent: '#38bdf8', tag: 'BWSSB · WARD 151', title: 'STORM DRAIN FLOW', sub: '80FT RD, KORAMANGALA' },
    waste: { bg: '#101d15', accent: '#4f8767', tag: 'BSWML · WARD 168', title: 'CLEAN STREET LOOP', sub: '11TH MAIN, JAYANAGAR' },
  }[kind];

  ctx.fillStyle = palette.bg;
  roundRect(ctx, 0, 0, w, h, 26);
  ctx.fill();

  // Top frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Category visual graphic inside the card
  if (kind === 'pothole') {
    // Asphalt road perspective + orange detection target
    ctx.fillStyle = '#242018';
    ctx.fillRect(36, 130, w - 72, 220);
    ctx.strokeStyle = '#f2efe7';
    ctx.setLineDash([22, 16]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(36, 240);
    ctx.lineTo(w - 36, 240);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pothole crater + target reticle
    ctx.fillStyle = '#0d0b08';
    ctx.beginPath();
    ctx.ellipse(340, 232, 68, 36, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(340, 232, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(235, 232);
    ctx.lineTo(445, 232);
    ctx.moveTo(340, 130);
    ctx.lineTo(340, 334);
    ctx.stroke();
  } else if (kind === 'streetlight') {
    // Glowing warm cone beam from LED mast
    const grad = ctx.createRadialGradient(320, 170, 12, 320, 290, 175);
    grad.addColorStop(0, 'rgba(240, 180, 41, 0.85)');
    grad.addColorStop(0.5, 'rgba(240, 180, 41, 0.25)');
    grad.addColorStop(1, 'rgba(240, 180, 41, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(320, 155);
    ctx.lineTo(150, 355);
    ctx.lineTo(490, 355);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#f2efe7';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(230, 355);
    ctx.lineTo(230, 155);
    ctx.lineTo(320, 155);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(320, 162, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'drainage') {
    // Isometric contour rings + water flow waves
    for (let r = 38; r <= 130; r += 26) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${1 - r / 160})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(320, 245, r * 1.4, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(320, 245, 11, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'waste') {
    // Clean street circular recycling & green verification arcs
    ctx.strokeStyle = '#4f8767';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(320, 242, 74, 0.3, Math.PI * 1.65);
    ctx.stroke();
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(320, 242, 48, Math.PI * 0.6, Math.PI * 2.1);
    ctx.stroke();
    ctx.fillStyle = '#4f8767';
    ctx.beginPath();
    ctx.arc(320, 242, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header badge & typography
  ctx.fillStyle = palette.accent;
  roundRect(ctx, 36, 32, 230, 34, 99);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText(palette.tag, 54, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Archivo Black", Arial, sans-serif';
  ctx.fillText(palette.title, 36, 108);

  ctx.fillStyle = 'rgba(242, 239, 231, 0.72)';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText(palette.sub, 36, h - 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function buildStreetlightTower(x: number, z: number, rotY: number) {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1b1913,
    roughness: 0.42,
    metalness: 0.72,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.25, 12), darkMetal);
  plinth.position.y = 0.125;
  group.add(plinth);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.068, 2.35, 12), darkMetal);
  pole.position.y = 1.3;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.06), darkMetal);
  arm.position.set(0.35, 2.45, 0);
  group.add(arm);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.07, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xf6b93b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );
  head.position.set(0.68, 2.41, 0);
  group.add(head);

  group.position.set(x, -2.35, z);
  group.rotation.y = rotY;
  return group;
}

function buildCivicBeaconPin(x: number, y: number, z: number, colorHex: number) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.25,
  });

  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), mat);
  head.position.y = 0.36;
  group.add(head);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.022, 10, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.5 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  group.position.set(x, y, z);
  return { group, head, ring, baseY: y };
}

export function mountCivicScene(canvas: HTMLCanvasElement): () => void {
  let disposed = false;
  let renderer: THREE.WebGLRenderer;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return () => {};
  }

  const gl = renderer.getContext();
  const soft = isSoftwareGl(gl);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, soft ? 1 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const bgSignal = new THREE.Color('#e8290b');
  const bgPaper = new THREE.Color('#f2efe7');
  const bgInk = new THREE.Color('#131109');
  scene.background = bgSignal.clone();
  scene.fog = new THREE.FogExp2('#e8290b', 0.032);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0.4, 8.6);

  // Environment reflection
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  // Lighting: Warm sun key, cool sky hemisphere, rim accent
  const hemi = new THREE.HemisphereLight(0xfff7e6, 0x262119, 1.35);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
  keyLight.position.set(6, 9, 7);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x9fc8ff, 1.15);
  rimLight.position.set(-7, 4, -5);
  scene.add(rimLight);

  const accentGlow = new THREE.PointLight(0xff5a2c, 3.2, 18);
  accentGlow.position.set(0, 1.5, 3);
  scene.add(accentGlow);

  // Hero iridescent sculpture (Fixuru Civic Signal Loop)
  const knotGeo = new THREE.TorusKnotGeometry(1.18, 0.34, soft ? 110 : 200, soft ? 20 : 32);
  const knotMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0.18,
    transmission: 0.16,
    thickness: 0.9,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    iridescence: 1,
    iridescenceIOR: 1.45,
    envMapIntensity: 1.35,
  });
  const knot = new THREE.Mesh(knotGeo, knotMat);
  knot.position.set(1.85, 0.25, -0.5);
  scene.add(knot);

  const orbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.018, 12, 96),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38 }),
  );
  orbitRing.position.copy(knot.position);
  orbitRing.rotation.x = Math.PI * 0.34;
  scene.add(orbitRing);

  // Grounded City Grid Plane & Minimalist Bengaluru Skyline Blocks
  const grid = new THREE.GridHelper(48, 36, 0xffffff, 0xffffff);
  grid.position.y = -2.35;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.22;
  scene.add(grid);

  const cityGroup = new THREE.Group();
  const blockMat = new THREE.MeshStandardMaterial({
    color: 0x1c1912,
    roughness: 0.72,
    metalness: 0.14,
    transparent: true,
    opacity: 0.55,
  });
  const blockSpecs: Array<[number, number, number, number, number]> = [
    [-6.8, -5.2, 1.1, 2.2, 1.1],
    [-5.1, -6.4, 1.4, 3.1, 1.2],
    [-3.2, -7.2, 1.0, 1.6, 1.0],
    [4.4, -6.8, 1.3, 2.7, 1.3],
    [6.3, -5.4, 1.5, 3.4, 1.4],
    [7.8, -3.5, 1.0, 1.9, 1.1],
    [-7.6, -2.5, 0.9, 1.5, 0.9],
  ];
  blockSpecs.forEach(([bx, bz, bw, bh, bd]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), blockMat);
    m.position.set(bx, -2.35 + bh / 2, bz);
    cityGroup.add(m);
  });

  // Grounded Streetlight Towers
  cityGroup.add(buildStreetlightTower(-4.5, -2.8, 0.35));
  cityGroup.add(buildStreetlightTower(4.9, -3.1, Math.PI - 0.35));
  scene.add(cityGroup);

  // Floating 3D Civic Beacon Pins
  const pins = [
    buildCivicBeaconPin(-3.6, -1.2, -1.8, 0xff3a1d),
    buildCivicBeaconPin(3.9, -0.7, -2.4, 0x4f8767),
    buildCivicBeaconPin(0.5, -1.65, -3.1, 0xf0b429),
  ];
  pins.forEach((p) => scene.add(p.group));

  // 5 High-Resolution Floating 3D Civic Telemetry Cards
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const cardSpecs: Array<{
    kind: 'pothole' | 'streetlight' | 'drainage' | 'waste' | 'grid';
    pos: [number, number, number];
    rot: [number, number, number];
    scale: number;
  }> = [
    { kind: 'pothole', pos: [-3.75, 0.65, -1.2], rot: [0.06, 0.34, -0.05], scale: 1 },
    { kind: 'streetlight', pos: [3.95, 1.25, -2.2], rot: [-0.04, -0.38, 0.04], scale: 0.95 },
    { kind: 'drainage', pos: [-3.25, -1.15, -2.6], rot: [0.08, 0.25, 0.04], scale: 0.88 },
    { kind: 'waste', pos: [3.55, -1.25, -1.6], rot: [-0.06, -0.28, -0.04], scale: 0.92 },
    { kind: 'grid', pos: [-0.2, 1.55, -3.8], rot: [0.05, 0.06, 0], scale: 1.22 },
  ];

  const createdTextures: THREE.Texture[] = [envTex];
  const cardMeshes: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; baseRot: THREE.Euler; phase: number }> = [];

  cardSpecs.forEach((spec, idx) => {
    const tex = makeCivicCardTexture(spec.kind, maxAniso);
    createdTextures.push(tex);
    const geo = new THREE.PlaneGeometry(2.45 * spec.scale, 1.68 * spec.scale);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: spec.kind === 'grid' ? 0.92 : 0.97,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...spec.pos);
    mesh.rotation.set(...spec.rot);
    scene.add(mesh);
    cardMeshes.push({
      mesh,
      basePos: mesh.position.clone(),
      baseRot: mesh.rotation.clone(),
      phase: idx * 1.15,
    });
  });

  // Mouse Parallax
  let targetMouseX = 0;
  let targetMouseY = 0;
  let mouseX = 0;
  let mouseY = 0;
  const onPointerMove = (e: PointerEvent) => {
    targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const onResize = () => {
    if (disposed) return;
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const tmpBg = new THREE.Color();
  const clock = new THREE.Clock();
  let rafId = 0;

  const animate = () => {
    if (disposed) return;
    const t = clock.getElapsedTime();
    const p = scrollState.progress;

    mouseX += (targetMouseX - mouseX) * 0.06;
    mouseY += (targetMouseY - mouseY) * 0.06;

    // Background choreography matching exact Fixuru template:
    // 0.00 - 0.22: Signal Red (#e8290b)
    // 0.22 - 0.72: Warm Paper (#f2efe7)
    // 0.72 - 1.00: Deep Ink (#131109)
    if (p < 0.24) {
      const k = Math.max(0, Math.min(1, (p - 0.08) / 0.16));
      tmpBg.copy(bgSignal).lerp(bgPaper, k);
      (grid.material as THREE.LineBasicMaterial).color.setHex(k > 0.5 ? 0x131109 : 0xffffff);
      (grid.material as THREE.Material).opacity = k > 0.5 ? 0.12 : 0.24;
    } else if (p < 0.74) {
      const k = Math.max(0, Math.min(1, (p - 0.6) / 0.14));
      tmpBg.copy(bgPaper).lerp(bgInk, k);
      (grid.material as THREE.LineBasicMaterial).color.setHex(k > 0.5 ? 0xffffff : 0x131109);
      (grid.material as THREE.Material).opacity = k > 0.5 ? 0.18 : 0.12;
    } else {
      tmpBg.copy(bgInk);
      (grid.material as THREE.LineBasicMaterial).color.setHex(0xffffff);
      (grid.material as THREE.Material).opacity = 0.2;
    }
    scene.background = tmpBg;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(tmpBg);
    }

    // Camera drift by scroll + pointer parallax
    const camZ = 8.6 - Math.sin(p * Math.PI) * 1.35;
    const camY = 0.45 - p * 0.75 - mouseY * 0.28;
    const camX = Math.sin(p * Math.PI * 1.5) * 0.8 + mouseX * 0.42;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(mouseX * 0.25, -p * 0.35, -0.8);

    // Sculptural knot rotation & scroll reactivity
    knot.rotation.x = t * 0.24 + p * 2.6;
    knot.rotation.y = t * 0.34 + p * 3.1 + mouseX * 0.25;
    knot.position.y = 0.25 + Math.sin(t * 1.1) * 0.12 - p * 0.9;
    knot.position.x = 1.85 - p * 1.9;
    orbitRing.position.copy(knot.position);
    orbitRing.rotation.z = t * 0.18;

    // Gentle floating motion on 3D civic cards
    cardMeshes.forEach((item) => {
      item.mesh.position.y = item.basePos.y + Math.sin(t * 0.9 + item.phase) * 0.14 - p * 0.85;
      item.mesh.position.x = item.basePos.x + Math.cos(t * 0.6 + item.phase) * 0.08;
      item.mesh.rotation.y = item.baseRot.y + Math.sin(t * 0.5 + item.phase) * 0.06 + mouseX * 0.06;
    });

    // Beacon pin spin & pulse
    pins.forEach((pin, idx) => {
      pin.head.rotation.y = t * 1.1 + idx;
      pin.group.position.y = pin.baseY + Math.sin(t * 1.6 + idx * 1.4) * 0.12;
      const s = 1 + Math.sin(t * 2.2 + idx) * 0.12;
      pin.ring.scale.set(s, s, 1);
    });

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  };

  rafId = requestAnimationFrame(animate);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', onResize);

    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    createdTextures.forEach((t) => t.dispose());
    pmrem.dispose();
    renderer.dispose();
  };
}
