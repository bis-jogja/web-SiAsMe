import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Building2,
  Calculator,
  CalendarRange,
  Cloud,
  FileCheck2,
  Menu,
  MessageSquareCode,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  joinSharedCloudProject,
  listUserProjects,
  saveProjectToCloud,
  subscribeToCloudProject,
  syncUserProfile,
} from './lib/cloudSync';
import {
  DEFAULT_ANNOTATIONS,
  DEFAULT_BIM_MODEL,
  DEFAULT_PROJECT,
  DEFAULT_RAB_ITEMS,
  DEFAULT_SCHEDULE_TASKS,
} from './data/defaultProject';
import type {
  BimModelData,
  CollaboratorPresence,
  ConstructionProject,
  Discipline,
  FacadeMotif,
  FloorFinish,
  LightingPreset,
  ProjectAnnotation,
  RabItem,
  RenderEngine,
  RoofFinish,
  ScheduleTask,
  WorkspaceTab,
} from './types/bim';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BimViewport3D } from './components/BimViewport3D';
import { FloorplanAndDesignPanel, InstantRenderModal } from './components/StudioWorkflowPanels';
import { RabManagerPanel, formatIdr } from './components/RabManagerPanel';
import { ScheduleGanttPanel } from './components/ScheduleGanttPanel';
import { AiConsultantPanel } from './components/AiConsultantPanel';
import { ShopdrawingReviewPanel } from './components/ShopdrawingReviewPanel';
import { CollabModal } from './components/CollabModal';

const NAV_TABS: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'studio', label: 'Studio 3D & VR', icon: Building2 },
  { id: 'rab', label: 'RAB Otomatis', icon: Calculator },
  { id: 'schedule', label: 'Penjadwalan', icon: CalendarRange },
  { id: 'consultant', label: 'Konsultan AI', icon: MessageSquareCode },
  { id: 'shopdrawing', label: 'Shopdrawing', icon: FileCheck2 },
];

const PEER_COLORS = ['#1d4ed8', '#0f766e', '#b45309', '#be123c', '#4338ca'];

function MainApp() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [collabInitialView, setCollabInitialView] = useState<'collab' | 'github_pages'>('collab');

  // Auth & Cloud State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<ConstructionProject[]>([]);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudSubscribedId, setCloudSubscribedId] = useState<string | null>(null);

  // Core Project State
  const [project, setProject] = useState<ConstructionProject>(DEFAULT_PROJECT);
  const [bimModel, setBimModel] = useState<BimModelData>(DEFAULT_BIM_MODEL);
  const [rabItems, setRabItems] = useState<RabItem[]>(DEFAULT_RAB_ITEMS);
  const [scheduleTasks, setScheduleTasks] = useState<ScheduleTask[]>(DEFAULT_SCHEDULE_TASKS);
  const [annotations, setAnnotations] = useState<ProjectAnnotation[]>(DEFAULT_ANNOTATIONS);

  // Render Engine & Instant Render Studio Modal (Snapshot & Walkthrough Video)
  const [renderEngine, setRenderEngine] = useState<RenderEngine>('vray');
  const [renderModalEngine, setRenderModalEngine] = useState<RenderEngine>('vray');
  const [renderSnapshot, setRenderSnapshot] = useState<string | null>(null);
  const [latestRenderSnapshot, setLatestRenderSnapshot] = useState<string | null>(null);
  const [renderVideoUrl, setRenderVideoUrl] = useState<string | null>(null);

  const activeMotif: FacadeMotif = project.facadeMotif || bimModel.facadeMotif || 'stone_teak';
  const activeRoof: RoofFinish = bimModel.roofFinish || 'standing_seam';
  const isStaticHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:');

  // Real-time WebSocket Collaboration State
  const [clientId] = useState(() => `usr_${Math.random().toString(36).slice(2, 9)}`);
  const [displayName, setDisplayName] = useState('Insinyur Studio');
  const [discipline, setDiscipline] = useState<Discipline>('Arsitek');
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [roomConnected, setRoomConnected] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; authorName: string; discipline: string; text: string; timestamp: string }>
  >([]);

  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdateRef = useRef(false);

  // Derived Totals
  const totalRabIdr = useMemo(
    () => rabItems.reduce((sum, item) => sum + (Number(item.totalPriceIdr) || 0), 0),
    [rabItems]
  );

  const weightedProgressPct = useMemo(() => {
    const totalW = scheduleTasks.reduce((a, t) => a + (Number(t.weightPct) || 0), 0);
    if (totalW <= 0) return 0;
    const sum = scheduleTasks.reduce((a, t) => a + (t.weightPct * t.progress) / 100, 0);
    return Number(((sum / totalW) * 100).toFixed(1));
  }, [scheduleTasks]);

  // Check URL ?room= on startup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim()) {
      setProject((prev) => ({ ...prev, id: roomParam.trim() }));
    }
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        if (u.displayName) setDisplayName(u.displayName);
        try {
          await syncUserProfile(u, discipline);
          const list = await listUserProjects(u.uid);
          setCloudProjects(list);
          // If URL requested a specific cloud room, subscribe to it
          const params = new URLSearchParams(window.location.search);
          const roomParam = params.get('room');
          if (roomParam) {
            const joined = await joinSharedCloudProject(
              u.uid,
              u.displayName || 'Kolaborator',
              'Arsitek',
              roomParam
            );
            if (joined) {
              setProject(joined);
              setCloudSubscribedId(joined.id);
            }
          }
        } catch {
          // Handled by structured logger if needed
        }
      } else {
        setCloudProjects([]);
        setCloudSubscribedId(null);
      }
    });
    return unsub;
  }, []);

  // Live Firestore Subscription when synced to a cloud project
  useEffect(() => {
    if (!authReady || !user || !cloudSubscribedId) return;
    const unsub = subscribeToCloudProject(cloudSubscribedId, {
      onBim: (b) => setBimModel(b),
      onRab: (r) => setRabItems(r),
      onSchedule: (s) => setScheduleTasks(s),
      onAnnotations: (a) => {
        if (a.length > 0) setAnnotations(a);
      },
    });
    return unsub;
  }, [authReady, user, cloudSubscribedId]);

  // WebSocket Real-time Collaboration Connection
  useEffect(() => {
    if (isStaticHost) {
      setRoomConnected(false);
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let disposed = false;
    let failCount = 0;

    const connect = () => {
      if (disposed) return;
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        failCount = 0;
        setRoomConnected(true);
        const color = PEER_COLORS[clientId.charCodeAt(4) % PEER_COLORS.length];
        socket?.send(
          JSON.stringify({
            type: 'room:join',
            roomId: project.id,
            clientId,
            name: displayName,
            discipline,
            color,
            activeTab,
          })
        );
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'room:state') {
            setPeers((msg.peers || []).filter((p: CollaboratorPresence) => p.clientId !== clientId));
            if (msg.messages) setChatMessages(msg.messages);
            if (msg.bimModel) {
              isRemoteUpdateRef.current = true;
              setBimModel(msg.bimModel);
            }
            if (msg.rabItems) {
              isRemoteUpdateRef.current = true;
              setRabItems(msg.rabItems);
            }
            if (msg.scheduleTasks) {
              isRemoteUpdateRef.current = true;
              setScheduleTasks(msg.scheduleTasks);
            }
            if (msg.annotations) {
              isRemoteUpdateRef.current = true;
              setAnnotations(msg.annotations);
            }
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 50);
          } else if (msg.type === 'user:joined') {
            setPeers((prev) => {
              if (prev.some((p) => p.clientId === msg.peer.clientId)) return prev;
              return [...prev, msg.peer];
            });
          } else if (msg.type === 'user:left') {
            setPeers((prev) => prev.filter((p) => p.clientId !== msg.clientId));
          } else if (msg.type === 'presence:moved') {
            setPeers((prev) =>
              prev.map((p) =>
                p.clientId === msg.clientId
                  ? { ...p, activeTab: msg.activeTab, cursor: msg.cursor }
                  : p
              )
            );
          } else if (msg.type === 'bim:updated' && msg.senderId !== clientId) {
            isRemoteUpdateRef.current = true;
            if (msg.bimModel) {
              setBimModel(msg.bimModel);
              if (msg.bimModel.facadeMotif) {
                setProject((prev) => ({ ...prev, facadeMotif: msg.bimModel.facadeMotif }));
              }
            }
            if (msg.lightingPreset) {
              setProject((prev) => ({ ...prev, lightingPreset: msg.lightingPreset }));
            }
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 50);
          } else if (msg.type === 'rab:updated' && msg.senderId !== clientId) {
            isRemoteUpdateRef.current = true;
            if (msg.rabItems) setRabItems(msg.rabItems);
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 50);
          } else if (msg.type === 'schedule:updated' && msg.senderId !== clientId) {
            isRemoteUpdateRef.current = true;
            if (msg.scheduleTasks) setScheduleTasks(msg.scheduleTasks);
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 50);
          } else if (msg.type === 'annotation:updated' && msg.senderId !== clientId) {
            isRemoteUpdateRef.current = true;
            if (msg.annotations) setAnnotations(msg.annotations);
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 50);
          } else if (msg.type === 'chat:new') {
            setChatMessages((prev) => [...prev.slice(-60), msg.message]);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        setRoomConnected(false);
        failCount += 1;
        if (!disposed && failCount < 2) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [project.id, clientId, isStaticHost]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  // Handlers that propagate to local state + WebSocket peers
  const handleRabChange = (next: RabItem[]) => {
    setRabItems(next);
    const total = next.reduce((a, b) => a + b.totalPriceIdr, 0);
    setProject((p) => ({ ...p, estimatedCostIdr: total }));
    if (!isRemoteUpdateRef.current) {
      sendWs({ type: 'rab:patch', rabItems: next });
    }
  };

  const handleScheduleChange = (next: ScheduleTask[]) => {
    setScheduleTasks(next);
    if (!isRemoteUpdateRef.current) {
      sendWs({ type: 'schedule:patch', scheduleTasks: next });
    }
  };

  const handleLightingChange = (preset: LightingPreset) => {
    setProject((p) => ({ ...p, lightingPreset: preset }));
    sendWs({ type: 'bim:patch', bimModel, lightingPreset: preset });
  };

  const handleFacadeMotifChange = (motif: FacadeMotif) => {
    const nextBim: BimModelData = { ...bimModel, facadeMotif: motif };
    setBimModel(nextBim);
    setProject((p) => ({ ...p, facadeMotif: motif }));
    sendWs({ type: 'bim:patch', bimModel: nextBim });
  };

  const handleRoofFinishChange = (rf: RoofFinish) => {
    const nextBim: BimModelData = { ...bimModel, roofFinish: rf };
    setBimModel(nextBim);
    sendWs({ type: 'bim:patch', bimModel: nextBim });
  };

  const handleApplyDesign = (updates: {
    palette?: BimModelData['palette'];
    facadeMotif?: FacadeMotif;
    primaryFloorFinish?: FloorFinish;
    roofFinish?: RoofFinish;
    lightingPreset?: LightingPreset;
    styleName?: string;
  }) => {
    const nextMotif = updates.facadeMotif || bimModel.facadeMotif || project.facadeMotif || 'stone_teak';
    const nextRoof = updates.roofFinish || bimModel.roofFinish || 'standing_seam';
    const nextRooms = updates.primaryFloorFinish
      ? bimModel.rooms.map((r) => {
          if (r.type === 'terrace') return { ...r, floorFinish: 'deck_timber' as const };
          if (r.type === 'bathroom') return { ...r, floorFinish: 'ceramic_tile' as const };
          return { ...r, floorFinish: updates.primaryFloorFinish! };
        })
      : bimModel.rooms;

    const nextBim: BimModelData = {
      ...bimModel,
      palette: updates.palette || bimModel.palette,
      facadeMotif: nextMotif,
      roofFinish: nextRoof,
      rooms: nextRooms,
    };
    setBimModel(nextBim);
    const nextLight = updates.lightingPreset || project.lightingPreset;
    setProject((p) => ({
      ...p,
      facadeMotif: nextMotif,
      lightingPreset: nextLight,
      materialStyle: updates.styleName || p.materialStyle,
    }));
    sendWs({ type: 'bim:patch', bimModel: nextBim, lightingPreset: nextLight });
  };

  const handleOpenInstantSnapshot = (dataUrl: string, eng?: RenderEngine) => {
    if (renderVideoUrl) {
      URL.revokeObjectURL(renderVideoUrl);
      setRenderVideoUrl(null);
    }
    setLatestRenderSnapshot(dataUrl);
    if (eng) {
      setRenderModalEngine(eng);
    } else {
      setRenderModalEngine(renderEngine);
    }
    setRenderSnapshot(dataUrl);
  };

  const handleOpenInstantVideo = (videoUrl: string) => {
    if (renderVideoUrl && renderVideoUrl !== videoUrl) {
      URL.revokeObjectURL(renderVideoUrl);
    }
    setRenderSnapshot(null);
    setRenderVideoUrl(videoUrl);
  };

  const handleCloseRenderModal = () => {
    if (renderVideoUrl) {
      URL.revokeObjectURL(renderVideoUrl);
    }
    setRenderSnapshot(null);
    setRenderVideoUrl(null);
  };

  const handleGenerated2DTo3D = (payload: {
    project: Partial<ConstructionProject>;
    bimModel: BimModelData;
    rabItems: RabItem[];
    scheduleTasks: ScheduleTask[];
  }) => {
    const nextProject: ConstructionProject = {
      ...project,
      ...payload.project,
    };
    setProject(nextProject);
    setBimModel(payload.bimModel);
    setRabItems(payload.rabItems);
    setScheduleTasks(payload.scheduleTasks);
    sendWs({ type: 'bim:patch', bimModel: payload.bimModel });
    sendWs({ type: 'rab:patch', rabItems: payload.rabItems });
    sendWs({ type: 'schedule:patch', scheduleTasks: payload.scheduleTasks });
  };

  const handlePushAnnotation = (ann: ProjectAnnotation) => {
    const next = [ann, ...annotations];
    setAnnotations(next);
    sendWs({ type: 'annotation:patch', annotations: next });
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      // User closed popup or blocked
    }
  };

  const handleSaveToCloud = async () => {
    if (!user) return;
    setCloudSaving(true);
    try {
      const uid = user.uid;
      const syncedProj: ConstructionProject = {
        ...project,
        ownerId: uid,
        ownerName: user.displayName || displayName,
        estimatedCostIdr: totalRabIdr,
      };
      await saveProjectToCloud(
        uid,
        user.displayName || displayName,
        syncedProj,
        bimModel,
        rabItems,
        scheduleTasks,
        annotations
      );
      setProject(syncedProj);
      setCloudSubscribedId(syncedProj.id);
      setLastSyncedAt(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      const list = await listUserProjects(uid);
      setCloudProjects(list);
    } finally {
      setCloudSaving(false);
    }
  };

  const handleJoinRoom = async (roomId: string, role: 'Arsitek' | 'Sipil' | 'MEP') => {
    if (user) {
      const joined = await joinSharedCloudProject(user.uid, displayName, role, roomId);
      if (joined) {
        setProject(joined);
        setCloudSubscribedId(joined.id);
        return;
      }
    }
    setProject((p) => ({ ...p, id: roomId }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Arsiteka BIM
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    sendWs({ type: 'presence:update', activeTab: tab.id });
                  }}
                  className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-blue-700 border-blue-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setCollabInitialView('collab');
                setCollabOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Cloud className="w-3.5 h-3.5" />
              {user ? 'Sync & Tim' : 'Cloud & Kolaborasi'}
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Menu navigasi"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-2 flex flex-col gap-1">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 ${
                    activeTab === tab.id ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Workspace Context Strip */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-900">{project.title}</span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="text-slate-600">{project.buildingType}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {project.totalAreaM2.toFixed(1)} m²
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Estimasi RAB:</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatIdr(totalRabIdr)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Progres Jadwal:</span>
              <span className="font-mono tabular-nums font-semibold text-blue-700">
                {weightedProgressPct}%
              </span>
            </div>
            <button
              onClick={() => {
                setCollabInitialView('collab');
                setCollabOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-700 font-medium"
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {roomConnected ? `${peers.length + 1} Aktif di Ruang` : 'Kolaborasi'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {activeTab === 'studio' && (
          <>
            <BimViewport3D
              bimModel={bimModel}
              lightingPreset={project.lightingPreset}
              onChangeLighting={handleLightingChange}
              facadeMotif={activeMotif}
              onChangeFacadeMotif={handleFacadeMotifChange}
              roofFinish={activeRoof}
              onChangeRoofFinish={handleRoofFinishChange}
              renderEngine={renderEngine}
              onChangeRenderEngine={setRenderEngine}
              annotations={annotations}
              peers={peers}
              onInstantRender={handleOpenInstantSnapshot}
              onInstantVideo={handleOpenInstantVideo}
              onCursorBroadcast={(pos) => sendWs({ type: 'presence:update', activeTab, cursor: pos })}
            />

            <FloorplanAndDesignPanel
              ownerId={user?.uid || 'local_studio'}
              projectId={project.id}
              bimModel={bimModel}
              facadeMotif={activeMotif}
              roofFinish={activeRoof}
              lightingPreset={project.lightingPreset}
              onNavigateTab={(tab) => {
                setActiveTab(tab);
                sendWs({ type: 'presence:update', activeTab: tab });
              }}
              onGenerated={handleGenerated2DTo3D}
              onApplyDesign={handleApplyDesign}
            />
          </>
        )}

        {activeTab === 'rab' && (
          <RabManagerPanel
            items={rabItems}
            ownerId={user?.uid || 'local_studio'}
            onChangeItems={handleRabChange}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleGanttPanel
            tasks={scheduleTasks}
            ownerId={user?.uid || 'local_studio'}
            onChangeTasks={handleScheduleChange}
          />
        )}

        {activeTab === 'consultant' && (
          <AiConsultantPanel
            project={project}
            bimModel={bimModel}
            rabItems={rabItems}
          />
        )}

        {activeTab === 'shopdrawing' && (
          <ShopdrawingReviewPanel
            authorId={user?.uid || 'local_studio'}
            authorName={displayName}
            onPushAnnotation={handlePushAnnotation}
          />
        )}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>Arsiteka BIM — Sipil, Arsitektur & MEP Terpadu</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>Standar Referensi SNI · PUIL · ASHRAE · Fitur AI Desain Gratis</span>
            <button
              onClick={() => {
                setCollabInitialView('github_pages');
                setCollabOpen(true);
              }}
              className="font-medium text-blue-700 hover:text-blue-800 hover:underline"
            >
              Publikasi GitHub Pages
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {(renderSnapshot || renderVideoUrl) && (
        <InstantRenderModal
          snapshotUrl={renderSnapshot}
          videoUrl={renderVideoUrl}
          lightingPreset={project.lightingPreset}
          initialEngine={renderModalEngine}
          style={project.materialStyle}
          projectTitle={project.title}
          onClose={handleCloseRenderModal}
        />
      )}

      <CollabModal
        open={collabOpen}
        initialView={collabInitialView}
        onClose={() => setCollabOpen(false)}
        user={user}
        onGoogleLogin={handleGoogleLogin}
        onLogout={() => signOut(auth)}
        cloudSaving={cloudSaving}
        lastSyncedAt={lastSyncedAt}
        onSaveToCloud={handleSaveToCloud}
        cloudProjects={cloudProjects}
        activeProject={project}
        bimModel={bimModel}
        rabItems={rabItems}
        scheduleTasks={scheduleTasks}
        latestRenderSnapshot={latestRenderSnapshot}
        onSelectProject={(cp) => {
          setProject(cp);
          setCloudSubscribedId(cp.id);
          setCollabOpen(false);
        }}
        onJoinRoom={handleJoinRoom}
        peers={peers}
        roomConnected={roomConnected}
        isStaticHost={isStaticHost}
        displayName={displayName}
        discipline={discipline}
        onChangeIdentity={(name, disc) => {
          setDisplayName(name);
          setDiscipline(disc);
        }}
        chatMessages={chatMessages}
        onSendChat={(text) =>
          sendWs({
            type: 'chat:message',
            id: `msg_${Date.now()}`,
            authorName: displayName,
            discipline,
            text,
          })
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
