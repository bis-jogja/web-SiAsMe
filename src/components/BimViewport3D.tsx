import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  Camera,
  Eye,
  EyeOff,
  Film,
  Glasses,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Video,
  ChevronDown,
  ChevronUp,
  Palette,
  Map as MapIcon,
  Home,
} from 'lucide-react';
import type {
  BimModelData,
  CollaboratorPresence,
  FacadeMotif,
  LightingPreset,
  ProjectAnnotation,
  RenderEngine,
  RoofFinish,
} from '../types/bim';
import {
  createProceduralMaterials,
  type ProceduralMaterialSet,
} from '../three/proceduralMaterials';
import { buildBimScene, type BimSceneGroups } from '../three/bimBuilder';

interface BimViewport3DProps {
  bimModel: BimModelData;
  lightingPreset: LightingPreset;
  onChangeLighting: (preset: LightingPreset) => void;
  facadeMotif?: FacadeMotif;
  onChangeFacadeMotif?: (motif: FacadeMotif) => void;
  roofFinish?: RoofFinish;
  onChangeRoofFinish?: (roof: RoofFinish) => void;
  renderEngine?: RenderEngine;
  onChangeRenderEngine?: (engine: RenderEngine) => void;
  annotations: ProjectAnnotation[];
  peers: CollaboratorPresence[];
  onSelectAnnotation?: (ann: ProjectAnnotation) => void;
  onInstantRender: (snapshotDataUrl: string, engine?: RenderEngine) => void;
  onInstantVideo?: (videoUrl: string) => void;
  onCursorBroadcast?: (pos: { x: number; y: number; z: number }) => void;
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: number;
    fog: number;
    sunColor: number;
    sunInt: number;
    elevation: number;
    azimuth: number;
    turbidity: number;
    rayleigh: number;
    mieCoeff: number;
    mieDirG: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    envInt: number;
    exposure: number;
  }
> = {
  golden_hour: {
    bg: 0xe8d9c8,
    fog: 0xe6d3be,
    sunColor: 0xffcf96,
    sunInt: 2.55,
    elevation: 11,
    azimuth: 132,
    turbidity: 7.2,
    rayleigh: 2.1,
    mieCoeff: 0.0055,
    mieDirG: 0.84,
    hemiSky: 0xffe4c4,
    hemiGround: 0x6b5f52,
    hemiInt: 0.78,
    envInt: 0.88,
    exposure: 1.04,
  },
  daylight_studio: {
    bg: 0xdce7f2,
    fog: 0xd9e6f4,
    sunColor: 0xfff8ef,
    sunInt: 2.4,
    elevation: 46,
    azimuth: 145,
    turbidity: 2.4,
    rayleigh: 1.15,
    mieCoeff: 0.003,
    mieDirG: 0.78,
    hemiSky: 0xdbeafe,
    hemiGround: 0x73787d,
    hemiInt: 0.88,
    envInt: 1.0,
    exposure: 0.98,
  },
  evening_warm: {
    bg: 0x162033,
    fog: 0x172133,
    sunColor: 0x82a8dc,
    sunInt: 0.72,
    elevation: -1.2,
    azimuth: 122,
    turbidity: 10.0,
    rayleigh: 3.1,
    mieCoeff: 0.008,
    mieDirG: 0.82,
    hemiSky: 0x3b4d70,
    hemiGround: 0x1d222b,
    hemiInt: 0.55,
    envInt: 0.42,
    exposure: 1.12,
  },
  overcast_soft: {
    bg: 0xdce2e8,
    fog: 0xdde3e8,
    sunColor: 0xf4f6f8,
    sunInt: 1.5,
    elevation: 28,
    azimuth: 112,
    turbidity: 14.0,
    rayleigh: 0.55,
    mieCoeff: 0.014,
    mieDirG: 0.65,
    hemiSky: 0xf1f5f9,
    hemiGround: 0x7c8288,
    hemiInt: 1.08,
    envInt: 0.92,
    exposure: 0.96,
  },
};

export const BimViewport3D: React.FC<BimViewport3DProps> = ({
  bimModel,
  lightingPreset,
  onChangeLighting,
  facadeMotif: controlledMotif,
  onChangeFacadeMotif,
  roofFinish: controlledRoof,
  onChangeRoofFinish,
  renderEngine: controlledEngine,
  onChangeRenderEngine,
  annotations,
  peers,
  onSelectAnnotation,
  onInstantRender,
  onInstantVideo,
  onCursorBroadcast,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Layer, Motif, Render Engine & Exploration State
  const [showArch, setShowArch] = useState(true);
  const [showRoof, setShowRoof] = useState(true);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showStruct, setShowStruct] = useState(true);
  const [showMep, setShowMep] = useState(true);
  const [show2dSync, setShow2dSync] = useState(false);
  const [internalMotif, setInternalMotif] = useState<FacadeMotif>('stone_teak');
  const activeMotif: FacadeMotif = controlledMotif || bimModel.facadeMotif || internalMotif;
  const setFacadeMotif = (next: FacadeMotif) => {
    setInternalMotif(next);
    onChangeFacadeMotif?.(next);
  };
  const [internalRoof, setInternalRoof] = useState<RoofFinish>('standing_seam');
  const activeRoof: RoofFinish = controlledRoof || bimModel.roofFinish || internalRoof;
  const setRoofFinish = (next: RoofFinish) => {
    setInternalRoof(next);
    onChangeRoofFinish?.(next);
  };
  const [internalEngine, setInternalEngine] = useState<RenderEngine>('vray');
  const activeEngine: RenderEngine = controlledEngine || internalEngine;
  const setRenderEngine = (next: RenderEngine) => {
    setInternalEngine(next);
    onChangeRenderEngine?.(next);
  };
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [exploded, setExploded] = useState(0); // 0 to 1
  const [vrMode, setVrMode] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [stereoVr, setStereoVr] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeRoomIndex, setActiveRoomIndex] = useState(0);
  const [selectedPin, setSelectedPin] = useState<ProjectAnnotation | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // Refs to access live React state inside stable WebGL loop
  const stateRef = useRef({
    showArch,
    showRoof,
    showFurniture,
    showStruct,
    showMep,
    bloomEnabled,
    exploded,
    vrMode,
    videoMode,
    stereoVr,
    lightingPreset,
    activeEngine,
  });
  stateRef.current = {
    showArch,
    showRoof,
    showFurniture,
    showStruct,
    showMep,
    bloomEnabled,
    exploded,
    vrMode,
    videoMode,
    stereoVr,
    lightingPreset,
    activeEngine,
  };

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    composer?: EffectComposer;
    gtaoPass?: GTAOPass;
    bloomPass?: UnrealBloomPass;
    isSoftwareGl?: boolean;
    scene?: THREE.Scene;
    sky?: Sky;
    envTex?: THREE.Texture;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    bimGroups?: BimSceneGroups;
    mats?: ProceduralMaterialSet;
    sunLight?: THREE.DirectionalLight;
    hemiLight?: THREE.HemisphereLight;
    bounceLights: THREE.RectAreaLight[];
    interiorLights: THREE.PointLight[];
    peerGroup?: THREE.Group;
    requestRender?: () => void;
    teleportTo?: (x: number, y: number, z: number, lookX: number, lookZ: number) => void;
    vrMoveVec: { f: number; r: number };
    vrYawPitch: { yaw: number; pitch: number };
    cameraTargetGoal?: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
    videoTime: number;
  }>({
    bounceLights: [],
    interiorLights: [],
    vrMoveVec: { f: 0, r: 0 },
    vrYawPitch: { yaw: -Math.PI * 0.65, pitch: -0.04 },
    cameraTargetGoal: null,
    videoTime: 0,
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
    renderer.toneMappingExposure = 1.04;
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
    const initialEnv = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = initialEnv;
    scene.environmentIntensity = 0.88;
    sceneRefs.current.envTex = initialEnv;
    pmremGenerator.dispose();

    // Lumion-style Physical Sky Dome
    const sky = new Sky();
    sky.scale.setScalar(4500);
    scene.add(sky);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 240);
    camera.position.set(15.5, 9.8, 17.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.025;
    controls.minDistance = 2.2;
    controls.maxDistance = 68;
    controls.target.set(0, 1.4, 0.5);

    // 3-Point Architectural Lighting with Crisp Soft Shadows
    const sunLight = new THREE.DirectionalLight(0xffcf96, 2.55);
    sunLight.position.set(22, 12, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 80;
    const d = 20;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.022;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x6b5f52, 0.78);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xc7dfff, 0.48);
    rimLight.position.set(-18, 13, -16);
    scene.add(rimLight);

    const peerGroup = new THREE.Group();
    scene.add(peerGroup);

    // Warm interior architectural downlights & garden accents
    const interiorPositions: Array<[number, number, number]> = [
      [5.8, 3.0, -2.5],
      [2.2, 3.0, -2.5],
      [-5.4, 3.0, 2.6],
      [-5.4, 3.0, -3.5],
      [0.0, 1.4, 6.2],
    ];
    const interiorLights: THREE.PointLight[] = [];
    for (const [lx, ly, lz] of interiorPositions) {
      const pl = new THREE.PointLight(0xffdcb0, 1.2, 10.5, 1.7);
      pl.position.set(lx, ly, lz);
      scene.add(pl);
      interiorLights.push(pl);
    }

    // Studio Bounce Softboxes (ArchViz / V-Ray GI Bounce — GPU only)
    const bounceLights: THREE.RectAreaLight[] = [];
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const southFill = new THREE.RectAreaLight(0xfff4e6, 1.8, 12, 4);
      southFill.position.set(3, 3.5, 11);
      southFill.lookAt(2, 1.5, 0);
      const eastFill = new THREE.RectAreaLight(0xdbeafe, 1.2, 10, 4);
      eastFill.position.set(13, 4.0, -1);
      eastFill.lookAt(4, 1.5, -1);
      scene.add(southFill, eastFill);
      bounceLights.push(southFill, eastFill);
    }

    // GPU HDR Post-Processing (EffectComposer + GTAOPass Ambient Occlusion + UnrealBloomPass + OutputPass)
    let composer: EffectComposer | undefined;
    let gtaoPass: GTAOPass | undefined;
    let bloomPass: UnrealBloomPass | undefined;
    let composerRt: THREE.WebGLRenderTarget | undefined;
    if (!isSoftwareGl) {
      const pr = renderer.getPixelRatio();
      composerRt = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * pr)),
        Math.max(1, Math.floor(height * pr)),
        {
          type: THREE.HalfFloatType,
          samples: 4,
        }
      );
      composer = new EffectComposer(renderer, composerRt);
      composer.addPass(new RenderPass(scene, camera));

      gtaoPass = new GTAOPass(scene, camera, width, height);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.updateGtaoMaterial({
        radius: 0.45,
        distanceExponent: 1.4,
        thickness: 1.0,
        scale: 1.0,
        samples: 12,
      });
      gtaoPass.blendIntensity = 0.78;
      composer.addPass(gtaoPass);

      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.18, 0.34, 0.88);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    sceneRefs.current.renderer = renderer;
    sceneRefs.current.composer = composer;
    sceneRefs.current.gtaoPass = gtaoPass;
    sceneRefs.current.bloomPass = bloomPass;
    sceneRefs.current.isSoftwareGl = isSoftwareGl;
    sceneRefs.current.scene = scene;
    sceneRefs.current.sky = sky;
    sceneRefs.current.camera = camera;
    sceneRefs.current.controls = controls;
    sceneRefs.current.sunLight = sunLight;
    sceneRefs.current.hemiLight = hemiLight;
    sceneRefs.current.bounceLights = bounceLights;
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

    // Lumion Cinematic Walkthrough Spline (Closed Smooth Loop, Wall-Clear Path)
    const camPosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(16.2, 6.2, 16.8),
        new THREE.Vector3(10.6, 2.25, 9.8),
        new THREE.Vector3(6.2, 1.8, 3.6),
        new THREE.Vector3(6.2, 1.78, -1.6),
        new THREE.Vector3(2.2, 1.82, -2.0),
        new THREE.Vector3(6.2, 1.8, 2.2),
        new THREE.Vector3(8.5, 2.15, 7.6),
        new THREE.Vector3(-12.2, 4.2, 11.4),
        new THREE.Vector3(-14.6, 5.8, -6.5),
        new THREE.Vector3(0.0, 8.6, 18.2),
      ],
      true,
      'centripetal',
      0.5
    );
    const camLookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(1.5, 1.7, 0.5),
        new THREE.Vector3(4.8, 1.4, 1.8),
        new THREE.Vector3(6.2, 1.55, -2.6),
        new THREE.Vector3(2.8, 1.35, -3.5),
        new THREE.Vector3(1.8, 1.25, -3.8),
        new THREE.Vector3(5.6, 1.35, 3.2),
        new THREE.Vector3(2.0, 1.4, 1.5),
        new THREE.Vector3(-3.5, 1.6, 1.2),
        new THREE.Vector3(0.0, 1.8, -1.0),
        new THREE.Vector3(1.0, 1.5, 0.5),
      ],
      true,
      'centripetal',
      0.5
    );
    const splinePosVec = new THREE.Vector3();
    const splineLookVec = new THREE.Vector3();
    let breezeElapsed = 0;

    const drawFrame = () => {
      const dt = Math.min(clock.getDelta(), 0.1);
      breezeElapsed += dt;
      const st = stateRef.current;
      const groups = sceneRefs.current.bimGroups;
      const mats = sceneRefs.current.mats;

      let needsMoreFrames = false;

      if (mats) {
        mats.waterNormal.offset.x = (mats.waterNormal.offset.x + dt * 0.028) % 1;
        mats.waterNormal.offset.y = (mats.waterNormal.offset.y + dt * 0.017) % 1;
      }

      if (groups) {
        groups.archGroup.visible = st.showArch;
        groups.roofGroup.visible = st.showArch && st.showRoof;
        groups.furnitureGroup.visible = st.showArch && st.showFurniture;
        groups.structGroup.visible = st.showStruct;
        groups.mepGroup.visible = st.showMep;

        // Gentle tropical palm breeze animation in Video / VR mode
        if (st.videoMode || st.vrMode) {
          groups.palmGroups.forEach((palm, idx) => {
            palm.rotation.z = Math.sin(breezeElapsed * 1.15 + idx * 1.3) * 0.024;
            palm.rotation.x = Math.cos(breezeElapsed * 0.85 + idx * 0.9) * 0.018;
          });
        }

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

      // Smooth Lumion Video Walkthrough Camera Path
      if (st.videoMode && !st.vrMode) {
        sceneRefs.current.videoTime = (sceneRefs.current.videoTime + dt * 0.032) % 1;
        const u = sceneRefs.current.videoTime;
        camPosCurve.getPointAt(u, splinePosVec);
        camLookCurve.getPointAt(u, splineLookVec);
        camera.position.lerp(splinePosVec, 1 - Math.exp(-5 * dt));
        controls.target.lerp(splineLookVec, 1 - Math.exp(-5 * dt));
        camera.lookAt(controls.target);
        needsMoreFrames = true;
      } else if (sceneRefs.current.cameraTargetGoal && !st.vrMode) {
        // Smooth camera transition if active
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
      } else if (!st.videoMode) {
        controls.update();
      }

      // Render standard, GPU Bloom Post-Processing, or Stereoscopic Split-Screen VR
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
        if (composer && !isSoftwareGl && st.bloomEnabled) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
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
          if (renderDirty || keepGoing || stateRef.current.vrMode || stateRef.current.videoMode) {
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
      composer?.setSize(nw, nh);
      gtaoPass?.setSize(nw, nh);
      bloomPass?.setSize(nw, nh);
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
      gtaoPass?.dispose();
      composer?.dispose();
      composerRt?.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      sceneRefs.current.envTex?.dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild 3D BIM Geometry when bimModel, annotations, activeMotif, or activeRoof change
  useEffect(() => {
    const { renderer, scene, requestRender } = sceneRefs.current;
    if (!renderer || !scene) return;

    // Clean up previous BIM scene
    if (sceneRefs.current.bimGroups) {
      scene.remove(sceneRefs.current.bimGroups.root);
      sceneRefs.current.bimGroups.disposeGeometries();
    }

    const isSoftwareGl = Boolean(sceneRefs.current.isSoftwareGl);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const mats = createProceduralMaterials(
      isSoftwareGl,
      maxAniso,
      bimModel.palette,
      activeMotif,
      activeRoof
    );
    const bimGroups = buildBimScene(bimModel, mats, annotations);
    scene.add(bimGroups.root);
    sceneRefs.current.bimGroups = bimGroups;
    sceneRefs.current.mats = mats;

    requestRender?.();

    return () => {
      scene.remove(bimGroups.root);
      bimGroups.disposeGeometries();
      mats.dispose();
      if (sceneRefs.current.mats === mats) {
        sceneRefs.current.mats = undefined;
      }
    };
  }, [bimModel, annotations, activeMotif, activeRoof]);

  // Update Lumion / V-Ray / ArchViz Physical Sky, GI Bounce, GTAO & Lighting Preset
  useEffect(() => {
    const {
      scene,
      sky,
      renderer,
      isSoftwareGl,
      sunLight,
      hemiLight,
      bounceLights,
      interiorLights,
      gtaoPass,
      bloomPass,
      requestRender,
    } = sceneRefs.current;
    if (!scene || !renderer || !sunLight || !hemiLight) return;

    const cfg = LIGHTING_CONFIGS[lightingPreset] || LIGHTING_CONFIGS.golden_hour;
    const engineBoost =
      activeEngine === 'vray'
        ? { env: 1.12, sun: 1.06, hemi: 0.94, exposure: 1.0, ao: 0.85, bloom: 0.14, bounce: 1.8 }
        : activeEngine === 'archviz'
          ? { env: 1.2, sun: 0.96, hemi: 1.12, exposure: 1.04, ao: 0.65, bloom: 0.16, bounce: 2.6 }
          : { env: 1.05, sun: 1.08, hemi: 1.02, exposure: 1.06, ao: 0.48, bloom: 0.28, bounce: 1.4 };

    scene.background = new THREE.Color(cfg.bg);
    scene.fog = new THREE.FogExp2(cfg.fog, activeEngine === 'vray' ? 0.0052 : 0.0072);
    scene.environmentIntensity = cfg.envInt * engineBoost.env;

    const phi = THREE.MathUtils.degToRad(90 - cfg.elevation);
    const theta = THREE.MathUtils.degToRad(cfg.azimuth);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

    if (sky) {
      const skyUniforms = sky.material.uniforms;
      skyUniforms['turbidity'].value = cfg.turbidity;
      skyUniforms['rayleigh'].value = cfg.rayleigh;
      skyUniforms['mieCoefficient'].value = cfg.mieCoeff;
      skyUniforms['mieDirectionalG'].value = cfg.mieDirG;
      skyUniforms['sunPosition'].value.copy(sunDir);

      if (!isSoftwareGl) {
        const skyEnvScene = new THREE.Scene();
        const skyClone = new Sky();
        skyClone.scale.setScalar(120);
        const cu = skyClone.material.uniforms;
        cu['turbidity'].value = cfg.turbidity;
        cu['rayleigh'].value = cfg.rayleigh;
        cu['mieCoefficient'].value = cfg.mieCoeff;
        cu['mieDirectionalG'].value = cfg.mieDirG;
        cu['sunPosition'].value.copy(sunDir);
        skyEnvScene.add(skyClone);
        const pmrem = new THREE.PMREMGenerator(renderer);
        const newEnv = pmrem.fromScene(skyEnvScene, 0.04).texture;
        pmrem.dispose();
        skyClone.geometry.dispose();
        skyClone.material.dispose();
        sceneRefs.current.envTex?.dispose();
        sceneRefs.current.envTex = newEnv;
        scene.environment = newEnv;
      }
    }

    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunInt * engineBoost.sun;
    sunLight.shadow.radius = activeEngine === 'vray' ? 2.2 : 3.5;
    sunLight.position.copy(sunDir).multiplyScalar(30);
    if (sunLight.position.y < 3) {
      sunLight.position.y = 6;
    }

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiInt * engineBoost.hemi;
    renderer.toneMappingExposure = cfg.exposure * engineBoost.exposure;

    bounceLights.forEach((rl, idx) => {
      rl.intensity = idx === 0 ? engineBoost.bounce : engineBoost.bounce * 0.65;
    });

    if (gtaoPass) {
      gtaoPass.blendIntensity = engineBoost.ao;
    }

    if (bloomPass) {
      bloomPass.strength =
        (lightingPreset === 'evening_warm' ? 0.34 : lightingPreset === 'golden_hour' ? 0.25 : 0.16) *
        (engineBoost.bloom / 0.22);
      bloomPass.threshold = lightingPreset === 'evening_warm' ? 0.8 : 0.88;
    }

    const lampInt = lightingPreset === 'evening_warm' ? 3.8 : lightingPreset === 'golden_hour' ? 1.65 : 0.75;
    interiorLights.forEach((pl) => {
      pl.intensity = lampInt;
    });

    requestRender?.();
  }, [lightingPreset, activeEngine]);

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
  }, [showArch, showRoof, showFurniture, showStruct, showMep, bloomEnabled, exploded, stereoVr, videoMode]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleCaptureRender = () => {
    const { renderer, composer, isSoftwareGl, scene, camera } = sceneRefs.current;
    if (!renderer || !scene || !camera) return;
    if (composer && !isSoftwareGl && bloomEnabled && !(vrMode && stereoVr)) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
    const dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.95);
    onInstantRender(dataUrl, activeEngine);
  };

  const handleToggleVideoRecord = () => {
    const renderer = sceneRefs.current.renderer;
    if (!renderer) return;

    if (recordingVideo && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    const canvas = renderer.domElement as HTMLCanvasElement & { captureStream?: (fps: number) => MediaStream };
    if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
      setVideoMode(true);
      return;
    }

    setVrMode(false);
    setVideoMode(true);
    sceneRefs.current.requestRender?.();

    try {
      const fps = sceneRefs.current.isSoftwareGl ? 24 : 60;
      const stream = canvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8500000 });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecordingVideo(false);
        setRecordSeconds(0);
        stream.getTracks().forEach((tr) => tr.stop());
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          onInstantVideo?.(url);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingVideo(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s + 1 >= 10) {
            recorder.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setRecordingVideo(false);
    }
  };

  const handleCameraPreset = (preset: 'iso' | 'pool' | 'top' | 'interior') => {
    setVrMode(false);
    setVideoMode(false);
    const t = sceneRefs.current.teleportTo;
    if (!t) return;
    if (preset === 'iso') t(15.5, 9.8, 17.5, 0, 0.5);
    else if (preset === 'pool') t(12.2, 4.4, 13.8, 0, 1.2);
    else if (preset === 'top') t(0, 26, 0.1, 0, 0);
    else {
      const living = bimModel.rooms.find((r) => r.type === 'living') || bimModel.rooms[0];
      if (living) t(living.x - 1.5, 2.0, living.z + 2.4, living.x, living.z - 1.8);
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

      {/* Minimal Top-Left Viewport Header + Instant Video & Photo Actions */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-slate-900/90 border border-white/15 rounded-lg px-3 py-1.5 text-white flex items-center gap-3">
          <span className="text-xs font-semibold whitespace-nowrap">
            {vrMode
              ? 'Mode VR Eksplorasi Ruangan'
              : videoMode
                ? 'Tur Video Sinematik Realistis'
                : `Studio Render ${activeEngine === 'vray' ? 'V-Ray PBR' : activeEngine === 'archviz' ? 'ArchViz GI' : 'Lumion Live'}`}
          </span>
          <span className="text-slate-400 text-xs">·</span>
          <span className="text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap">
            {bimModel.widthM.toFixed(1)} × {bimModel.depthM.toFixed(1)}m · {bimModel.floors} Lt
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setShow2dSync((s) => !s)}
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              show2dSync
                ? 'bg-indigo-700 border-indigo-500 text-white hover:bg-indigo-800'
                : 'bg-slate-900/90 border-white/15 text-white hover:bg-slate-800'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Denah 2D
          </button>

          <button
            onClick={() => {
              setVrMode(false);
              setVideoMode((v) => !v);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              videoMode
                ? 'bg-emerald-700 border-emerald-500 text-white hover:bg-emerald-800'
                : 'bg-slate-900/90 border-white/15 text-white hover:bg-slate-800'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            {videoMode ? 'Hentikan Tur' : 'Video Lumion'}
          </button>

          <button
            onClick={handleToggleVideoRecord}
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              recordingVideo
                ? 'bg-red-700 border-red-500 text-white hover:bg-red-800'
                : 'bg-slate-900/90 border-white/15 text-white hover:bg-slate-800'
            }`}
          >
            {recordingVideo ? <Square className="w-3 h-3 fill-current" /> : <Video className="w-3.5 h-3.5" />}
            {recordingVideo ? `Simpan (${recordSeconds}s)` : 'Rekam Video'}
          </button>

          <button
            onClick={() => {
              setVideoMode(false);
              setVrMode((v) => !v);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              vrMode
                ? 'bg-amber-600 border-amber-500 text-white hover:bg-amber-700'
                : 'bg-slate-900/90 border-white/15 text-white hover:bg-slate-800'
            }`}
          >
            <Glasses className="w-3.5 h-3.5" />
            {vrMode ? 'Keluar VR' : 'Mode VR'}
          </button>

          <button
            onClick={handleCaptureRender}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-700 text-white hover:bg-blue-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-blue-600"
          >
            <Camera className="w-3.5 h-3.5" />
            Render Foto
          </button>
        </div>
      </div>

      {/* Synced 2D Architectural Blueprint Mini-Overlay */}
      {show2dSync && (
        <div className="absolute top-14 left-3 z-20 bg-slate-950/92 border border-white/20 rounded-xl p-3 text-white w-72 sm:w-80 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-sky-300">
              Sinkronisasi Presisi Denah 2D ↔ 3D
            </span>
            <button
              onClick={() => setShow2dSync(false)}
              className="text-[11px] text-slate-400 hover:text-white"
            >
              Tutup
            </button>
          </div>
          {(() => {
            const halfW = Math.max(bimModel.widthM / 2 + 1.4, 10.5);
            const halfD = Math.max(bimModel.depthM / 2 + 1.4, 6.8);
            return (
              <svg
                viewBox={`${-halfW} ${-halfD} ${halfW * 2} ${halfD * 2}`}
                className="w-full h-44 bg-slate-900 rounded-lg border border-slate-700/70"
              >
                {bimModel.rooms.map((rm, idx) => (
                  <g
                    key={rm.id}
                    onClick={() => handleTeleportRoom(idx)}
                    className="cursor-pointer hover:opacity-80"
                  >
                    <rect
                      x={rm.x - rm.width / 2}
                      y={rm.z - rm.depth / 2}
                      width={rm.width}
                      height={rm.depth}
                      fill={rm.type === 'terrace' ? '#1e3a34' : '#172554'}
                      fillOpacity={0.55}
                      stroke="#38bdf8"
                      strokeWidth={0.08}
                    />
                    <text
                      x={rm.x}
                      y={rm.z - 0.15}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="0.58"
                      fontWeight="600"
                    >
                      {rm.name.slice(0, 14)}
                    </text>
                    <text
                      x={rm.x}
                      y={rm.z + 0.55}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="0.46"
                    >
                      {(rm.width * rm.depth).toFixed(1)}m²
                    </text>
                  </g>
                ))}
                {bimModel.walls.map((w) => {
                  const dx = w.x2 - w.x1;
                  const dz = w.z2 - w.z1;
                  const len = Math.hypot(dx, dz);
                  return (
                    <g key={w.id}>
                      <line
                        x1={w.x1}
                        y1={w.z1}
                        x2={w.x2}
                        y2={w.z2}
                        stroke={w.isExterior ? '#f8fafc' : '#cbd5e1'}
                        strokeWidth={Math.max(0.14, w.thickness)}
                      />
                      {(w.openings || []).map((op, i) => {
                        if (op.type !== 'door' && op.type !== 'sliding_glass') return null;
                        const cx = w.x1 + dx * op.offsetRatio;
                        const cz = w.z1 + dz * op.offsetRatio;
                        const ang = (Math.atan2(dz, dx) * 180) / Math.PI;
                        const ow = Math.min(op.width, Math.max(0.5, len - 0.2));
                        return (
                          <g key={`${w.id}_op_${i}`} transform={`translate(${cx},${cz}) rotate(${ang})`}>
                            <rect
                              x={-ow / 2}
                              y={-0.95}
                              width={ow}
                              height={1.9}
                              fill="#10b981"
                              fillOpacity={0.22}
                              stroke="#34d399"
                              strokeDasharray="0.25 0.15"
                              strokeWidth={0.06}
                            />
                            <line
                              x1={-ow / 2}
                              y1={0}
                              x2={ow / 2}
                              y2={0}
                              stroke={op.type === 'sliding_glass' ? '#38bdf8' : '#34d399'}
                              strokeWidth={0.24}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
                {bimModel.columns.map((c) => (
                  <rect
                    key={c.id}
                    x={c.x - c.width / 2}
                    y={c.z - c.depth / 2}
                    width={c.width}
                    height={c.depth}
                    fill="#f59e0b"
                  />
                ))}
              </svg>
            );
          })()}
          <p className="text-[10px] text-slate-400 mt-1.5 leading-snug">
            Zona hijau putus-putus = koridor bebas furnitur di depan pintu & kaca geser. Klik ruang untuk masuk ke 3D.
          </p>
        </div>
      )}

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
        className={`absolute left-1/2 -translate-x-1/2 bottom-3 w-[min(1020px,96%)] transition-transform duration-200 ${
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

        <div className="bg-slate-900/95 border border-white/15 rounded-xl p-2.5 text-white flex flex-wrap items-center justify-between gap-2">
          {/* Discipline Layer Toggles */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              onClick={() => setShowArch((v) => !v)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showArch ? 'bg-teal-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showArch ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              Arsitektur
            </button>
            <button
              onClick={() => setShowStruct((v) => !v)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showStruct ? 'bg-slate-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showStruct ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              Struktur
            </button>
            <button
              onClick={() => setShowMep((v) => !v)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showMep ? 'bg-amber-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showMep ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              MEP
            </button>
            <button
              onClick={() => setShowRoof((v) => !v)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                showRoof ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              Atap
            </button>
            <button
              onClick={() => setShowFurniture((v) => !v)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                showFurniture ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              Furnitur
            </button>
          </div>

          {/* Exploded BIM Layer Slider */}
          <div className="flex items-center gap-1.5 px-1">
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label htmlFor="exploded-slider" className="text-[11px] text-slate-300 whitespace-nowrap">
              Urai
            </label>
            <input
              id="exploded-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={exploded}
              onChange={(e) => setExploded(Number(e.target.value))}
              className="w-16 accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Engine Mode, Surface Motif, Lighting, Bloom & Camera Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 ml-1.5" />
              <select
                value={activeEngine}
                onChange={(e) => setRenderEngine(e.target.value as RenderEngine)}
                aria-label="Mesin Render"
                className="bg-transparent text-[11px] font-medium text-slate-100 px-1 py-1 focus:outline-none cursor-pointer"
              >
                <option value="vray" className="bg-slate-900">V-Ray PBR</option>
                <option value="lumion" className="bg-slate-900">Lumion Live</option>
                <option value="archviz" className="bg-slate-900">ArchViz GI</option>
              </select>
            </div>

            <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
              <Palette className="w-3.5 h-3.5 text-teal-400 ml-1.5" />
              <select
                value={activeMotif}
                onChange={(e) => setFacadeMotif(e.target.value as FacadeMotif)}
                aria-label="Motif Fasad"
                className="bg-transparent text-[11px] text-slate-200 px-1 py-1 focus:outline-none cursor-pointer"
              >
                <option value="stone_teak" className="bg-slate-900">Batu Andesit & Jati</option>
                <option value="board_concrete" className="bg-slate-900">Beton Ekspos Serat</option>
                <option value="brick_terracotta" className="bg-slate-900">Bata Terakota</option>
                <option value="travertine_minimal" className="bg-slate-900">Travertine Minimalis</option>
                <option value="slate_charcoal" className="bg-slate-900">Batu Sabak Gelap</option>
                <option value="wood_cladding" className="bg-slate-900">Kisi Kayu Ulin</option>
                <option value="marble_fluted" className="bg-slate-900">Marmer Fluted Putih</option>
                <option value="white_stucco" className="bg-slate-900">Stucco Minimalis</option>
              </select>
            </div>

            <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
              <Home className="w-3.5 h-3.5 text-rose-400 ml-1.5" />
              <select
                value={activeRoof}
                onChange={(e) => setRoofFinish(e.target.value as RoofFinish)}
                aria-label="Material Atap"
                className="bg-transparent text-[11px] text-slate-200 px-1 py-1 focus:outline-none cursor-pointer"
              >
                <option value="standing_seam" className="bg-slate-900">Atap Zincalume Seam</option>
                <option value="terracotta_tile" className="bg-slate-900">Genteng Terakota</option>
                <option value="shingle_dark" className="bg-slate-900">Sirap Aspal Gelap</option>
                <option value="concrete_deck" className="bg-slate-900">Dak Beton Minimalis</option>
              </select>
            </div>

            <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5">
              <Sun className="w-3.5 h-3.5 text-amber-400 ml-1.5" />
              <select
                value={lightingPreset}
                onChange={(e) => onChangeLighting(e.target.value as LightingPreset)}
                aria-label="Pencahayaan"
                className="bg-transparent text-[11px] text-slate-200 px-1 py-1 focus:outline-none cursor-pointer"
              >
                <option value="golden_hour" className="bg-slate-900">Golden Hour</option>
                <option value="daylight_studio" className="bg-slate-900">Siang Studio</option>
                <option value="evening_warm" className="bg-slate-900">Malam Hangat</option>
                <option value="overcast_soft" className="bg-slate-900">Softbox Mendung</option>
              </select>
            </div>

            <button
              onClick={() => setBloomEnabled((b) => !b)}
              title="Efek cahaya HDR Bloom"
              className={`px-2 py-1.5 rounded text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                bloomEnabled ? 'bg-amber-600/80 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              Bloom
            </button>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handleCameraPreset('iso')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Isometri
              </button>
              <button
                onClick={() => handleCameraPreset('pool')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Teras & Pool
              </button>
              <button
                onClick={() => handleCameraPreset('top')}
                className="px-2 py-1.5 text-[11px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 whitespace-nowrap"
              >
                Denah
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

