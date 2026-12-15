import React, { useState } from 'react';
import {
  Building2,
  Download,
  FileCheck2,
  Film,
  Home,
  Image as ImageIcon,
  Loader2,
  MessageSquareCode,
  Palette,
  RefreshCw,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { SAMPLE_FLOORPLAN_URL, SAMPLE_SHOWCASE_URL } from '../data/defaultProject';
import type {
  BimModelData,
  ConstructionProject,
  FacadeMotif,
  FloorFinish,
  LightingPreset,
  RabItem,
  RenderEngine,
  RoofFinish,
  ScheduleTask,
  WorkspaceTab,
} from '../types/bim';

interface FloorplanGeneratorCardProps {
  onGenerated: (payload: {
    project: Partial<ConstructionProject>;
    bimModel: BimModelData;
    rabItems: RabItem[];
    scheduleTasks: ScheduleTask[];
  }) => void;
  ownerId: string;
  projectId: string;
}

async function fetchUrlAsDataUrl(url: string): Promise<{ dataUrl: string; mimeType: string }> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ dataUrl: String(reader.result), mimeType: blob.type || 'image/jpeg' });
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

const MOTIF_OPTIONS: Array<{ id: FacadeMotif; label: string }> = [
  { id: 'stone_teak', label: 'Batu Andesit & Jati' },
  { id: 'board_concrete', label: 'Beton Ekspos Serat' },
  { id: 'brick_terracotta', label: 'Bata Terakota' },
  { id: 'travertine_minimal', label: 'Travertine Minimalis' },
  { id: 'slate_charcoal', label: 'Batu Sabak Gelap' },
  { id: 'wood_cladding', label: 'Kisi Kayu Ulin' },
  { id: 'marble_fluted', label: 'Marmer Fluted Putih' },
  { id: 'white_stucco', label: 'Stucco Minimalis' },
];

const VALID_MOTIFS: FacadeMotif[] = MOTIF_OPTIONS.map((m) => m.id);

const FLOOR_OPTIONS: Array<{ id: FloorFinish; label: string }> = [
  { id: 'marble', label: 'Marmer Calacatta' },
  { id: 'nero_marble', label: 'Marmer Nero Hitam' },
  { id: 'oak_wood', label: 'Parket Oak Terang' },
  { id: 'walnut_wood', label: 'Parket Walnut Tua' },
  { id: 'herringbone_oak', label: 'Parquet Herringbone' },
  { id: 'ceramic_tile', label: 'Terrazzo Geometris' },
  { id: 'granite_matte', label: 'Granit Matte Abu' },
  { id: 'deck_timber', label: 'Dek Kayu Tropis' },
];

const VALID_FLOORS: FloorFinish[] = [
  'marble',
  'nero_marble',
  'oak_wood',
  'walnut_wood',
  'herringbone_oak',
  'ceramic_tile',
  'granite_matte',
  'concrete',
  'deck_timber',
];

const ROOF_OPTIONS: Array<{ id: RoofFinish; label: string }> = [
  { id: 'standing_seam', label: 'Zincalume Seam' },
  { id: 'terracotta_tile', label: 'Genteng Terakota' },
  { id: 'shingle_dark', label: 'Sirap Aspal Gelap' },
  { id: 'concrete_deck', label: 'Dak Beton Flat' },
];

const VALID_ROOFS: RoofFinish[] = ROOF_OPTIONS.map((r) => r.id);

const LIGHTING_OPTIONS: Array<{ id: LightingPreset; label: string }> = [
  { id: 'golden_hour', label: 'Golden Hour' },
  { id: 'daylight_studio', label: 'Siang Studio' },
  { id: 'evening_warm', label: 'Malam Hangat' },
  { id: 'overcast_soft', label: 'Softbox Mendung' },
];

export const FloorplanAndDesignPanel: React.FC<
  FloorplanGeneratorCardProps & {
    bimModel: BimModelData;
    facadeMotif: FacadeMotif;
    roofFinish: RoofFinish;
    lightingPreset: LightingPreset;
    onNavigateTab: (tab: WorkspaceTab) => void;
    onApplyDesign: (updates: {
      palette?: BimModelData['palette'];
      facadeMotif?: FacadeMotif;
      primaryFloorFinish?: FloorFinish;
      roofFinish?: RoofFinish;
      lightingPreset?: LightingPreset;
      styleName?: string;
    }) => void;
  }
> = ({
  onGenerated,
  ownerId,
  projectId,
  bimModel,
  facadeMotif,
  roofFinish,
  lightingPreset,
  onNavigateTab,
  onApplyDesign,
}) => {
  const [floorplanPreview, setFloorplanPreview] = useState<string>(SAMPLE_FLOORPLAN_URL);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [projectName, setProjectName] = useState('Villa Tropis Modern');
  const [floors, setFloors] = useState(1);
  const [style, setStyle] = useState('Modern Tropis Minimalis');
  const [notes, setNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Custom Design Chooser & Free AI Design Assistant state
  const [preferredFloor, setPreferredFloor] = useState<FloorFinish>('marble');
  const [designPrompt, setDesignPrompt] = useState('');
  const [designLoading, setDesignLoading] = useState(false);
  const [designResult, setDesignResult] = useState<{
    styleName: string;
    designNotes: string;
    materialSpecs: string[];
  } | null>(null);

  const handleUpload2D = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMimeType(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => setFloorplanPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleGenerateFrom2D = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      let base64 = floorplanPreview;
      let mime = mimeType;
      if (base64 && !base64.startsWith('data:')) {
        const converted = await fetchUrlAsDataUrl(base64);
        base64 = converted.dataUrl;
        mime = converted.mimeType;
      }

      const res = await fetch('/api/ai/floorplan-to-bim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: mime,
          projectName,
          floors,
          style,
          promptDescription: notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengonversi denah 2D.');

      const rabItems: RabItem[] = (data.rabItems || []).map((item: Partial<RabItem>, idx: number) => {
        const vol = Number(item.volume) || 1;
        const unitP = Number(item.unitPriceIdr) || 100000;
        const cat =
          item.category === 'Persiapan' ||
          item.category === 'Struktur' ||
          item.category === 'Arsitektur' ||
          item.category === 'MEP'
            ? item.category
            : 'Arsitektur';
        return {
          id: `rab_ai_${Date.now()}_${idx}`,
          ownerId,
          category: cat,
          code: item.code || `${cat[0]}.${idx + 1}`,
          name: item.name || 'Item Pekerjaan',
          unit: item.unit || 'ls',
          volume: vol,
          unitPriceIdr: unitP,
          totalPriceIdr: Math.round(vol * unitP),
        };
      });

      const scheduleTasks: ScheduleTask[] = (data.scheduleTasks || []).map(
        (t: Partial<ScheduleTask>, idx: number) => {
          const disc =
            t.discipline === 'Persiapan' ||
            t.discipline === 'Struktur' ||
            t.discipline === 'Arsitektur' ||
            t.discipline === 'MEP'
              ? t.discipline
              : 'Struktur';
          const prog = Math.min(100, Math.max(0, Number(t.progress) || 0));
          return {
            id: `sch_ai_${Date.now()}_${idx}`,
            ownerId,
            title: t.title || `Tahap ${idx + 1}`,
            discipline: disc,
            startWeek: Math.max(1, Number(t.startWeek) || idx + 1),
            durationWeeks: Math.max(1, Number(t.durationWeeks) || 2),
            weightPct: Math.max(1, Number(t.weightPct) || 10),
            progress: prog,
            status: prog === 100 ? 'done' : prog > 0 ? 'in_progress' : 'planned',
          };
        }
      );

      const totalCost = rabItems.reduce((acc, r) => acc + r.totalPriceIdr, 0);

      const nextMotif: FacadeMotif = VALID_MOTIFS.includes(data.bimModel?.facadeMotif)
        ? data.bimModel.facadeMotif
        : facadeMotif;
      const nextRoof: RoofFinish = VALID_ROOFS.includes(data.bimModel?.roofFinish)
        ? data.bimModel.roofFinish
        : roofFinish;

      const nextBim: BimModelData = {
        projectId,
        updatedBy: ownerId,
        widthM: Number(data.bimModel?.widthM) || 16,
        depthM: Number(data.bimModel?.depthM) || 10,
        wallHeightM: Number(data.bimModel?.wallHeightM) || 3.5,
        floors: Number(data.bimModel?.floors) || floors,
        facadeMotif: nextMotif,
        roofFinish: nextRoof,
        palette: data.bimModel?.palette || bimModel.palette,
        rooms: data.bimModel?.rooms || [],
        walls: data.bimModel?.walls || [],
        columns: data.bimModel?.columns || [],
        beams: data.bimModel?.beams || [],
        mepSystems: data.bimModel?.mepSystems || [],
      };

      onGenerated({
        project: {
          title: data.projectMeta?.title || projectName,
          buildingType: data.projectMeta?.buildingType || style,
          totalAreaM2: Number(data.projectMeta?.totalAreaM2) || nextBim.widthM * nextBim.depthM,
          durationWeeks: Number(data.projectMeta?.durationWeeks) || 16,
          materialStyle: data.projectMeta?.materialStyle || style,
          description: data.projectMeta?.summary || '',
          estimatedCostIdr: totalCost,
        },
        bimModel: nextBim,
        rabItems,
        scheduleTasks,
      });
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Gagal menghasilkan model 3D.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDesignAi = async (customPrompt?: string) => {
    const promptToUse = (customPrompt || designPrompt).trim() || `Desain ${facadeMotif} dengan lantai ${preferredFloor}`;
    setDesignLoading(true);
    try {
      const res = await fetch('/api/ai/design-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stylePrompt: promptToUse,
          preferredMotif: facadeMotif,
          preferredFloor,
          preferredLighting: lightingPreset,
          currentSummary: {
            widthM: bimModel.widthM,
            depthM: bimModel.depthM,
            rooms: bimModel.rooms.map((r) => r.name),
          },
        }),
      });
      if (!res.ok) throw new Error('API desain tidak tersedia di mode statis.');
      const data = await res.json();

      const validLighting: LightingPreset =
        data.lightingPreset === 'golden_hour' ||
        data.lightingPreset === 'daylight_studio' ||
        data.lightingPreset === 'evening_warm' ||
        data.lightingPreset === 'overcast_soft'
          ? data.lightingPreset
          : lightingPreset;

      const validMotif: FacadeMotif = VALID_MOTIFS.includes(data.facadeMotif)
        ? data.facadeMotif
        : facadeMotif;

      const validFloor: FloorFinish = VALID_FLOORS.includes(data.primaryFloorFinish)
        ? data.primaryFloorFinish
        : preferredFloor;

      const validRoof: RoofFinish = VALID_ROOFS.includes(data.roofFinish)
        ? data.roofFinish
        : roofFinish;

      setPreferredFloor(validFloor);

      onApplyDesign({
        palette: data.palette,
        facadeMotif: validMotif,
        primaryFloorFinish: validFloor,
        roofFinish: validRoof,
        lightingPreset: validLighting,
        styleName: data.styleName,
      });
      setDesignResult({
        styleName: data.styleName,
        designNotes: data.designNotes,
        materialSpecs: data.materialSpecs || [],
      });
    } catch {
      // Static GitHub Pages or temporary traffic fallback so design customization still applies instantaneously
      const fallbackStyle = customPrompt || `Konsep ${facadeMotif.replace('_', ' ')}`;
      onApplyDesign({
        facadeMotif,
        primaryFloorFinish: preferredFloor,
        roofFinish,
        lightingPreset,
        styleName: fallbackStyle,
      });
      setDesignResult({
        styleName: fallbackStyle,
        designNotes: 'Kombinasi material PBR (fasad, lantai, atap, pencahayaan) telah diterapkan langsung ke model 3D.',
        materialSpecs: [
          `Fasad: ${MOTIF_OPTIONS.find((m) => m.id === facadeMotif)?.label || facadeMotif}`,
          `Lantai Utama: ${FLOOR_OPTIONS.find((f) => f.id === preferredFloor)?.label || preferredFloor}`,
          `Atap: ${ROOF_OPTIONS.find((r) => r.id === roofFinish)?.label || roofFinish}`,
        ],
      });
    } finally {
      setDesignLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Visible Free AI Features Hub Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-blue-50 text-blue-700 shrink-0">
            <Wand2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Denah 2D → 3D + RAB & Jadwal</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Unggah denah 2D, AI otomatis membangun model BIM bebas clash, RAB SNI & Kurva-S.
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-teal-50 text-teal-700 shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Desain & Motif AI Gratis</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Pilih motif fasad batu/beton/bata, material lantai, dan atmosfer matahari sesuka Anda.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('consultant')}
          className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-3.5 flex items-start gap-3 transition-colors"
        >
          <div className="p-2 rounded-lg bg-amber-50 text-amber-700 shrink-0">
            <MessageSquareCode className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Konsultan Struktur, Arsitek & MEP</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Audit struktur beton SNI, utilitas MEP, hingga efisiensi biaya konstruksi otomatis.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('shopdrawing')}
          className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-3.5 flex items-start gap-3 transition-colors"
        >
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Koreksi Shopdrawing Real-Time</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Deteksi bentrokan gambar kerja (clash) dan rekomendasi perbaikan lengkap langsung pada denah.
            </p>
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 2D Floorplan -> 3D + RAB + Schedule */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Konversi Otomatis Denah 2D ke 3D, RAB & Jadwal
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unggah gambar denah 2D — AI mengekstrak ruang, struktur kolom/balok, jalur MEP ortogonal bebas clash, RAB SNI, dan Kurva-S.
              </p>
            </div>
            <label className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer flex items-center gap-1.5 whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Pilih Denah 2D
              <input type="file" accept="image/*" onChange={handleUpload2D} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
            <div className="sm:col-span-5 border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col">
              <img
                src={floorplanPreview}
                alt="Pratinjau Denah 2D"
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover bg-white"
              />
              <div className="p-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600 bg-white">
                <span>Denah 2D Aktif</span>
                <button
                  type="button"
                  onClick={() => {
                    setFloorplanPreview(SAMPLE_FLOORPLAN_URL);
                    setMimeType('image/jpeg');
                  }}
                  className="text-blue-700 hover:underline font-medium"
                >
                  Pakai Sampel
                </button>
              </div>
            </div>

            <div className="sm:col-span-7 flex flex-col justify-between gap-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nama Proyek
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Jumlah Lantai
                  </label>
                  <select
                    value={floors}
                    onChange={(e) => setFloors(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={1}>1 Lantai</option>
                    <option value={2}>2 Lantai</option>
                    <option value={3}>3 Lantai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Gaya & Spesifikasi Bangunan
                </label>
                <input
                  type="text"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan tambahan (misal: tambah rooftop atau kolam renang)..."
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <button
                type="button"
                onClick={handleGenerateFrom2D}
                disabled={generating}
                className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menghasilkan 3D, Struktur, MEP, RAB & Jadwal...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    Generate 3D, RAB & Jadwal Otomatis (AI Gratis)
                  </>
                )}
              </button>
            </div>
          </div>

          {genError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-700">
              <span>{genError}</span>
              <button
                type="button"
                onClick={handleGenerateFrom2D}
                disabled={generating}
                className="px-2.5 py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white font-medium flex items-center gap-1 shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                Coba Lagi
              </button>
            </div>
          )}
        </div>

        {/* Custom Architectural Design Studio & Free AI Assistant */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Pilihan Desain & Pustaka Material PBR (AI Gratis)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih dari 8 motif fasad, 8 lantai PBR, 4 atap, dan atmosfer cahaya atau deskripsikan konsep Anda.
                </p>
              </div>
              <Sparkles className="w-4 h-4 text-blue-700 shrink-0" />
            </div>

            {/* Direct Interactive Design Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[11px] font-medium text-slate-600 mb-1.5 flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> Motif Dinding & Fasad (8 Pilihan)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOTIF_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onApplyDesign({ facadeMotif: m.id })}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors border truncate ${
                        facadeMotif === m.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="text-[11px] font-medium text-slate-600 mt-2.5 mb-1.5 flex items-center gap-1">
                  <Home className="w-3 h-3" /> Material Atap (4 Pilihan)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ROOF_OPTIONS.map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => onApplyDesign({ roofFinish: rf.id })}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors border truncate ${
                        roofFinish === rf.id
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                  Material Lantai PBR (8 Pilihan)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FLOOR_OPTIONS.map((fl) => (
                    <button
                      key={fl.id}
                      type="button"
                      onClick={() => {
                        setPreferredFloor(fl.id);
                        onApplyDesign({ primaryFloorFinish: fl.id });
                      }}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors border truncate ${
                        preferredFloor === fl.id
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {fl.label}
                    </button>
                  ))}
                </div>

                <div className="text-[11px] font-medium text-slate-600 mt-2.5 mb-1.5">
                  Atmosfer Pencahayaan
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {LIGHTING_OPTIONS.map((li) => (
                    <button
                      key={li.id}
                      type="button"
                      onClick={() => onApplyDesign({ lightingPreset: li.id })}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors border truncate ${
                        lightingPreset === li.id
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {li.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Style Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'Villa Bali Resort Batu Andesit & Jati',
                'Japandi Minimalis Oak Terang & Travertine',
                'Industrial Beton Ekspos & Baja Hitam',
                'Mediterania Bata Terakota Hangat',
                'Neo-Klasik Marmer Hitam Nero & Kuningan',
                'Villa Tropis Kayu Ulin & Herringbone',
                'Minimalis Skandinavia Stucco & Oak',
                'Kontemporer Marmer Fluted Putih',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setDesignPrompt(preset);
                    handleDesignAi(preset);
                  }}
                  disabled={designLoading}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={designPrompt}
                onChange={(e) => setDesignPrompt(e.target.value)}
                placeholder="Ketik gaya desain sesuai keinginan Anda (misal: mewah marmer putih & lampu hangat)..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={() => handleDesignAi()}
                disabled={designLoading}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap flex items-center gap-1.5"
              >
                {designLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Terapkan AI
              </button>
            </div>

            {designResult ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900">{designResult.styleName}</div>
                <p className="text-slate-600 leading-relaxed">{designResult.designNotes}</p>
                {designResult.materialSpecs.length > 0 && (
                  <ul className="text-[11px] text-slate-600 list-disc pl-4 space-y-0.5 pt-1">
                    {designResult.materialSpecs.slice(0, 3).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="rounded-lg overflow-hidden border border-slate-200 relative h-24">
                <img
                  src={SAMPLE_SHOWCASE_URL}
                  alt="Referensi Visualisasi Tropis Minimalis"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-3">
                  <span className="text-xs text-white font-medium">
                    Referensi Render Lumion: Klik tombol "Video Lumion" atau "Rekam Video" pada viewport di atas
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface InstantRenderModalProps {
  snapshotUrl?: string | null;
  videoUrl?: string | null;
  lightingPreset: LightingPreset;
  initialEngine?: RenderEngine;
  style: string;
  projectTitle: string;
  onClose: () => void;
}

const ENGINE_PRESETS: Record<
  RenderEngine,
  { label: string; contrast: number; brightness: number; saturate: number; warmth: number; vignette: number }
> = {
  vray: { label: 'V-Ray PBR', contrast: 1.12, brightness: 1.02, saturate: 1.06, warmth: 0.04, vignette: 0.22 },
  lumion: { label: 'Lumion Live', contrast: 1.07, brightness: 1.05, saturate: 1.15, warmth: 0.07, vignette: 0.14 },
  archviz: { label: 'ArchViz GI', contrast: 1.05, brightness: 1.06, saturate: 1.02, warmth: 0.02, vignette: 0.1 },
};

export const InstantRenderModal: React.FC<InstantRenderModalProps> = ({
  snapshotUrl,
  videoUrl,
  lightingPreset,
  initialEngine = 'vray',
  style,
  projectTitle,
  onClose,
}) => {
  const [engine, setEngine] = useState<RenderEngine>(initialEngine);
  const [contrast, setContrast] = useState(ENGINE_PRESETS[initialEngine].contrast);
  const [brightness, setBrightness] = useState(ENGINE_PRESETS[initialEngine].brightness);
  const [saturate, setSaturate] = useState(ENGINE_PRESETS[initialEngine].saturate);
  const [warmth, setWarmth] = useState(ENGINE_PRESETS[initialEngine].warmth);
  const [vignette, setVignette] = useState(ENGINE_PRESETS[initialEngine].vignette);
  const [aiInfo, setAiInfo] = useState<{
    renderTitle: string;
    estimatedLux: string;
    atmosphereNote: string;
    materialHighlight: string;
  } | null>(null);
  const [enhancing, setEnhancing] = useState(false);

  const isVideo = Boolean(videoUrl);

  const applyEnginePreset = (next: RenderEngine) => {
    setEngine(next);
    const p = ENGINE_PRESETS[next];
    setContrast(p.contrast);
    setBrightness(p.brightness);
    setSaturate(p.saturate);
    setWarmth(p.warmth);
    setVignette(p.vignette);
  };

  const handleAiEnhance = async () => {
    if (!snapshotUrl) return;
    setEnhancing(true);
    try {
      const res = await fetch('/api/ai/render-enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshotBase64: snapshotUrl,
          lightingPreset,
          style,
          projectTitle,
        }),
      });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      setAiInfo({
        renderTitle: data.renderTitle,
        estimatedLux: data.estimatedLux,
        atmosphereNote: data.atmosphereNote,
        materialHighlight: data.materialHighlight,
      });
      if (data.grading) {
        setContrast(Number(data.grading.contrast) || 1.1);
        setBrightness(Number(data.grading.brightness) || 1.04);
        setSaturate(Number(data.grading.saturate) || 1.08);
        setWarmth(Number(data.grading.warmthSepia) || 0.05);
      }
    } catch {
      applyEnginePreset(engine);
      setAiInfo({
        renderTitle: `${ENGINE_PRESETS[engine].label} Studio — ${projectTitle}`,
        estimatedLux: lightingPreset === 'evening_warm' ? '420 Lux (Warm Architectural)' : '18.500 Lux (Natural Skylight)',
        atmosphereNote: `Kalibrasi warna ${ENGINE_PRESETS[engine].label} dengan ambient occlusion dan sky reflection aktif.`,
        materialHighlight: 'Specular marmer Calacatta, serat kayu jati, dan dedaunan alfa berlapis tampil seimbang.',
      });
    } finally {
      setEnhancing(false);
    }
  };

  const handleDownload = () => {
    if (videoUrl) {
      const a = document.createElement('a');
      a.href = videoUrl;
      a.download = `Video_Walkthrough_${projectTitle.replace(/\s+/g, '_')}.webm`;
      a.click();
      return;
    }
    if (!snapshotUrl) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.filter = `contrast(${contrast}) brightness(${brightness}) saturate(${saturate}) sepia(${warmth})`;
      ctx.drawImage(img, 0, 0);
      ctx.filter = 'none';
      if (vignette > 0) {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const outerR = Math.hypot(cx, cy);
        const vig = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(10,12,18,${vignette})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const out = canvas.toDataURL('image/jpeg', 0.96);
      const a = document.createElement('a');
      a.href = out;
      a.download = `Render_${engine.toUpperCase()}_${projectTitle.replace(/\s+/g, '_')}.jpg`;
      a.click();
    };
    img.src = snapshotUrl;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isVideo ? <Film className="w-4 h-4 text-emerald-700" /> : <ImageIcon className="w-4 h-4 text-blue-700" />}
            <h3 className="text-sm font-semibold text-slate-900">
              {isVideo
                ? `Studio Video Render Realistis — ${projectTitle}`
                : aiInfo?.renderTitle || `Studio Render ${ENGINE_PRESETS[engine].label} — ${projectTitle}`}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            aria-label="Tutup modal render"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 bg-slate-900 flex items-center justify-center p-3 relative overflow-hidden">
            <div className="relative inline-block max-w-full">
              {videoUrl ? (
                <video
                  src={videoUrl}
                  controls
                  autoPlay
                  loop
                  className="w-full max-h-[460px] rounded-lg bg-black"
                  style={{
                    filter: `contrast(${contrast}) brightness(${brightness}) saturate(${saturate}) sepia(${warmth})`,
                  }}
                />
              ) : snapshotUrl ? (
                <img
                  src={snapshotUrl}
                  alt="Hasil Render 3D Instan"
                  className="w-full max-h-[460px] object-contain rounded-lg"
                  style={{
                    filter: `contrast(${contrast}) brightness(${brightness}) saturate(${saturate}) sepia(${warmth})`,
                  }}
                />
              ) : null}
              {vignette > 0 && (
                <div
                  className="pointer-events-none absolute inset-0 rounded-lg"
                  style={{
                    background: `radial-gradient(circle, transparent 48%, rgba(10,12,18,${vignette}) 100%)`,
                  }}
                />
              )}
            </div>
          </div>

          <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-200">
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['vray', 'lumion', 'archviz'] as RenderEngine[]).map((eng) => (
                  <button
                    key={eng}
                    onClick={() => applyEnginePreset(eng)}
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors ${
                      engine === eng ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ENGINE_PRESETS[eng].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-700" />
                  Kalibrasi Fotorealistik
                </span>
                {!isVideo && (
                  <button
                    onClick={handleAiEnhance}
                    disabled={enhancing}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    {enhancing ? 'Menganalisis...' : 'Optimasi AI Gratis'}
                  </button>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <label className="block">
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Kontras</span>
                    <span className="font-mono tabular-nums">{contrast.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.85"
                    max="1.35"
                    step="0.01"
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Eksposur / Cahaya</span>
                    <span className="font-mono tabular-nums">{brightness.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.85"
                    max="1.3"
                    step="0.01"
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Saturasi Material</span>
                    <span className="font-mono tabular-nums">{saturate.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.4"
                    step="0.01"
                    value={saturate}
                    onChange={(e) => setSaturate(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Kehangatan Matahari</span>
                    <span className="font-mono tabular-nums">{Math.round(warmth * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.25"
                    step="0.01"
                    value={warmth}
                    onChange={(e) => setWarmth(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </label>
              </div>

              {aiInfo && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">
                    Estimasi Iluminasi: {aiInfo.estimatedLux}
                  </div>
                  <p className="text-slate-600 leading-relaxed">{aiInfo.atmosphereNote}</p>
                  <p className="text-slate-600 leading-relaxed">{aiInfo.materialHighlight}</p>
                </div>
              )}
            </div>

            <button
              onClick={handleDownload}
              className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {isVideo ? 'Unduh Video Walkthrough (.webm)' : 'Unduh Render High-Res (JPG)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

