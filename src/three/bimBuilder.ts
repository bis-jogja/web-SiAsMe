import * as THREE from 'three';
import type { BimModelData, BimRoom, BimWall, ProjectAnnotation } from '../types/bim';
import type { ProceduralMaterialSet } from './proceduralMaterials';

export interface BimSceneGroups {
  root: THREE.Group;
  archGroup: THREE.Group;
  roofGroup: THREE.Group;
  furnitureGroup: THREE.Group;
  structGroup: THREE.Group;
  mepGroup: THREE.Group;
  pinsGroup: THREE.Group;
  siteGroup: THREE.Group;
  palmGroups: THREE.Group[];
  pinMeshes: THREE.Object3D[];
  disposeGeometries: () => void;
}

// Multi-part tropical palm tree (curved trunk + arched pinnate fronds)
function createTropicalPalm(
  geos: THREE.BufferGeometry[],
  extraMats: THREE.Material[],
  scale = 1
): THREE.Group {
  const palm = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5848, roughness: 0.9, metalness: 0.02 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x3f6e33,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const frondMat2 = new THREE.MeshStandardMaterial({
    color: 0x4f833e,
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  extraMats.push(trunkMat, frondMat, frondMat2);

  // Curved trunk segments
  const segCount = 6;
  const segH = 0.65 * scale;
  let curX = 0;
  let curY = 0;
  for (let i = 0; i < segCount; i++) {
    const rBot = (0.16 - i * 0.014) * scale;
    const rTop = (0.146 - i * 0.014) * scale;
    const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH, 9);
    geos.push(segGeo);
    const seg = new THREE.Mesh(segGeo, trunkMat);
    const lean = i * 0.05 * scale;
    seg.position.set(curX + lean * 0.5, curY + segH / 2, 0);
    seg.rotation.z = -i * 0.045;
    seg.castShadow = true;
    seg.receiveShadow = true;
    palm.add(seg);
    curX += lean;
    curY += segH * 0.96;
  }

  // Crown of 9 arched palm fronds
  const frondGeo = new THREE.ConeGeometry(0.45 * scale, 2.2 * scale, 4);
  frondGeo.scale(1, 1, 0.14);
  frondGeo.translate(0, 1.1 * scale, 0);
  geos.push(frondGeo);

  for (let f = 0; f < 9; f++) {
    const angle = (f / 9) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(curX, curY, 0);
    pivot.rotation.y = angle;
    const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? frondMat : frondMat2);
    frond.rotation.x = 1.05 + (f % 3) * 0.16;
    frond.castShadow = true;
    pivot.add(frond);
    palm.add(pivot);
  }

  return palm;
}

// Lush layered tropical shrub / garden bush
function createGardenShrub(
  geos: THREE.BufferGeometry[],
  extraMats: THREE.Material[],
  scale = 1
): THREE.Group {
  const shrub = new THREE.Group();
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x355c2e, roughness: 0.78 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x568742, roughness: 0.72 });
  extraMats.push(leafDark, leafLight);

  const puffs = [
    [0, 0.34, 0, 0.42, leafDark],
    [0.28, 0.26, 0.18, 0.3, leafLight],
    [-0.25, 0.28, -0.15, 0.32, leafLight],
    [0.05, 0.46, -0.12, 0.28, leafLight],
  ] as const;

  for (const [px, py, pz, r, mat] of puffs) {
    const g = new THREE.DodecahedronGeometry(r * scale, 1);
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(px * scale, py * scale, pz * scale);
    m.castShadow = true;
    m.receiveShadow = true;
    shrub.add(m);
  }
  return shrub;
}

function createRoomFurniture(
  room: BimRoom,
  mats: ProceduralMaterialSet,
  geos: THREE.BufferGeometry[],
  extraMats: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  const yBase = (room.floor - 1) * 3.5 + 0.22;
  group.position.set(room.x, yBase, room.z);

  const fabricLinen = new THREE.MeshStandardMaterial({ color: 0xdbd5cb, roughness: 0.9, metalness: 0.02 });
  const fabricCharcoal = new THREE.MeshStandardMaterial({ color: 0x3f4652, roughness: 0.86, metalness: 0.04 });
  const cushionAccent = new THREE.MeshStandardMaterial({ color: 0x9b5d3b, roughness: 0.85, metalness: 0.02 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.95, metalness: 0.0 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.32, metalness: 0.2 });
  const ceramicWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.06 });
  const brassMat = new THREE.MeshPhysicalMaterial({ color: 0xd4af6a, metalness: 0.9, roughness: 0.22 });
  extraMats.push(fabricLinen, fabricCharcoal, cushionAccent, rugMat, counterMat, ceramicWhite, brassMat);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  if (room.type === 'living') {
    // Textured rug
    addBox(3.1, 0.025, 2.3, 0, 0.015, -0.2, rugMat);
    // Timber sofa base + legs
    addBox(2.8, 0.12, 0.98, 0, 0.14, -1.15, mats.wood);
    // Cushioned seats (3 segments)
    for (let i = -1; i <= 1; i++) {
      addBox(0.88, 0.22, 0.86, i * 0.91, 0.31, -1.12, fabricLinen);
      addBox(0.86, 0.44, 0.2, i * 0.91, 0.56, -1.46, fabricLinen);
    }
    // Throw cushions
    addBox(0.36, 0.34, 0.14, -1.05, 0.54, -1.25, cushionAccent);
    addBox(0.36, 0.34, 0.14, 1.05, 0.54, -1.25, cushionAccent);
    // Armrests
    addBox(0.18, 0.46, 0.98, -1.42, 0.38, -1.15, fabricLinen);
    addBox(0.18, 0.46, 0.98, 1.42, 0.38, -1.15, fabricLinen);
    // Marble & brass coffee table + ceramic vase
    addBox(1.3, 0.04, 0.78, 0, 0.36, 0.1, mats.marble);
    addBox(1.1, 0.34, 0.6, 0, 0.17, 0.1, brassMat);
    const vaseGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.26, 12);
    geos.push(vaseGeo);
    const vase = new THREE.Mesh(vaseGeo, ceramicWhite);
    vase.position.set(-0.2, 0.5, 0.1);
    vase.castShadow = true;
    group.add(vase);

    // Fluted wood TV feature wall & console + warm backlight strip
    for (let s = -7; s <= 7; s++) {
      addBox(0.06, 2.6, 0.05, s * 0.16, 1.3, 2.02, mats.wood);
    }
    addBox(2.5, 0.42, 0.46, 0, 0.21, 1.82, mats.wood);
    addBox(1.65, 0.92, 0.05, 0, 1.15, 1.92, mats.trim);
    addBox(1.55, 0.82, 0.015, 0, 1.15, 1.96, mats.emissiveWarm);
    // Framed minimalist wall art behind sofa
    addBox(0.9, 1.1, 0.04, -0.58, 1.75, -1.78, mats.trim);
    addBox(0.8, 1.0, 0.045, -0.58, 1.75, -1.77, ceramicWhite);
    addBox(0.9, 1.1, 0.04, 0.58, 1.75, -1.78, mats.trim);
    addBox(0.8, 1.0, 0.045, 0.58, 1.75, -1.77, cushionAccent);
    // Potted indoor monstera plant
    const potGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.34, 12);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.65 });
    extraMats.push(leafMat);
    geos.push(potGeo);
    const pot = new THREE.Mesh(potGeo, ceramicWhite);
    pot.position.set(-1.95, 0.17, -1.35);
    pot.castShadow = true;
    group.add(pot);
    const leafGeo = new THREE.DodecahedronGeometry(0.28, 1);
    geos.push(leafGeo);
    const foliage = new THREE.Mesh(leafGeo, leafMat);
    foliage.position.set(-1.95, 0.55, -1.35);
    foliage.scale.set(1.1, 1.35, 1.1);
    foliage.castShadow = true;
    group.add(foliage);
    // Floor lamp with warm glowing shade
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.65, 8);
    const shadeGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.28, 16);
    geos.push(poleGeo, shadeGeo);
    const pole = new THREE.Mesh(poleGeo, brassMat);
    pole.position.set(1.85, 0.85, -1.25);
    const shade = new THREE.Mesh(shadeGeo, mats.emissiveWarm);
    shade.position.set(1.85, 1.68, -1.25);
    group.add(pole, shade);
  } else if (room.type === 'bedroom') {
    const bw = Math.min(2.1, room.width * 0.54);
    const bd = Math.min(2.15, room.depth * 0.58);
    // Area rug under bed
    addBox(bw + 0.8, 0.02, bd + 0.4, 0, 0.01, 0.1, rugMat);
    // Bed frame + fluted timber headboard
    addBox(bw + 0.12, 0.22, bd + 0.08, 0, 0.18, 0, mats.wood);
    addBox(bw + 0.4, 1.2, 0.1, 0, 0.62, -bd / 2 - 0.02, mats.wood);
    // Mattress + layered duvet
    addBox(bw - 0.06, 0.22, bd - 0.06, 0, 0.38, 0.02, ceramicWhite);
    addBox(bw + 0.02, 0.24, bd * 0.62, 0, 0.4, bd * 0.2, fabricCharcoal);
    // Pillows
    addBox(0.68, 0.14, 0.42, -0.46, 0.55, -bd / 2 + 0.35, ceramicWhite);
    addBox(0.68, 0.14, 0.42, 0.46, 0.55, -bd / 2 + 0.35, ceramicWhite);
    // Nightstands + warm bedside lamps
    for (const side of [-1, 1]) {
      const nx = side * (bw / 2 + 0.42);
      const nz = -bd / 2 + 0.24;
      addBox(0.46, 0.46, 0.42, nx, 0.23, nz, mats.wood);
      const lampGeo = new THREE.CylinderGeometry(0.1, 0.13, 0.2, 12);
      geos.push(lampGeo);
      const lamp = new THREE.Mesh(lampGeo, mats.emissiveWarm);
      lamp.position.set(nx, 0.58, nz);
      group.add(lamp);
    }
  } else if (room.type === 'kitchen') {
    // Waterfall marble island + bar stools + brass pendants
    const iw = Math.min(2.3, room.width * 0.72);
    addBox(iw, 0.9, 0.86, 0, 0.45, 0.35, counterMat);
    addBox(iw + 0.06, 0.06, 0.9, 0, 0.92, 0.35, mats.marble);
    // Pendant lights above island
    const pendGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.2, 14);
    geos.push(pendGeo);
    for (const px of [-0.55, 0.55]) {
      const p = new THREE.Mesh(pendGeo, mats.emissiveWarm);
      p.position.set(px, 2.25, 0.35);
      group.add(p);
    }
    // Bar stools
    for (const sx of [-0.65, 0, 0.65]) {
      addBox(0.36, 0.08, 0.36, sx, 0.65, 1.0, mats.wood);
      addBox(0.06, 0.62, 0.06, sx, 0.31, 1.0, mats.trim);
    }
    // Back kitchen cabinetry, cooktop, range hood & refrigerator
    const cw = Math.min(2.8, room.width * 0.86);
    addBox(cw, 0.9, 0.66, -0.15, 0.45, -room.depth / 2 + 0.48, mats.wood);
    addBox(cw, 0.05, 0.7, -0.15, 0.92, -room.depth / 2 + 0.48, mats.marble);
    addBox(0.75, 0.03, 0.45, -0.3, 0.95, -room.depth / 2 + 0.48, mats.trim); // Cooktop
    addBox(0.85, 0.5, 0.48, -0.3, 2.15, -room.depth / 2 + 0.42, mats.steel); // Range hood
    addBox(0.76, 1.95, 0.68, cw / 2 + 0.2, 0.98, -room.depth / 2 + 0.5, mats.steel); // Double-door fridge
    addBox(cw - 0.9, 0.72, 0.38, -0.25, 2.1, -room.depth / 2 + 0.34, counterMat);
  } else if (room.type === 'bathroom') {
    addBox(1.15, 0.78, 0.5, -room.width * 0.16, 0.39, -room.depth * 0.25, mats.wood);
    addBox(0.55, 0.14, 0.38, -room.width * 0.16, 0.85, -room.depth * 0.25, ceramicWhite);
    // Floating mirror with warm backlit LED halo
    addBox(0.95, 0.85, 0.025, -room.width * 0.16, 1.5, -room.depth * 0.42, mats.emissiveWarm);
    addBox(0.88, 0.78, 0.03, -room.width * 0.16, 1.5, -room.depth * 0.4, mats.steel);
    // WC & rain shower enclosure
    addBox(0.4, 0.42, 0.62, room.width * 0.2, 0.21, -room.depth * 0.2, ceramicWhite);
    addBox(0.04, 2.05, Math.min(1.1, room.depth * 0.44), 0, 1.03, room.depth * 0.22, mats.glass);
    addBox(0.24, 0.04, 0.24, room.width * 0.22, 2.15, room.depth * 0.25, mats.steel);
  } else if (room.type === 'terrace') {
    // Outdoor dining table + chairs + sun lounger + timber pergola beams
    addBox(1.9, 0.07, 1.0, -0.95, 0.74, -0.25, mats.wood);
    addBox(0.08, 0.72, 0.88, -1.75, 0.36, -0.25, mats.trim);
    addBox(0.08, 0.72, 0.88, -0.15, 0.36, -0.25, mats.trim);
    for (const cx of [-1.4, -0.5]) {
      addBox(0.45, 0.42, 0.45, cx, 0.21, -0.95, mats.wood);
      addBox(0.45, 0.42, 0.45, cx, 0.21, 0.5, mats.wood);
    }
    // Lounge daybed
    addBox(2.0, 0.24, 0.88, 1.45, 0.18, 0.75, mats.wood);
    addBox(1.9, 0.16, 0.82, 1.45, 0.38, 0.75, fabricLinen);
    // Glass pool-side safety balustrade + stainless spigots along south edge
    addBox(room.width - 0.5, 0.95, 0.03, 0, 0.48, room.depth / 2 - 0.08, mats.glass);
    addBox(room.width - 0.45, 0.04, 0.05, 0, 0.96, room.depth / 2 - 0.08, mats.steel);
    for (let sx = -room.width / 2 + 0.5; sx <= room.width / 2 - 0.5; sx += 1.4) {
      addBox(0.06, 0.18, 0.06, sx, 0.09, room.depth / 2 - 0.08, mats.steel);
    }
  } else if (room.type === 'office') {
    addBox(1.7, 0.06, 0.78, 0, 0.74, -0.35, mats.wood);
    addBox(0.06, 0.72, 0.7, -0.75, 0.36, -0.35, mats.trim);
    addBox(0.06, 0.72, 0.7, 0.75, 0.36, -0.35, mats.trim);
    addBox(0.56, 0.48, 0.56, 0, 0.44, 0.4, fabricCharcoal);
    addBox(0.65, 0.4, 0.03, 0, 1.0, -0.45, mats.trim); // Ultrawide studio monitor
  }

  return group;
}

function buildSegmentedWall(
  wall: BimWall,
  mats: ProceduralMaterialSet,
  geos: THREE.BufferGeometry[],
  wallIndex: number
): THREE.Group {
  const wallGroup = new THREE.Group();
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return wallGroup;

  const angle = Math.atan2(dz, dx);
  const yBase = (wall.floor - 1) * 3.5 + 0.18;

  wallGroup.position.set(wall.x1, yBase, wall.z1);
  wallGroup.rotation.y = -angle;

  const openings = [...(wall.openings || [])].sort((a, b) => a.offsetRatio - b.offsetRatio);

  // Alternate exterior feature walls with stone/concrete cladding motif!
  const wallMat = wall.isExterior && wallIndex % 2 === 1 ? mats.facadeAccent : mats.wall;

  const addSolidSegment = (xStart: number, xEnd: number, yBottom: number, yTop: number) => {
    const segLen = xEnd - xStart;
    const segH = yTop - yBottom;
    if (segLen <= 0.02 || segH <= 0.02) return;
    const geo = new THREE.BoxGeometry(segLen, segH, wall.thickness);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(xStart + segLen / 2, yBottom + segH / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wallGroup.add(mesh);

    // Baseboard skirting trim (plint lantai) along bottom of solid walls
    if (yBottom < 0.05) {
      const skirtGeo = new THREE.BoxGeometry(segLen, 0.1, wall.thickness + 0.025);
      geos.push(skirtGeo);
      const skirt = new THREE.Mesh(skirtGeo, mats.wood);
      skirt.position.set(xStart + segLen / 2, 0.05, 0);
      wallGroup.add(skirt);
    }
  };

  let cursor = 0;
  for (const op of openings) {
    const center = THREE.MathUtils.clamp(op.offsetRatio, 0.1, 0.9) * len;
    const halfW = Math.min(op.width / 2, len * 0.4);
    const opStart = Math.max(cursor + 0.05, center - halfW);
    const opEnd = Math.min(len - 0.05, center + halfW);
    if (opEnd <= opStart) continue;

    addSolidSegment(cursor, opStart, 0, wall.height);
    if (op.sillHeight > 0.02) {
      addSolidSegment(opStart, opEnd, 0, op.sillHeight);
    }
    const opTop = Math.min(wall.height, op.sillHeight + op.height);
    if (wall.height - opTop > 0.02) {
      addSolidSegment(opStart, opEnd, opTop, wall.height);
    }

    const actualW = opEnd - opStart;
    const actualH = opTop - op.sillHeight;
    const frameThick = 0.06;
    const opCenter = (opStart + opEnd) / 2;

    const topFrameGeo = new THREE.BoxGeometry(actualW, frameThick, wall.thickness + 0.04);
    const botFrameGeo = new THREE.BoxGeometry(actualW, frameThick, wall.thickness + 0.04);
    const sideFrameGeo = new THREE.BoxGeometry(frameThick, actualH, wall.thickness + 0.04);
    geos.push(topFrameGeo, botFrameGeo, sideFrameGeo);

    const frameMat = op.type === 'door' ? mats.wood : mats.trim;
    const topFrame = new THREE.Mesh(topFrameGeo, frameMat);
    topFrame.position.set(opCenter, opTop - frameThick / 2, 0);
    wallGroup.add(topFrame);

    if (op.type !== 'door') {
      const botFrame = new THREE.Mesh(botFrameGeo, frameMat);
      botFrame.position.set(opCenter, op.sillHeight + frameThick / 2, 0);
      wallGroup.add(botFrame);
    }

    const leftFrame = new THREE.Mesh(sideFrameGeo, frameMat);
    leftFrame.position.set(opStart + frameThick / 2, op.sillHeight + actualH / 2, 0);
    wallGroup.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideFrameGeo, frameMat);
    rightFrame.position.set(opEnd - frameThick / 2, op.sillHeight + actualH / 2, 0);
    wallGroup.add(rightFrame);

    if (op.type === 'door') {
      const leafGeo = new THREE.BoxGeometry(actualW - frameThick * 2, actualH - frameThick, 0.05);
      geos.push(leafGeo);
      const leaf = new THREE.Mesh(leafGeo, mats.wood);
      leaf.position.set(opCenter, op.sillHeight + (actualH - frameThick) / 2, 0);
      leaf.castShadow = true;
      wallGroup.add(leaf);

      const handleGeo = new THREE.BoxGeometry(0.15, 0.03, 0.1);
      geos.push(handleGeo);
      const handle = new THREE.Mesh(handleGeo, mats.steel);
      handle.position.set(opEnd - 0.16, op.sillHeight + 1.02, 0);
      wallGroup.add(handle);
    } else {
      const glassGeo = new THREE.BoxGeometry(actualW - frameThick * 2, actualH - frameThick * 2, 0.025);
      geos.push(glassGeo);
      const glassMesh = new THREE.Mesh(glassGeo, mats.glass);
      glassMesh.position.set(opCenter, op.sillHeight + actualH / 2, 0);
      glassMesh.renderOrder = 2;
      wallGroup.add(glassMesh);

      if (op.type === 'sliding_glass' && actualW > 2) {
        const mullionGeo = new THREE.BoxGeometry(0.055, actualH - frameThick * 2, wall.thickness + 0.02);
        geos.push(mullionGeo);
        for (const ratio of [-0.18, 0.18]) {
          const mullion = new THREE.Mesh(mullionGeo, mats.trim);
          mullion.position.set(opCenter + actualW * ratio, op.sillHeight + actualH / 2, 0);
          wallGroup.add(mullion);
        }
      }
    }

    cursor = opEnd;
  }

  addSolidSegment(cursor, len, 0, wall.height);

  // Add vertical architectural timber louvers (kisi-kisi) accent on select exterior walls
  if (wall.isExterior && wallIndex === 1 && len > 4) {
    const slatGeo = new THREE.BoxGeometry(0.05, wall.height - 0.2, 0.14);
    geos.push(slatGeo);
    for (let sx = 0.4; sx < 2.2; sx += 0.2) {
      const slat = new THREE.Mesh(slatGeo, mats.wood);
      slat.position.set(sx, wall.height / 2, wall.thickness / 2 + 0.09);
      slat.castShadow = true;
      wallGroup.add(slat);
    }
  }

  return wallGroup;
}

export function buildBimScene(
  data: BimModelData,
  mats: ProceduralMaterialSet,
  annotations: ProjectAnnotation[]
): BimSceneGroups {
  const root = new THREE.Group();
  const archGroup = new THREE.Group();
  const roofGroup = new THREE.Group();
  const furnitureGroup = new THREE.Group();
  const structGroup = new THREE.Group();
  const mepGroup = new THREE.Group();
  const pinsGroup = new THREE.Group();
  const siteGroup = new THREE.Group();

  const geos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const pinMeshes: THREE.Object3D[] = [];
  const palmGroups: THREE.Group[] = [];

  root.add(siteGroup, structGroup, archGroup, furnitureGroup, mepGroup, roofGroup, pinsGroup);

  // 1. Expansive Lush Site Terrain, Lawn, Stepping Stones & Reflecting Pool
  const outerGroundMat = new THREE.MeshStandardMaterial({ color: 0x62774f, roughness: 0.95, metalness: 0.0 });
  const poolTileMat = new THREE.MeshStandardMaterial({ color: 0x1e434d, roughness: 0.35, metalness: 0.05 });
  extraMats.push(outerGroundMat, poolTileMat);

  const groundGeo = new THREE.PlaneGeometry(180, 180);
  geos.push(groundGeo);
  const groundMesh = new THREE.Mesh(groundGeo, outerGroundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.02;
  groundMesh.receiveShadow = true;
  siteGroup.add(groundMesh);

  const lotW = Math.max(28, data.widthM + 12);
  const lotD = Math.max(20, data.depthM + 11);
  const lawnGeo = new THREE.BoxGeometry(lotW, 0.05, lotD);
  geos.push(lawnGeo);
  const lawnMesh = new THREE.Mesh(lawnGeo, mats.grass);
  lawnMesh.position.y = 0.0;
  lawnMesh.receiveShadow = true;
  siteGroup.add(lawnMesh);

  // Reflecting Pool with Coping Edge & Floating Stepping Pavers
  const poolW = Math.min(9.0, data.widthM * 0.48);
  const poolD = 3.6;
  const poolX = data.widthM * 0.22;
  const poolZ = data.depthM / 2 + 2.35;

  const poolBorderGeo = new THREE.BoxGeometry(poolW + 0.4, 0.16, poolD + 0.4);
  const poolBaseGeo = new THREE.BoxGeometry(poolW, 0.17, poolD);
  const waterGeo = new THREE.PlaneGeometry(poolW - 0.08, poolD - 0.08);
  geos.push(poolBorderGeo, poolBaseGeo, waterGeo);

  const poolBorder = new THREE.Mesh(poolBorderGeo, mats.paver);
  poolBorder.position.set(poolX, 0.06, poolZ);
  poolBorder.receiveShadow = true;
  siteGroup.add(poolBorder);

  const poolBase = new THREE.Mesh(poolBaseGeo, poolTileMat);
  poolBase.position.set(poolX, 0.065, poolZ);
  poolBase.receiveShadow = true;
  siteGroup.add(poolBase);

  const waterMesh = new THREE.Mesh(waterGeo, mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(poolX, 0.16, poolZ);
  siteGroup.add(waterMesh);

  // Floating concrete stepping stones across/along pool
  const stepGeo = new THREE.BoxGeometry(1.15, 0.08, 0.72);
  geos.push(stepGeo);
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(stepGeo, mats.paver);
    step.position.set(poolX - poolW * 0.35 + i * 1.35, 0.18, poolZ - 0.55);
    step.castShadow = true;
    step.receiveShadow = true;
    siteGroup.add(step);
  }

  // Garden Pathway Pavers on the West/Front Lawn
  const pathStoneGeo = new THREE.BoxGeometry(1.2, 0.06, 0.85);
  geos.push(pathStoneGeo);
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(pathStoneGeo, mats.paver);
    p.position.set(-data.widthM * 0.2, 0.04, data.depthM / 2 + 1.1 + i * 1.15);
    p.receiveShadow = true;
    siteGroup.add(p);
  }

  // Tropical Palm Trees & Garden Shrubs + Bollard Lights
  const palmSpots: Array<[number, number, number]> = [
    [-lotW / 2 + 2.2, -lotD / 2 + 2.2, 1.15],
    [lotW / 2 - 2.2, -lotD / 2 + 2.4, 1.0],
    [-lotW / 2 + 2.4, lotD / 2 - 2.0, 1.05],
    [lotW / 2 - 2.0, lotD / 2 - 1.8, 1.25],
    [lotW / 2 - 3.6, poolZ + 2.4, 0.92],
  ];
  for (const [px, pz, sc] of palmSpots) {
    const palm = createTropicalPalm(geos, extraMats, sc);
    palm.position.set(px, 0.02, pz);
    siteGroup.add(palm);
    palmGroups.push(palm);
  }

  // Modern Low Perimeter Stone & Timber Slat Garden Wall
  const fenceBaseGeo = new THREE.BoxGeometry(lotW, 0.65, 0.22);
  const sideFenceGeo = new THREE.BoxGeometry(0.22, 0.65, lotD);
  geos.push(fenceBaseGeo, sideFenceGeo);
  const northFence = new THREE.Mesh(fenceBaseGeo, mats.facadeAccent);
  northFence.position.set(0, 0.32, -lotD / 2 + 0.15);
  northFence.castShadow = true;
  northFence.receiveShadow = true;
  const westFence = new THREE.Mesh(sideFenceGeo, mats.facadeAccent);
  westFence.position.set(-lotW / 2 + 0.15, 0.32, 0);
  westFence.castShadow = true;
  westFence.receiveShadow = true;
  const eastFence = new THREE.Mesh(sideFenceGeo, mats.facadeAccent);
  eastFence.position.set(lotW / 2 - 0.15, 0.32, 0);
  eastFence.castShadow = true;
  eastFence.receiveShadow = true;
  siteGroup.add(northFence, westFence, eastFence);

  const shrubSpots: Array<[number, number, number]> = [
    [-data.widthM / 2 - 1.2, data.depthM / 2 + 0.9, 1.0],
    [-data.widthM / 2 - 1.2, 1.5, 0.85],
    [-data.widthM / 2 - 1.2, -2.5, 1.1],
    [data.widthM / 2 + 1.2, -1.5, 0.95],
    [poolX + poolW / 2 + 1.1, poolZ, 1.15],
  ];
  for (const [sx, sz, sc] of shrubSpots) {
    const shrub = createGardenShrub(geos, extraMats, sc);
    shrub.position.set(sx, 0.02, sz);
    siteGroup.add(shrub);
  }

  // Warm Garden Bollard Lights along walkway
  const bollardBodyGeo = new THREE.BoxGeometry(0.12, 0.52, 0.12);
  const bollardGlowGeo = new THREE.BoxGeometry(0.13, 0.1, 0.13);
  geos.push(bollardBodyGeo, bollardGlowGeo);
  for (let b = 0; b < 3; b++) {
    const bz = data.depthM / 2 + 1.5 + b * 2.2;
    const body = new THREE.Mesh(bollardBodyGeo, mats.trim);
    body.position.set(-data.widthM * 0.2 - 0.85, 0.26, bz);
    body.castShadow = true;
    const glow = new THREE.Mesh(bollardGlowGeo, mats.emissiveWarm);
    glow.position.set(-data.widthM * 0.2 - 0.85, 0.44, bz);
    siteGroup.add(body, glow);
  }

  // 2. Foundation Plinth & Room Slabs with Motifs
  const plinthGeo = new THREE.BoxGeometry(data.widthM + 0.65, 0.22, data.depthM + 0.65);
  geos.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, mats.concrete);
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  archGroup.add(plinth);

  for (const room of data.rooms) {
    const yFloor = (room.floor - 1) * data.wallHeightM + 0.23;
    const floorMat =
      room.floorFinish === 'marble'
        ? mats.marble
        : room.floorFinish === 'oak_wood'
          ? mats.oak
          : room.floorFinish === 'ceramic_tile'
            ? mats.ceramic
            : room.floorFinish === 'deck_timber'
              ? mats.deck
              : mats.concrete;
    const slabGeo = new THREE.BoxGeometry(Math.max(0.5, room.width - 0.04), 0.035, Math.max(0.5, room.depth - 0.04));
    geos.push(slabGeo);
    const slab = new THREE.Mesh(slabGeo, floorMat);
    slab.position.set(room.x, yFloor, room.z);
    slab.receiveShadow = true;
    archGroup.add(slab);

    furnitureGroup.add(createRoomFurniture(room, mats, geos, extraMats));
  }

  for (let f = 2; f <= data.floors; f++) {
    const upperSlabGeo = new THREE.BoxGeometry(data.widthM, 0.18, data.depthM);
    geos.push(upperSlabGeo);
    const upperSlab = new THREE.Mesh(upperSlabGeo, mats.concrete);
    upperSlab.position.y = (f - 1) * data.wallHeightM + 0.11;
    upperSlab.castShadow = true;
    upperSlab.receiveShadow = true;
    archGroup.add(upperSlab);
  }

  // 3. Textured Walls with Motifs, Skirting, Windows & Doors
  data.walls.forEach((wall, idx) => {
    archGroup.add(buildSegmentedWall(wall, mats, geos, idx));
  });

  // 4. Cantilevered Standing-Seam Tropical Roof + Exposed Rafters + Soffit Downlights
  const roofY = data.floors * data.wallHeightM + 0.28;
  const roofW = data.widthM + 2.8;
  const roofD = data.depthM + 2.8;

  const soffitGeo = new THREE.BoxGeometry(roofW - 0.14, 0.06, roofD - 0.14);
  const fasciaGeo = new THREE.BoxGeometry(roofW, 0.24, roofD);
  const upperRoofGeo = new THREE.BoxGeometry(roofW - 0.28, 0.14, roofD - 0.28);
  geos.push(soffitGeo, fasciaGeo, upperRoofGeo);

  const soffit = new THREE.Mesh(soffitGeo, mats.wood);
  soffit.position.y = roofY - 0.08;
  soffit.castShadow = true;
  soffit.receiveShadow = true;

  const fascia = new THREE.Mesh(fasciaGeo, mats.trim);
  fascia.position.y = roofY + 0.07;
  fascia.castShadow = true;
  fascia.receiveShadow = true;

  const upperRoof = new THREE.Mesh(upperRoofGeo, mats.roof);
  upperRoof.position.y = roofY + 0.22;
  upperRoof.castShadow = true;
  upperRoof.receiveShadow = true;
  roofGroup.add(soffit, fascia, upperRoof);

  // Exposed timber rafters + warm recessed soffit downlights
  const rafterCount = 11;
  const rafterGeo = new THREE.BoxGeometry(0.09, 0.18, roofD - 0.22);
  const downlightGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12);
  geos.push(rafterGeo, downlightGeo);
  for (let i = 0; i < rafterCount; i++) {
    const rx = -roofW / 2 + 0.8 + (i * (roofW - 1.6)) / (rafterCount - 1);
    const rafter = new THREE.Mesh(rafterGeo, mats.wood);
    rafter.position.set(rx, roofY - 0.16, 0);
    rafter.castShadow = true;
    roofGroup.add(rafter);

    if (i % 2 === 1) {
      for (const lz of [-roofD / 2 + 0.65, roofD / 2 - 0.65]) {
        const dl = new THREE.Mesh(downlightGeo, mats.emissiveWarm);
        dl.position.set(rx, roofY - 0.11, lz);
        roofGroup.add(dl);
      }
    }
  }

  // 5. Structural Columns, Footings & Beams
  const footingGeo = new THREE.BoxGeometry(1.0, 0.28, 1.0);
  geos.push(footingGeo);
  for (const col of data.columns) {
    const yBase = (col.floor - 1) * data.wallHeightM + 0.18;
    const colGeo = new THREE.BoxGeometry(col.width, col.height, col.depth);
    geos.push(colGeo);
    const colMesh = new THREE.Mesh(colGeo, col.material === 'steel_hbeam' ? mats.steel : mats.concrete);
    colMesh.position.set(col.x, yBase + col.height / 2, col.z);
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    structGroup.add(colMesh);

    if (col.floor === 1) {
      const footing = new THREE.Mesh(footingGeo, mats.concrete);
      footing.position.set(col.x, -0.14, col.z);
      structGroup.add(footing);
    }
  }

  for (const beam of data.beams) {
    const bdx = beam.x2 - beam.x1;
    const bdz = beam.z2 - beam.z1;
    const blen = Math.hypot(bdx, bdz);
    if (blen < 0.1) continue;
    const bGeo = new THREE.BoxGeometry(blen, beam.depth, beam.width);
    geos.push(bGeo);
    const bMesh = new THREE.Mesh(bGeo, mats.concrete);
    bMesh.position.set((beam.x1 + beam.x2) / 2, beam.y, (beam.z1 + beam.z2) / 2);
    bMesh.rotation.y = -Math.atan2(bdz, bdx);
    bMesh.castShadow = true;
    structGroup.add(bMesh);
  }

  // 6. Clash-Free Engineered MEP Systems (Orthogonal Auto-Snap + Ceiling Hanger Rods + Wall Sleeves + Bak Kontrol)
  const ceilingAnchorY = data.floors * data.wallHeightM + 0.12;
  const hangerMat = mats.steel;

  const isPointInsideWall = (px: number, pz: number, wall: BimWall): boolean => {
    const minX = Math.min(wall.x1, wall.x2) - wall.thickness * 0.6;
    const maxX = Math.max(wall.x1, wall.x2) + wall.thickness * 0.6;
    const minZ = Math.min(wall.z1, wall.z2) - wall.thickness * 0.6;
    const maxZ = Math.max(wall.z1, wall.z2) + wall.thickness * 0.6;
    return px >= minX && px <= maxX && pz >= minZ && pz <= maxZ;
  };

  for (const mep of data.mepSystems) {
    if (mep.points.length < 2) continue;
    const mepMat =
      mep.system === 'plumbing_clean'
        ? mats.mepClean
        : mep.system === 'plumbing_waste'
          ? mats.mepWaste
          : mep.system === 'electrical'
            ? mats.mepElec
            : mats.mepHvac;
    const radius = Math.max(0.022, (mep.diameterMm || 50) / 1600);

    // Ensure horizontal runs with significant diagonal X & Z deltas snap orthogonally via 90-deg elbow!
    const orthoPoints: THREE.Vector3[] = [
      new THREE.Vector3(mep.points[0].x, mep.points[0].y, mep.points[0].z),
    ];
    for (let i = 1; i < mep.points.length; i++) {
      const prev = orthoPoints[orthoPoints.length - 1];
      const next = new THREE.Vector3(mep.points[i].x, mep.points[i].y, mep.points[i].z);
      const dx = Math.abs(next.x - prev.x);
      const dy = Math.abs(next.y - prev.y);
      const dz = Math.abs(next.z - prev.z);
      if (dx > 0.25 && dz > 0.25 && dy < 0.35) {
        // Insert intermediate 90-degree corner so pipe never diagonally slashes across walls/rooms
        orthoPoints.push(new THREE.Vector3(next.x, prev.y, prev.z));
      }
      orthoPoints.push(next);
    }

    for (let i = 0; i < orthoPoints.length - 1; i++) {
      const p1 = orthoPoints[i];
      const p2 = orthoPoints[i + 1];
      const segLen = p1.distanceTo(p2);
      if (segLen < 0.02) continue;

      const pipeGeo =
        mep.system === 'hvac'
          ? new THREE.BoxGeometry(radius * 2.1, radius * 1.4, segLen)
          : new THREE.CylinderGeometry(radius, radius, segLen, 10);
      geos.push(pipeGeo);
      const mesh = new THREE.Mesh(pipeGeo, mepMat);
      mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
      if (mep.system === 'hvac') {
        mesh.lookAt(p2);
      } else {
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
      }
      mepGroup.add(mesh);

      // 90-degree elbow / junction fitting
      const elbowGeo = new THREE.SphereGeometry(radius * 1.28, 10, 10);
      geos.push(elbowGeo);
      const elbow = new THREE.Mesh(elbowGeo, mepMat);
      elbow.position.copy(p1);
      mepGroup.add(elbow);

      // Add ceiling hanger rods & steel clamps for elevated horizontal runs (no floating pipes!)
      const isHorizontal = Math.abs(p2.y - p1.y) < 0.25;
      const midY = (p1.y + p2.y) / 2;
      if (isHorizontal && midY > 2.0 && midY < ceilingAnchorY - 0.1) {
        const hangerCount = Math.max(1, Math.floor(segLen / 2.6));
        const hangerH = ceilingAnchorY - midY;
        const rodGeo = new THREE.CylinderGeometry(0.012, 0.012, hangerH, 6);
        const clampGeo = new THREE.CylinderGeometry(radius * 1.35, radius * 1.35, 0.06, 10);
        geos.push(rodGeo, clampGeo);
        for (let h = 1; h <= hangerCount; h++) {
          const t = h / (hangerCount + 1);
          const hx = THREE.MathUtils.lerp(p1.x, p2.x, t);
          const hz = THREE.MathUtils.lerp(p1.z, p2.z, t);
          const rod = new THREE.Mesh(rodGeo, hangerMat);
          rod.position.set(hx, midY + hangerH / 2, hz);
          const clamp = new THREE.Mesh(clampGeo, hangerMat);
          clamp.position.set(hx, midY, hz);
          mepGroup.add(rod, clamp);
        }
      }

      // Add engineered wall penetration sleeve collar wherever horizontal pipe crosses a wall
      if (isHorizontal && midY > 0.2 && midY < data.wallHeightM) {
        const samples = Math.max(3, Math.ceil(segLen * 2));
        let lastCrossWallId = '';
        for (let s = 1; s < samples; s++) {
          const t = s / samples;
          const sx = THREE.MathUtils.lerp(p1.x, p2.x, t);
          const sz = THREE.MathUtils.lerp(p1.z, p2.z, t);
          const hitWall = data.walls.find((w) => w.id !== lastCrossWallId && isPointInsideWall(sx, sz, w));
          if (hitWall) {
            lastCrossWallId = hitWall.id;
            const sleeveGeo = new THREE.CylinderGeometry(radius * 1.55, radius * 1.55, hitWall.thickness + 0.08, 12);
            geos.push(sleeveGeo);
            const sleeve = new THREE.Mesh(sleeveGeo, hangerMat);
            sleeve.position.set(sx, midY, sz);
            sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
            mepGroup.add(sleeve);
          }
        }
      }
    }

    // End cap / underground inspection bak kontrol for drainage terminal
    const lastPt = orthoPoints[orthoPoints.length - 1];
    const endElbowGeo = new THREE.SphereGeometry(radius * 1.28, 10, 10);
    geos.push(endElbowGeo);
    const endElbow = new THREE.Mesh(endElbowGeo, mepMat);
    endElbow.position.copy(lastPt);
    mepGroup.add(endElbow);

    if (mep.system === 'plumbing_waste') {
      const boxGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
      geos.push(boxGeo);
      const bakKontrol = new THREE.Mesh(boxGeo, mats.concrete);
      bakKontrol.position.set(lastPt.x, -0.22, lastPt.z);
      bakKontrol.receiveShadow = true;
      mepGroup.add(bakKontrol);
    }
  }

  // 7. Interactive 3D Issue Pins
  const pinSphereGeo = new THREE.SphereGeometry(0.18, 16, 16);
  const pinStemGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8);
  geos.push(pinSphereGeo, pinStemGeo);

  for (const ann of annotations.filter((a) => a.targetType === 'bim3d')) {
    const color = ann.resolved
      ? 0x16a34a
      : ann.severity === 'critical'
        ? 0xdc2626
        : ann.severity === 'warning'
          ? 0xd97706
          : 0x1d4ed8;
    const pinMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    extraMats.push(pinMat);

    const pinGroup = new THREE.Group();
    pinGroup.position.set(ann.x, ann.y, ann.z);

    const head = new THREE.Mesh(pinSphereGeo, pinMat);
    head.position.y = 0.3;
    head.userData = { annotationId: ann.id };
    head.layers.enable(1);

    const stem = new THREE.Mesh(pinStemGeo, mats.steel);
    stem.position.y = 0.0;
    stem.userData = { annotationId: ann.id };
    stem.layers.enable(1);

    pinGroup.add(head, stem);
    pinsGroup.add(pinGroup);
    pinMeshes.push(head, stem);
  }

  return {
    root,
    archGroup,
    roofGroup,
    furnitureGroup,
    structGroup,
    mepGroup,
    pinsGroup,
    siteGroup,
    palmGroups,
    pinMeshes,
    disposeGeometries: () => {
      geos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
    },
  };
}
