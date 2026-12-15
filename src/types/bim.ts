export type Discipline = 'Arsitek' | 'Sipil' | 'MEP' | 'Kontraktor' | 'Owner';
export type WorkCategory = 'Persiapan' | 'Struktur' | 'Arsitektur' | 'MEP';
export type LightingPreset = 'golden_hour' | 'daylight_studio' | 'evening_warm' | 'overcast_soft';
export type FacadeMotif =
  | 'stone_teak'
  | 'board_concrete'
  | 'brick_terracotta'
  | 'travertine_minimal'
  | 'slate_charcoal'
  | 'wood_cladding'
  | 'marble_fluted'
  | 'white_stucco';
export type FloorFinish =
  | 'marble'
  | 'nero_marble'
  | 'oak_wood'
  | 'walnut_wood'
  | 'herringbone_oak'
  | 'ceramic_tile'
  | 'granite_matte'
  | 'concrete'
  | 'deck_timber';
export type RoofFinish = 'standing_seam' | 'terracotta_tile' | 'shingle_dark' | 'concrete_deck';
export type RenderEngine = 'lumion' | 'vray' | 'archviz';
export type WorkspaceTab = 'studio' | 'rab' | 'schedule' | 'consultant' | 'shopdrawing';

export interface BimRoom {
  id: string;
  name: string;
  type: 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'terrace' | 'corridor' | 'office';
  x: number;
  z: number;
  width: number;
  depth: number;
  floor: number;
  floorFinish: FloorFinish;
}

export interface BimWall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  thickness: number;
  floor: number;
  isExterior: boolean;
  openings?: Array<{
    type: 'door' | 'window' | 'sliding_glass';
    offsetRatio: number; // 0.1 to 0.9 along wall
    width: number;
    height: number;
    sillHeight: number;
  }>;
}

export interface BimColumn {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  floor: number;
  material: 'concrete' | 'steel_hbeam';
}

export interface BimBeam {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  depth: number;
  y: number;
  floor: number;
}

export interface BimMepElement {
  id: string;
  system: 'plumbing_clean' | 'plumbing_waste' | 'electrical' | 'hvac';
  label: string;
  points: Array<{ x: number; y: number; z: number }>;
  diameterMm: number;
}

export interface BimPalette {
  wallColor: string;
  trimColor: string;
  roofColor: string;
  woodTone: string;
  floorAccent: string;
}

export interface BimModelData {
  projectId: string;
  updatedBy: string;
  widthM: number;
  depthM: number;
  wallHeightM: number;
  floors: number;
  facadeMotif?: FacadeMotif;
  roofFinish?: RoofFinish;
  palette?: BimPalette;
  rooms: BimRoom[];
  walls: BimWall[];
  columns: BimColumn[];
  beams: BimBeam[];
  mepSystems: BimMepElement[];
}

export interface RabItem {
  id: string;
  ownerId: string;
  category: WorkCategory;
  code: string;
  name: string;
  unit: string;
  volume: number;
  unitPriceIdr: number;
  totalPriceIdr: number;
}

export interface ScheduleTask {
  id: string;
  ownerId: string;
  title: string;
  discipline: WorkCategory;
  startWeek: number;
  durationWeeks: number;
  progress: number;
  weightPct: number;
  status: 'planned' | 'in_progress' | 'done';
}

export interface ProjectAnnotation {
  id: string;
  authorId: string;
  authorName: string;
  discipline: 'Struktur' | 'Arsitek' | 'MEP' | 'Umum';
  severity: 'critical' | 'warning' | 'info';
  targetType: 'bim3d' | 'shopdrawing';
  title: string;
  detail: string;
  recommendation?: string;
  x: number;
  y: number;
  z: number;
  resolved: boolean;
  createdAt?: string;
}

export interface ConstructionProject {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description?: string;
  buildingType: string;
  totalAreaM2: number;
  estimatedCostIdr: number;
  durationWeeks: number;
  status: 'draft' | 'active' | 'review' | 'completed';
  shareCode: string;
  lightingPreset: LightingPreset;
  facadeMotif?: FacadeMotif;
  materialStyle: string;
}

export interface CollaboratorPresence {
  clientId: string;
  name: string;
  discipline: Discipline;
  color: string;
  activeTab: WorkspaceTab;
  cursor?: { x: number; y: number; z: number };
  lastSeen: number;
}

export interface ShopdrawingFinding {
  id: string;
  discipline: 'Struktur' | 'Arsitek' | 'MEP';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  recommendation: string;
  standardRef: string;
  xPct: number;
  yPct: number;
}

export interface ShopdrawingReviewResult {
  drawingTitle: string;
  overallStatus: 'Layak Konstruksi' | 'Perlu Revisi Minor' | 'Kritis - Perlu Perbaikan';
  summary: string;
  findings: ShopdrawingFinding[];
}

export interface ConsultantMessage {
  id: string;
  role: 'user' | 'assistant';
  discipline: 'Semua' | 'Struktur' | 'Arsitektur' | 'MEP';
  content: string;
  highlights?: Array<{ label: string; value: string; status: 'ok' | 'warn' | 'critical' }>;
  timestamp: string;
}
