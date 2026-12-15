import React, { useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Loader2,
  Palette,
  Sliders,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { SAMPLE_FLOORPLAN_URL, SAMPLE_SHOWCASE_URL } from '../data/defaultProject';
import type {
  BimModelData,
  ConstructionProject,
  LightingPreset,
  RabItem,
  ScheduleTask,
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

export const FloorplanAndDesignPanel: React.FC<
  FloorplanGeneratorCardProps & {
    bimModel: BimModelData;
    onApplyDesign: (updates: {
      palette: BimModelData['palette'];
      lightingPreset?: LightingPreset;
      styleName?: string;
    }) => void;
  }
> = ({ onGenerated, ownerId, projectId, bimModel, onApplyDesign }) => {
  const [floorplanPreview, setFloorplanPreview] = useState<string>(SAMPLE_FLOORPLAN_URL);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [projectName, setProjectName] = useState('Villa Tropis Modern');
  const [floors, setFloors] = useState(1);
  const [style, setStyle] = useState('Modern Tropis Minimalis');
  const [notes, setNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Free AI Design Assistant state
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

      const nextBim: BimModelData = {
        projectId,
        updatedBy: ownerId,
        widthM: Number(data.bimModel?.widthM) || 16,
        depthM: Number(data.bimModel?.depthM) || 10,
        wallHeightM: Number(data.bimModel?.wallHeightM) || 3.4,
        floors: Number(data.bimModel?.floors) || floors,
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
    const promptToUse = (customPrompt || designPrompt).trim();
    if (!promptToUse) return;
    setDesignLoading(true);
    try {
      const res = await fetch('/api/ai/design-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stylePrompt: promptToUse,
          currentSummary: {
            widthM: bimModel.widthM,
            depthM: bimModel.depthM,
            rooms: bimModel.rooms.map((r) => r.name),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menerapkan gaya desain AI.');
      const validLighting: LightingPreset =
        data.lightingPreset === 'golden_hour' ||
        data.lightingPreset === 'daylight_studio' ||
        data.lightingPreset === 'evening_warm' ||
        data.lightingPreset === 'overcast_soft'
          ? data.lightingPreset
          : 'golden_hour';

      onApplyDesign({
        palette: data.palette,
        lightingPreset: validLighting,
        styleName: data.styleName,
      });
      setDesignResult({
        styleName: data.styleName,
        designNotes: data.designNotes,
        materialSpecs: data.materialSpecs || [],
      });
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Gagal memproses desain AI.');
    } finally {
      setDesignLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* 2D Floorplan -> 3D + RAB + Schedule */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Konversi Otomatis Denah 2D ke 3D, RAB & Jadwal
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah gambar denah 2D — AI mengekstrak ruang, struktur kolom/balok, jalur MEP, RAB SNI, dan Kurva-S sekaligus.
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
                placeholder="Catatan ruang tambahan (opsional, misal: tambah carport atau kolam)..."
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
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {genError}
          </div>
        )}
      </div>

      {/* Free AI Architectural Design & Material Studio */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Asisten Desain & Material AI Gratis
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ubah skema warna PBR, fasad kayu/beton, dan atmosfer pencahayaan seketika.
              </p>
            </div>
            <Palette className="w-4 h-4 text-blue-700 shrink-0" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Tropis Kayu Jati & Beton Ekspos',
              'Japandi Minimalis Oak Terang',
              'Industrial Baja Hitam & Bata',
              'Klasik Modern Marmer Cream',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setDesignPrompt(preset);
                  handleDesignAi(preset);
                }}
                disabled={designLoading}
                className="px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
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
              placeholder="Ketik gaya desain impian Anda..."
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
            <button
              type="button"
              onClick={() => handleDesignAi()}
              disabled={designLoading || !designPrompt.trim()}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap flex items-center gap-1.5"
            >
              {designLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Terapkan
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
            <div className="rounded-lg overflow-hidden border border-slate-200 relative h-28">
              <img
                src={SAMPLE_SHOWCASE_URL}
                alt="Referensi Visualisasi Tropis Minimalis"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-3">
                <span className="text-xs text-white font-medium">
                  Inspirasi Render Arsitektur: Tropis Beton Ekspos & Kayu Jati
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface InstantRenderModalProps {
  snapshotUrl: string;
  lightingPreset: LightingPreset;
  style: string;
  projectTitle: string;
  onClose: () => void;
}

export const InstantRenderModal: React.FC<InstantRenderModalProps> = ({
  snapshotUrl,
  lightingPreset,
  style,
  projectTitle,
  onClose,
}) => {
  const [contrast, setContrast] = useState(1.06);
  const [brightness, setBrightness] = useState(1.03);
  const [saturate, setSaturate] = useState(1.08);
  const [warmth, setWarmth] = useState(0.05);
  const [aiInfo, setAiInfo] = useState<{
    renderTitle: string;
    estimatedLux: string;
    atmosphereNote: string;
    materialHighlight: string;
  } | null>(null);
  const [enhancing, setEnhancing] = useState(false);

  const handleAiEnhance = async () => {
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
      const data = await res.json();
      if (res.ok) {
        setAiInfo({
          renderTitle: data.renderTitle,
          estimatedLux: data.estimatedLux,
          atmosphereNote: data.atmosphereNote,
          materialHighlight: data.materialHighlight,
        });
        if (data.grading) {
          setContrast(Number(data.grading.contrast) || 1.08);
          setBrightness(Number(data.grading.brightness) || 1.04);
          setSaturate(Number(data.grading.saturate) || 1.1);
          setWarmth(Number(data.grading.warmthSepia) || 0.06);
        }
      }
    } finally {
      setEnhancing(false);
    }
  };

  const handleDownload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.filter = `contrast(${contrast}) brightness(${brightness}) saturate(${saturate}) sepia(${warmth})`;
      ctx.drawImage(img, 0, 0);
      const out = canvas.toDataURL('image/jpeg', 0.95);
      const a = document.createElement('a');
      a.href = out;
      a.download = `Render_${projectTitle.replace(/\s+/g, '_')}.jpg`;
      a.click();
    };
    img.src = snapshotUrl;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              {aiInfo?.renderTitle || `Studio Render Instan — ${projectTitle}`}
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
          <div className="lg:col-span-8 bg-slate-900 flex items-center justify-center p-3">
            <img
              src={snapshotUrl}
              alt="Hasil Render 3D Instan"
              className="w-full max-h-[460px] object-contain rounded-lg"
              style={{
                filter: `contrast(${contrast}) brightness(${brightness}) saturate(${saturate}) sepia(${warmth})`,
              }}
            />
          </div>

          <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-200">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-700" />
                  Kalibrasi Fotorealistik
                </span>
                <button
                  onClick={handleAiEnhance}
                  disabled={enhancing}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  {enhancing ? 'Menganalisis...' : 'Optimasi AI Gratis'}
                </button>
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
              Unduh Render High-Res (JPG)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
