import type {
  BimModelData,
  ConstructionProject,
  ProjectAnnotation,
  RabItem,
  ScheduleTask,
} from '../types/bim';

export const SAMPLE_FLOORPLAN_URL = '/src/assets/images/sample_floorplan_2d_1797300040406.jpg';
export const SAMPLE_SHOPDRAWING_URL = '/src/assets/images/sample_shopdrawing_mep_1797300042587.jpg';
export const SAMPLE_SHOWCASE_URL = '/src/assets/images/sample_villa_showcase_1797300040686.jpg';

export const DEFAULT_PROJECT: ConstructionProject = {
  id: 'villa_tropis_mandala_01',
  ownerId: 'local_studio',
  ownerName: 'Studio Arsiteka',
  title: 'Villa Tropis Minimalis 18.5 × 10.8m',
  description: 'Model hunian tropis modern terpadu lengkap dengan grid struktur beton K-300, sistem MEP plumbing & HVAC, serta RAB berbasis SNI.',
  buildingType: 'Hunian Tropis 1 Lantai',
  totalAreaM2: 199.8,
  estimatedCostIdr: 1384500000,
  durationWeeks: 16,
  status: 'active',
  shareCode: 'VTM2026',
  lightingPreset: 'golden_hour',
  materialStyle: 'Beton Ekspos, Kayu Jati & Kaca Low-E',
};

export const DEFAULT_BIM_MODEL: BimModelData = {
  projectId: 'villa_tropis_mandala_01',
  updatedBy: 'local_studio',
  widthM: 18.5,
  depthM: 10.8,
  wallHeightM: 3.5,
  floors: 1,
  palette: {
    wallColor: '#f1efe9',
    trimColor: '#262b33',
    roofColor: '#2d333d',
    woodTone: '#9a683a',
    floorAccent: '#d6cfc4',
  },
  rooms: [
    { id: 'r_master', name: 'Kamar Tidur Utama', type: 'bedroom', x: -5.4, z: 2.6, width: 7.4, depth: 5.2, floor: 1, floorFinish: 'oak_wood' },
    { id: 'r_bath_1', name: 'Kamar Mandi Utama', type: 'bathroom', x: -7.1, z: -1.1, width: 4.0, depth: 2.2, floor: 1, floorFinish: 'ceramic_tile' },
    { id: 'r_bed_2', name: 'Kamar Tidur 2', type: 'bedroom', x: -5.4, z: -3.7, width: 7.4, depth: 3.0, floor: 1, floorFinish: 'oak_wood' },
    { id: 'r_bath_2', name: 'Kamar Mandi Tamu', type: 'bathroom', x: -0.7, z: -3.2, width: 2.0, depth: 3.8, floor: 1, floorFinish: 'ceramic_tile' },
    { id: 'r_kitchen', name: 'Dapur & Ruang Makan', type: 'kitchen', x: 2.2, z: -2.6, width: 3.8, depth: 5.2, floor: 1, floorFinish: 'marble' },
    { id: 'r_living', name: 'Ruang Tamu & Keluarga', type: 'living', x: 6.4, z: -2.6, width: 5.2, depth: 5.2, floor: 1, floorFinish: 'marble' },
    { id: 'r_bed_3', name: 'Ruang Kerja / Tidur 3', type: 'office', x: 0.4, z: 2.6, width: 4.2, depth: 5.2, floor: 1, floorFinish: 'oak_wood' },
    { id: 'r_terrace', name: 'Teras Dek Kayu', type: 'terrace', x: 5.8, z: 2.8, width: 6.4, depth: 4.8, floor: 1, floorFinish: 'deck_timber' },
  ],
  walls: [
    // Perimeter walls
    {
      id: 'w_north', x1: -9.1, z1: -5.2, x2: 9.0, z2: -5.2, height: 3.5, thickness: 0.2, floor: 1, isExterior: true,
      openings: [
        { type: 'window', offsetRatio: 0.2, width: 2.2, height: 1.6, sillHeight: 0.9 },
        { type: 'window', offsetRatio: 0.6, width: 1.8, height: 1.2, sillHeight: 1.1 },
        { type: 'window', offsetRatio: 0.85, width: 2.6, height: 2.2, sillHeight: 0.5 },
      ],
    },
    {
      id: 'w_west', x1: -9.1, z1: -5.2, x2: -9.1, z2: 5.2, height: 3.5, thickness: 0.2, floor: 1, isExterior: true,
      openings: [{ type: 'window', offsetRatio: 0.72, width: 2.0, height: 1.8, sillHeight: 0.8 }],
    },
    {
      id: 'w_south_left', x1: -9.1, z1: 5.2, x2: 2.5, z2: 5.2, height: 3.5, thickness: 0.2, floor: 1, isExterior: true,
      openings: [
        { type: 'window', offsetRatio: 0.3, width: 2.4, height: 1.9, sillHeight: 0.6 },
        { type: 'window', offsetRatio: 0.78, width: 2.0, height: 1.9, sillHeight: 0.6 },
      ],
    },
    {
      id: 'w_east_top', x1: 9.0, z1: -5.2, x2: 9.0, z2: 0.2, height: 3.5, thickness: 0.2, floor: 1, isExterior: true,
      openings: [{ type: 'window', offsetRatio: 0.5, width: 2.4, height: 2.2, sillHeight: 0.5 }],
    },
    // Interior partitions
    {
      id: 'w_living_terrace', x1: 2.5, z1: 0.2, x2: 9.0, z2: 0.2, height: 3.5, thickness: 0.18, floor: 1, isExterior: true,
      openings: [{ type: 'sliding_glass', offsetRatio: 0.52, width: 4.4, height: 2.6, sillHeight: 0.0 }],
    },
    {
      id: 'w_terrace_divider', x1: 2.5, z1: 0.2, x2: 2.5, z2: 5.2, height: 3.5, thickness: 0.18, floor: 1, isExterior: true,
      openings: [{ type: 'door', offsetRatio: 0.45, width: 1.1, height: 2.3, sillHeight: 0 }],
    },
    {
      id: 'w_hall_south', x1: -9.1, z1: 0.0, x2: 2.5, z2: 0.0, height: 3.5, thickness: 0.15, floor: 1, isExterior: false,
      openings: [
        { type: 'door', offsetRatio: 0.28, width: 1.0, height: 2.3, sillHeight: 0 },
        { type: 'door', offsetRatio: 0.75, width: 1.0, height: 2.3, sillHeight: 0 },
      ],
    },
    {
      id: 'w_master_east', x1: -1.7, z1: 0.0, x2: -1.7, z2: 5.2, height: 3.5, thickness: 0.15, floor: 1, isExterior: false,
    },
    {
      id: 'w_kitchen_west', x1: 0.3, z1: -5.2, x2: 0.3, z2: 0.0, height: 3.5, thickness: 0.15, floor: 1, isExterior: false,
      openings: [{ type: 'door', offsetRatio: 0.8, width: 0.9, height: 2.2, sillHeight: 0 }],
    },
    {
      id: 'w_bath1_south', x1: -9.1, z1: -2.2, x2: -1.7, z2: -2.2, height: 3.5, thickness: 0.15, floor: 1, isExterior: false,
      openings: [{ type: 'door', offsetRatio: 0.65, width: 0.85, height: 2.2, sillHeight: 0 }],
    },
  ],
  columns: [
    { id: 'c1', x: -9.1, z: -5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c2', x: -1.7, z: -5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c3', x: 2.5, z: -5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c4', x: 9.0, z: -5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c5', x: -9.1, z: 0.0, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c6', x: -1.7, z: 0.0, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c7', x: 2.5, z: 0.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c8', x: 9.0, z: 0.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c9', x: -9.1, z: 5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c10', x: -1.7, z: 5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c11', x: 2.5, z: 5.2, width: 0.35, depth: 0.35, height: 3.6, floor: 1, material: 'concrete' },
    { id: 'c12', x: 9.0, z: 5.2, width: 0.3, depth: 0.3, height: 3.6, floor: 1, material: 'steel_hbeam' },
  ],
  beams: [
    { id: 'b1', x1: -9.1, z1: -5.2, x2: 9.0, z2: -5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b2', x1: -9.1, z1: 0.0, x2: 9.0, z2: 0.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b3', x1: -9.1, z1: 5.2, x2: 9.0, z2: 5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b4', x1: -9.1, z1: -5.2, x2: -9.1, z2: 5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b5', x1: -1.7, z1: -5.2, x2: -1.7, z2: 5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b6', x1: 2.5, z1: -5.2, x2: 2.5, z2: 5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
    { id: 'b7', x1: 9.0, z1: -5.2, x2: 9.0, z2: 5.2, width: 0.25, depth: 0.45, y: 3.45, floor: 1 },
  ],
  mepSystems: [
    {
      id: 'mep_clean_1',
      system: 'plumbing_clean',
      label: 'Pipa Air Bersih PPR Ø25mm (Sumber PDAM -> KM & Dapur)',
      diameterMm: 28,
      points: [
        { x: -8.6, y: 0.3, z: -4.8 },
        { x: -8.6, y: 3.05, z: -4.8 },
        { x: -7.2, y: 3.05, z: -1.2 },
        { x: -0.8, y: 3.05, z: -3.6 },
        { x: 2.2, y: 3.05, z: -4.4 },
        { x: 2.2, y: 0.9, z: -4.4 },
      ],
    },
    {
      id: 'mep_waste_1',
      system: 'plumbing_waste',
      label: 'Pipa Air Kotor PVC AW Ø110mm Slope 1:100',
      diameterMm: 110,
      points: [
        { x: -7.0, y: -0.25, z: -1.0 },
        { x: -0.7, y: -0.32, z: -3.2 },
        { x: 2.0, y: -0.38, z: -4.6 },
        { x: 9.4, y: -0.45, z: -4.6 },
      ],
    },
    {
      id: 'mep_elec_1',
      system: 'electrical',
      label: 'Tray Kabel NYM 3x2.5mm² & Panel MCB Utama 5500VA',
      diameterMm: 32,
      points: [
        { x: 2.2, y: 1.6, z: -0.3 },
        { x: 2.2, y: 3.18, z: -0.3 },
        { x: 6.4, y: 3.18, z: -2.6 },
        { x: -5.4, y: 3.18, z: 2.6 },
        { x: -5.4, y: 3.18, z: -3.7 },
      ],
    },
    {
      id: 'mep_hvac_1',
      system: 'hvac',
      label: 'Jalur Pipa Refrigerant & Ducting Exhaust Split Duct 2.5 PK',
      diameterMm: 160,
      points: [
        { x: 8.8, y: 2.95, z: -4.6 },
        { x: 6.2, y: 2.95, z: -2.8 },
        { x: 2.2, y: 2.95, z: -2.8 },
        { x: -5.4, y: 2.95, z: 2.6 },
      ],
    },
  ],
};

export const DEFAULT_RAB_ITEMS: RabItem[] = [
  { id: 'rab_1', ownerId: 'local_studio', category: 'Persiapan', code: 'A.1.1', name: 'Pembersihan Lahan, Bouwplank & Pengukuran Bowplank', unit: 'm2', volume: 240, unitPriceIdr: 85000, totalPriceIdr: 20400000 },
  { id: 'rab_2', ownerId: 'local_studio', category: 'Persiapan', code: 'A.1.2', name: 'Direksi Keet, Gudang Material & Pagar Proyek Sementara', unit: 'ls', volume: 1, unitPriceIdr: 18500000, totalPriceIdr: 18500000 },
  { id: 'rab_3', ownerId: 'local_studio', category: 'Struktur', code: 'B.2.1', name: 'Pondasi Footplate & Sloof Beton Bertulang K-300', unit: 'm3', volume: 28.5, unitPriceIdr: 4850000, totalPriceIdr: 138225000 },
  { id: 'rab_4', ownerId: 'local_studio', category: 'Struktur', code: 'B.2.2', name: 'Kolom Utama 35x35cm & Balok Struktur Beton K-300', unit: 'm3', volume: 34.2, unitPriceIdr: 5450000, totalPriceIdr: 186390000 },
  { id: 'rab_5', ownerId: 'local_studio', category: 'Struktur', code: 'B.2.3', name: 'Rangka Atap Baja WF & Dak Beton Waterproofing', unit: 'm2', volume: 215, unitPriceIdr: 720000, totalPriceIdr: 154800000 },
  { id: 'rab_6', ownerId: 'local_studio', category: 'Arsitektur', code: 'C.3.1', name: 'Pasangan Dinding Bata Ringan AAC 10cm + Plester Aci', unit: 'm2', volume: 340, unitPriceIdr: 345000, totalPriceIdr: 117300000 },
  { id: 'rab_7', ownerId: 'local_studio', category: 'Arsitektur', code: 'C.3.2', name: 'Lantai Marmer Lokal, Parket Kayu & Dek Kayu Ulin Teras', unit: 'm2', volume: 199.8, unitPriceIdr: 980000, totalPriceIdr: 195804000 },
  { id: 'rab_8', ownerId: 'local_studio', category: 'Arsitektur', code: 'C.3.3', name: 'Kusen Aluminium YKK & Kaca Tempered Low-E 10mm + Pintu Jati', unit: 'unit', volume: 16, unitPriceIdr: 11250000, totalPriceIdr: 180000000 },
  { id: 'rab_9', ownerId: 'local_studio', category: 'Arsitektur', code: 'C.3.4', name: 'Plafon Gypsum & Plafon Kayu Lambersering Jati Eksterior + Cat', unit: 'm2', volume: 210, unitPriceIdr: 410000, totalPriceIdr: 86100000 },
  { id: 'rab_10', ownerId: 'local_studio', category: 'MEP', code: 'D.4.1', name: 'Instalasi Listrik NYM/NYY, Panel MCB, Grounding & Downlight LED', unit: 'titik', volume: 68, unitPriceIdr: 1450000, totalPriceIdr: 98600000 },
  { id: 'rab_11', ownerId: 'local_studio', category: 'MEP', code: 'D.4.2', name: 'Sistem Plumbing Air Bersih PPR, Air Kotor PVC AW & Bio-Septic', unit: 'ls', volume: 1, unitPriceIdr: 78500000, totalPriceIdr: 78500000 },
  { id: 'rab_12', ownerId: 'local_studio', category: 'MEP', code: 'D.4.3', name: 'Sistem Tata Udara AC Inverter, Ducting Exhaust & Pompa Booster', unit: 'unit', volume: 5, unitPriceIdr: 21976200, totalPriceIdr: 109881000 },
];

export const DEFAULT_SCHEDULE_TASKS: ScheduleTask[] = [
  { id: 'sch_1', ownerId: 'local_studio', title: 'Mobilisasi, Pengukuran & Bouwplank', discipline: 'Persiapan', startWeek: 1, durationWeeks: 2, progress: 100, weightPct: 6, status: 'done' },
  { id: 'sch_2', ownerId: 'local_studio', title: 'Galian Tanah, Pondasi Footplate & Sloof', discipline: 'Struktur', startWeek: 2, durationWeeks: 3, progress: 100, weightPct: 16, status: 'done' },
  { id: 'sch_3', ownerId: 'local_studio', title: 'Pengecoran Kolom, Balok Struktur & Rangka Atap', discipline: 'Struktur', startWeek: 5, durationWeeks: 4, progress: 75, weightPct: 24, status: 'in_progress' },
  { id: 'sch_4', ownerId: 'local_studio', title: 'Pasangan Dinding Bata Ringan & Plesteran', discipline: 'Arsitektur', startWeek: 7, durationWeeks: 3, progress: 40, weightPct: 14, status: 'in_progress' },
  { id: 'sch_5', ownerId: 'local_studio', title: 'Rough-In Plumbing, Pipa AC & Conduit Listrik', discipline: 'MEP', startWeek: 8, durationWeeks: 3, progress: 30, weightPct: 12, status: 'in_progress' },
  { id: 'sch_6', ownerId: 'local_studio', title: 'Pemasangan Kusen Aluminium, Kaca & Plafon', discipline: 'Arsitektur', startWeek: 10, durationWeeks: 3, progress: 0, weightPct: 12, status: 'planned' },
  { id: 'sch_7', ownerId: 'local_studio', title: 'Lantai Marmer, Parket, Sanitair & Armatur MEP', discipline: 'MEP', startWeek: 12, durationWeeks: 3, progress: 0, weightPct: 10, status: 'planned' },
  { id: 'sch_8', ownerId: 'local_studio', title: 'Testing Commissioning, Pengecatan & Serah Terima', discipline: 'Arsitektur', startWeek: 15, durationWeeks: 2, progress: 0, weightPct: 6, status: 'planned' },
];

export const DEFAULT_ANNOTATIONS: ProjectAnnotation[] = [
  {
    id: 'ann_1',
    authorId: 'local_studio',
    authorName: 'AI Konsultan MEP',
    discipline: 'MEP',
    severity: 'warning',
    targetType: 'bim3d',
    title: 'Koordinasi Tinggi Plafon Dapur & Ducting Exhaust',
    detail: 'Jalur pipa HVAC & air bersih di zona dapur melintas pada elevasi +3.05m, mendekati soffit balok B2 (+3.22m).',
    recommendation: 'Turunkan elevasi plafon gypsum dapur ke +2.90m atau gunakan sleeve PVC Ø125mm terpasang sebelum pengecoran balok.',
    x: 2.2,
    y: 3.05,
    z: -3.2,
    resolved: false,
  },
  {
    id: 'ann_2',
    authorId: 'local_studio',
    authorName: 'AI Konsultan Struktur',
    discipline: 'Struktur',
    severity: 'info',
    targetType: 'bim3d',
    title: 'Bentang Balok Ruang Tamu (6.5m)',
    detail: 'Bentang antara As C dan D mencapai 6.5m pada area Ruang Tamu & Teras.',
    recommendation: 'Pastikan dimensi balok induk B2 minimal 25/50cm dengan tulangan tarik 4D16 dan sengkang D10-100 di tumpuan (SNI 2847:2019).',
    x: 5.8,
    y: 3.45,
    z: 0.2,
    resolved: false,
  },
];
