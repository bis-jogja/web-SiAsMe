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
  pinMeshes: THREE.Object3D[];
  disposeGeometries: () => void;
}

function createProceduralTree(
  geometriesToDispose: THREE.BufferGeometry[],
  materialsToDispose: THREE.Material[],
  scale = 1
): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c402c, roughness: 0.9, metalness: 0.02 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x3f6a3c, roughness: 0.78, metalness: 0.02 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x4f7f48, roughness: 0.74, metalness: 0.02 });
  materialsToDispose.push(trunkMat, leafMat1, leafMat2);

  const trunkGeo = new THREE.CylinderGeometry(0.11 * scale, 0.18 * scale, 2.2 * scale, 8);
  geometriesToDispose.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const crownOffsets = [
    { x: 0, y: 2.6 * scale, z: 0, r: 1.05 * scale, mat: leafMat1 },
    { x: 0.55 * scale, y: 2.25 * scale, z: 0.35 * scale, r: 0.78 * scale, mat: leafMat2 },
    { x: -0.5 * scale, y: 2.3 * scale, z: -0.3 * scale, r: 0.82 * scale, mat: leafMat1 },
    { x: 0.1 * scale, y: 3.15 * scale, z: -0.2 * scale, r: 0.7 * scale, mat: leafMat2 },
  ];
  for (const c of crownOffsets) {
    const geo = new THREE.DodecahedronGeometry(c.r, 1);
    geometriesToDispose.push(geo);
    const mesh = new THREE.Mesh(geo, c.mat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tree.add(mesh);
  }
  return tree;
}

function createRoomFurniture(
  room: BimRoom,
  mats: ProceduralMaterialSet,
  geos: THREE.BufferGeometry[],
  extraMats: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  const yBase = (room.floor - 1) * 3.5 + 0.18;
  group.position.set(room.x, yBase, room.z);

  const fabricMat = new THREE.MeshStandardMaterial({ color: 0xd6d1c7, roughness: 0.88, metalness: 0.02 });
  const darkFabricMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82, metalness: 0.04 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.35, metalness: 0.15 });
  const ceramicWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.06 });
  extraMats.push(fabricMat, darkFabricMat, counterMat, ceramicWhite);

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
  };

  if (room.type === 'living') {
    // 5-part modern L-sofa + coffee table + rug + TV console
    addBox(2.6, 0.18, 0.95, 0, 0.2, -1.1, mats.wood);
    addBox(2.5, 0.24, 0.88, 0, 0.38, -1.08, fabricMat);
    addBox(2.5, 0.48, 0.22, 0, 0.62, -1.42, fabricMat);
    addBox(1.2, 0.16, 0.72, 0, 0.22, 0.15, mats.wood);
    addBox(1.16, 0.04, 0.68, 0, 0.32, 0.15, mats.marble);
    addBox(2.4, 0.02, 1.8, 0, 0.02, -0.3, darkFabricMat);
    // TV console
    addBox(2.2, 0.45, 0.45, 0, 0.23, 1.8, mats.wood);
    addBox(1.45, 0.82, 0.06, 0, 1.05, 1.9, mats.trim);
  } else if (room.type === 'bedroom') {
    // Queen bed + headboard + 2 side tables + wardrobe
    const bw = Math.min(2.0, room.width * 0.55);
    const bd = Math.min(2.1, room.depth * 0.6);
    addBox(bw, 0.22, bd, 0, 0.22, 0, mats.wood);
    addBox(bw - 0.12, 0.24, bd - 0.1, 0, 0.44, 0.04, fabricMat);
    addBox(bw + 0.2, 0.95, 0.12, 0, 0.55, -bd / 2 + 0.04, mats.wood);
    // Pillows
    addBox(0.65, 0.12, 0.42, -0.45, 0.6, -bd / 2 + 0.35, ceramicWhite);
    addBox(0.65, 0.12, 0.42, 0.45, 0.6, -bd / 2 + 0.35, ceramicWhite);
    // Nightstands
    addBox(0.45, 0.45, 0.42, -bw / 2 - 0.35, 0.23, -bd / 2 + 0.22, mats.wood);
    addBox(0.45, 0.45, 0.42, bw / 2 + 0.35, 0.23, -bd / 2 + 0.22, mats.wood);
  } else if (room.type === 'kitchen') {
    // Island + counter + tall cabinet
    addBox(Math.min(2.4, room.width * 0.68), 0.9, 0.8, 0, 0.45, 0.3, counterMat);
    addBox(Math.min(2.44, room.width * 0.7), 0.06, 0.84, 0, 0.92, 0.3, mats.marble);
    addBox(Math.min(3.0, room.width * 0.85), 0.9, 0.65, 0, 0.45, -room.depth / 2 + 0.5, mats.wood);
    addBox(Math.min(3.0, room.width * 0.85), 0.05, 0.68, 0, 0.92, -room.depth / 2 + 0.5, mats.marble);
  } else if (room.type === 'bathroom') {
    // Vanity + toilet + glass shower partition
    addBox(1.1, 0.75, 0.5, -room.width * 0.2, 0.38, -room.depth * 0.25, mats.wood);
    addBox(0.55, 0.15, 0.4, -room.width * 0.2, 0.82, -room.depth * 0.25, ceramicWhite);
    addBox(0.42, 0.42, 0.62, room.width * 0.22, 0.21, -room.depth * 0.2, ceramicWhite);
    addBox(0.04, 2.0, Math.min(1.1, room.depth * 0.45), 0, 1.0, room.depth * 0.2, mats.glass);
  } else if (room.type === 'terrace') {
    // Outdoor dining/lounge set
    addBox(1.8, 0.06, 0.95, -1.1, 0.74, 0, mats.wood);
    addBox(0.1, 0.72, 0.85, -1.85, 0.36, 0, mats.trim);
    addBox(0.1, 0.72, 0.85, -0.35, 0.36, 0, mats.trim);
    addBox(1.9, 0.24, 0.82, 1.4, 0.22, 0.6, mats.wood);
    addBox(1.82, 0.16, 0.76, 1.4, 0.42, 0.6, fabricMat);
  } else if (room.type === 'office') {
    addBox(1.6, 0.05, 0.75, 0, 0.74, -0.4, mats.wood);
    addBox(0.06, 0.72, 0.68, -0.7, 0.36, -0.4, mats.trim);
    addBox(0.06, 0.72, 0.68, 0.7, 0.36, -0.4, mats.trim);
    addBox(0.55, 0.5, 0.55, 0, 0.45, 0.35, darkFabricMat);
  }

  return group;
}

function buildSegmentedWall(
  wall: BimWall,
  mats: ProceduralMaterialSet,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const wallGroup = new THREE.Group();
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return wallGroup;

  const angle = Math.atan2(dz, dx);
  const yBase = (wall.floor - 1) * 3.5 + 0.16;

  wallGroup.position.set(wall.x1, yBase, wall.z1);
  wallGroup.rotation.y = -angle;

  const openings = [...(wall.openings || [])].sort((a, b) => a.offsetRatio - b.offsetRatio);

  const addSolidSegment = (xStart: number, xEnd: number, yBottom: number, yTop: number) => {
    const segLen = xEnd - xStart;
    const segH = yTop - yBottom;
    if (segLen <= 0.02 || segH <= 0.02) return;
    const geo = new THREE.BoxGeometry(segLen, segH, wall.thickness);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, wall.isExterior ? mats.wall : mats.wall);
    mesh.position.set(xStart + segLen / 2, yBottom + segH / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wallGroup.add(mesh);
  };

  let cursor = 0;
  for (const op of openings) {
    const center = THREE.MathUtils.clamp(op.offsetRatio, 0.1, 0.9) * len;
    const halfW = Math.min(op.width / 2, len * 0.4);
    const opStart = Math.max(cursor + 0.05, center - halfW);
    const opEnd = Math.min(len - 0.05, center + halfW);
    if (opEnd <= opStart) continue;

    // Wall left of opening
    addSolidSegment(cursor, opStart, 0, wall.height);

    // Sill below opening
    if (op.sillHeight > 0.02) {
      addSolidSegment(opStart, opEnd, 0, op.sillHeight);
    }

    // Header above opening
    const opTop = Math.min(wall.height, op.sillHeight + op.height);
    if (wall.height - opTop > 0.02) {
      addSolidSegment(opStart, opEnd, opTop, wall.height);
    }

    // Frame + door leaf / glass pane
    const actualW = opEnd - opStart;
    const actualH = opTop - op.sillHeight;
    const frameThick = 0.05;
    const opCenter = (opStart + opEnd) / 2;

    // Jambs & head frame
    const topFrameGeo = new THREE.BoxGeometry(actualW, frameThick, wall.thickness + 0.03);
    const sideFrameGeo = new THREE.BoxGeometry(frameThick, actualH, wall.thickness + 0.03);
    geos.push(topFrameGeo, sideFrameGeo);

    const frameMat = op.type === 'door' ? mats.wood : mats.trim;
    const topFrame = new THREE.Mesh(topFrameGeo, frameMat);
    topFrame.position.set(opCenter, opTop - frameThick / 2, 0);
    wallGroup.add(topFrame);

    const leftFrame = new THREE.Mesh(sideFrameGeo, frameMat);
    leftFrame.position.set(opStart + frameThick / 2, op.sillHeight + actualH / 2, 0);
    wallGroup.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideFrameGeo, frameMat);
    rightFrame.position.set(opEnd - frameThick / 2, op.sillHeight + actualH / 2, 0);
    wallGroup.add(rightFrame);

    if (op.type === 'door') {
      // Teak door leaf slightly ajar for depth + handle
      const leafGeo = new THREE.BoxGeometry(actualW - frameThick * 2, actualH - frameThick, 0.045);
      geos.push(leafGeo);
      const leaf = new THREE.Mesh(leafGeo, mats.wood);
      leaf.position.set(opCenter, op.sillHeight + (actualH - frameThick) / 2, 0);
      leaf.castShadow = true;
      wallGroup.add(leaf);

      const handleGeo = new THREE.BoxGeometry(0.14, 0.03, 0.09);
      geos.push(handleGeo);
      const handle = new THREE.Mesh(handleGeo, mats.steel);
      handle.position.set(opEnd - 0.16, op.sillHeight + 1.0, 0);
      wallGroup.add(handle);
    } else {
      // Low-E Architectural Glass
      const glassGeo = new THREE.BoxGeometry(actualW - frameThick * 2, actualH - frameThick * 2, 0.02);
      geos.push(glassGeo);
      const glassMesh = new THREE.Mesh(glassGeo, mats.glass);
      glassMesh.position.set(opCenter, op.sillHeight + actualH / 2, 0);
      glassMesh.renderOrder = 2;
      wallGroup.add(glassMesh);

      if (op.type === 'sliding_glass' && actualW > 2) {
        const mullionGeo = new THREE.BoxGeometry(0.05, actualH - frameThick * 2, wall.thickness + 0.02);
        geos.push(mullionGeo);
        const mullion = new THREE.Mesh(mullionGeo, mats.trim);
        mullion.position.set(opCenter, op.sillHeight + actualH / 2, 0);
        wallGroup.add(mullion);
      }
    }

    cursor = opEnd;
  }

  addSolidSegment(cursor, len, 0, wall.height);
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

  root.add(siteGroup, structGroup, archGroup, furnitureGroup, mepGroup, roofGroup, pinsGroup);

  // 1. Natural Outdoor Ground & Landscaping (no floating void!)
  const siteGroundMat = new THREE.MeshStandardMaterial({ color: 0xd9ddd6, roughness: 0.94, metalness: 0.0 });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x6f8c5b, roughness: 0.9, metalness: 0.0 });
  const poolBaseMat = new THREE.MeshStandardMaterial({ color: 0x264852, roughness: 0.4, metalness: 0.05 });
  extraMats.push(siteGroundMat, lawnMat, poolBaseMat);

  const groundGeo = new THREE.PlaneGeometry(140, 140);
  geos.push(groundGeo);
  const groundMesh = new THREE.Mesh(groundGeo, siteGroundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.02;
  groundMesh.receiveShadow = true;
  siteGroup.add(groundMesh);

  // Landscaped lot perimeter
  const lotW = Math.max(26, data.widthM + 10);
  const lotD = Math.max(18, data.depthM + 9);
  const lawnGeo = new THREE.BoxGeometry(lotW, 0.04, lotD);
  geos.push(lawnGeo);
  const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
  lawnMesh.position.y = 0.0;
  lawnMesh.receiveShadow = true;
  siteGroup.add(lawnMesh);

  // Reflecting pool along front terrace
  const poolGeo = new THREE.BoxGeometry(Math.min(8.5, data.widthM * 0.45), 0.14, 3.2);
  geos.push(poolGeo);
  const poolBase = new THREE.Mesh(poolGeo, poolBaseMat);
  poolBase.position.set(data.widthM * 0.22, 0.05, data.depthM / 2 + 2.1);
  poolBase.receiveShadow = true;
  siteGroup.add(poolBase);

  const waterGeo = new THREE.PlaneGeometry(Math.min(8.3, data.widthM * 0.44), 3.0);
  geos.push(waterGeo);
  const waterMesh = new THREE.Mesh(waterGeo, mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(data.widthM * 0.22, 0.13, data.depthM / 2 + 2.1);
  siteGroup.add(waterMesh);

  // Grounded procedural trees around site perimeter
  const treePositions = [
    [-lotW / 2 + 1.8, -lotD / 2 + 1.8, 1.1],
    [lotW / 2 - 1.8, -lotD / 2 + 2.0, 0.95],
    [-lotW / 2 + 2.0, lotD / 2 - 1.6, 1.05],
    [lotW / 2 - 2.0, lotD / 2 - 1.5, 1.15],
  ];
  for (const [tx, tz, sc] of treePositions) {
    const t = createProceduralTree(geos, extraMats, sc);
    t.position.set(tx, 0.02, tz);
    siteGroup.add(t);
  }

  // 2. Foundation Plinth & Room Slabs
  const plinthGeo = new THREE.BoxGeometry(data.widthM + 0.5, 0.18, data.depthM + 0.5);
  geos.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, mats.concrete);
  plinth.position.y = 0.09;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  archGroup.add(plinth);

  for (const room of data.rooms) {
    const yFloor = (room.floor - 1) * data.wallHeightM + 0.19;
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
    const slabGeo = new THREE.BoxGeometry(Math.max(0.5, room.width - 0.06), 0.03, Math.max(0.5, room.depth - 0.06));
    geos.push(slabGeo);
    const slab = new THREE.Mesh(slabGeo, floorMat);
    slab.position.set(room.x, yFloor, room.z);
    slab.receiveShadow = true;
    archGroup.add(slab);

    // Furnishing
    furnitureGroup.add(createRoomFurniture(room, mats, geos, extraMats));
  }

  // Upper floor slab if multi-story
  for (let f = 2; f <= data.floors; f++) {
    const upperSlabGeo = new THREE.BoxGeometry(data.widthM, 0.16, data.depthM);
    geos.push(upperSlabGeo);
    const upperSlab = new THREE.Mesh(upperSlabGeo, mats.concrete);
    upperSlab.position.y = (f - 1) * data.wallHeightM + 0.1;
    upperSlab.castShadow = true;
    upperSlab.receiveShadow = true;
    archGroup.add(upperSlab);
  }

  // 3. Walls with Doors & Low-E Glass Windows
  for (const wall of data.walls) {
    archGroup.add(buildSegmentedWall(wall, mats, geos));
  }

  // 4. Modern Tropical Overhanging Roof & Timber Soffit Rafters
  const roofY = data.floors * data.wallHeightM + 0.25;
  const roofW = data.widthM + 2.4;
  const roofD = data.depthM + 2.4;

  const soffitGeo = new THREE.BoxGeometry(roofW - 0.12, 0.06, roofD - 0.12);
  const fasciaGeo = new THREE.BoxGeometry(roofW, 0.22, roofD);
  const upperCapGeo = new THREE.BoxGeometry(roofW - 0.35, 0.12, roofD - 0.35);
  geos.push(soffitGeo, fasciaGeo, upperCapGeo);

  const soffit = new THREE.Mesh(soffitGeo, mats.wood);
  soffit.position.y = roofY - 0.08;
  soffit.castShadow = true;
  soffit.receiveShadow = true;

  const fascia = new THREE.Mesh(fasciaGeo, mats.roof);
  fascia.position.y = roofY + 0.06;
  fascia.castShadow = true;
  fascia.receiveShadow = true;

  const upperCap = new THREE.Mesh(upperCapGeo, mats.trim);
  upperCap.position.y = roofY + 0.2;
  upperCap.castShadow = true;
  roofGroup.add(soffit, fascia, upperCap);

  // Exposed roof rafters
  const rafterCount = 9;
  const rafterGeo = new THREE.BoxGeometry(0.08, 0.16, roofD - 0.2);
  geos.push(rafterGeo);
  for (let i = 0; i < rafterCount; i++) {
    const rx = -roofW / 2 + 0.8 + (i * (roofW - 1.6)) / (rafterCount - 1);
    const rafter = new THREE.Mesh(rafterGeo, mats.wood);
    rafter.position.set(rx, roofY - 0.14, 0);
    rafter.castShadow = true;
    roofGroup.add(rafter);
  }

  // 5. Structural Columns, Footplates & Beams (Civil Layer)
  const footingGeo = new THREE.BoxGeometry(0.95, 0.25, 0.95);
  geos.push(footingGeo);
  for (const col of data.columns) {
    const yBase = (col.floor - 1) * data.wallHeightM + 0.16;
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

  // 6. MEP Layer (Plumbing Clean/Waste, Electrical Conduits & MCB, HVAC Ducts)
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

    for (let i = 0; i < mep.points.length - 1; i++) {
      const p1 = new THREE.Vector3(mep.points[i].x, mep.points[i].y, mep.points[i].z);
      const p2 = new THREE.Vector3(mep.points[i + 1].x, mep.points[i + 1].y, mep.points[i + 1].z);
      const segLen = p1.distanceTo(p2);
      if (segLen < 0.02) continue;

      const pipeGeo =
        mep.system === 'hvac'
          ? new THREE.BoxGeometry(radius * 2.2, radius * 1.5, segLen)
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

      // Elbow joint sphere
      const elbowGeo = new THREE.SphereGeometry(radius * 1.25, 8, 8);
      geos.push(elbowGeo);
      const elbow = new THREE.Mesh(elbowGeo, mepMat);
      elbow.position.copy(p1);
      mepGroup.add(elbow);
    }
  }

  // 7. Interactive 3D Issue Pins (Annotations)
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
    pinMeshes,
    disposeGeometries: () => {
      geos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
    },
  };
}
