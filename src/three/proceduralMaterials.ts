import * as THREE from 'three';

export interface ProceduralMaterialSet {
  wall: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  steel: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  mepClean: THREE.MeshStandardMaterial;
  mepWaste: THREE.MeshStandardMaterial;
  mepElec: THREE.MeshStandardMaterial;
  mepHvac: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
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
  }
): ProceduralMaterialSet {
  const textures: THREE.Texture[] = [];

  // 1. Engineered Oak Wood Planks
  const oakTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#c49662';
      ctx.fillRect(0, 0, s, s);
      const planks = 6;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        const shade = (i % 3) * 8 - 8;
        ctx.fillStyle = `rgb(${188 + shade}, ${140 + shade}, ${90 + shade})`;
        ctx.fillRect(0, i * ph, s, ph - 2);
        // Subtle grain lines
        ctx.strokeStyle = 'rgba(110, 72, 36, 0.16)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 18; g++) {
          const y = i * ph + Math.random() * (ph - 4);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(s * 0.3, y + (Math.random() - 0.5) * 6, s * 0.7, y + (Math.random() - 0.5) * 6, s, y);
          ctx.stroke();
        }
        // Plank joint
        ctx.fillStyle = 'rgba(60, 38, 20, 0.35)';
        ctx.fillRect(0, (i + 1) * ph - 2, s, 2);
        const jointX = ((i * 173 + 90) % (s - 60)) + 30;
        ctx.fillRect(jointX, i * ph, 2, ph);
      }
    },
    3,
    3,
    maxAnisotropy
  );
  textures.push(oakTex);

  // 2. Polished Marble Tiles
  const marbleTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#f2efe9';
      ctx.fillRect(0, 0, s, s);
      // Veins
      for (let v = 0; v < 14; v++) {
        ctx.strokeStyle = v % 2 === 0 ? 'rgba(148, 142, 132, 0.22)' : 'rgba(180, 165, 145, 0.18)';
        ctx.lineWidth = 1 + (v % 3);
        ctx.beginPath();
        let x = Math.random() * s;
        let y = 0;
        ctx.moveTo(x, y);
        while (y < s) {
          y += 32;
          x += (Math.random() - 0.45) * 45;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Subtle tile grid
      ctx.strokeStyle = 'rgba(130, 126, 120, 0.28)';
      ctx.lineWidth = 2;
      const step = s / 2;
      ctx.strokeRect(1, 1, step - 2, step - 2);
      ctx.strokeRect(step + 1, 1, step - 2, step - 2);
      ctx.strokeRect(1, step + 1, step - 2, step - 2);
      ctx.strokeRect(step + 1, step + 1, step - 2, step - 2);
    },
    4,
    4,
    maxAnisotropy
  );
  textures.push(marbleTex);

  // 3. Bathroom Ceramic Tile
  const ceramicTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#dce3e8';
      ctx.fillRect(0, 0, s, s);
      const grid = 4;
      const cell = s / grid;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const delta = ((r + c) % 2) * 5;
          ctx.fillStyle = `rgb(${216 + delta}, ${224 + delta}, ${230 + delta})`;
          ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);
        }
      }
    },
    4,
    4,
    maxAnisotropy
  );
  textures.push(ceramicTex);

  // 4. Exterior Timber Deck
  const deckTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#7e5432';
      ctx.fillRect(0, 0, s, s);
      const slats = 10;
      const sh = s / slats;
      for (let i = 0; i < slats; i++) {
        const d = (i % 3) * 7 - 7;
        ctx.fillStyle = `rgb(${132 + d}, ${88 + d}, ${52 + d})`;
        ctx.fillRect(0, i * sh + 2, s, sh - 5);
        ctx.fillStyle = '#2d1c10';
        ctx.fillRect(0, (i + 1) * sh - 3, s, 3);
      }
    },
    3,
    3,
    maxAnisotropy
  );
  textures.push(deckTex);

  // 5. Board-formed Architectural Concrete
  const concreteTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#a6acb3';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) {
        const y = (i * s) / 8;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, y, s, s / 8);
        ctx.fillStyle = 'rgba(55,62,70,0.22)';
        ctx.fillRect(0, y, s, 1.5);
      }
      // Formwork tie holes
      ctx.fillStyle = 'rgba(55,60,68,0.4)';
      for (let r = 1; r <= 3; r++) {
        for (let c = 1; c <= 3; c++) {
          ctx.beginPath();
          ctx.arc((c * s) / 4, (r * s) / 4, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    2,
    2,
    maxAnisotropy
  );
  textures.push(concreteTex);

  const wall = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.wallColor || '#f2efe9'),
    roughness: 0.78,
    metalness: 0.02,
  });

  const trim = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.trimColor || '#232830'),
    roughness: 0.35,
    metalness: 0.65,
  });

  const roof = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.roofColor || '#2d333d'),
    roughness: 0.55,
    metalness: 0.35,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.woodTone || '#9a683a'),
    map: oakTex,
    roughness: 0.52,
    metalness: 0.05,
  });

  const marble = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette?.floorAccent || '#ffffff'),
    map: marbleTex,
    roughness: 0.22,
    metalness: 0.04,
  });

  const oak = new THREE.MeshStandardMaterial({
    map: oakTex,
    roughness: 0.45,
    metalness: 0.04,
  });

  const ceramic = new THREE.MeshStandardMaterial({
    map: ceramicTex,
    roughness: 0.28,
    metalness: 0.05,
  });

  const deck = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.65,
    metalness: 0.02,
  });

  const concrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.82,
    metalness: 0.04,
  });

  const steel = new THREE.MeshPhysicalMaterial({
    color: 0x3b4452,
    metalness: 0.88,
    roughness: 0.24,
    anisotropy: 0.6,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd8eef8,
    metalness: 0.05,
    roughness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.86,
    transparent: true,
    opacity: isSoftwareGl ? 0.36 : 0.98,
    ior: 1.52,
    thickness: 0.12,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x3b7d8c,
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.75 : 0.95,
    ior: 1.33,
    clearcoat: 1.0,
  });

  const mepClean = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32, metalness: 0.2 });
  const mepWaste = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4, metalness: 0.12 });
  const mepElec = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.45 });
  const mepHvac = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.28, metalness: 0.65 });

  const allMaterials = [
    wall,
    trim,
    roof,
    wood,
    marble,
    oak,
    ceramic,
    deck,
    concrete,
    steel,
    glass,
    water,
    mepClean,
    mepWaste,
    mepElec,
    mepHvac,
  ];

  return {
    wall,
    trim,
    roof,
    wood,
    marble,
    oak,
    ceramic,
    deck,
    concrete,
    steel,
    glass,
    water,
    mepClean,
    mepWaste,
    mepElec,
    mepHvac,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
