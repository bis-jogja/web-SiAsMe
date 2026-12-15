import * as THREE from 'three';
import type { FacadeMotif, RoofFinish } from '../types/bim';

export type { FacadeMotif, RoofFinish };

export interface ProceduralMaterialSet {
  wall: THREE.MeshStandardMaterial;
  facadeAccent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  roof: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshStandardMaterial;
  marble: THREE.MeshPhysicalMaterial;
  neroMarble: THREE.MeshPhysicalMaterial;
  oak: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  herringbone: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshPhysicalMaterial;
  graniteMatte: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  paver: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  hedgeLeaf: THREE.MeshPhysicalMaterial;
  steel: THREE.MeshPhysicalMaterial;
  brass: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  poolTile: THREE.MeshPhysicalMaterial;
  emissiveWarm: THREE.MeshStandardMaterial;
  fabricLinen: THREE.MeshPhysicalMaterial;
  fabricCharcoal: THREE.MeshPhysicalMaterial;
  cushionAccent: THREE.MeshPhysicalMaterial;
  rugMat: THREE.MeshPhysicalMaterial;
  palmBark: THREE.MeshStandardMaterial;
  hardwoodBark: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshPhysicalMaterial;
  canopyLeaf: THREE.MeshPhysicalMaterial;
  shrubLeaf: THREE.MeshPhysicalMaterial;
  monsteraLeaf: THREE.MeshPhysicalMaterial;
  soilMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  mepClean: THREE.MeshStandardMaterial;
  mepWaste: THREE.MeshStandardMaterial;
  mepElec: THREE.MeshStandardMaterial;
  mepHvac: THREE.MeshStandardMaterial;
  waterNormal: THREE.Texture;
  dispose: () => void;
}

// Deterministic pseudo-random & FBM helpers for crisp hyper-realistic procedural detail
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

// Converts a grayscale height canvas into a tangent-space Normal Map via Sobel filter
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  wrap = true
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number) => {
    const wx = wrap ? ((x % w) + w) % w : Math.min(w - 1, Math.max(0, x));
    const wy = wrap ? ((y % h) + h) % h : Math.min(h - 1, Math.max(0, y));
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makePairedTexture(
  size: number,
  drawColor: (ctx: CanvasRenderingContext2D, s: number) => void,
  drawHeight: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX: number,
  repeatY: number,
  normalStrength: number,
  maxAnisotropy: number,
  wrap = true
): { map: THREE.CanvasTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture } {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  drawColor(cCanvas.getContext('2d')!, size);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = maxAnisotropy;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  drawHeight(hCanvas.getContext('2d')!, size);

  const normalMap = heightCanvasToNormalTexture(
    hCanvas,
    normalStrength,
    repeatX,
    repeatY,
    maxAnisotropy,
    wrap
  );

  const roughnessMap = new THREE.CanvasTexture(hCanvas);
  roughnessMap.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
}

function drawLeafShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  width: number,
  angle: number,
  baseColor: string,
  tipColor: string,
  veinColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, 0, -len);
  grad.addColorStop(0, baseColor);
  grad.addColorStop(0.65, tipColor);
  grad.addColorStop(1, '#84b34a');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width * 0.9, -len * 0.25, width * 0.72, -len * 0.75, 0, -len);
  ctx.bezierCurveTo(-width * 0.72, -len * 0.75, -width * 0.9, -len * 0.25, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle organic outline shadow & midrib vein
  ctx.strokeStyle = 'rgba(22, 42, 18, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -len * 0.88);
  ctx.stroke();

  // Side leaf veins
  ctx.lineWidth = 0.85;
  for (let v = 0.2; v <= 0.78; v += 0.14) {
    const vy = -len * v;
    const vw = width * Math.sin(v * Math.PI) * 0.56;
    ctx.beginPath();
    ctx.moveTo(0, vy);
    ctx.quadraticCurveTo(vw * 0.5, vy - 5, vw, vy - 10);
    ctx.moveTo(0, vy);
    ctx.quadraticCurveTo(-vw * 0.5, vy - 5, -vw, vy - 10);
    ctx.stroke();
  }
  ctx.restore();
}

export function createProceduralMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  palette?: {
    wallColor?: string;
    trimColor?: string;
    roofColor?: string;
    woodTone?: string;
    floorAccent?: string;
  },
  facadeMotif: FacadeMotif = 'stone_teak',
  roofFinish: RoofFinish = 'standing_seam'
): ProceduralMaterialSet {
  const textures: THREE.Texture[] = [];

  // 1. Wide-Plank European Oak Parquet with Rich Cathedral Grain & Bevel Normals
  const oakSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#b4824f';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const pw = s / cols;
      const ph = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h = hash2d(c + r * 3, r);
          const tone = Math.round((h - 0.5) * 32);
          const x = (c * pw + (r % 2) * (pw * 0.5)) % s;
          const drawPlank = (px: number) => {
            const g = ctx.createLinearGradient(px, r * ph, px + pw, r * ph);
            g.addColorStop(0, `rgb(${170 + tone}, ${122 + tone}, ${76 + tone})`);
            g.addColorStop(0.5, `rgb(${186 + tone}, ${136 + tone}, ${88 + tone})`);
            g.addColorStop(1, `rgb(${164 + tone}, ${118 + tone}, ${72 + tone})`);
            ctx.fillStyle = g;
            ctx.fillRect(px + 1, r * ph + 1, pw - 2, ph - 2);

            ctx.strokeStyle = `rgba(78, 44, 18, ${0.18 + h * 0.1})`;
            ctx.lineWidth = 1.1;
            for (let k = 0; k < 11; k++) {
              const gy = r * ph + 3 + ((k + 0.5) / 11) * (ph - 6);
              ctx.beginPath();
              ctx.moveTo(px + 2, gy);
              ctx.bezierCurveTo(
                px + pw * 0.33,
                gy + (hash2d(k, r) - 0.5) * 6,
                px + pw * 0.66,
                gy + (hash2d(c, k) - 0.5) * 6,
                px + pw - 2,
                gy
              );
              ctx.stroke();
            }
          };
          drawPlank(x);
          if (x + pw > s) drawPlank(x - s);
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#c4c4c4';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const pw = s / cols;
      const ph = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c * pw + (r % 2) * (pw * 0.5)) % s;
          ctx.fillStyle = '#323232';
          ctx.fillRect(x, r * ph, pw, 2.5);
          ctx.fillRect(x, r * ph, 2.5, ph);
          if (x + pw > s) {
            ctx.fillRect(x - s, r * ph, pw, 2.5);
            ctx.fillRect(x - s, r * ph, 2.5, ph);
          }
        }
      }
    },
    3.5,
    3.5,
    2.1,
    maxAnisotropy
  );
  textures.push(oakSet.map, oakSet.normalMap, oakSet.roughnessMap);

  // 2. Calacatta Gold & Grey Veined Polished Marble Slabs
  const marbleSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#f4f1eb';
      ctx.fillRect(0, 0, s, s);
      // Soft cloudy mineral undertones
      for (let i = 0; i < 40; i++) {
        const x = hash2d(i, 3) * s;
        const y = hash2d(i, 9) * s;
        const rad = 45 + hash2d(i, 15) * 90;
        const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
        grad.addColorStop(0, 'rgba(220, 214, 205, 0.24)');
        grad.addColorStop(1, 'rgba(244, 241, 235, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
      }
      // Crisp Calacatta primary & secondary veining
      for (let v = 0; v < 18; v++) {
        ctx.strokeStyle =
          v % 4 === 0 ? 'rgba(182, 146, 92, 0.34)' : 'rgba(128, 132, 138, 0.32)';
        ctx.lineWidth = v % 3 === 0 ? 2.2 : 1.0;
        ctx.beginPath();
        let x = hash2d(v, 22) * s;
        let y = 0;
        ctx.moveTo(x, y);
        for (let step = 0; step < 16; step++) {
          y += s / 16;
          x += (hash2d(v, step + 40) - 0.48) * 38;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Crisp 60x60cm slab grout lines
      ctx.strokeStyle = 'rgba(185, 180, 172, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    },
    (ctx, s) => {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#cfcfcf';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s / 2, s / 2);
      ctx.strokeRect(s / 2, 0, s / 2, s / 2);
      ctx.strokeRect(0, s / 2, s / 2, s / 2);
      ctx.strokeRect(s / 2, s / 2, s / 2, s / 2);
    },
    3.5,
    3.5,
    1.15,
    maxAnisotropy
  );
  textures.push(marbleSet.map, marbleSet.normalMap, marbleSet.roughnessMap);

  // 2b. Nero Marquina Luxury Black Marble
  const neroMarbleSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#181a1f';
      ctx.fillRect(0, 0, s, s);
      for (let v = 0; v < 18; v++) {
        ctx.strokeStyle = v % 3 === 0 ? 'rgba(218, 178, 108, 0.55)' : 'rgba(235, 240, 248, 0.42)';
        ctx.lineWidth = v % 4 === 0 ? 2.4 : 1.0;
        ctx.beginPath();
        let x = hash2d(v, 14) * s;
        let y = 0;
        ctx.moveTo(x, y);
        for (let step = 0; step < 16; step++) {
          y += s / 16;
          x += (hash2d(v, step + 30) - 0.48) * 44;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(10, 12, 16, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    },
    (ctx, s) => {
      ctx.fillStyle = '#303030';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s / 2, s / 2);
      ctx.strokeRect(s / 2, 0, s / 2, s / 2);
      ctx.strokeRect(0, s / 2, s / 2, s / 2);
      ctx.strokeRect(s / 2, s / 2, s / 2, s / 2);
    },
    3.5,
    3.5,
    1.15,
    maxAnisotropy
  );
  textures.push(neroMarbleSet.map, neroMarbleSet.normalMap, neroMarbleSet.roughnessMap);

  // 2c. Herringbone Luxury Parquet Wood
  const herringboneSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#9c6e42';
      ctx.fillRect(0, 0, s, s);
      const cell = s / 8;
      for (let r = -2; r < 10; r++) {
        for (let c = -2; c < 10; c++) {
          const cx = c * cell;
          const cy = r * cell;
          const dir = (r + c) % 2 === 0;
          const tone = Math.round((hash2d(c + 5, r + 5) - 0.5) * 26);
          ctx.save();
          ctx.translate(cx + cell / 2, cy + cell / 2);
          ctx.rotate(dir ? Math.PI / 4 : -Math.PI / 4);
          ctx.fillStyle = `rgb(${156 + tone}, ${110 + tone}, ${66 + tone})`;
          ctx.fillRect(-cell * 0.68, -cell * 0.24, cell * 1.36, cell * 0.48);
          ctx.strokeStyle = 'rgba(54, 30, 12, 0.35)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-cell * 0.68, -cell * 0.24, cell * 1.36, cell * 0.48);
          ctx.restore();
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#a8a8a8';
      ctx.fillRect(0, 0, s, s);
      const cell = s / 8;
      for (let r = -2; r < 10; r++) {
        for (let c = -2; c < 10; c++) {
          const dir = (r + c) % 2 === 0;
          ctx.save();
          ctx.translate(c * cell + cell / 2, r * cell + cell / 2);
          ctx.rotate(dir ? Math.PI / 4 : -Math.PI / 4);
          ctx.strokeStyle = '#202020';
          ctx.lineWidth = 3;
          ctx.strokeRect(-cell * 0.68, -cell * 0.24, cell * 1.36, cell * 0.48);
          ctx.restore();
        }
      }
    },
    4,
    4,
    1.9,
    maxAnisotropy
  );
  textures.push(herringboneSet.map, herringboneSet.normalMap, herringboneSet.roughnessMap);

  // 2d. Contemporary Matte Charcoal Granite Floor (60x120)
  const graniteSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#535861';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 3200; i++) {
        const x = hash2d(i, 41) * s;
        const y = hash2d(i, 43) * s;
        const v = Math.round(70 + hash2d(i, 47) * 58);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
        ctx.fillRect(x, y, 2.5, 2.5);
      }
      ctx.strokeStyle = 'rgba(32, 36, 42, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(1, 1, s / 2 - 2, s - 2);
      ctx.strokeRect(s / 2 + 1, 1, s / 2 - 2, s - 2);
    },
    (ctx, s) => {
      ctx.fillStyle = '#9e9e9e';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s / 2, s);
      ctx.strokeRect(s / 2, 0, s / 2, s);
    },
    3,
    3,
    1.2,
    maxAnisotropy
  );
  textures.push(graniteSet.map, graniteSet.normalMap, graniteSet.roughnessMap);

  // 3. Geometric Terrazzo Bathroom Tile
  const ceramicSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#d8dfe4';
      ctx.fillRect(0, 0, s, s);
      const grid = 4;
      const cell = s / grid;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const tone = ((r + c) % 2) * 8;
          ctx.fillStyle = `rgb(${212 + tone}, ${220 + tone}, ${226 + tone})`;
          ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
          ctx.strokeStyle = 'rgba(130, 145, 158, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(c * cell + cell / 2, r * cell + 12);
          ctx.lineTo(c * cell + cell - 12, r * cell + cell / 2);
          ctx.lineTo(c * cell + cell / 2, r * cell + cell - 12);
          ctx.lineTo(c * cell + 12, r * cell + cell / 2);
          ctx.closePath();
          ctx.stroke();
        }
      }
      for (let k = 0; k < 280; k++) {
        const fx = hash2d(k, 11) * s;
        const fy = hash2d(k, 13) * s;
        ctx.fillStyle = k % 3 === 0 ? 'rgba(105,118,128,0.32)' : 'rgba(255,255,255,0.5)';
        ctx.fillRect(fx, fy, 3, 2.5);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#505050';
      ctx.fillRect(0, 0, s, s);
      const grid = 4;
      const cell = s / grid;
      ctx.strokeStyle = '#dcdcdc';
      ctx.lineWidth = 4;
      for (let i = 0; i <= grid; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(s, i * cell);
        ctx.stroke();
      }
    },
    3,
    3,
    1.6,
    maxAnisotropy
  );
  textures.push(ceramicSet.map, ceramicSet.normalMap, ceramicSet.roughnessMap);

  // 4. Exterior Ulin Timber Decking
  const deckSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#6f4626';
      ctx.fillRect(0, 0, s, s);
      const slats = 10;
      const sh = s / slats;
      for (let i = 0; i < slats; i++) {
        const d = Math.round((hash2d(i, 5) - 0.5) * 24);
        ctx.fillStyle = `rgb(${120 + d}, ${78 + d}, ${44 + d})`;
        ctx.fillRect(0, i * sh + 2, s, sh - 5);
        ctx.strokeStyle = 'rgba(52, 28, 12, 0.28)';
        for (let g = 0; g < 7; g++) {
          const gy = i * sh + 5 + g * ((sh - 10) / 7);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(s, gy + (hash2d(i, g) - 0.5) * 3);
          ctx.stroke();
        }
        ctx.fillStyle = '#1e1209';
        ctx.fillRect(0, (i + 1) * sh - 3, s, 3);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b8b8b8';
      ctx.fillRect(0, 0, s, s);
      const slats = 10;
      const sh = s / slats;
      ctx.fillStyle = '#181818';
      for (let i = 0; i < slats; i++) {
        ctx.fillRect(0, (i + 1) * sh - 4, s, 4);
      }
    },
    3,
    3,
    2.6,
    maxAnisotropy
  );
  textures.push(deckSet.map, deckSet.normalMap, deckSet.roughnessMap);

  // 5. Exterior Architectural Facade Motif (8 Rich PBR Options)
  const facadeSet = makePairedTexture(
    512,
    (ctx, s) => {
      if (facadeMotif === 'brick_terracotta') {
        ctx.fillStyle = '#924b35';
        ctx.fillRect(0, 0, s, s);
        const rows = 12;
        const cols = 6;
        const bh = s / rows;
        const bw = s / cols;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const d = Math.round((hash2d(c, r) - 0.5) * 32);
            const x = (c * bw + (r % 2) * (bw * 0.5)) % s;
            const drawBrick = (bx: number) => {
              ctx.fillStyle = `rgb(${152 + d}, ${80 + Math.round(d * 0.6)}, ${56 + Math.round(d * 0.5)})`;
              ctx.fillRect(bx + 2, r * bh + 2, bw - 4, bh - 4);
            };
            drawBrick(x);
            if (x + bw > s) drawBrick(x - s);
          }
        }
      } else if (facadeMotif === 'board_concrete') {
        ctx.fillStyle = '#9ca2a9';
        ctx.fillRect(0, 0, s, s);
        const boards = 10;
        const bh = s / boards;
        for (let i = 0; i < boards; i++) {
          const d = Math.round((hash2d(i, 7) - 0.5) * 22);
          ctx.fillStyle = `rgb(${156 + d}, ${162 + d}, ${168 + d})`;
          ctx.fillRect(0, i * bh + 1, s, bh - 2);
          ctx.fillStyle = 'rgba(55,60,68,0.4)';
          ctx.fillRect(0, i * bh, s, 2);
        }
        ctx.fillStyle = 'rgba(42,48,56,0.5)';
        for (let r = 1; r <= 3; r++) {
          for (let c = 1; c <= 3; c++) {
            ctx.beginPath();
            ctx.arc((c * s) / 4, (r * s) / 4, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (facadeMotif === 'travertine_minimal') {
        ctx.fillStyle = '#e0d5c3';
        ctx.fillRect(0, 0, s, s);
        const rows = 6;
        const cols = 3;
        const rh = s / rows;
        const cw = s / cols;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const d = Math.round((hash2d(c + 4, r) - 0.5) * 18);
            ctx.fillStyle = `rgb(${224 + d}, ${214 + d}, ${196 + d})`;
            ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
            ctx.fillStyle = 'rgba(148, 130, 106, 0.24)';
            for (let p = 0; p < 16; p++) {
              const px = c * cw + 6 + hash2d(p, r) * (cw - 20);
              const py = r * rh + 5 + hash2d(c, p) * (rh - 10);
              ctx.fillRect(px, py, 10 + hash2d(p, c) * 16, 1.8);
            }
          }
        }
      } else if (facadeMotif === 'slate_charcoal') {
        ctx.fillStyle = '#252930';
        ctx.fillRect(0, 0, s, s);
        const rows = 12;
        const sh = s / rows;
        for (let r = 0; r < rows; r++) {
          let cursor = 0;
          let step = 0;
          while (cursor < s) {
            const w = 52 + Math.round(hash2d(step, r + 9) * 76);
            const tone = Math.round((hash2d(r + 2, step) - 0.5) * 22);
            ctx.fillStyle = `rgb(${40 + tone}, ${44 + tone}, ${52 + tone})`;
            ctx.fillRect(cursor + 1, r * sh + 1, Math.min(w - 2, s - cursor - 1), sh - 2);
            cursor += w;
            step++;
          }
        }
      } else if (facadeMotif === 'wood_cladding') {
        ctx.fillStyle = '#5c381f';
        ctx.fillRect(0, 0, s, s);
        const slats = 16;
        const sw = s / slats;
        for (let i = 0; i < slats; i++) {
          const d = Math.round((hash2d(i, 12) - 0.5) * 26);
          ctx.fillStyle = `rgb(${128 + d}, ${78 + d}, ${42 + d})`;
          ctx.fillRect(i * sw + 2, 0, sw - 5, s);
          ctx.fillStyle = '#231309';
          ctx.fillRect((i + 1) * sw - 3, 0, 3, s);
        }
      } else if (facadeMotif === 'marble_fluted') {
        ctx.fillStyle = '#edeae4';
        ctx.fillRect(0, 0, s, s);
        const flutes = 18;
        const fw = s / flutes;
        for (let i = 0; i < flutes; i++) {
          const g = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
          g.addColorStop(0, '#cfc9be');
          g.addColorStop(0.45, '#f8f6f2');
          g.addColorStop(1, '#d6d0c4');
          ctx.fillStyle = g;
          ctx.fillRect(i * fw, 0, fw, s);
        }
      } else if (facadeMotif === 'white_stucco') {
        ctx.fillStyle = '#f6f4ef';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 1600; i++) {
          const d = Math.round((hash2d(i, 31) - 0.5) * 10);
          ctx.fillStyle = `rgba(${242 + d}, ${240 + d}, ${234 + d}, 0.5)`;
          ctx.fillRect(hash2d(i, 2) * s, hash2d(i, 5) * s, 8, 5);
        }
      } else {
        // stone_teak
        ctx.fillStyle = '#474c52';
        ctx.fillRect(0, 0, s, s);
        const rows = 14;
        const sh = s / rows;
        for (let r = 0; r < rows; r++) {
          let cursor = 0;
          let step = 0;
          while (cursor < s) {
            const w = 44 + Math.round(hash2d(step, r) * 84);
            const tone = Math.round((hash2d(r, step + 3) - 0.5) * 34);
            ctx.fillStyle = `rgb(${84 + tone}, ${88 + tone}, ${92 + tone})`;
            ctx.fillRect(cursor + 1, r * sh + 1, Math.min(w - 2, s - cursor - 1), sh - 2);
            cursor += w;
            step++;
          }
        }
      }
    },
    (ctx, s) => {
      if (facadeMotif === 'wood_cladding' || facadeMotif === 'marble_fluted') {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);
        const cols = facadeMotif === 'wood_cladding' ? 16 : 18;
        const cw = s / cols;
        for (let i = 0; i < cols; i++) {
          ctx.fillStyle = '#d4d4d4';
          ctx.fillRect(i * cw + 2, 0, cw - 4, s);
          ctx.fillStyle = '#202020';
          ctx.fillRect((i + 1) * cw - 3, 0, 3, s);
        }
        return;
      }
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, s, s);
      const rows = facadeMotif === 'white_stucco' ? 2 : facadeMotif === 'travertine_minimal' ? 6 : facadeMotif === 'board_concrete' ? 10 : 14;
      const sh = s / rows;
      for (let r = 0; r < rows; r++) {
        const shade = Math.round(130 + (hash2d(r, 2) - 0.5) * 75);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, r * sh + 2, s, sh - 3);
        ctx.fillStyle = '#1e1e1e';
        ctx.fillRect(0, r * sh, s, 2.5);
      }
    },
    2,
    2,
    facadeMotif === 'white_stucco' ? 0.9 : 3.5,
    maxAnisotropy
  );
  textures.push(facadeSet.map, facadeSet.normalMap, facadeSet.roughnessMap);

  // 6. Architectural Plaster Stucco Wall
  const wallSet = makePairedTexture(
    256,
    (ctx, s) => {
      const base = new THREE.Color(palette?.wallColor || '#f2efe9');
      const r0 = Math.round(base.r * 255);
      const g0 = Math.round(base.g * 255);
      const b0 = Math.round(base.b * 255);
      ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        const x = hash2d(i, 1) * s;
        const y = hash2d(i, 2) * s;
        const d = Math.round((hash2d(i, 3) - 0.5) * 12);
        ctx.fillStyle = `rgba(${Math.min(255, Math.max(0, r0 + d))},${Math.min(255, Math.max(0, g0 + d))},${Math.min(255, Math.max(0, b0 + d))},0.35)`;
        ctx.fillRect(x, y, 4, 3);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b8b8b8';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1400; i++) {
        const x = hash2d(i, 4) * s;
        const y = hash2d(i, 5) * s;
        const v = Math.round(160 + (hash2d(i, 6) - 0.5) * 48);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
    },
    4,
    2,
    0.75,
    maxAnisotropy
  );
  textures.push(wallSet.map, wallSet.normalMap, wallSet.roughnessMap);

  // 7. Roof Material Finish (4 Architectural Roof Types)
  const roofSet = makePairedTexture(
    256,
    (ctx, s) => {
      if (roofFinish === 'terracotta_tile') {
        ctx.fillStyle = '#a34c33';
        ctx.fillRect(0, 0, s, s);
        const cols = 8;
        const rows = 8;
        const cw = s / cols;
        const rh = s / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const d = Math.round((hash2d(c, r) - 0.5) * 26);
            ctx.fillStyle = `rgb(${168 + d}, ${78 + Math.round(d * 0.6)}, ${52 + Math.round(d * 0.4)})`;
            ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
            ctx.fillStyle = 'rgba(38, 16, 10, 0.35)';
            ctx.fillRect(c * cw, (r + 1) * rh - 3, cw, 3);
          }
        }
      } else if (roofFinish === 'shingle_dark') {
        ctx.fillStyle = '#252830';
        ctx.fillRect(0, 0, s, s);
        const rows = 10;
        const rh = s / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 6; c++) {
            const d = Math.round((hash2d(c + 3, r) - 0.5) * 18);
            ctx.fillStyle = `rgb(${38 + d}, ${42 + d}, ${48 + d})`;
            ctx.fillRect((c * s) / 6 + 1, r * rh + 1, s / 6 - 2, rh - 2);
          }
        }
      } else if (roofFinish === 'concrete_deck') {
        ctx.fillStyle = '#8b9199';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 800; i++) {
          const v = Math.round(132 + (hash2d(i, 5) - 0.5) * 28);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
          ctx.fillRect(hash2d(i, 1) * s, hash2d(i, 2) * s, 5, 5);
        }
      } else {
        const base = new THREE.Color(palette?.roofColor || '#2a303a');
        ctx.fillStyle = `#${base.getHexString()}`;
        ctx.fillRect(0, 0, s, s);
        const seams = 8;
        const sw = s / seams;
        for (let i = 0; i < seams; i++) {
          ctx.fillStyle = 'rgba(255,255,255,0.09)';
          ctx.fillRect(i * sw, 0, 3, s);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(i * sw + 3, 0, 3, s);
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, s, s);
      if (roofFinish === 'terracotta_tile') {
        const rows = 8;
        const rh = s / rows;
        for (let r = 0; r < rows; r++) {
          ctx.fillStyle = '#d4d4d4';
          ctx.fillRect(0, r * rh + 2, s, rh - 4);
          ctx.fillStyle = '#242424';
          ctx.fillRect(0, (r + 1) * rh - 3, s, 3);
        }
      } else {
        const seams = 8;
        const sw = s / seams;
        for (let i = 0; i < seams; i++) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(i * sw, 0, 5, s);
        }
      }
    },
    6,
    4,
    2.5,
    maxAnisotropy
  );
  textures.push(roofSet.map, roofSet.normalMap, roofSet.roughnessMap);

  // 7b. Neighborhood Asphalt Street & Garden Pebble Gravel
  const asphaltSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#333840';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 3600; i++) {
        const v = Math.round(40 + hash2d(i, 61) * 34);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        ctx.fillRect(hash2d(i, 62) * s, hash2d(i, 63) * s, 2, 2);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 3000; i++) {
        const v = Math.round(90 + hash2d(i, 64) * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(hash2d(i, 65) * s, hash2d(i, 66) * s, 2, 2);
      }
    },
    6,
    2,
    1.6,
    maxAnisotropy
  );
  textures.push(asphaltSet.map, asphaltSet.normalMap, asphaltSet.roughnessMap);

  const gravelSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9b968d';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const gx = hash2d(i, 71) * s;
        const gy = hash2d(i, 72) * s;
        const r = 3 + hash2d(i, 73) * 5;
        const v = Math.round(135 + (hash2d(i, 74) - 0.5) * 65);
        ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
        ctx.beginPath();
        ctx.ellipse(gx, gy, r, r * 0.78, hash2d(i, 75) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#505050';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const gx = hash2d(i, 71) * s;
        const gy = hash2d(i, 72) * s;
        const r = 3 + hash2d(i, 73) * 5;
        ctx.fillStyle = '#dcdcdc';
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    4,
    4,
    2.4,
    maxAnisotropy
  );
  textures.push(gravelSet.map, gravelSet.normalMap, gravelSet.roughnessMap);

  // 8. Lush Organic Tropical Grass Lawn with FBM Soil/Moss Variation
  const grassSet = makePairedTexture(
    512,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const n = fbm(x * 0.025, y * 0.025, 4);
          const idx = (y * s + x) * 4;
          img.data[idx] = Math.round(62 + n * 38);
          img.data[idx + 1] = Math.round(92 + n * 52);
          img.data[idx + 2] = Math.round(44 + n * 24);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      for (let i = 0; i < 8500; i++) {
        const x = hash2d(i, 17) * s;
        const y = hash2d(i, 19) * s;
        const h = hash2d(i, 23);
        ctx.strokeStyle =
          h > 0.65 ? 'rgba(130, 168, 76, 0.5)' : h > 0.3 ? 'rgba(54, 88, 38, 0.5)' : 'rgba(98, 134, 58, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (h - 0.5) * 3, y - 5 - h * 4);
        ctx.stroke();
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b4b4b4';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 5000; i++) {
        const x = hash2d(i, 29) * s;
        const y = hash2d(i, 31) * s;
        const v = Math.round(135 + hash2d(i, 37) * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 5);
      }
    },
    10,
    10,
    2.4,
    maxAnisotropy
  );
  textures.push(grassSet.map, grassSet.normalMap, grassSet.roughnessMap);

  // 9. Pool Water Ripple Normal Map + Pool Floor Caustics Texture
  const rippleCanvas = document.createElement('canvas');
  rippleCanvas.width = 256;
  rippleCanvas.height = 256;
  const rctx = rippleCanvas.getContext('2d')!;
  rctx.fillStyle = '#808080';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const wave =
        Math.sin(x * 0.14 + Math.cos(y * 0.11) * 1.6) * 0.45 +
        Math.cos(y * 0.18 - Math.sin(x * 0.09) * 1.2) * 0.45 +
        Math.sin((x + y) * 0.22) * 0.15;
      const g = Math.round(128 + wave * 44);
      rctx.fillStyle = `rgb(${g},${g},${g})`;
      rctx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormal = heightCanvasToNormalTexture(rippleCanvas, 1.75, 6, 6, maxAnisotropy);
  textures.push(waterNormal);

  const poolCausticSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#185363';
      ctx.fillRect(0, 0, s, s);
      const cell = s / 8;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const d = Math.round((hash2d(c, r) - 0.5) * 18);
          ctx.fillStyle = `rgb(${22 + d}, ${88 + d}, ${106 + d})`;
          ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
        }
      }
      // Subtle sunlight caustic ribbons on underwater mosaic
      ctx.strokeStyle = 'rgba(138, 232, 245, 0.28)';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 14; k++) {
        ctx.beginPath();
        const sx = hash2d(k, 2) * s;
        const sy = hash2d(k, 5) * s;
        ctx.ellipse(sx, sy, 18 + hash2d(k, 8) * 28, 10 + hash2d(k, 9) * 18, hash2d(k, 4) * Math.PI, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, s, s);
      const cell = s / 8;
      ctx.strokeStyle = '#d0d0d0';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(s, i * cell);
        ctx.stroke();
      }
    },
    4,
    2,
    1.1,
    maxAnisotropy
  );
  textures.push(poolCausticSet.map, poolCausticSet.normalMap, poolCausticSet.roughnessMap);

  // 10. Woven Linen Fabric Normal & Roughness Texture (for Sofas, Pillows, Daybeds)
  const fabricSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#e6e1d8';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(0, y, s, 2);
      }
      for (let x = 0; x < s; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(x, 0, 2, s);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#a0a0a0';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          const v = (x + y) % 8 === 0 ? 190 : 120;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    },
    6,
    6,
    0.85,
    maxAnisotropy
  );
  textures.push(fabricSet.map, fabricSet.normalMap, fabricSet.roughnessMap);

  // 11. Ringed Palm Bark & Fissured Hardwood Bark Textures
  const palmBarkSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6c5a4b';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 14) {
        const tone = Math.round((hash2d(y, 3) - 0.5) * 24);
        ctx.fillStyle = `rgb(${108 + tone}, ${90 + tone}, ${74 + tone})`;
        ctx.fillRect(0, y, s, 11);
        ctx.fillStyle = 'rgba(42, 32, 24, 0.55)';
        ctx.fillRect(0, y + 11, s, 3);
      }
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = 'rgba(44, 34, 24, 0.28)';
        ctx.fillRect(hash2d(i, 7) * s, hash2d(i, 9) * s, 2, 8);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#9e9e9e';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 14) {
        ctx.fillStyle = '#383838';
        ctx.fillRect(0, y + 10, s, 4);
      }
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = '#505050';
        ctx.fillRect(hash2d(i, 11) * s, hash2d(i, 13) * s, 2, 8);
      }
    },
    1,
    4,
    2.4,
    maxAnisotropy
  );
  textures.push(palmBarkSet.map, palmBarkSet.normalMap, palmBarkSet.roughnessMap);

  const hardwoodBarkSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#544537';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 320; i++) {
        const x = hash2d(i, 1) * s;
        const y = hash2d(i, 2) * s;
        const h = 18 + hash2d(i, 3) * 44;
        const d = Math.round((hash2d(i, 4) - 0.5) * 28);
        ctx.fillStyle = `rgb(${82 + d}, ${68 + d}, ${54 + d})`;
        ctx.fillRect(x, y, 4 + hash2d(i, 5) * 5, h);
      }
      // Subtle tropical lichen accents
      for (let m = 0; m < 25; m++) {
        ctx.fillStyle = 'rgba(92, 112, 72, 0.22)';
        ctx.beginPath();
        ctx.arc(hash2d(m, 8) * s, hash2d(m, 9) * s, 6 + hash2d(m, 10) * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 360; i++) {
        const v = hash2d(i, 6) > 0.5 ? 210 : 40;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(hash2d(i, 1) * s, hash2d(i, 2) * s, 3, 24 + hash2d(i, 3) * 35);
      }
    },
    2,
    3,
    2.8,
    maxAnisotropy
  );
  textures.push(hardwoodBarkSet.map, hardwoodBarkSet.normalMap, hardwoodBarkSet.roughnessMap);

  // 12. Hyper-Realistic Botanical Pinnate Palm Frond Alpha + Normal Map (512x512)
  const palmFrondSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Central woody green rachis stem tapering upward
      const stemGrad = ctx.createLinearGradient(s / 2, s, s / 2, 10);
      stemGrad.addColorStop(0, '#5a6b31');
      stemGrad.addColorStop(0.5, '#4c732e');
      stemGrad.addColorStop(1, '#78a13d');
      ctx.strokeStyle = stemGrad;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s / 2, s - 6);
      ctx.quadraticCurveTo(s / 2 + 4, s * 0.5, s / 2, 18);
      ctx.stroke();

      // 30 pairs of slender tapering pinnate palm leaflets
      const pairs = 28;
      for (let i = 0; i < pairs; i++) {
        const t = i / (pairs - 1);
        const y = s - 26 - t * (s - 56);
        const span = Math.sin(t * Math.PI * 0.92 + 0.14) * (s * 0.44);
        const bladeW = 12 - t * 4;
        const gTone = Math.round(98 + t * 38 + (hash2d(i, 2) - 0.5) * 18);
        const rTone = Math.round(52 + t * 30);
        const bTone = Math.round(32 + t * 14);
        const cBase = `rgb(${rTone}, ${gTone}, ${bTone})`;
        const cTip = `rgb(${rTone + 22}, ${Math.min(200, gTone + 32)}, ${bTone + 8})`;

        for (const side of [-1, 1]) {
          const jitter = (hash2d(i, side + 4) - 0.5) * 0.12;
          const angle = side * (Math.PI * 0.38 - t * 0.36 + jitter);
          ctx.save();
          ctx.translate(s / 2, y);
          ctx.rotate(angle);
          const lg = ctx.createLinearGradient(0, 0, 0, -span);
          lg.addColorStop(0, cBase);
          lg.addColorStop(0.75, cTip);
          lg.addColorStop(1, '#98bd4c');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(bladeW * 0.7, -span * 0.3, bladeW * 0.45, -span * 0.75, 0, -span);
          ctx.bezierCurveTo(-bladeW * 0.45, -span * 0.75, -bladeW * 0.7, -span * 0.3, 0, 0);
          ctx.closePath();
          ctx.fill();

          // Leaflet central rib
          ctx.strokeStyle = 'rgba(175, 210, 104, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -2);
          ctx.lineTo(0, -span * 0.9);
          ctx.stroke();
          ctx.restore();
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(s / 2, s - 6);
      ctx.lineTo(s / 2, 18);
      ctx.stroke();
      const pairs = 28;
      for (let i = 0; i < pairs; i++) {
        const t = i / (pairs - 1);
        const y = s - 26 - t * (s - 56);
        const span = Math.sin(t * Math.PI * 0.92 + 0.14) * (s * 0.44);
        for (const side of [-1, 1]) {
          const angle = side * (Math.PI * 0.38 - t * 0.36);
          ctx.save();
          ctx.translate(s / 2, y);
          ctx.rotate(angle);
          ctx.fillStyle = '#c8c8c8';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(5, -span * 0.5, 0, -span);
          ctx.quadraticCurveTo(-5, -span * 0.5, 0, 0);
          ctx.fill();
          ctx.restore();
        }
      }
    },
    1,
    1,
    1.8,
    maxAnisotropy,
    false
  );
  textures.push(palmFrondSet.map, palmFrondSet.normalMap, palmFrondSet.roughnessMap);

  // 13. Hyper-Realistic Broadleaf Tree Canopy Sprig Alpha Texture (Branch + 22 Veined Leaves)
  const canopyLeafSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Organic dark twig skeleton
      ctx.strokeStyle = '#534332';
      ctx.lineCap = 'round';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s - 12);
      ctx.quadraticCurveTo(s * 0.48, s * 0.55, s * 0.52, s * 0.14);
      ctx.stroke();

      ctx.lineWidth = 4.5;
      const twigs: Array<[number, number, number, number]> = [
        [s * 0.49, s * 0.72, s * 0.22, s * 0.52],
        [s * 0.5, s * 0.68, s * 0.78, s * 0.48],
        [s * 0.5, s * 0.48, s * 0.2, s * 0.28],
        [s * 0.51, s * 0.44, s * 0.82, s * 0.26],
      ];
      for (const [x1, y1, x2, y2] of twigs) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 12, x2, y2);
        ctx.stroke();
      }

      // Rich layered organic leaves (dark underside leaves first, sun-kissed leaves on top)
      for (let i = 0; i < 24; i++) {
        const angle = (hash2d(i, 3) - 0.5) * 2.1;
        const lx = s * (0.18 + hash2d(i, 7) * 0.64);
        const ly = s * (0.24 + hash2d(i, 11) * 0.62);
        const len = 78 + hash2d(i, 13) * 58;
        const wid = len * (0.38 + hash2d(i, 17) * 0.14);
        const shade = i < 10 ? 0 : 1;
        const baseC = shade ? '#37662a' : '#264a1f';
        const tipC = shade ? '#5d963b' : '#3d6e2e';
        drawLeafShape(ctx, lx, ly, len, wid, angle, baseC, tipC, 'rgba(155, 198, 92, 0.45)');
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 24; i++) {
        const angle = (hash2d(i, 3) - 0.5) * 2.1;
        const lx = s * (0.18 + hash2d(i, 7) * 0.64);
        const ly = s * (0.24 + hash2d(i, 11) * 0.62);
        const len = 78 + hash2d(i, 13) * 58;
        const wid = len * 0.44;
        const shade = Math.round(135 + hash2d(i, 21) * 90);
        drawLeafShape(ctx, lx, ly, len, wid, angle, `rgb(${shade},${shade},${shade})`, '#e5e5e5', '#ffffff');
      }
    },
    1,
    1,
    1.9,
    maxAnisotropy,
    false
  );
  textures.push(canopyLeafSet.map, canopyLeafSet.normalMap, canopyLeafSet.roughnessMap);

  // 14. Tropical Sword/Fern Shrub Blade Texture (for Garden Beds)
  const shrubLeafSet = makePairedTexture(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Central sword/heliconia botanical cluster
      const blades = [
        { x: s * 0.5, y: s - 6, len: s * 0.88, w: 34, ang: 0, c1: '#2f5f26', c2: '#5d943a' },
        { x: s * 0.48, y: s - 8, len: s * 0.78, w: 30, ang: -0.26, c1: '#285220', c2: '#4e8332' },
        { x: s * 0.52, y: s - 8, len: s * 0.78, w: 30, ang: 0.26, c1: '#285220', c2: '#4e8332' },
        { x: s * 0.45, y: s - 10, len: s * 0.65, w: 24, ang: -0.5, c1: '#356a2c', c2: '#6ea844' },
        { x: s * 0.55, y: s - 10, len: s * 0.65, w: 24, ang: 0.5, c1: '#356a2c', c2: '#6ea844' },
      ];
      for (const b of blades) {
        drawLeafShape(ctx, b.x, b.y, b.len, b.w, b.ang, b.c1, b.c2, 'rgba(182, 216, 108, 0.48)');
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, s, s);
      for (const ang of [0, -0.26, 0.26, -0.5, 0.5]) {
        drawLeafShape(ctx, s * 0.5, s - 8, s * 0.8, 28, ang, '#9a9a9a', '#dadada', '#ffffff');
      }
    },
    1,
    1,
    1.6,
    maxAnisotropy,
    false
  );
  textures.push(shrubLeafSet.map, shrubLeafSet.normalMap, shrubLeafSet.roughnessMap);

  // 15. Fenestrated Monstera Deliciosa Leaf Alpha Texture (for Indoor Plants)
  const monsteraCanvas = document.createElement('canvas');
  monsteraCanvas.width = 256;
  monsteraCanvas.height = 256;
  const mctx = monsteraCanvas.getContext('2d')!;
  mctx.clearRect(0, 0, 256, 256);
  const mGrad = mctx.createRadialGradient(128, 130, 12, 128, 128, 120);
  mGrad.addColorStop(0, '#2a5926');
  mGrad.addColorStop(0.7, '#3b7533');
  mGrad.addColorStop(1, '#4f8c3e');
  mctx.fillStyle = mGrad;
  mctx.beginPath();
  mctx.moveTo(128, 242);
  mctx.bezierCurveTo(228, 224, 244, 110, 128, 18);
  mctx.bezierCurveTo(12, 110, 28, 224, 128, 242);
  mctx.closePath();
  mctx.fill();
  // Cut characteristic Monstera fenestrations (slits)
  mctx.globalCompositeOperation = 'destination-out';
  for (const side of [-1, 1]) {
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const sy = 75 + sIdx * 36;
      mctx.beginPath();
      mctx.ellipse(128 + side * 78, sy, 42, 7, side * 0.28, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  mctx.globalCompositeOperation = 'source-over';
  mctx.strokeStyle = 'rgba(138, 188, 96, 0.55)';
  mctx.lineWidth = 3;
  mctx.beginPath();
  mctx.moveTo(128, 238);
  mctx.lineTo(128, 26);
  mctx.stroke();

  const monsteraMap = new THREE.CanvasTexture(monsteraCanvas);
  monsteraMap.colorSpace = THREE.SRGBColorSpace;
  monsteraMap.anisotropy = maxAnisotropy;
  monsteraMap.needsUpdate = true;
  textures.push(monsteraMap);

  // 16. Soft Radial Contact Shadow Texture (grounds trees, planters, columns & furniture)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sg.addColorStop(0, 'rgba(10, 14, 18, 0.72)');
  sg.addColorStop(0.45, 'rgba(12, 16, 20, 0.36)');
  sg.addColorStop(1, 'rgba(12, 16, 20, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const contactTex = new THREE.CanvasTexture(shadowCanvas);
  contactTex.needsUpdate = true;
  textures.push(contactTex);

  // Construct Calibrated Hyper-Realistic PBR Materials
  const wall = new THREE.MeshStandardMaterial({
    map: wallSet.map,
    normalMap: wallSet.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: wallSet.roughnessMap,
    roughness: 0.84,
    metalness: 0.02,
  });

  const facadeAccent = new THREE.MeshStandardMaterial({
    map: facadeSet.map,
    normalMap: facadeSet.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: facadeSet.roughnessMap,
    roughness: 0.86,
    metalness: 0.04,
  });

  const trim = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.trimColor || '#20252d'),
    roughness: 0.28,
    metalness: 0.82,
  });

  const roof = new THREE.MeshPhysicalMaterial({
    map: roofSet.map,
    normalMap: roofSet.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: roofFinish === 'standing_seam' ? 0.38 : roofFinish === 'terracotta_tile' ? 0.62 : 0.78,
    metalness: roofFinish === 'standing_seam' ? 0.62 : 0.04,
    clearcoat: roofFinish === 'terracotta_tile' ? 0.22 : roofFinish === 'standing_seam' ? 0.28 : 0.06,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.woodTone || '#a67444'),
    map: oakSet.map,
    normalMap: oakSet.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.48,
    metalness: 0.04,
  });

  const marble = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette?.floorAccent || '#ffffff'),
    map: marbleSet.map,
    normalMap: marbleSet.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: marbleSet.roughnessMap,
    roughness: 0.28,
    metalness: 0.03,
    clearcoat: 0.84,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.35,
  });

  const neroMarble = new THREE.MeshPhysicalMaterial({
    map: neroMarbleSet.map,
    normalMap: neroMarbleSet.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: neroMarbleSet.roughnessMap,
    roughness: 0.2,
    metalness: 0.05,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.55,
  });

  const oak = new THREE.MeshStandardMaterial({
    map: oakSet.map,
    normalMap: oakSet.normalMap,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: oakSet.roughnessMap,
    roughness: 0.5,
    metalness: 0.03,
  });

  const walnut = new THREE.MeshStandardMaterial({
    color: 0x69452c,
    map: oakSet.map,
    normalMap: oakSet.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: oakSet.roughnessMap,
    roughness: 0.44,
    metalness: 0.04,
  });

  const herringbone = new THREE.MeshStandardMaterial({
    map: herringboneSet.map,
    normalMap: herringboneSet.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: herringboneSet.roughnessMap,
    roughness: 0.46,
    metalness: 0.04,
  });

  const ceramic = new THREE.MeshPhysicalMaterial({
    map: ceramicSet.map,
    normalMap: ceramicSet.normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughnessMap: ceramicSet.roughnessMap,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.55,
  });

  const graniteMatte = new THREE.MeshStandardMaterial({
    map: graniteSet.map,
    normalMap: graniteSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: graniteSet.roughnessMap,
    roughness: 0.62,
    metalness: 0.06,
  });

  const deck = new THREE.MeshStandardMaterial({
    map: deckSet.map,
    normalMap: deckSet.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: deckSet.roughnessMap,
    roughness: 0.68,
    metalness: 0.02,
  });

  const concrete = new THREE.MeshStandardMaterial({
    map: facadeMotif === 'board_concrete' ? facadeSet.map : wallSet.map,
    color: 0xa2a8b0,
    normalMap: facadeSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.84,
    metalness: 0.04,
  });

  const grass = new THREE.MeshStandardMaterial({
    map: grassSet.map,
    normalMap: grassSet.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.9,
    metalness: 0.0,
  });

  const paver = new THREE.MeshStandardMaterial({
    color: 0xbeb9b0,
    normalMap: wallSet.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.8,
    metalness: 0.02,
  });

  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltSet.map,
    normalMap: asphaltSet.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.88,
    metalness: 0.02,
  });

  const gravel = new THREE.MeshStandardMaterial({
    map: gravelSet.map,
    normalMap: gravelSet.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.94,
    metalness: 0.0,
  });

  const hedgeLeaf = new THREE.MeshPhysicalMaterial({
    map: canopyLeafSet.map,
    normalMap: canopyLeafSet.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.68,
    metalness: 0.02,
    sheen: 0.3,
    sheenColor: new THREE.Color(0x6fa446),
  });

  const steel = new THREE.MeshPhysicalMaterial({
    color: 0x3f4856,
    metalness: 0.92,
    roughness: 0.2,
    anisotropy: 0.72,
    envMapIntensity: 1.4,
  });

  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xd6b16a,
    metalness: 0.94,
    roughness: 0.18,
    anisotropy: 0.65,
    envMapIntensity: 1.5,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcce8f5,
    metalness: 0.04,
    roughness: 0.03,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.98,
    ior: 1.52,
    thickness: 0.16,
    clearcoat: 1.0,
    envMapIntensity: 1.55,
    depthWrite: false,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x267e90,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.06,
    roughness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.8,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.95,
    ior: 1.333,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.8,
  });

  const poolTile = new THREE.MeshPhysicalMaterial({
    map: poolCausticSet.map,
    normalMap: poolCausticSet.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.28,
    clearcoat: 0.5,
  });

  const emissiveWarm = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffc66c,
    emissiveIntensity: 2.3,
    roughness: 0.18,
  });

  const fabricLinen = new THREE.MeshPhysicalMaterial({
    color: 0xe2dcd2,
    map: fabricSet.map,
    normalMap: fabricSet.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xf8f5ef),
  });

  const fabricCharcoal = new THREE.MeshPhysicalMaterial({
    color: 0x3b424d,
    normalMap: fabricSet.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.85,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x6d7787),
  });

  const cushionAccent = new THREE.MeshPhysicalMaterial({
    color: 0x9c5b39,
    normalMap: fabricSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.82,
    sheen: 0.9,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xc4825c),
  });

  const rugMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9c1b4,
    normalMap: fabricSet.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.95,
    sheen: 0.6,
    sheenRoughness: 0.8,
  });

  const palmBark = new THREE.MeshStandardMaterial({
    map: palmBarkSet.map,
    normalMap: palmBarkSet.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: palmBarkSet.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const hardwoodBark = new THREE.MeshStandardMaterial({
    map: hardwoodBarkSet.map,
    normalMap: hardwoodBarkSet.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: hardwoodBarkSet.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  const palmFrond = new THREE.MeshPhysicalMaterial({
    map: palmFrondSet.map,
    normalMap: palmFrondSet.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.35,
    sheen: 0.32,
    sheenColor: new THREE.Color(0x9ac964),
  });

  const canopyLeaf = new THREE.MeshPhysicalMaterial({
    map: canopyLeafSet.map,
    normalMap: canopyLeafSet.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.54,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.38,
    sheen: 0.35,
    sheenColor: new THREE.Color(0x88bc55),
  });

  const shrubLeaf = new THREE.MeshPhysicalMaterial({
    map: shrubLeafSet.map,
    normalMap: shrubLeafSet.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.46,
    clearcoat: 0.2,
    clearcoatRoughness: 0.32,
  });

  const monsteraLeaf = new THREE.MeshPhysicalMaterial({
    map: monsteraMap,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.34,
    clearcoat: 0.36,
    clearcoatRoughness: 0.24,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x3b2d22,
    normalMap: grassSet.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.96,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.44,
  });

  const mepClean = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.24 });
  const mepWaste = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.36, metalness: 0.14 });
  const mepElec = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.48 });
  const mepHvac = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.24, metalness: 0.68 });

  const allMaterials = [
    wall,
    facadeAccent,
    trim,
    roof,
    wood,
    marble,
    neroMarble,
    oak,
    walnut,
    herringbone,
    ceramic,
    graniteMatte,
    deck,
    concrete,
    grass,
    paver,
    asphalt,
    gravel,
    hedgeLeaf,
    steel,
    brass,
    glass,
    water,
    poolTile,
    emissiveWarm,
    fabricLinen,
    fabricCharcoal,
    cushionAccent,
    rugMat,
    palmBark,
    hardwoodBark,
    palmFrond,
    canopyLeaf,
    shrubLeaf,
    monsteraLeaf,
    soilMat,
    contactShadow,
    mepClean,
    mepWaste,
    mepElec,
    mepHvac,
  ];

  return {
    wall,
    facadeAccent,
    trim,
    roof,
    wood,
    marble,
    neroMarble,
    oak,
    walnut,
    herringbone,
    ceramic,
    graniteMatte,
    deck,
    concrete,
    grass,
    paver,
    asphalt,
    gravel,
    hedgeLeaf,
    steel,
    brass,
    glass,
    water,
    poolTile,
    emissiveWarm,
    fabricLinen,
    fabricCharcoal,
    cushionAccent,
    rugMat,
    palmBark,
    hardwoodBark,
    palmFrond,
    canopyLeaf,
    shrubLeaf,
    monsteraLeaf,
    soilMat,
    contactShadow,
    mepClean,
    mepWaste,
    mepElec,
    mepHvac,
    waterNormal,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
