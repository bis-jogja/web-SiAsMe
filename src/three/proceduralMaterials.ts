import * as THREE from 'three';

export type FacadeMotif = 'stone_teak' | 'board_concrete' | 'brick_terracotta' | 'travertine_minimal';

export interface ProceduralMaterialSet {
  wall: THREE.MeshStandardMaterial;
  facadeAccent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  roof: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshStandardMaterial;
  marble: THREE.MeshPhysicalMaterial;
  oak: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  paver: THREE.MeshStandardMaterial;
  steel: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  emissiveWarm: THREE.MeshStandardMaterial;
  mepClean: THREE.MeshStandardMaterial;
  mepWaste: THREE.MeshStandardMaterial;
  mepElec: THREE.MeshStandardMaterial;
  mepHvac: THREE.MeshStandardMaterial;
  waterNormal: THREE.Texture;
  dispose: () => void;
}

// Deterministic pseudo-random helper for crisp procedural grain
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Converts a grayscale height canvas into a tangent-space Normal Map via Sobel filter
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  maxAnisotropy: number
): { map: THREE.CanvasTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture } {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  drawColor(cCanvas.getContext('2d')!, size);

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = maxAnisotropy;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  drawHeight(hCanvas.getContext('2d')!, size);

  const normalMap = heightCanvasToNormalTexture(hCanvas, normalStrength, repeatX, repeatY, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(hCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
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
  facadeMotif: FacadeMotif = 'stone_teak'
): ProceduralMaterialSet {
  const textures: THREE.Texture[] = [];

  // 1. Herringbone / Wood Plank Parquet (Oak) with Bevel Normal & Grain
  const oakSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#b98957';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const pw = s / cols;
      const ph = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h = hash2d(c + r * 3, r);
          const tone = Math.round((h - 0.5) * 26);
          const x = ((c * pw + (r % 2) * (pw * 0.5)) % s);
          const drawPlank = (px: number) => {
            ctx.fillStyle = `rgb(${182 + tone}, ${134 + tone}, ${86 + tone})`;
            ctx.fillRect(px + 1, r * ph + 1, pw - 2, ph - 2);
            // Fine wood grain
            ctx.strokeStyle = `rgba(92, 58, 28, ${0.14 + h * 0.08})`;
            ctx.lineWidth = 1;
            for (let g = 0; g < 9; g++) {
              const gy = r * ph + 4 + ((g + 0.5) / 9) * (ph - 8);
              ctx.beginPath();
              ctx.moveTo(px + 2, gy);
              ctx.bezierCurveTo(
                px + pw * 0.35,
                gy + (hash2d(g, r) - 0.5) * 5,
                px + pw * 0.7,
                gy + (hash2d(c, g) - 0.5) * 5,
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
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const pw = s / cols;
      const ph = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c * pw + (r % 2) * (pw * 0.5)) % s;
          ctx.fillStyle = '#3a3a3a';
          ctx.fillRect(x, r * ph, pw, 2);
          ctx.fillRect(x, r * ph, 2, ph);
          if (x + pw > s) {
            ctx.fillRect(x - s, r * ph, pw, 2);
            ctx.fillRect(x - s, r * ph, 2, ph);
          }
        }
      }
    },
    3.5,
    3.5,
    1.8,
    maxAnisotropy
  );
  textures.push(oakSet.map, oakSet.normalMap, oakSet.roughnessMap);

  // 2. Calacatta Gold / Architectural Veined Marble
  const marbleSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(0, 0, s, s);
      // Warm cloudy stone patches
      for (let i = 0; i < 18; i++) {
        const x = hash2d(i, 1) * s;
        const y = hash2d(i, 2) * s;
        const rad = 40 + hash2d(i, 3) * 90;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, rad);
        grad.addColorStop(0, 'rgba(214, 206, 194, 0.25)');
        grad.addColorStop(1, 'rgba(244, 241, 234, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
      }
      // Crisp mineral veins
      for (let v = 0; v < 16; v++) {
        ctx.strokeStyle = v % 3 === 0 ? 'rgba(176, 148, 108, 0.34)' : 'rgba(128, 130, 134, 0.28)';
        ctx.lineWidth = v % 4 === 0 ? 2.2 : 1.1;
        ctx.beginPath();
        let x = hash2d(v, 9) * s;
        let y = 0;
        ctx.moveTo(x, y);
        for (let step = 0; step < 16; step++) {
          y += s / 16;
          x += (hash2d(v, step + 20) - 0.45) * 44;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Tile joints (2x2 large-format 80x80cm slabs)
      ctx.strokeStyle = 'rgba(140, 136, 130, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
      ctx.strokeRect(s / 2 + 1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    },
    (ctx, s) => {
      ctx.fillStyle = '#484848'; // smooth glossy slabs (low roughness)
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#e0e0e0'; // matte grout lines
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, s / 2, s / 2);
      ctx.strokeRect(s / 2, 0, s / 2, s / 2);
      ctx.strokeRect(0, s / 2, s / 2, s / 2);
      ctx.strokeRect(s / 2, s / 2, s / 2, s / 2);
    },
    4,
    4,
    1.2,
    maxAnisotropy
  );
  textures.push(marbleSet.map, marbleSet.normalMap, marbleSet.roughnessMap);

  // 3. Geometric Patterned Terrazzo / Ceramic Bathroom Tile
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
          // Subtle geometric diamond motif inside tile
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
      // Terrazzo mineral flecks
      for (let k = 0; k < 220; k++) {
        const fx = hash2d(k, 11) * s;
        const fy = hash2d(k, 13) * s;
        ctx.fillStyle = k % 3 === 0 ? 'rgba(110,122,132,0.28)' : 'rgba(255,255,255,0.45)';
        ctx.fillRect(fx, fy, 2.5, 2.5);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#555555';
      ctx.fillRect(0, 0, s, s);
      const grid = 4;
      const cell = s / grid;
      ctx.strokeStyle = '#d8d8d8';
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
      ctx.fillStyle = '#754b2a';
      ctx.fillRect(0, 0, s, s);
      const slats = 10;
      const sh = s / slats;
      for (let i = 0; i < slats; i++) {
        const d = Math.round((hash2d(i, 5) - 0.5) * 20);
        ctx.fillStyle = `rgb(${124 + d}, ${80 + d}, ${46 + d})`;
        ctx.fillRect(0, i * sh + 2, s, sh - 5);
        ctx.strokeStyle = 'rgba(56, 32, 16, 0.25)';
        for (let g = 0; g < 6; g++) {
          const gy = i * sh + 6 + g * ((sh - 10) / 6);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(s, gy + (hash2d(i, g) - 0.5) * 3);
          ctx.stroke();
        }
        ctx.fillStyle = '#25160c';
        ctx.fillRect(0, (i + 1) * sh - 3, s, 3);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b5b5b5';
      ctx.fillRect(0, 0, s, s);
      const slats = 10;
      const sh = s / slats;
      ctx.fillStyle = '#222222';
      for (let i = 0; i < slats; i++) {
        ctx.fillRect(0, (i + 1) * sh - 4, s, 4);
      }
    },
    3,
    3,
    2.4,
    maxAnisotropy
  );
  textures.push(deckSet.map, deckSet.normalMap, deckSet.roughnessMap);

  // 5. Exterior Architectural Facade Motif (Switchable!)
  const facadeSet = makePairedTexture(
    512,
    (ctx, s) => {
      if (facadeMotif === 'brick_terracotta') {
        ctx.fillStyle = '#9c523b';
        ctx.fillRect(0, 0, s, s);
        const rows = 12;
        const cols = 6;
        const bh = s / rows;
        const bw = s / cols;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const d = Math.round((hash2d(c, r) - 0.5) * 28);
            const x = (c * bw + (r % 2) * (bw * 0.5)) % s;
            const drawBrick = (bx: number) => {
              ctx.fillStyle = `rgb(${156 + d}, ${82 + Math.round(d * 0.6)}, ${58 + Math.round(d * 0.5)})`;
              ctx.fillRect(bx + 2, r * bh + 2, bw - 4, bh - 4);
            };
            drawBrick(x);
            if (x + bw > s) drawBrick(x - s);
          }
        }
      } else if (facadeMotif === 'board_concrete') {
        ctx.fillStyle = '#9ea4ab';
        ctx.fillRect(0, 0, s, s);
        const boards = 10;
        const bh = s / boards;
        for (let i = 0; i < boards; i++) {
          const d = Math.round((hash2d(i, 7) - 0.5) * 18);
          ctx.fillStyle = `rgb(${158 + d}, ${164 + d}, ${170 + d})`;
          ctx.fillRect(0, i * bh + 1, s, bh - 2);
          ctx.fillStyle = 'rgba(65,70,78,0.35)';
          ctx.fillRect(0, i * bh, s, 2);
        }
        ctx.fillStyle = 'rgba(48,54,60,0.45)';
        for (let r = 1; r <= 3; r++) {
          for (let c = 1; c <= 3; c++) {
            ctx.beginPath();
            ctx.arc((c * s) / 4, (r * s) / 4, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (facadeMotif === 'travertine_minimal') {
        ctx.fillStyle = '#e2d8c7';
        ctx.fillRect(0, 0, s, s);
        const rows = 6;
        const cols = 3;
        const rh = s / rows;
        const cw = s / cols;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const d = Math.round((hash2d(c + 4, r) - 0.5) * 16);
            ctx.fillStyle = `rgb(${224 + d}, ${214 + d}, ${196 + d})`;
            ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
            // Horizontal travertine pores
            ctx.fillStyle = 'rgba(155, 138, 114, 0.2)';
            for (let p = 0; p < 12; p++) {
              const px = c * cw + 8 + hash2d(p, r) * (cw - 24);
              const py = r * rh + 6 + hash2d(c, p) * (rh - 12);
              ctx.fillRect(px, py, 10 + hash2d(p, c) * 14, 1.5);
            }
          }
        }
      } else {
        // Default: Natural Stacked Andesite Stone Cladding (Batu Alam Susun Sirih)
        ctx.fillStyle = '#4c5157';
        ctx.fillRect(0, 0, s, s);
        const rows = 14;
        const sh = s / rows;
        for (let r = 0; r < rows; r++) {
          let cursor = 0;
          let step = 0;
          while (cursor < s) {
            const w = 48 + Math.round(hash2d(step, r) * 84);
            const tone = Math.round((hash2d(r, step + 3) - 0.5) * 32);
            ctx.fillStyle = `rgb(${84 + tone}, ${88 + tone}, ${92 + tone})`;
            ctx.fillRect(cursor + 1, r * sh + 1, Math.min(w - 2, s - cursor - 1), sh - 2);
            cursor += w;
            step++;
          }
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, s, s);
      const rows = facadeMotif === 'travertine_minimal' ? 6 : facadeMotif === 'board_concrete' ? 10 : 14;
      const sh = s / rows;
      for (let r = 0; r < rows; r++) {
        const shade = Math.round(130 + (hash2d(r, 2) - 0.5) * 70);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, r * sh + 2, s, sh - 3);
        ctx.fillStyle = '#242424';
        ctx.fillRect(0, r * sh, s, 2.5);
      }
    },
    2,
    2,
    3.2,
    maxAnisotropy
  );
  textures.push(facadeSet.map, facadeSet.normalMap, facadeSet.roughnessMap);

  // 6. Architectural Plaster Stucco Wall (Subtle fine texture instead of flat solid color)
  const wallSet = makePairedTexture(
    256,
    (ctx, s) => {
      const base = new THREE.Color(palette?.wallColor || '#f2efe9');
      const r0 = Math.round(base.r * 255);
      const g0 = Math.round(base.g * 255);
      const b0 = Math.round(base.b * 255);
      ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1600; i++) {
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
      for (let i = 0; i < 1200; i++) {
        const x = hash2d(i, 4) * s;
        const y = hash2d(i, 5) * s;
        const v = Math.round(160 + (hash2d(i, 6) - 0.5) * 45);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
    },
    4,
    2,
    0.7,
    maxAnisotropy
  );
  textures.push(wallSet.map, wallSet.normalMap, wallSet.roughnessMap);

  // 7. Standing-Seam Zinc Roof Motif
  const roofSet = makePairedTexture(
    256,
    (ctx, s) => {
      const base = new THREE.Color(palette?.roofColor || '#2a303a');
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(0, 0, s, s);
      const seams = 8;
      const sw = s / seams;
      for (let i = 0; i < seams; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(i * sw, 0, 3, s);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(i * sw + 3, 0, 3, s);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      const seams = 8;
      const sw = s / seams;
      for (let i = 0; i < seams; i++) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(i * sw, 0, 5, s);
      }
    },
    6,
    4,
    2.4,
    maxAnisotropy
  );
  textures.push(roofSet.map, roofSet.normalMap, roofSet.roughnessMap);

  // 8. Lush Organic Tropical Grass Lawn
  const grassSet = makePairedTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#537341';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 6500; i++) {
        const x = hash2d(i, 17) * s;
        const y = hash2d(i, 19) * s;
        const h = hash2d(i, 23);
        ctx.fillStyle =
          h > 0.66 ? 'rgba(116, 152, 74, 0.55)' : h > 0.33 ? 'rgba(66, 98, 48, 0.5)' : 'rgba(92, 128, 62, 0.5)';
        ctx.fillRect(x, y, 2, 5);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) {
        const x = hash2d(i, 29) * s;
        const y = hash2d(i, 31) * s;
        const v = Math.round(140 + hash2d(i, 37) * 100);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 4);
      }
    },
    10,
    10,
    2.0,
    maxAnisotropy
  );
  textures.push(grassSet.map, grassSet.normalMap, grassSet.roughnessMap);

  // 9. Pool Water Ripple Normal Map
  const rippleCanvas = document.createElement('canvas');
  rippleCanvas.width = 256;
  rippleCanvas.height = 256;
  const rctx = rippleCanvas.getContext('2d')!;
  rctx.fillStyle = '#808080';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const wave =
        Math.sin(x * 0.14 + Math.cos(y * 0.11) * 1.6) * 0.5 +
        Math.cos(y * 0.18 - Math.sin(x * 0.09) * 1.2) * 0.5;
      const g = Math.round(128 + wave * 42);
      rctx.fillStyle = `rgb(${g},${g},${g})`;
      rctx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormal = heightCanvasToNormalTexture(rippleCanvas, 1.5, 5, 5, maxAnisotropy);
  textures.push(waterNormal);

  const wall = new THREE.MeshStandardMaterial({
    map: wallSet.map,
    normalMap: wallSet.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: wallSet.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
  });

  const facadeAccent = new THREE.MeshStandardMaterial({
    map: facadeSet.map,
    normalMap: facadeSet.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: facadeSet.roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  const trim = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.trimColor || '#21262e'),
    roughness: 0.3,
    metalness: 0.78,
  });

  const roof = new THREE.MeshPhysicalMaterial({
    map: roofSet.map,
    normalMap: roofSet.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.42,
    metalness: 0.58,
    clearcoat: 0.25,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.woodTone || '#a67444'),
    map: oakSet.map,
    normalMap: oakSet.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.52,
    metalness: 0.04,
  });

  const marble = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette?.floorAccent || '#ffffff'),
    map: marbleSet.map,
    normalMap: marbleSet.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: marbleSet.roughnessMap,
    roughness: 0.35,
    metalness: 0.03,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
  });

  const oak = new THREE.MeshStandardMaterial({
    map: oakSet.map,
    normalMap: oakSet.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: oakSet.roughnessMap,
    roughness: 0.55,
    metalness: 0.03,
  });

  const ceramic = new THREE.MeshPhysicalMaterial({
    map: ceramicSet.map,
    normalMap: ceramicSet.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: ceramicSet.roughnessMap,
    roughness: 0.4,
    metalness: 0.04,
    clearcoat: 0.45,
  });

  const deck = new THREE.MeshStandardMaterial({
    map: deckSet.map,
    normalMap: deckSet.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: deckSet.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
  });

  const concrete = new THREE.MeshStandardMaterial({
    map: facadeMotif === 'board_concrete' ? facadeSet.map : wallSet.map,
    color: 0xa2a8b0,
    normalMap: facadeSet.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.86,
    metalness: 0.04,
  });

  const grass = new THREE.MeshStandardMaterial({
    map: grassSet.map,
    normalMap: grassSet.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.92,
    metalness: 0.0,
  });

  const paver = new THREE.MeshStandardMaterial({
    color: 0xbcb8b0,
    normalMap: wallSet.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.02,
  });

  const steel = new THREE.MeshPhysicalMaterial({
    color: 0x3b4452,
    metalness: 0.9,
    roughness: 0.22,
    anisotropy: 0.6,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcbe5f2,
    metalness: 0.04,
    roughness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.98,
    ior: 1.52,
    thickness: 0.14,
    clearcoat: 1.0,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x2d7b8c,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    metalness: 0.06,
    roughness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.76,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.94,
    ior: 1.333,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
  });

  const emissiveWarm = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffc670,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const mepClean = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.22 });
  const mepWaste = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.12 });
  const mepElec = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.45 });
  const mepHvac = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.26, metalness: 0.65 });

  const allMaterials = [
    wall,
    facadeAccent,
    trim,
    roof,
    wood,
    marble,
    oak,
    ceramic,
    deck,
    concrete,
    grass,
    paver,
    steel,
    glass,
    water,
    emissiveWarm,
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
    oak,
    ceramic,
    deck,
    concrete,
    grass,
    paver,
    steel,
    glass,
    water,
    emissiveWarm,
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
