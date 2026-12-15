import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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

interface ClearanceRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function rectsOverlap(a: ClearanceRect, b: ClearanceRect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function computeOpeningClearances(walls: BimWall[], floor: number): ClearanceRect[] {
  const zones: ClearanceRect[] = [];
  for (const w of walls) {
    if (w.floor !== floor || !w.openings || w.openings.length === 0) continue;
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;

    for (const op of w.openings) {
      if (op.type !== 'door' && op.type !== 'sliding_glass') continue;
      const dist = THREE.MathUtils.clamp(op.offsetRatio, 0.1, 0.9) * len;
      const cx = w.x1 + ux * dist;
      const cz = w.z1 + uz * dist;
      const halfAlong = Math.min(op.width / 2, len * 0.42) + 0.35;
      const halfPerp = op.type === 'sliding_glass' ? 1.55 : 1.35;

      // Project the 4 corners of the rotated door clearance box into world AABB
      const cornersX = [
        cx + ux * halfAlong + nx * halfPerp,
        cx + ux * halfAlong - nx * halfPerp,
        cx - ux * halfAlong + nx * halfPerp,
        cx - ux * halfAlong - nx * halfPerp,
      ];
      const cornersZ = [
        cz + uz * halfAlong + nz * halfPerp,
        cz + uz * halfAlong - nz * halfPerp,
        cz - uz * halfAlong + nz * halfPerp,
        cz - uz * halfAlong - nz * halfPerp,
      ];
      zones.push({
        minX: Math.min(...cornersX),
        maxX: Math.max(...cornersX),
        minZ: Math.min(...cornersZ),
        maxZ: Math.max(...cornersZ),
      });
    }
  }
  return zones;
}

function getWallEdgeTypes(room: BimRoom, walls: BimWall[]): {
  north: 'solid' | 'window' | 'door';
  south: 'solid' | 'window' | 'door';
  east: 'solid' | 'window' | 'door';
  west: 'solid' | 'window' | 'door';
} {
  const halfW = room.width / 2;
  const halfD = room.depth / 2;
  const northZ = room.z - halfD;
  const southZ = room.z + halfD;
  const westX = room.x - halfW;
  const eastX = room.x + halfW;

  const inspectHorizontal = (targetZ: number): 'solid' | 'window' | 'door' => {
    let status: 'solid' | 'window' | 'door' = 'solid';
    for (const w of walls) {
      if (w.floor !== room.floor) continue;
      if (Math.abs(w.z1 - targetZ) > 0.35 || Math.abs(w.z2 - targetZ) > 0.35) continue;
      const minX = Math.min(w.x1, w.x2);
      const maxX = Math.max(w.x1, w.x2);
      if (maxX < westX + 0.2 || minX > eastX - 0.2) continue;
      const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
      for (const op of w.openings || []) {
        const ox = w.x1 + (w.x2 - w.x1) * THREE.MathUtils.clamp(op.offsetRatio, 0.1, 0.9);
        if (ox + op.width / 2 >= westX && ox - op.width / 2 <= eastX) {
          if (op.type === 'door' || op.type === 'sliding_glass') return 'door';
          status = 'window';
        }
        void len;
      }
    }
    return status;
  };

  const inspectVertical = (targetX: number): 'solid' | 'window' | 'door' => {
    let status: 'solid' | 'window' | 'door' = 'solid';
    for (const w of walls) {
      if (w.floor !== room.floor) continue;
      if (Math.abs(w.x1 - targetX) > 0.35 || Math.abs(w.x2 - targetX) > 0.35) continue;
      const minZ = Math.min(w.z1, w.z2);
      const maxZ = Math.max(w.z1, w.z2);
      if (maxZ < northZ + 0.2 || minZ > southZ - 0.2) continue;
      for (const op of w.openings || []) {
        const oz = w.z1 + (w.z2 - w.z1) * THREE.MathUtils.clamp(op.offsetRatio, 0.1, 0.9);
        if (oz + op.width / 2 >= northZ && oz - op.width / 2 <= southZ) {
          if (op.type === 'door' || op.type === 'sliding_glass') return 'door';
          status = 'window';
        }
      }
    }
    return status;
  };

  return {
    north: inspectHorizontal(northZ),
    south: inspectHorizontal(southZ),
    east: inspectVertical(eastX),
    west: inspectVertical(westX),
  };
}

// Create a naturally curved, V-folded palm frond blade geometry (pivoted at base stem y=0)
function createArchedFrondGeometry(width: number, length: number): THREE.BufferGeometry {
  const segX = 4;
  const segY = 10;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / length, 0, 1);
    const droop = -Math.pow(t, 1.75) * (length * 0.42);
    const fold = -Math.abs(x) * (0.28 + t * 0.18);
    const riseY = Math.sin(t * Math.PI * 0.62) * (length * 0.36);
    const outZ = t * length * 0.88;
    pos.setXYZ(i, x, riseY + droop + fold * 0.3, outZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCuppedSprigGeometry(size: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(size, size, 3, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y) / (size * 0.72);
    pos.setZ(i, -r * r * (size * 0.16));
  }
  geo.computeVertexNormals();
  return geo;
}

function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 10
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const pt = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const flare = t < 0.14 ? 1 + Math.pow((0.14 - t) / 0.14, 1.8) * 0.45 : 1;
    const r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85)) * flare;
    curve.getPointAt(t, pt);
    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      vertex.fromBufferAttribute(pos, idx);
      const dir = vertex.sub(pt).normalize();
      const angle = (j / radialSegments) * Math.PI * 2;
      const flute = t < 0.18 ? 1 + Math.sin(angle * 5) * 0.12 * (1 - t / 0.18) : 1;
      pos.setXYZ(idx, pt.x + dir.x * r * flute, pt.y + dir.y * r * flute, pt.z + dir.z * r * flute);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createTropicalPalm(
  geos: THREE.BufferGeometry[],
  mats: ProceduralMaterialSet,
  extraMats: THREE.Material[],
  scale = 1,
  seed = 1
): THREE.Group {
  const palm = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(3.4 * scale, 3.4 * scale);
  geos.push(shadowGeo);
  const shadowMesh = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  palm.add(shadowMesh);

  const moundGeo = new THREE.CylinderGeometry(0.45 * scale, 0.62 * scale, 0.12 * scale, 14);
  geos.push(moundGeo);
  const mound = new THREE.Mesh(moundGeo, mats.soilMat);
  mound.position.y = 0.05 * scale;
  mound.receiveShadow = true;
  palm.add(mound);

  const leanX = Math.sin(seed * 2.1) * 0.42 * scale;
  const leanZ = Math.cos(seed * 1.7) * 0.36 * scale;
  const h = 4.6 * scale;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.25, h * 0.28, leanZ * 0.2),
    new THREE.Vector3(leanX * 0.68, h * 0.65, leanZ * 0.55),
    new THREE.Vector3(leanX, h, leanZ),
  ]);
  const trunkGeo = createTaperedTube(trunkCurve, 18, 0.19 * scale, 0.105 * scale, 10);
  geos.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, mats.palmBark);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  palm.add(trunk);

  const crownMat = new THREE.MeshStandardMaterial({ color: 0x4b6e32, roughness: 0.65 });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5d4428, roughness: 0.78 });
  extraMats.push(crownMat, nutMat);

  const shaftGeo = new THREE.CylinderGeometry(0.12 * scale, 0.105 * scale, 0.52 * scale, 12);
  geos.push(shaftGeo);
  const shaft = new THREE.Mesh(shaftGeo, crownMat);
  shaft.position.set(leanX, h + 0.18 * scale, leanZ);
  shaft.castShadow = true;
  palm.add(shaft);

  const nutGeo = new THREE.SphereGeometry(0.085 * scale, 10, 8);
  geos.push(nutGeo);
  for (let n = 0; n < 4; n++) {
    const na = (n / 4) * Math.PI * 2 + seed;
    const nut = new THREE.Mesh(nutGeo, nutMat);
    nut.scale.set(1, 1.25, 1);
    nut.position.set(
      leanX + Math.cos(na) * 0.14 * scale,
      h + 0.04 * scale,
      leanZ + Math.sin(na) * 0.14 * scale
    );
    palm.add(nut);
  }

  const lowerFrondGeo = createArchedFrondGeometry(1.18 * scale, 2.55 * scale);
  const upperFrondGeo = createArchedFrondGeometry(0.95 * scale, 2.05 * scale);
  geos.push(lowerFrondGeo, upperFrondGeo);

  const crownTopY = h + 0.4 * scale;
  for (let f = 0; f < 9; f++) {
    const angle = (f / 9) * Math.PI * 2 + seed * 0.4;
    const pivot = new THREE.Group();
    pivot.position.set(leanX, crownTopY, leanZ);
    pivot.rotation.y = angle;
    pivot.rotation.x = 0.18 + (f % 3) * 0.09;
    const frond = new THREE.Mesh(lowerFrondGeo, mats.palmFrond);
    frond.castShadow = true;
    frond.receiveShadow = true;
    pivot.add(frond);
    palm.add(pivot);
  }

  for (let f = 0; f < 6; f++) {
    const angle = (f / 6) * Math.PI * 2 + seed * 0.9 + 0.3;
    const pivot = new THREE.Group();
    pivot.position.set(leanX, crownTopY + 0.12 * scale, leanZ);
    pivot.rotation.y = angle;
    pivot.rotation.x = -0.25 + (f % 2) * 0.08;
    const frond = new THREE.Mesh(upperFrondGeo, mats.palmFrond);
    frond.castShadow = true;
    pivot.add(frond);
    palm.add(pivot);
  }

  return palm;
}

function createCanopyShadeTree(
  geos: THREE.BufferGeometry[],
  mats: ProceduralMaterialSet,
  scale = 1,
  seed = 1
): THREE.Group {
  const tree = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(5.2 * scale, 5.2 * scale);
  geos.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  tree.add(shadow);

  const pitGeo = new THREE.CylinderGeometry(0.75 * scale, 0.95 * scale, 0.1 * scale, 16);
  geos.push(pitGeo);
  const pit = new THREE.Mesh(pitGeo, mats.soilMat);
  pit.position.y = 0.04 * scale;
  pit.receiveShadow = true;
  tree.add(pit);

  const trunkH = 2.8 * scale;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.1 * scale * Math.sin(seed), trunkH * 0.45, 0.08 * scale * Math.cos(seed)),
    new THREE.Vector3(-0.06 * scale * Math.cos(seed), trunkH, 0.05 * scale),
  ]);
  const trunkGeo = createTaperedTube(trunkCurve, 14, 0.24 * scale, 0.12 * scale, 10);
  geos.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, mats.hardwoodBark);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const sprigGeo = createCuppedSprigGeometry(1.45 * scale);
  geos.push(sprigGeo);

  const branchCount = 6;
  const topOrigin = new THREE.Vector3(-0.05 * scale * Math.cos(seed), trunkH * 0.9, 0.04 * scale);

  for (let b = 0; b < branchCount; b++) {
    const az = (b / branchCount) * Math.PI * 2 + seed * 0.6;
    const reach = (1.35 + (b % 2) * 0.38) * scale;
    const tipY = trunkH + (0.85 + (b % 3) * 0.42) * scale;
    const midPt = new THREE.Vector3(
      topOrigin.x + Math.cos(az) * reach * 0.52,
      THREE.MathUtils.lerp(topOrigin.y, tipY, 0.58),
      topOrigin.z + Math.sin(az) * reach * 0.52
    );
    const tipPt = new THREE.Vector3(
      topOrigin.x + Math.cos(az) * reach,
      tipY,
      topOrigin.z + Math.sin(az) * reach
    );
    const bCurve = new THREE.CatmullRomCurve3([topOrigin, midPt, tipPt]);
    const bGeo = createTaperedTube(bCurve, 10, 0.095 * scale, 0.032 * scale, 7);
    geos.push(bGeo);
    const branch = new THREE.Mesh(bGeo, mats.hardwoodBark);
    branch.castShadow = true;
    tree.add(branch);

    for (let s = 0; s < 6; s++) {
      const sAng = (s / 6) * Math.PI * 2 + b * 0.8;
      const rad = (0.35 + (s % 2) * 0.34) * scale;
      const card = new THREE.Mesh(sprigGeo, mats.canopyLeaf);
      card.position.set(
        tipPt.x + Math.cos(sAng) * rad,
        tipPt.y + ((s % 3) - 1) * 0.28 * scale,
        tipPt.z + Math.sin(sAng) * rad
      );
      card.rotation.set(
        -0.45 + ((s % 3) - 1) * 0.42,
        sAng + Math.PI * 0.35,
        ((b + s) % 2 === 0 ? 1 : -1) * 0.32
      );
      card.scale.setScalar(0.82 + ((b + s) % 4) * 0.14);
      card.castShadow = true;
      card.receiveShadow = true;
      tree.add(card);
    }
  }

  for (let c = 0; c < 6; c++) {
    const ang = (c / 6) * Math.PI * 2;
    const card = new THREE.Mesh(sprigGeo, mats.canopyLeaf);
    card.position.set(
      Math.cos(ang) * 0.55 * scale,
      trunkH + 1.55 * scale + (c % 2) * 0.25 * scale,
      Math.sin(ang) * 0.55 * scale
    );
    card.rotation.set(-0.55 + (c % 2) * 0.35, ang, 0.2 * (c % 2 === 0 ? 1 : -1));
    card.scale.setScalar(0.95);
    card.castShadow = true;
    tree.add(card);
  }

  return tree;
}

function createGardenShrub(
  geos: THREE.BufferGeometry[],
  mats: ProceduralMaterialSet,
  scale = 1,
  seed = 1
): THREE.Group {
  const shrub = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(1.5 * scale, 1.5 * scale);
  geos.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shrub.add(shadow);

  const bedGeo = new THREE.CylinderGeometry(0.48 * scale, 0.58 * scale, 0.08 * scale, 12);
  geos.push(bedGeo);
  const bed = new THREE.Mesh(bedGeo, mats.soilMat);
  bed.position.y = 0.03 * scale;
  bed.receiveShadow = true;
  shrub.add(bed);

  const bladeGeo = createArchedFrondGeometry(0.54 * scale, 0.85 * scale);
  geos.push(bladeGeo);

  for (let i = 0; i < 8; i++) {
    const az = (i / 8) * Math.PI * 2 + seed * 0.5;
    const blade = new THREE.Mesh(bladeGeo, mats.shrubLeaf);
    blade.position.set(Math.cos(az) * 0.08 * scale, 0.06 * scale, Math.sin(az) * 0.08 * scale);
    blade.rotation.y = az;
    blade.rotation.x = -0.32 + (i % 3) * 0.14;
    blade.scale.setScalar(0.85 + (i % 3) * 0.12);
    blade.castShadow = true;
    blade.receiveShadow = true;
    shrub.add(blade);
  }

  return shrub;
}

function createIndoorMonstera(
  geos: THREE.BufferGeometry[],
  mats: ProceduralMaterialSet,
  extraMats: THREE.Material[]
): THREE.Group {
  const plant = new THREE.Group();
  const potMat = new THREE.MeshPhysicalMaterial({ color: 0xf1ede5, roughness: 0.38, clearcoat: 0.25 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6332, roughness: 0.65 });
  extraMats.push(potMat, stemMat);

  const potPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.15, 0),
    new THREE.Vector2(0.2, 0.24),
    new THREE.Vector2(0.21, 0.36),
    new THREE.Vector2(0.18, 0.36),
    new THREE.Vector2(0.17, 0.3),
    new THREE.Vector2(0, 0.3),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 18);
  const soilGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.03, 14);
  const leafGeo = createCuppedSprigGeometry(0.36);
  geos.push(potGeo, soilGeo, leafGeo);

  const pot = new THREE.Mesh(potGeo, potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  const soil = new THREE.Mesh(soilGeo, mats.soilMat);
  soil.position.y = 0.31;
  plant.add(pot, soil);

  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.3;
    const h = 0.56 + (i % 3) * 0.14;
    const reach = 0.22 + (i % 2) * 0.12;
    const tip = new THREE.Vector3(Math.cos(ang) * reach, h, Math.sin(ang) * reach);
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.31, 0),
      new THREE.Vector3(tip.x * 0.45, 0.45 + (i % 2) * 0.08, tip.z * 0.45),
      tip,
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 8, 0.011, 6, false);
    geos.push(stemGeo);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.castShadow = true;
    plant.add(stem);

    const leaf = new THREE.Mesh(leafGeo, mats.monsteraLeaf);
    leaf.position.copy(tip);
    leaf.rotation.set(-0.85 + (i % 3) * 0.18, ang + Math.PI, 0);
    leaf.castShadow = true;
    plant.add(leaf);
  }

  return plant;
}

// Door-aware & 2D-exact Furniture Placement Engine
function createRoomFurniture(
  room: BimRoom,
  wallsOnFloor: BimWall[],
  doorClearances: ClearanceRect[],
  mats: ProceduralMaterialSet,
  geos: THREE.BufferGeometry[],
  extraMats: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  const yBase = (room.floor - 1) * 3.5 + 0.245;
  group.position.set(room.x, yBase, room.z);

  const counterMat = new THREE.MeshPhysicalMaterial({ color: 0x262b33, roughness: 0.28, metalness: 0.22, clearcoat: 0.3 });
  const ceramicWhite = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.04, clearcoat: 0.7 });
  const fabricUmbrella = new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.75, sheen: 0.5, side: THREE.DoubleSide });
  extraMats.push(counterMat, ceramicWhite, fabricUmbrella);

  const edges = getWallEdgeTypes(room, wallsOnFloor);
  const innerBounds: ClearanceRect = {
    minX: room.x - room.width / 2 + 0.12,
    maxX: room.x + room.width / 2 - 0.12,
    minZ: room.z - room.depth / 2 + 0.12,
    maxZ: room.z + room.depth / 2 - 0.12,
  };

  // Helper that validates whether a furniture footprint stays clear of EVERY door/sliding_glass zone & inside room bounds
  const isFootprintClear = (localX: number, localZ: number, w: number, d: number): boolean => {
    const wx = room.x + localX;
    const wz = room.z + localZ;
    const box: ClearanceRect = {
      minX: wx - w / 2,
      maxX: wx + w / 2,
      minZ: wz - d / 2,
      maxZ: wz + d / 2,
    };
    if (
      box.minX < innerBounds.minX ||
      box.maxX > innerBounds.maxX ||
      box.minZ < innerBounds.minZ ||
      box.maxZ > innerBounds.maxZ
    ) {
      return false;
    }
    return !doorClearances.some((dz) => rectsOverlap(box, dz));
  };

  const addRounded = (
    target: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    radius = 0.03
  ) => {
    const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
    const g = new RoundedBoxGeometry(w, h, d, 3, r);
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    target.add(m);
    return m;
  };

  if (room.type === 'living') {
    // Orient lounge cleanly away from doors & sliding glass so walkways remain 100% unobstructed!
    // Check if North side is clear of doors (sofa along North facing South/East, low credenza near East/West wall)
    const canPlaceNorthZone = isFootprintClear(0, -room.depth * 0.22, 3.0, 1.4);
    const sofaZ = canPlaceNorthZone ? -room.depth / 2 + 0.78 : room.depth / 2 - 0.85;
    const sofaLookDir = canPlaceNorthZone ? 1 : -1;

    // Woven area rug centered inside safe lounge core
    const rugZ = sofaZ + sofaLookDir * 1.15;
    if (isFootprintClear(0, rugZ, 3.1, 2.2)) {
      addRounded(group, 3.1, 0.025, 2.2, 0, 0.014, rugZ, mats.rugMat, 0.01);
    }

    // Teak & linen 3-seater sofa + accent cushions (only placed if clear of all doors)
    if (isFootprintClear(0, sofaZ, 2.8, 1.0)) {
      const sofaGroup = new THREE.Group();
      sofaGroup.position.set(0, 0, sofaZ);
      if (sofaLookDir < 0) sofaGroup.rotation.y = Math.PI;

      addRounded(sofaGroup, 2.76, 0.1, 0.96, 0, 0.14, 0, mats.wood, 0.025);
      for (const lx of [-1.25, 1.25]) {
        for (const lz of [-0.4, 0.4]) {
          const legGeo = new THREE.CylinderGeometry(0.022, 0.016, 0.1, 8);
          geos.push(legGeo);
          const leg = new THREE.Mesh(legGeo, mats.brass);
          leg.position.set(lx, 0.05, lz);
          sofaGroup.add(leg);
        }
      }
      for (let i = -1; i <= 1; i++) {
        addRounded(sofaGroup, 0.86, 0.22, 0.84, i * 0.89, 0.31, 0.03, mats.fabricLinen, 0.06);
        addRounded(sofaGroup, 0.84, 0.44, 0.22, i * 0.89, 0.56, -0.32, mats.fabricLinen, 0.07);
      }
      addRounded(sofaGroup, 0.36, 0.34, 0.15, -1.0, 0.54, -0.1, mats.cushionAccent, 0.05);
      addRounded(sofaGroup, 0.36, 0.34, 0.15, 1.0, 0.54, -0.1, mats.cushionAccent, 0.05);
      addRounded(sofaGroup, 0.18, 0.46, 0.96, -1.4, 0.38, 0, mats.fabricLinen, 0.05);
      addRounded(sofaGroup, 0.18, 0.46, 0.96, 1.4, 0.38, 0, mats.fabricLinen, 0.05);
      group.add(sofaGroup);
    }

    // Marble & brass coffee table in front of sofa
    const tableZ = sofaZ + sofaLookDir * 1.18;
    if (isFootprintClear(0, tableZ, 1.35, 0.82)) {
      addRounded(group, 1.28, 0.045, 0.78, 0, 0.36, tableZ, mats.marble, 0.018);
      addRounded(group, 1.02, 0.32, 0.56, 0, 0.17, tableZ, mats.brass, 0.02);
      const vasePts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.07, 0),
        new THREE.Vector2(0.11, 0.1),
        new THREE.Vector2(0.095, 0.22),
        new THREE.Vector2(0.055, 0.29),
        new THREE.Vector2(0.07, 0.32),
      ];
      const vaseGeo = new THREE.LatheGeometry(vasePts, 18);
      geos.push(vaseGeo);
      const vase = new THREE.Mesh(vaseGeo, ceramicWhite);
      vase.position.set(-0.2, 0.385, tableZ);
      vase.castShadow = true;
      group.add(vase);
    }

    // Place TV console ONLY on a solid wall (never blocking sliding glass or doors!)
    if (edges.east === 'solid' && isFootprintClear(room.width / 2 - 0.35, 0, 0.5, 2.3)) {
      const tx = room.width / 2 - 0.32;
      addRounded(group, 0.44, 0.44, 2.2, tx, 0.22, -0.25, mats.wood, 0.02);
      addRounded(group, 0.05, 0.88, 1.55, tx + 0.12, 1.12, -0.25, mats.trim, 0.015);
      addRounded(group, 0.015, 0.78, 1.45, tx + 0.08, 1.12, -0.25, mats.emissiveWarm, 0.005);
    } else if (edges.west === 'solid' && isFootprintClear(-room.width / 2 + 0.35, 0, 0.5, 2.3)) {
      const tx = -room.width / 2 + 0.32;
      addRounded(group, 0.44, 0.44, 2.2, tx, 0.22, -0.25, mats.wood, 0.02);
      addRounded(group, 0.05, 0.88, 1.55, tx - 0.12, 1.12, -0.25, mats.trim, 0.015);
      addRounded(group, 0.015, 0.78, 1.45, tx - 0.08, 1.12, -0.25, mats.emissiveWarm, 0.005);
    } else if (edges.north !== 'door' && isFootprintClear(0, -room.depth / 2 + 0.35, 2.2, 0.48)) {
      // Low credenza beneath window sill (height 0.44m, never tall wall blocking light)
      addRounded(group, 2.2, 0.44, 0.44, 0, 0.22, -room.depth / 2 + 0.34, mats.wood, 0.02);
    } else if (edges.south !== 'door' && isFootprintClear(0, room.depth / 2 - 0.35, 2.2, 0.48)) {
      addRounded(group, 2.2, 0.44, 0.44, 0, 0.22, room.depth / 2 - 0.34, mats.wood, 0.02);
    }

    // Corner Potted Monstera + Brass Floor Lamp (placed strictly if clear of door swing)
    const plantCandidates: Array<[number, number]> = [
      [-room.width / 2 + 0.55, -room.depth / 2 + 0.55],
      [room.width / 2 - 0.55, -room.depth / 2 + 0.55],
      [room.width / 2 - 0.55, room.depth / 2 - 0.55],
    ];
    for (const [px, pz] of plantCandidates) {
      if (isFootprintClear(px, pz, 0.65, 0.65)) {
        const monstera = createIndoorMonstera(geos, mats, extraMats);
        monstera.position.set(px, 0.01, pz);
        group.add(monstera);
        break;
      }
    }

    const lampX = room.width / 2 - 0.65;
    const lampZ = sofaZ;
    if (isFootprintClear(lampX, lampZ, 0.5, 0.5)) {
      const poleGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.65, 10);
      const baseGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.03, 18);
      const shadeGeo = new THREE.CylinderGeometry(0.15, 0.24, 0.28, 20);
      geos.push(poleGeo, baseGeo, shadeGeo);
      const base = new THREE.Mesh(baseGeo, mats.marble);
      base.position.set(lampX, 0.015, lampZ);
      const pole = new THREE.Mesh(poleGeo, mats.brass);
      pole.position.set(lampX, 0.85, lampZ);
      const shade = new THREE.Mesh(shadeGeo, mats.emissiveWarm);
      shade.position.set(lampX, 1.68, lampZ);
      group.add(base, pole, shade);
    }
  } else if (room.type === 'bedroom') {
    const bw = Math.min(2.05, room.width * 0.5);
    const bd = Math.min(2.08, room.depth * 0.56);

    // Choose headboard edge avoiding doors first, then windows
    const headEdge =
      edges.north === 'solid'
        ? 'north'
        : edges.west === 'solid'
          ? 'west'
          : edges.east === 'solid'
            ? 'east'
            : edges.north !== 'door'
              ? 'north'
              : 'south';

    const bedSub = new THREE.Group();
    let cx = 0;
    let cz = 0;
    if (headEdge === 'north') {
      cz = -room.depth / 2 + bd / 2 + 0.18;
    } else if (headEdge === 'south') {
      cz = room.depth / 2 - bd / 2 - 0.18;
      bedSub.rotation.y = Math.PI;
    } else if (headEdge === 'west') {
      cx = -room.width / 2 + bd / 2 + 0.18;
      bedSub.rotation.y = Math.PI / 2;
    } else {
      cx = room.width / 2 - bd / 2 - 0.18;
      bedSub.rotation.y = -Math.PI / 2;
    }

    const rotated = headEdge === 'west' || headEdge === 'east';
    const checkW = rotated ? bd + 0.2 : bw + 0.2;
    const checkD = rotated ? bw + 0.2 : bd + 0.2;

    if (isFootprintClear(cx, cz, checkW, checkD)) {
      bedSub.position.set(cx, 0, cz);
      addRounded(bedSub, bw + 0.75, 0.02, bd + 0.35, 0, 0.01, 0.08, mats.rugMat, 0.01);
      addRounded(bedSub, bw + 0.14, 0.22, bd + 0.1, 0, 0.18, 0, mats.wood, 0.03);
      addRounded(bedSub, bw + 0.36, 1.15, 0.1, 0, 0.6, -bd / 2 - 0.02, mats.wood, 0.03);
      addRounded(bedSub, bw - 0.06, 0.22, bd - 0.06, 0, 0.38, 0.02, ceramicWhite, 0.05);
      addRounded(bedSub, bw + 0.02, 0.24, bd * 0.62, 0, 0.4, bd * 0.2, mats.fabricCharcoal, 0.06);
      addRounded(bedSub, 0.68, 0.14, 0.42, -0.46, 0.55, -bd / 2 + 0.35, mats.fabricLinen, 0.05);
      addRounded(bedSub, 0.68, 0.14, 0.42, 0.46, 0.55, -bd / 2 + 0.35, mats.fabricLinen, 0.05);
      for (const side of [-1, 1]) {
        const nx = side * (bw / 2 + 0.38);
        const nz = -bd / 2 + 0.22;
        addRounded(bedSub, 0.44, 0.46, 0.4, nx, 0.23, nz, mats.wood, 0.02);
        const lampGeo = new THREE.CylinderGeometry(0.1, 0.13, 0.2, 16);
        geos.push(lampGeo);
        const lamp = new THREE.Mesh(lampGeo, mats.emissiveWarm);
        lamp.position.set(nx, 0.58, nz);
        bedSub.add(lamp);
      }
      group.add(bedSub);
    }
  } else if (room.type === 'kitchen') {
    const cw = Math.min(2.6, room.width * 0.8);
    const wallZ = edges.north !== 'door' ? -room.depth / 2 + 0.46 : room.depth / 2 - 0.46;
    if (isFootprintClear(0, wallZ, cw, 0.72)) {
      addRounded(group, cw, 0.9, 0.64, -0.1, 0.45, wallZ, mats.wood, 0.02);
      addRounded(group, cw, 0.05, 0.68, -0.1, 0.92, wallZ, mats.marble, 0.015);
      // Induction stove + steel sink + gooseneck faucet
      addRounded(group, 0.72, 0.03, 0.44, -0.35, 0.955, wallZ, mats.trim, 0.01);
      addRounded(group, 0.55, 0.02, 0.4, 0.55, 0.955, wallZ, mats.steel, 0.01);
      addRounded(group, 0.03, 0.28, 0.03, 0.55, 1.08, wallZ - 0.16, mats.brass, 0.008);
      addRounded(group, 0.82, 0.48, 0.46, -0.35, 2.15, wallZ, mats.steel, 0.02);
      addRounded(group, 0.72, 1.95, 0.64, cw / 2 + 0.16, 0.98, wallZ, mats.steel, 0.03);
      addRounded(group, cw - 0.85, 0.7, 0.36, -0.25, 2.1, wallZ - 0.08, counterMat, 0.02);
    }

    const iw = Math.min(2.15, room.width * 0.66);
    if (isFootprintClear(0, 0.25, iw, 0.9)) {
      addRounded(group, iw, 0.9, 0.82, 0, 0.45, 0.25, counterMat, 0.02);
      addRounded(group, iw + 0.06, 0.06, 0.86, 0, 0.92, 0.25, mats.marble, 0.02);
      const pendPts = [
        new THREE.Vector2(0, 0.2),
        new THREE.Vector2(0.06, 0.2),
        new THREE.Vector2(0.18, 0.06),
        new THREE.Vector2(0.19, 0),
      ];
      const pendGeo = new THREE.LatheGeometry(pendPts, 18);
      const cordGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.15, 6);
      geos.push(pendGeo, cordGeo);
      for (const px of [-0.5, 0.5]) {
        const p = new THREE.Mesh(pendGeo, mats.brass);
        p.position.set(px, 2.15, 0.25);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mats.emissiveWarm);
        geos.push(bulb.geometry);
        bulb.position.set(px, 2.16, 0.25);
        const cord = new THREE.Mesh(cordGeo, mats.trim);
        cord.position.set(px, 2.85, 0.25);
        group.add(p, bulb, cord);
      }
      // Ergonomic bar stools with low backs only if stool spot is door-clear
      for (const sx of [-0.62, 0, 0.62]) {
        if (isFootprintClear(sx, 0.92, 0.42, 0.42)) {
          addRounded(group, 0.36, 0.07, 0.36, sx, 0.64, 0.92, mats.wood, 0.03);
          addRounded(group, 0.34, 0.2, 0.05, sx, 0.77, 1.07, mats.fabricCharcoal, 0.02);
          addRounded(group, 0.05, 0.62, 0.05, sx, 0.31, 0.92, mats.trim, 0.01);
        }
      }
    }
  } else if (room.type === 'bathroom') {
    if (isFootprintClear(-room.width * 0.16, -room.depth * 0.25, 1.2, 0.56)) {
      addRounded(group, 1.12, 0.78, 0.48, -room.width * 0.16, 0.39, -room.depth * 0.25, mats.wood, 0.02);
      const basinPts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.15, 0),
        new THREE.Vector2(0.24, 0.08),
        new THREE.Vector2(0.25, 0.15),
        new THREE.Vector2(0.21, 0.15),
        new THREE.Vector2(0.18, 0.04),
        new THREE.Vector2(0, 0.04),
      ];
      const basinGeo = new THREE.LatheGeometry(basinPts, 18);
      geos.push(basinGeo);
      const basin = new THREE.Mesh(basinGeo, ceramicWhite);
      basin.position.set(-room.width * 0.16, 0.78, -room.depth * 0.25);
      basin.castShadow = true;
      group.add(basin);
      addRounded(group, 0.95, 0.85, 0.025, -room.width * 0.16, 1.5, -room.depth * 0.42, mats.emissiveWarm, 0.01);
      addRounded(group, 0.88, 0.78, 0.03, -room.width * 0.16, 1.5, -room.depth * 0.4, mats.steel, 0.01);
    }
    if (isFootprintClear(room.width * 0.2, -room.depth * 0.2, 0.45, 0.65)) {
      addRounded(group, 0.4, 0.42, 0.62, room.width * 0.2, 0.21, -room.depth * 0.2, ceramicWhite, 0.06);
    }
    addRounded(group, 0.04, 2.05, Math.min(1.1, room.depth * 0.44), 0, 1.03, room.depth * 0.22, mats.glass, 0.005);
    addRounded(group, 0.24, 0.04, 0.24, room.width * 0.22, 2.15, room.depth * 0.25, mats.steel, 0.01);
  } else if (room.type === 'terrace') {
    // Place outdoor dining ONLY in door-clear zone away from BOTH sliding glass & side door!
    // Search candidate zones on terrace so no chair/table ever sits in front of a doorway
    const diningZones: Array<[number, number]> = [
      [room.width * 0.22, -room.depth * 0.06],
      [room.width * 0.2, room.depth * 0.18],
      [-room.width * 0.15, room.depth * 0.18],
    ];
    let placedDining = false;
    for (const [dx, dz] of diningZones) {
      if (isFootprintClear(dx, dz, 2.0, 1.9)) {
        addRounded(group, 1.75, 0.07, 0.94, dx, 0.74, dz, mats.wood, 0.02);
        addRounded(group, 0.07, 0.72, 0.82, dx - 0.72, 0.36, dz, mats.trim, 0.01);
        addRounded(group, 0.07, 0.72, 0.82, dx + 0.72, 0.36, dz, mats.trim, 0.01);
        for (const cx of [dx - 0.44, dx + 0.44]) {
          for (const czOff of [-0.66, 0.66]) {
            if (isFootprintClear(cx, dz + czOff, 0.48, 0.48)) {
              addRounded(group, 0.44, 0.42, 0.44, cx, 0.21, dz + czOff, mats.wood, 0.025);
              addRounded(group, 0.42, 0.34, 0.06, cx, 0.56, dz + czOff + (czOff > 0 ? 0.18 : -0.18), mats.wood, 0.02);
            }
          }
        }
        placedDining = true;
        break;
      }
    }
    void placedDining;

    // Poolside Reclined Teak Sun Lounger + Cantilevered Umbrella on South/East clear deck
    const lx = room.width * 0.24;
    const lz = room.depth * 0.31;
    if (isFootprintClear(lx, lz, 2.0, 0.95)) {
      addRounded(group, 1.95, 0.2, 0.84, lx, 0.15, lz, mats.wood, 0.03);
      addRounded(group, 1.32, 0.12, 0.78, lx - 0.25, 0.31, lz, mats.fabricLinen, 0.04);
      const back = addRounded(group, 0.58, 0.12, 0.78, lx + 0.62, 0.44, lz, mats.fabricLinen, 0.04);
      back.rotation.z = 0.42;

      // Architectural Poolside Umbrella
      const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.35, 10);
      const canopyGeo = new THREE.ConeGeometry(1.38, 0.4, 8, 1, true);
      geos.push(poleGeo, canopyGeo);
      const pole = new THREE.Mesh(poleGeo, mats.steel);
      pole.position.set(lx + 0.92, 1.18, lz - 0.52);
      pole.castShadow = true;
      const canopy = new THREE.Mesh(canopyGeo, fabricUmbrella);
      canopy.position.set(lx + 0.6, 2.32, lz - 0.35);
      canopy.castShadow = true;
      group.add(pole, canopy);
    }

    // Frameless tempered glass pool safety balustrade — leaving clear 1.6m entry opening on West stepping-stone threshold!
    const railStart = -room.width / 2 + 1.85;
    const railEnd = room.width / 2 - 0.22;
    const railLen = Math.max(1.2, railEnd - railStart);
    const railCenter = (railStart + railEnd) / 2;
    addRounded(group, railLen, 0.95, 0.03, railCenter, 0.48, room.depth / 2 - 0.08, mats.glass, 0.005);
    addRounded(group, railLen + 0.05, 0.04, 0.05, railCenter, 0.96, room.depth / 2 - 0.08, mats.steel, 0.01);
    for (let sx = railStart + 0.25; sx <= railEnd - 0.2; sx += 1.35) {
      addRounded(group, 0.06, 0.18, 0.06, sx, 0.09, room.depth / 2 - 0.08, mats.steel, 0.01);
    }
  } else if (room.type === 'office') {
    const deskEdge = edges.south !== 'door' ? 1 : -1;
    const dz = deskEdge * Math.min(0.45, room.depth * 0.22);
    if (isFootprintClear(0, dz, 1.75, 1.2)) {
      addRounded(group, 1.68, 0.06, 0.76, 0, 0.74, dz, mats.wood, 0.02);
      addRounded(group, 0.06, 0.72, 0.68, -0.74, 0.36, dz, mats.trim, 0.01);
      addRounded(group, 0.06, 0.72, 0.68, 0.74, 0.36, dz, mats.trim, 0.01);
      addRounded(group, 0.68, 0.4, 0.03, 0, 1.0, dz - deskEdge * 0.1, mats.trim, 0.01);
      const chairZ = dz - deskEdge * 0.68;
      if (isFootprintClear(0, chairZ, 0.62, 0.62)) {
        addRounded(group, 0.54, 0.48, 0.54, 0, 0.44, chairZ, mats.fabricCharcoal, 0.06);
      }
    }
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

    const topFrameGeo = new THREE.BoxGeometry(actualW, frameThick, wall.thickness + 0.045);
    const botFrameGeo = new THREE.BoxGeometry(actualW, frameThick, wall.thickness + 0.045);
    const sideFrameGeo = new THREE.BoxGeometry(frameThick, actualH, wall.thickness + 0.045);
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
      // Flush doorstep threshold + recessed paneled timber door + brass handle
      const matGeo = new THREE.BoxGeometry(actualW * 0.86, 0.015, 0.56);
      geos.push(matGeo);
      const threshold = new THREE.Mesh(matGeo, mats.graniteMatte);
      threshold.position.set(opCenter, 0.052, 0);
      wallGroup.add(threshold);

      const leafGeo = new THREE.BoxGeometry(actualW - frameThick * 2, actualH - frameThick, 0.05);
      geos.push(leafGeo);
      const leaf = new THREE.Mesh(leafGeo, mats.wood);
      leaf.position.set(opCenter, op.sillHeight + (actualH - frameThick) / 2, 0);
      leaf.castShadow = true;
      wallGroup.add(leaf);

      const handleGeo = new THREE.BoxGeometry(0.15, 0.03, 0.1);
      geos.push(handleGeo);
      const handle = new THREE.Mesh(handleGeo, mats.brass);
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

      // Soft architectural sheer drape pleats flanking wide windows/sliders
      if (actualW >= 2.0) {
        const drapeGeo = new THREE.BoxGeometry(0.24, actualH - 0.06, 0.07);
        geos.push(drapeGeo);
        for (const sideX of [opStart + 0.16, opEnd - 0.16]) {
          const drape = new THREE.Mesh(drapeGeo, mats.fabricLinen);
          drape.position.set(sideX, op.sillHeight + actualH / 2, -wall.thickness * 0.72);
          wallGroup.add(drape);
        }
      }
    }

    cursor = opEnd;
  }

  addSolidSegment(cursor, len, 0, wall.height);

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

  // 1. Expansive Lush Site Terrain, Neighborhood Asphalt Road, Carport, Pool & Foliage
  const outerGroundGeo = new THREE.PlaneGeometry(240, 240);
  geos.push(outerGroundGeo);
  const outerGroundMat = new THREE.MeshStandardMaterial({ color: 0x5c7249, roughness: 0.96, metalness: 0.0 });
  extraMats.push(outerGroundMat);
  const groundMesh = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.025;
  groundMesh.receiveShadow = true;
  siteGroup.add(groundMesh);

  const lotW = Math.max(29, data.widthM + 12.5);
  const lotD = Math.max(21, data.depthM + 11.5);
  const lawnGeo = new THREE.BoxGeometry(lotW, 0.05, lotD);
  geos.push(lawnGeo);
  const lawnMesh = new THREE.Mesh(lawnGeo, mats.grass);
  lawnMesh.position.y = 0.0;
  lawnMesh.receiveShadow = true;
  siteGroup.add(lawnMesh);

  // Front Neighborhood Asphalt Street, Sidewalk Pavers & Concrete Curbs
  const roadZ = lotD / 2 + 3.2;
  const roadGeo = new THREE.BoxGeometry(lotW + 46, 0.06, 5.4);
  const curbGeo = new THREE.BoxGeometry(lotW + 18, 0.14, 0.24);
  const sidewalkGeo = new THREE.BoxGeometry(lotW + 16, 0.07, 1.4);
  const stripeGeo = new THREE.BoxGeometry(1.8, 0.065, 0.12);
  geos.push(roadGeo, curbGeo, sidewalkGeo, stripeGeo);

  const roadMesh = new THREE.Mesh(roadGeo, mats.asphalt);
  roadMesh.position.set(0, -0.015, roadZ);
  roadMesh.receiveShadow = true;
  const curb = new THREE.Mesh(curbGeo, mats.concrete);
  curb.position.set(0, 0.04, lotD / 2 + 0.45);
  curb.receiveShadow = true;
  const sidewalk = new THREE.Mesh(sidewalkGeo, mats.paver);
  sidewalk.position.set(0, 0.02, lotD / 2 - 0.15);
  sidewalk.receiveShadow = true;
  siteGroup.add(roadMesh, curb, sidewalk);

  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  extraMats.push(stripeMat);
  for (let rx = -24; rx <= 24; rx += 4.2) {
    const st = new THREE.Mesh(stripeGeo, stripeMat);
    st.position.set(rx, 0.01, roadZ);
    siteGroup.add(st);
  }

  // Modern Gravel Entry Pad & Cantilevered Steel-Timber Carport Pergola (Front West)
  const carportW = 5.4;
  const carportD = 4.4;
  const carportX = -lotW / 2 + 4.8;
  const carportZ = data.depthM / 2 + 2.8;
  const driveGeo = new RoundedBoxGeometry(carportW, 0.05, lotD / 2 - data.depthM / 2 + 0.6, 2, 0.015);
  const cpBeamGeo = new THREE.BoxGeometry(carportW + 0.3, 0.16, 0.14);
  const cpColGeo = new THREE.BoxGeometry(0.14, 2.75, 0.14);
  const cpSlatGeo = new THREE.BoxGeometry(0.08, 0.1, carportD + 0.3);
  geos.push(driveGeo, cpBeamGeo, cpColGeo, cpSlatGeo);

  const driveway = new THREE.Mesh(driveGeo, mats.gravel);
  driveway.position.set(carportX, 0.028, (data.depthM / 2 + lotD / 2) / 2);
  driveway.receiveShadow = true;
  siteGroup.add(driveway);

  for (const cx of [carportX - carportW / 2 + 0.25, carportX + carportW / 2 - 0.25]) {
    for (const cz of [carportZ - carportD / 2 + 0.3, carportZ + carportD / 2 - 0.3]) {
      const col = new THREE.Mesh(cpColGeo, mats.steel);
      col.position.set(cx, 1.38, cz);
      col.castShadow = true;
      siteGroup.add(col);
    }
  }
  for (const cz of [carportZ - carportD / 2 + 0.3, carportZ + carportD / 2 - 0.3]) {
    const beam = new THREE.Mesh(cpBeamGeo, mats.steel);
    beam.position.set(carportX, 2.75, cz);
    beam.castShadow = true;
    siteGroup.add(beam);
  }
  for (let sx = -carportW / 2 + 0.15; sx <= carportW / 2 - 0.15; sx += 0.28) {
    const slat = new THREE.Mesh(cpSlatGeo, mats.wood);
    slat.position.set(carportX + sx, 2.86, carportZ);
    slat.castShadow = true;
    siteGroup.add(slat);
  }

  // Caustic Pool & Infinity Coping Edge
  const poolW = Math.min(9.0, data.widthM * 0.48);
  const poolD = 3.6;
  const poolX = data.widthM * 0.22;
  const poolZ = data.depthM / 2 + 2.35;

  const poolBorderGeo = new RoundedBoxGeometry(poolW + 0.44, 0.16, poolD + 0.44, 2, 0.02);
  const poolBaseGeo = new THREE.BoxGeometry(poolW, 0.17, poolD);
  const waterGeo = new THREE.PlaneGeometry(poolW - 0.08, poolD - 0.08);
  geos.push(poolBorderGeo, poolBaseGeo, waterGeo);

  const poolBorder = new THREE.Mesh(poolBorderGeo, mats.paver);
  poolBorder.position.set(poolX, 0.06, poolZ);
  poolBorder.receiveShadow = true;
  siteGroup.add(poolBorder);

  const poolBase = new THREE.Mesh(poolBaseGeo, mats.poolTile);
  poolBase.position.set(poolX, 0.065, poolZ);
  poolBase.receiveShadow = true;
  siteGroup.add(poolBase);

  const waterMesh = new THREE.Mesh(waterGeo, mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(poolX, 0.165, poolZ);
  siteGroup.add(waterMesh);

  const poolLedGeo = new THREE.BoxGeometry(0.24, 0.08, 0.03);
  geos.push(poolLedGeo);
  for (const lx of [poolX - poolW * 0.28, poolX + poolW * 0.28]) {
    const led = new THREE.Mesh(poolLedGeo, mats.emissiveWarm);
    led.position.set(lx, 0.11, poolZ - poolD / 2 + 0.06);
    siteGroup.add(led);
  }

  // Stepping Stones aligned cleanly to open Terrace Entry Gap (at x = 4.4)
  const pathX = 4.4;
  const pathStoneGeo = new RoundedBoxGeometry(1.35, 0.07, 0.85, 2, 0.015);
  const gravelBedGeo = new THREE.BoxGeometry(2.1, 0.03, 5.4);
  geos.push(pathStoneGeo, gravelBedGeo);
  const gravelBed = new THREE.Mesh(gravelBedGeo, mats.gravel);
  gravelBed.position.set(pathX, 0.015, data.depthM / 2 + 2.8);
  gravelBed.receiveShadow = true;
  siteGroup.add(gravelBed);

  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(pathStoneGeo, mats.paver);
    p.position.set(pathX, 0.05, data.depthM / 2 + 0.7 + i * 1.15);
    p.castShadow = true;
    p.receiveShadow = true;
    siteGroup.add(p);
  }

  // Entry Pillar Gate & Warm Illuminated House Sign
  const gateGeo = new RoundedBoxGeometry(0.55, 1.95, 0.45, 2, 0.02);
  const signLightGeo = new THREE.BoxGeometry(0.32, 0.18, 0.04);
  geos.push(gateGeo, signLightGeo);
  const gatePillar = new THREE.Mesh(gateGeo, mats.facadeAccent);
  gatePillar.position.set(pathX - 1.15, 0.98, lotD / 2 - 0.55);
  gatePillar.castShadow = true;
  gatePillar.receiveShadow = true;
  const houseSign = new THREE.Mesh(signLightGeo, mats.emissiveWarm);
  houseSign.position.set(pathX - 1.15, 1.38, lotD / 2 - 0.32);
  siteGroup.add(gatePillar, houseSign);

  // Hyper-Realistic Botanical Palms + Lush Canopy Shade Trees + Organic Shrubs
  const palmSpots: Array<[number, number, number, number]> = [
    [-lotW / 2 + 2.1, lotD / 2 - 2.1, 1.05, 1.2],
    [lotW / 2 - 2.1, lotD / 2 - 1.9, 1.18, 2.5],
    [lotW / 2 - 3.6, poolZ + 2.4, 0.94, 3.8],
  ];
  for (const [px, pz, sc, seed] of palmSpots) {
    const palm = createTropicalPalm(geos, mats, extraMats, sc, seed);
    palm.position.set(px, 0.02, pz);
    siteGroup.add(palm);
    palmGroups.push(palm);
  }

  const canopyTreeSpots: Array<[number, number, number, number]> = [
    [-lotW / 2 + 2.4, -lotD / 2 + 2.4, 1.1, 1.4],
    [lotW / 2 - 2.4, -lotD / 2 + 2.5, 1.02, 3.1],
    [-lotW / 2 + 1.9, 0.8, 0.88, 4.7],
    [lotW / 2 + 1.5, -3.2, 0.95, 2.2],
  ];
  for (const [tx, tz, sc, seed] of canopyTreeSpots) {
    const tree = createCanopyShadeTree(geos, mats, sc, seed);
    tree.position.set(tx, 0.02, tz);
    siteGroup.add(tree);
    palmGroups.push(tree);
  }

  // Modern Low Perimeter Stone Wall + Lush Tropical Boundary Hedge
  const fenceBaseGeo = new THREE.BoxGeometry(lotW, 0.85, 0.24);
  const sideFenceGeo = new THREE.BoxGeometry(0.24, 0.85, lotD);
  const northHedgeGeo = new THREE.BoxGeometry(lotW - 0.8, 1.45, 0.55);
  const sideHedgeGeo = new THREE.BoxGeometry(0.55, 1.45, lotD - 1.2);
  geos.push(fenceBaseGeo, sideFenceGeo, northHedgeGeo, sideHedgeGeo);

  const northFence = new THREE.Mesh(fenceBaseGeo, mats.facadeAccent);
  northFence.position.set(0, 0.42, -lotD / 2 + 0.15);
  northFence.castShadow = true;
  northFence.receiveShadow = true;
  const northHedge = new THREE.Mesh(northHedgeGeo, mats.hedgeLeaf);
  northHedge.position.set(0, 0.72, -lotD / 2 + 0.6);
  northHedge.castShadow = true;
  northHedge.receiveShadow = true;

  const westFence = new THREE.Mesh(sideFenceGeo, mats.facadeAccent);
  westFence.position.set(-lotW / 2 + 0.15, 0.42, 0);
  westFence.castShadow = true;
  westFence.receiveShadow = true;
  const westHedge = new THREE.Mesh(sideHedgeGeo, mats.hedgeLeaf);
  westHedge.position.set(-lotW / 2 + 0.6, 0.72, 0);
  westHedge.castShadow = true;

  const eastFence = new THREE.Mesh(sideFenceGeo, mats.facadeAccent);
  eastFence.position.set(lotW / 2 - 0.15, 0.42, 0);
  eastFence.castShadow = true;
  eastFence.receiveShadow = true;
  const eastHedge = new THREE.Mesh(sideHedgeGeo, mats.hedgeLeaf);
  eastHedge.position.set(lotW / 2 - 0.6, 0.72, 0);
  eastHedge.castShadow = true;

  siteGroup.add(northFence, northHedge, westFence, westHedge, eastFence, eastHedge);

  const shrubSpots: Array<[number, number, number, number]> = [
    [-data.widthM / 2 - 1.25, data.depthM / 2 + 0.9, 1.05, 1.1],
    [-data.widthM / 2 - 1.25, 1.5, 0.9, 2.3],
    [-data.widthM / 2 - 1.25, -2.5, 1.1, 3.6],
    [data.widthM / 2 + 1.25, -1.5, 0.98, 4.9],
    [poolX + poolW / 2 + 1.15, poolZ, 1.15, 6.2],
    [pathX - 1.55, poolZ + 0.9, 0.92, 7.4],
  ];
  for (const [sx, sz, sc, seed] of shrubSpots) {
    const shrub = createGardenShrub(geos, mats, sc, seed);
    shrub.position.set(sx, 0.02, sz);
    siteGroup.add(shrub);
  }

  // Warm Garden Bollard Lights flanking entry walkway
  const bollardBodyGeo = new RoundedBoxGeometry(0.12, 0.52, 0.12, 2, 0.015);
  const bollardGlowGeo = new THREE.BoxGeometry(0.13, 0.1, 0.13);
  geos.push(bollardBodyGeo, bollardGlowGeo);
  for (let b = 0; b < 3; b++) {
    const bz = data.depthM / 2 + 1.2 + b * 2.1;
    const body = new THREE.Mesh(bollardBodyGeo, mats.trim);
    body.position.set(pathX - 0.85, 0.26, bz);
    body.castShadow = true;
    const glow = new THREE.Mesh(bollardGlowGeo, mats.emissiveWarm);
    glow.position.set(pathX - 0.85, 0.44, bz);
    siteGroup.add(body, glow);
  }

  // 2. Foundation Plinth, 8 Floor Material Types & Door-Aware Furniture
  const plinthGeo = new RoundedBoxGeometry(data.widthM + 0.65, 0.22, data.depthM + 0.65, 2, 0.02);
  geos.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, mats.concrete);
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  archGroup.add(plinth);

  const clearancesByFloor = new Map<number, ClearanceRect[]>();
  for (let f = 1; f <= data.floors; f++) {
    clearancesByFloor.set(f, computeOpeningClearances(data.walls, f));
  }

  for (const room of data.rooms) {
    const yFloor = (room.floor - 1) * data.wallHeightM + 0.23;
    const floorMat =
      room.floorFinish === 'marble'
        ? mats.marble
        : room.floorFinish === 'nero_marble'
          ? mats.neroMarble
          : room.floorFinish === 'oak_wood'
            ? mats.oak
            : room.floorFinish === 'walnut_wood'
              ? mats.walnut
              : room.floorFinish === 'herringbone_oak'
                ? mats.herringbone
                : room.floorFinish === 'ceramic_tile'
                  ? mats.ceramic
                  : room.floorFinish === 'granite_matte'
                    ? mats.graniteMatte
                    : room.floorFinish === 'deck_timber'
                      ? mats.deck
                      : mats.concrete;
    const slabGeo = new THREE.BoxGeometry(Math.max(0.5, room.width - 0.04), 0.035, Math.max(0.5, room.depth - 0.04));
    geos.push(slabGeo);
    const slab = new THREE.Mesh(slabGeo, floorMat);
    slab.position.set(room.x, yFloor, room.z);
    slab.receiveShadow = true;
    archGroup.add(slab);

    const floorClearances = clearancesByFloor.get(room.floor) || [];
    const floorWalls = data.walls.filter((w) => w.floor === room.floor);
    furnitureGroup.add(createRoomFurniture(room, floorWalls, floorClearances, mats, geos, extraMats));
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

  // 3. Textured Walls with Motifs, Skirting, Doors, Windows & Sheer Drapes
  data.walls.forEach((wall, idx) => {
    archGroup.add(buildSegmentedWall(wall, mats, geos, idx));
  });

  // 4. Cantilevered Roof + Interior Acoustic Ceiling + Exposed Rafters + Soffit Downlights
  const roofY = data.floors * data.wallHeightM + 0.28;
  const roofW = data.widthM + 2.8;
  const roofD = data.depthM + 2.8;

  const soffitGeo = new THREE.BoxGeometry(roofW - 0.14, 0.06, roofD - 0.14);
  const fasciaGeo = new RoundedBoxGeometry(roofW, 0.24, roofD, 2, 0.02);
  const upperRoofGeo = new THREE.BoxGeometry(roofW - 0.28, 0.14, roofD - 0.28);
  const ceilingGeo = new THREE.BoxGeometry(data.widthM - 0.2, 0.05, data.depthM - 0.2);
  geos.push(soffitGeo, fasciaGeo, upperRoofGeo, ceilingGeo);

  const soffit = new THREE.Mesh(soffitGeo, mats.wood);
  soffit.position.y = roofY - 0.08;
  soffit.castShadow = true;
  soffit.receiveShadow = true;

  const ceilingPlane = new THREE.Mesh(ceilingGeo, mats.wall);
  ceilingPlane.position.y = roofY - 0.24;
  ceilingPlane.receiveShadow = true;

  const fascia = new THREE.Mesh(fasciaGeo, mats.trim);
  fascia.position.y = roofY + 0.07;
  fascia.castShadow = true;
  fascia.receiveShadow = true;

  const upperRoof = new THREE.Mesh(upperRoofGeo, mats.roof);
  upperRoof.position.y = roofY + 0.22;
  upperRoof.castShadow = true;
  upperRoof.receiveShadow = true;
  roofGroup.add(soffit, ceilingPlane, fascia, upperRoof);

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

  // 6. Clash-Free Engineered MEP Systems (Orthogonal Auto-Snap + Ceiling Hangers + Wall Sleeves + Bak Kontrol)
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

      const elbowGeo = new THREE.SphereGeometry(radius * 1.28, 10, 10);
      geos.push(elbowGeo);
      const elbow = new THREE.Mesh(elbowGeo, mepMat);
      elbow.position.copy(p1);
      mepGroup.add(elbow);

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
