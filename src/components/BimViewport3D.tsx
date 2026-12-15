import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  Eye,
  EyeOff,
  Glasses,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  Sun,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  BimModelData,
  CollaboratorPresence,
  LightingPreset,
  ProjectAnnotation,
} from '../types/bim';
import { createProceduralMaterials } from '../three/proceduralMaterials';
import { buildBimScene, type BimSceneGroups } from '../three/bimBuilder';

interface BimViewport3DProps {
  bimModel: BimModelData;
  lightingPreset: LightingPreset;
  onChangeLighting: (preset: LightingPreset) => void;
  annotations: ProjectAnnotation[];
  peers: CollaboratorPresence[];
  onSelectAnnotation?: (ann: ProjectAnnotation) => void;
  onInstantRender: (snapshotDataUrl: string) => void;
  onCursorBroadcast?: (pos: { x: number; y: number; z: number }) => void;
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  { bg: number; fog: number; sunColor: number; sunInt: number; sunPos: [number, number, number]; hemiSky: number; hemiGround: number; hemiInt: number; exposure: number }
> = {
  golden_hour: {
    bg: 0xe8d9c8,
    fog: 0xe8d9c8,
    sunColor: 0xffd2a0,
    sunInt: 2.35,
    sunPos: [24, 14, 18],
    hemiSky: 0xffe4c4,
    hemiGround: 0x6b6054,
    hemiInt: 0.72,
    exposure: 1.08,
  },
  daylight_studio: {
    bg: 0xdce7f2,
    fog: 0xdce7f2,
    sunColor: 0xfff8ef,
    sunInt: 2.2,
    sunPos: [18, 28, 16],
    hemiSky: 0xdbeafe,
    hemiGround: 0x73787d,
    hemiInt: 0.85,
    exposure: 1.05,
  },
  evening_warm: {
    bg: 0x182132,
    fog: 0x182132,
    sunColor: 0x7da2d4,
    sunInt: 0.85,
    sunPos: [-16, 18, -14],
    hemiSky: 0x3b4d70,
    hemiGround: 0x1f242c,
    hemiInt: 0.55,
    exposure: 1.15,
  },
  overcast_soft: {
    bg: 0xe2e6ea,
    fog: 0xe2e6ea,
    sunColor: 0xf4f6f8,
    sunInt: 1.45,
    sunPos: [10, 26, 12],
    hemiSky: 0xf1f5f9,
    hemiGround: 0x7c8288,
    hemiInt: 1.05,
    exposure: 1.0,
  },
};

export const BimViewport3D: React.FC<BimViewport3DProps> = ({
  bimModel,
  lightingPreset,
  onChangeLighting,
  annotations,
  peers,
  onSelectAnnotation,
  onInstantRender,
  onCursorBroadcast,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Layer & Exploration State
  const [showArch, setShowArch] = useState(true);
  const [showRoof, setShowRoof] = useState(true);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showStruct, setShowStruct] = useState(true);
  const [showMep, setShowMep] = useState(true);
  const [exploded, setExploded] = useState(0); // 0 to 1
  const [vrMode, setVrMode] = useState(false);
  const [stereoVr, setStereoVr] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeRoomIndex, setActiveRoomIndex] = useState(0);
  const [selectedPin, setSelectedPin] = useState<ProjectAnnotation | null>(null);

  // Refs to access live React state inside stable WebGL loop
  const stateRef = useRef({
    showArch,
    showRoof,
    showFurniture,
    showStruct,
    showMep,
    exploded,
    vrMode,
    stereoVr,
    lightingPreset,
  });
  stateRef.current = {
    showArch,
    showRoof,
    showFurniture,
    showStruct,
    showMep,
    exploded,
    vrMode,
    stereoVr,
    lightingPreset,
  };

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    bimGroups?: BimSceneGroups;
    sunLight?: THREE.DirectionalLight;
    hemiLight?: THREE.HemisphereLight;
    interiorLights: THREE.PointLight[];
    peerGroup?: THREE.Group;
    requestRender?: () => void;
    teleportTo?: (x: number, y: number, z: number, lookX: number, lookZ: number) => void;
    vrMoveVec: { f: number; r: number };
    vrYawPitch: { yaw: number; pitch: number };
    cameraTargetGoal?: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
  }>({
    interiorLights: [],
    vrMoveVec: { f: 0, r: 0 },
    vrYawPitch: { yaw: -Math.PI * 0.65, pitch: -0.04 },
    cameraTargetGoal: null,
  });

  const onSelectAnnotationRef = useRef(onSelectAnnotation);
  onSelectAnnotationRef.current = onSelectAnnotation;
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const onCursorBroadcastRef = useRef(onCursorBroadcast);
  onCursorBroadcastRef.current = onCursorBroadcast;

  // Initialize WebGL Renderer & Scene ONCE
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Peramban tidak mendukung WebGL 3D. Gunakan mode gambar atau peramban modern.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.xr.enabled = true;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 220);
    camera.position.set(17, 12.5, 19);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.5;
    controls.maxDistance = 65;
    controls.target.set(0, 1.4, 0);

    // 3-Point Architectural Lighting
    const sunLight = new THREE.DirectionalLight(0xffd2a0, 2.3);
    sunLight.position.set(24, 14, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 75;
    const d = 18;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x6b6054, 0.72);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xc7dfff, 0.45);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    const peerGroup = new THREE.Group();
    scene.add(peerGroup);

    // Warm interior architectural downlights
    const interiorPositions: Array<[number, number, number]> = [
      [6.0, 3.1, -2.5],
      [2.2, 3.1, -2.5],
      [-5.4, 3.1, 2.6],
      [-5.4, 3.1, -3.5],
    ];
    const interiorLights: THREE.PointLight[] = [];
    for (const [lx, ly, lz] of interiorPositions) {
      const pl = new THREE.PointLight(0xffddb0, 0.9, 9.5, 1.8);
      pl.position.set(lx, ly, lz);
      scene.add(pl);
      interiorLights.push(pl);
    }

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.scene = scene;
    sceneRefs.current.camera = camera;
    sceneRefs.current.controls = controls;
    sceneRefs.current.sunLight = sunLight;
    sceneRefs.current.hemiLight = hemiLight;
    sceneRefs.current.interiorLights = interiorLights;
    sceneRefs.current.peerGroup = peerGroup;

    // Render scheduling with Software WebGL guard
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExploded = 0;
    const clock = new THREE.Clock();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tempForward = new THREE.Vector3();
    const tempRight = new THREE.Vector3();
    const keysPressed: Record<string, boolean> = {};

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const drawFrame = () => {
      const dt = Math.min(clock.getDelta(), 0.1);
      const st = stateRef.current;
      const groups = sceneRefs.current.bimGroups;

      let needsMoreFrames = false;

      if (groups) {
        groups.archGroup.visible = st.showArch;
        groups.roofGroup.visible = st.showArch && st.showRoof;
        groups.furnitureGroup.visible = st.showArch && st.showFurniture;
        groups.structGroup.visible = st.showStruct;
        groups.mepGroup.visible = st.showMep;

        const diff = Math.abs(st.exploded - currentExploded);
        if (diff > 0.002) {
          currentExploded = THREE.MathUtils.damp(currentExploded, st.exploded, 7, dt);
          needsMoreFrames = true;
        } else {
          currentExploded = st.exploded;
        }
        groups.roofGroup.position.y = currentExploded * 3.8;
        groups.mepGroup.position.y = currentExploded * 1.9;
        groups.furnitureGroup.position.y = currentExploded * 0.4;
      }

      // Smooth camera transition if active
      if (sceneRefs.current.cameraTargetGoal && !st.vrMode) {
        const goal = sceneRefs.current.cameraTargetGoal;
        camera.position.lerp(goal.pos, 1 - Math.exp(-6 * dt));
        controls.target.lerp(goal.target, 1 - Math.exp(-6 * dt));
        if (camera.position.distanceTo(goal.pos) < 0.08 && controls.target.distanceTo(goal.target) < 0.08) {
          sceneRefs.current.cameraTargetGoal = null;
        } else {
          needsMoreFrames = true;
        }
      }

      // VR Walkthrough movement & look
      if (st.vrMode) {
        const moveF =
          (keysPressed['KeyW'] || keysPressed['ArrowUp'] ? 1 : 0) -
          (keysPressed['KeyS'] || keysPressed['ArrowDown'] ? 1 : 0) +
          sceneRefs.current.vrMoveVec.f;
        const moveR =
          (keysPressed['KeyD'] || keysPressed['ArrowRight'] ? 1 : 0) -
          (keysPressed['KeyA'] || keysPressed['ArrowLeft'] ? 1 : 0) +
          sceneRefs.current.vrMoveVec.r;

        const { yaw, pitch } = sceneRefs.current.vrYawPitch;
        const lookDist = 2.0;
        const lx = camera.position.x + Math.sin(yaw) * Math.cos(pitch) * lookDist;
        const ly = camera.position.y + Math.sin(pitch) * lookDist;
        const lz = camera.position.z + Math.cos(yaw) * Math.cos(pitch) * lookDist;
        camera.lookAt(lx, ly, lz);

        if (Math.abs(moveF) > 0.01 || Math.abs(moveR) > 0.01) {
          tempForward.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
          tempRight.set(-Math.cos(yaw), 0, Math.sin(yaw)).normalize();
          const speed = 3.6 * dt;
          camera.position.addScaledVector(tempForward, moveF * speed);
          camera.position.addScaledVector(tempRight, moveR * speed);
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, -12, 12);
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, -8, 9);
          camera.position.y = 1.65;
          needsMoreFrames = true;
        }
      } else {
        controls.update();
      }

      // Render standard or Stereoscopic Split-Screen VR
      const w = renderer.domElement.clientWidth || width;
      const h = renderer.domElement.clientHeight || height;
      if (st.vrMode && st.stereoVr) {
        renderer.setScissorTest(true);
        const halfW = Math.floor(w / 2);
        const eyeOffset = 0.032;
        const rightVec = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const origPos = camera.position.clone();

        camera.aspect = halfW / h;
        camera.updateProjectionMatrix();

        // Left eye
        camera.position.copy(origPos).addScaledVector(rightVec, -eyeOffset);
        renderer.setViewport(0, 0, halfW, h);
        renderer.setScissor(0, 0, halfW, h);
        renderer.render(scene, camera);

        // Right eye
        camera.position.copy(origPos).addScaledVector(rightVec, eyeOffset);
        renderer.setViewport(halfW, 0, w - halfW, h);
        renderer.setScissor(halfW, 0, w - halfW, h);
        renderer.render(scene, camera);

        camera.position.copy(origPos);
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
      } else {
        if (Math.abs(camera.aspect - w / h) > 0.01) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        renderer.setViewport(0, 0, w, h);
        renderer.render(scene, camera);
      }

      return needsMoreFrames;
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const keepGoing = drawFrame();
        const done = () => {
          renderBusy = false;
          if (renderDirty || keepGoing || stateRef.current.vrMode) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    sceneRefs.current.requestRender = requestRender;
    sceneRefs.current.teleportTo = (x, y, z, lookX, lookZ) => {
      if (stateRef.current.vrMode) {
        camera.position.set(x, 1.65, z);
        const dx = lookX - x;
        const dz = lookZ - z;
        sceneRefs.current.vrYawPitch.yaw = Math.atan2(dx, dz);
        sceneRefs.current.vrYawPitch.pitch = -0.02;
      } else {
        sceneRefs.current.cameraTargetGoal = {
          pos: new THREE.Vector3(x, y, z),
          target: new THREE.Vector3(lookX, 1.2, lookZ),
        };
      }
      requestRender();
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      sceneRefs.current.cameraTargetGoal = null;
    });

    // Pointer look in VR mode & Raycasting for 3D pins
    let vrDragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.vrMode) {
        vrDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      raycaster.layers.set(1);
      const pinHits = sceneRefs.current.bimGroups
        ? raycaster.intersectObjects(sceneRefs.current.bimGroups.pinMeshes, false)
        : [];
      if (pinHits.length > 0) {
        const annId = pinHits[0].object.userData.annotationId;
        const found = annotationsRef.current.find((a) => a.id === annId);
        if (found) {
          setSelectedPin(found);
          onSelectAnnotationRef.current?.(found);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (stateRef.current.vrMode && vrDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        sceneRefs.current.vrYawPitch.yaw -= dx * 0.0045;
        sceneRefs.current.vrYawPitch.pitch = THREE.MathUtils.clamp(
          sceneRefs.current.vrYawPitch.pitch - dy * 0.0045,
          -1.1,
          1.1
        );
        requestRender();
      }
    };

    const onPointerUp = () => {
      vrDragging = false;
    };

    let lastBroadcast = 0;
    const onDblClick = (e: MouseEvent) => {
      if (stateRef.current.vrMode) return;
      const now = Date.now();
      if (now - lastBroadcast < 200) return;
      lastBroadcast = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.layers.set(0);
      raycaster.setFromCamera(pointerNdc, camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, hit)) {
        onCursorBroadcastRef.current?.({
          x: Number(hit.x.toFixed(2)),
          y: 0.8,
          z: Number(hit.z.toFixed(2)),
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      keysPressed[e.code] = true;
      if (stateRef.current.vrMode) requestRender();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed[e.code] = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDblClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth || 800;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Konteks 3D WebGL terputus sementara.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
    };
  }, []);

  // Rebuild 3D BIM Geometry when bimModel or annotations change
  useEffect(() => {
    const { renderer, scene, requestRender } = sceneRefs.current;
    if (!renderer || !scene) return;

    // Clean up previous BIM scene
    if (sceneRefs.current.bimGroups) {
      scene.remove(sceneRefs.current.bimGroups.root);
      sceneRefs.current.bimGroups.disposeGeometries();
    }

    const isSoftwareGl = renderer.shadowMap.enabled === false;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const mats = createProceduralMaterials(isSoftwareGl, maxAniso, bimModel.palette);
    const bimGroups = buildBimScene(bimModel, mats, annotations);
    scene.add(bimGroups.root);
    sceneRefs.current.bimGroups = bimGroups;

    requestRender?.();

    return () => {
      scene.remove(bimGroups.root);
      bimGroups.disposeGeometries();
      mats.dispose();
    };
  }, [bimModel, annotations]);

  // Update Lighting & Atmosphere Preset
  useEffect(() => {
    const { scene, renderer, sunLight, hemiLight, interiorLights, requestRender } = sceneRefs.current;
    if (!scene || !renderer || !sunLight || !hemiLight) return;

    const cfg = LIGHTING_CONFIGS[lightingPreset] || LIGHTING_CONFIGS.golden_hour;
    scene.background = new THREE.Color(cfg.bg);
    scene.fog = new THREE.FogExp2(cfg.fog, 0.012);
    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunInt;
    sunLight.position.set(...cfg.sunPos);
    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiInt;
    renderer.toneMappingExposure = cfg.exposure;

    const lampInt = lightingPreset === 'evening_warm' ? 3.2 : lightingPreset === 'golden_hour' ? 1.4 : 0.7;
    interiorLights.forEach((pl) => {
      pl.intensity = lampInt;
    });

    requestRender?.();
  }, [lightingPreset]);

  // Update Live Collaborator Cursors in 3D
  useEffect(() => {
    const { peerGroup, requestRender } = sceneRefs.current;
    if (!peerGroup) return;
    while (peerGroup.children.length > 0) {
      const ch = peerGroup.children[0] as THREE.Mesh;
      ch.geometry?.dispose();
      (ch.material as THREE.Material)?.dispose();
      peerGroup.remove(ch);
    }

    for (const p of peers) {
      if (!p.cursor) continue;
      const geo = new THREE.ConeGeometry(0.18, 0.48, 8);
      const mat = new THREE.MeshStandardMaterial({
        color: p.color || '#1d4ed8',
        emissive: p.color || '#1d4ed8',
        emissiveIntensity: 0.4,
      });
      const marker = new THREE.Mesh(geo, mat);
      marker.position.set(p.cursor.x, p.cursor.y + 0.35, p.cursor.z);
      marker.rotation.x = Math.PI;
      peerGroup.add(marker);
    }
    requestRender?.();
  }, [peers]);

  // Sync Layer Toggles & VR Mode trigger
  useEffect(() => {
    const { controls, camera, requestRender } = sceneRefs.current;
    if (!controls || !camera) return;

    if (vrMode) {
      controls.enabled = false;
      const room = bimModel.rooms[activeRoomIndex] || bimModel.rooms[0];
      if (room) {
        camera.position.set(room.x, 1.65, room.z + 0.6);
      } else {
        camera.position.set(0, 1.65, 2.5);
      }
      sceneRefs.current.vrYawPitch = { yaw: Math.PI, pitch: -0.02 };
    } else {
      controls.enabled = true;
      setStereoVr(false);
    }
    requestRender?.();
  }, [vrMode]);

  useEffect(() => {
    sceneRefs.current.requestRender?.();
  }, [showArch, showRoof, showFurniture, showStruct, showMep, exploded, stereoVr]);

  const handleCaptureRender = () => {
    const { renderer, scene, camera } = sceneRefs.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.94);
    onInstantRender(dataUrl);
  };

  const handleCameraPreset = (preset: 'iso' | 'front' | 'top' | 'interior') => {
    setVrMode(false);
    const t = sceneRefs.current.teleportTo;
    if (!t) return;
    if (preset === 'iso') t(17, 12.5, 19, 0, 0.5);
    else if (preset === 'front') t(0, 5.2, 22, 0, 0);
    else if (preset === 'top') t(0, 26, 0.1, 0, 0);
    else {
      const living = bimModel.rooms.find((r) => r.type === 'living') || bimModel.rooms[0];
      if (living) t(living.x - 1.5, 2.1, living.z + 2.2, living.x, living.z - 1.5);
    }
  };

  const handleTeleportRoom = (idx: number) => {
    setActiveRoomIndex(idx);
    const room = bimModel.rooms[idx];
    if (!room) return;
    sceneRefs.current.teleportTo?.(room.x, 1.65, room.z + 0.5, room.x, room.z - 1.5);
  };

  const handleEnterWebXR = async () => {
    const renderer = sceneRefs.current.renderer;
    const nav = navigator as Navigator & { xr?: { isSessionSupported: (m: string) => Promise<boolean>; requestSession: (m: string) => Promise<XRSession> } };
    if (!renderer || !nav.xr) {
      setStereoVr((prev) => !prev);
      return;
    }
    try {
      const supported = await nav.xr.isSessionSupported('immersive-vr');
      if (supported) {
        const session = await nav.xr.requestSession('immersive-vr');
        renderer.xr.setSession(session);
      } else {
        setStereoVr((prev) => !prev);
      }
    } catch {
      setStereoVr((prev) => !prev);
    }
  };

  return (
    <div className="relative w-full h-[520px] sm:h-[600px] lg:h-[660px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 select-none">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={containerRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 bg-slate-900 flex items-center justify-center p-6 text-center">
          <p className="text-sm text-slate-200 max-w-md">{webglError}</p>
        </div>
      )}

      {/* Minimal Top-Left Viewport Header + Instant Actions */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-slate-900/90 border border-white/15 rounded-lg px-3 py-1.5 text-white flex items-center gap-3">
          <span className="text-xs font-semibold whitespace-nowrap">
            {vrMode ? 'Mode VR Eksplorasi Ruangan' : 'Viewport BIM 3D Realistis'}
          </span>
          <span className="text-slate-400 text-xs">·</span>
          <span className="text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap">
            {bimModel.widthM.toFixed(1)} × {bimModel.depthM.toFixed(1)}m · {bimModel.floors} Lt
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setVrMode((v) => !v)}
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              vrMode
                ? 'bg-amber-600 border-amber-500 text-white hover:bg-amber-700'
                : 'bg-slate-900/90 border-white/15 text-white hover:bg-slate-800'
            }`}
          >
            <Glasses className="w-3.5 h-3.5" />
            {vrMode ? 'Keluar Mode VR' : 'Mode VR Ruangan'}
          </button>

          <button
            onClick={handleCaptureRender}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-700 text-white hover:bg-blue-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-blue-600"
          >
            <Camera className="w-3.5 h-3.5" />
            Render Instan
          </button>
        </div>
      </div>

      {/* VR Walkthrough Overlay HUD (only visible in VR Mode) */}
      {vrMode && (
        <div className="absolute top-14 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto bg-slate-900/90 border border-white/15 rounded-lg p-1.5 flex items-center gap-1 overflow-x-auto max-w-full">
            {bimModel.rooms.map((rm, idx) => (
              <button
                key={rm.id}
                onClick={() => handleTeleportRoom(idx)}
                className={`px-2.5 py-1.5 text-xs rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  activeRoomIndex === idx
                    ? 'bg-blue-700 text-white font-medium'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {rm.name}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onClick={handleEnterWebXR}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900/90 border border-white/15 text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {stereoVr ? 'Layar Tunggal' : 'Stereoskopik / Headset VR'}
            </button>
          </div>
        </div>
      )}

      {/* Touch / Click VR Navigation Pad when in VR Mode */}
      {vrMode && (
        <div className="absolute bottom-24 right-4 pointer-events-auto bg-slate-900/90 border border-white/15 rounded-xl p-2 grid grid-cols-3 gap-1 w-28">
          <div />
          <button
            onPointerDown={() => (sceneRefs.current.vrMoveVec.f = 1)}
            onPointerUp={() => (sceneRefs.current.vrMoveVec.f = 0)}
            onPointerLeave={() => (sceneRefs.current.vrMoveVec.f = 0)}
            className="h-8 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium"
            aria-label="Maju"
          >
            W
          </button>
          <div />
          <button
            onPointerDown={() => (sceneRefs.current.vrMoveVec.r = -1)}
            onPointerUp={() => (sceneRefs.current.vrMoveVec.r = 0)}
            onPointerLeave={() => (sceneRefs.current.vrMoveVec.r = 0)}
            className="h-8 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium"
            aria-label="Kiri"
          >
            A
          </button>
          <button
            onPointerDown={() => (sceneRefs.current.vrMoveVec.f = -1)}
            onPointerUp={() => (sceneRefs.current.vrMoveVec.f = 0)}
            onPointerLeave={() => (sceneRefs.current.vrMoveVec.f = 0)}
            className="h-8 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium"
            aria-label="Mundur"
          >
            S
          </button>
          <button
            onPointerDown={() => (sceneRefs.current.vrMoveVec.r = 1)}
            onPointerUp={() => (sceneRefs.current.vrMoveVec.r = 0)}
            onPointerLeave={() => (sceneRefs.current.vrMoveVec.r = 0)}
            className="h-8 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium"
            aria-label="Kanan"
          >
            D
          </button>
          <p className="col-span-3 text-[10px] text-center text-slate-400 pt-0.5">
            Seret layar untuk lihat 360°
          </p>
        </div>
      )}

      {/* Selected 3D Annotation Callout */}
      {selectedPin && (
        <div className="absolute top-14 right-3 w-72 bg-slate-900/95 border border-white/15 rounded-xl p-3.5 text-white space-y-2 z-20">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-amber-300">
              {selectedPin.discipline} · {selectedPin.severity === 'critical' ? 'Kritis' : selectedPin.severity === 'warning' ? 'Peringatan' : 'Catatan'}
            </span>
            <button
              onClick={() => setSelectedPin(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Tutup
            </button>
          </div>
          <p className="text-xs font-semibold">{selectedPin.title}</p>
          <p className="text-xs text-slate-300 leading-relaxed">{selectedPin.detail}</p>
          {selectedPin.recommendation && (
            <p className="text-xs text-emerald-300 leading-relaxed">
              Solusi: {selectedPin.recommendation}
            </p>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Center Occlusion) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 bottom-3 w-[min(920px,96%)] transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="px-3 py-1 bg-slate-900/95 border border-b-0 border-white/15 rounded-t-lg text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {dockCollapsed ? 'Tampilkan Kontrol BIM' : 'Sembunyikan Kontrol'}
          </button>
        </div>

        <div className="bg-slate-900/95 border border-white/15 rounded-xl p-2.5 text-white flex flex-wrap items-center justify-between gap-2.5">
          {/* Discipline Layer Toggles */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              onClick={() => setShowArch((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showArch ? 'bg-teal-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showArch ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              Arsitektur
            </button>
            <button
              onClick={() => setShowStruct((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showStruct ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showStruct ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              Struktur
            </button>
            <button
              onClick={() => setShowMep((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showMep ? 'bg-amber-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showMep ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              MEP
            </button>
            <button
              onClick={() => setShowRoof((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                showRoof ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              Atap
            </button>
            <button
              onClick={() => setShowFurniture((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                showFurniture ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              Furnitur
            </button>
          </div>

          {/* Exploded BIM Layer Slider */}
          <div className="flex items-center gap-2 px-2">
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label htmlFor="exploded-slider" className="text-[11px] text-slate-300 whitespace-nowrap">
              Urai Lapisan
            </label>
            <input
              id="exploded-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={exploded}
              onChange={(e) => setExploded(Number(e.target.value))}
              className="w-20 accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Lighting & Camera Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
              <Sun className="w-3.5 h-3.5 text-amber-400 ml-1.5" />
              <select
                value={lightingPreset}
                onChange={(e) => onChangeLighting(e.target.value as LightingPreset)}
                aria-label="Pencahayaan"
                className="bg-transparent text-xs text-slate-200 px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                <option value="golden_hour" className="bg-slate-900">Golden Hour</option>
                <option value="daylight_studio" className="bg-slate-900">Siang Studio</option>
                <option value="evening_warm" className="bg-slate-900">Malam Hangat</option>
                <option value="overcast_soft" className="bg-slate-900">Softbox Mendung</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handleCameraPreset('iso')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Isometri
              </button>
              <button
                onClick={() => handleCameraPreset('top')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Denah Atas
              </button>
              <button
                onClick={() => handleCameraPreset('interior')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Interior
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
