import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Loader2,
  MapPin,
  Upload,
  XCircle,
} from 'lucide-react';
import { SAMPLE_SHOPDRAWING_URL } from '../data/defaultProject';
import type { ProjectAnnotation, ShopdrawingFinding, ShopdrawingReviewResult } from '../types/bim';

interface ShopdrawingReviewPanelProps {
  authorId: string;
  authorName: string;
  onPushAnnotation: (ann: ProjectAnnotation) => void;
}

async function urlToBase64(url: string): Promise<{ dataUrl: string; mimeType: string }> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ dataUrl: String(reader.result), mimeType: blob.type || 'image/jpeg' });
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const ShopdrawingReviewPanel: React.FC<ShopdrawingReviewPanelProps> = ({
  authorId,
  authorName,
  onPushAnnotation,
}) => {
  const [imagePreview, setImagePreview] = useState<string>(SAMPLE_SHOPDRAWING_URL);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [disciplineFocus, setDisciplineFocus] = useState('Semua Disiplin');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<ShopdrawingReviewResult | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [syncedIds, setSyncedIds] = useState<Record<string, boolean>>({});

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMimeType(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(String(reader.result));
      setReview(null);
      setSelectedFindingId(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    try {
      let base64 = imagePreview;
      let mime = mimeType;
      if (!base64.startsWith('data:')) {
        const converted = await urlToBase64(base64);
        base64 = converted.dataUrl;
        mime = converted.mimeType;
      }

      const res = await fetch('/api/ai/shopdrawing-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: mime,
          disciplineFocus,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menganalisis shopdrawing.');
      setReview(data);
      if (data.findings?.[0]?.id) {
        setSelectedFindingId(data.findings[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat pemeriksaan.');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncToProject = (finding: ShopdrawingFinding) => {
    const ann: ProjectAnnotation = {
      id: `sd_${Date.now()}_${finding.id}`,
      authorId,
      authorName,
      discipline: finding.discipline,
      severity: finding.severity,
      targetType: 'shopdrawing',
      title: finding.title,
      detail: `${finding.detail} (${finding.standardRef})`,
      recommendation: finding.recommendation,
      x: finding.xPct,
      y: finding.yPct,
      z: 0,
      resolved: false,
    };
    onPushAnnotation(ann);
    setSyncedIds((prev) => ({ ...prev, [finding.id]: true }));
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Koreksi Shopdrawing Real-Time & Rekomendasi Perbaikan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Unggah gambar kerja (Struktur, Arsitektur, atau MEP) untuk deteksi clash, kesalahan detail, dan solusi perbaikan otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Unggah Gambar
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <button
            onClick={() => {
              setImagePreview(SAMPLE_SHOPDRAWING_URL);
              setMimeType('image/jpeg');
              setReview(null);
            }}
            className="px-3 py-2 text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg whitespace-nowrap"
          >
            Pakai Sampel SD-04
          </button>

          <select
            value={disciplineFocus}
            onChange={(e) => setDisciplineFocus(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            aria-label="Fokus Disiplin Shopdrawing"
          >
            <option value="Semua Disiplin">Semua Disiplin</option>
            <option value="Struktur (Pembesian & Beton)">Struktur & Pembesian</option>
            <option value="Arsitektur (Elevasi & Bukaan)">Arsitektur & Detail</option>
            <option value="MEP (Plumbing, HVAC & Elektrikal)">MEP & Utilitas</option>
          </select>

          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSearch className="w-3.5 h-3.5" />}
            {loading ? 'Memeriksa Gambar...' : 'Koreksi Otomatis AI'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Main Split: Interactive Drawing Canvas with Overlay Pins + Findings List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-medium">
              {review ? review.drawingTitle : 'Pratinjau Shopdrawing Aktif (SD-04 Beam-Column & MEP)'}
            </span>
            {review && (
              <span
                className={`font-semibold ${
                  review.overallStatus.includes('Kritis')
                    ? 'text-red-700'
                    : review.overallStatus.includes('Revisi')
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                Status: {review.overallStatus}
              </span>
            )}
          </div>

          <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src={imagePreview}
              alt="Shopdrawing Konstruksi"
              referrerPolicy="no-referrer"
              className="w-full h-auto block object-contain"
            />

            {/* Pin Overlays */}
            {review?.findings.map((f, idx) => {
              const isSelected = selectedFindingId === f.id;
              const bgColor =
                f.severity === 'critical'
                  ? 'bg-red-600 border-white'
                  : f.severity === 'warning'
                    ? 'bg-amber-600 border-white'
                    : 'bg-blue-700 border-white';
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedFindingId(f.id)}
                  style={{
                    left: `${Math.min(94, Math.max(6, f.xPct))}%`,
                    top: `${Math.min(94, Math.max(6, f.yPct))}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 text-white text-xs font-mono font-bold shadow-md flex items-center justify-center transition-transform ${bgColor} ${
                    isSelected ? 'scale-125 ring-4 ring-blue-500/40' : 'hover:scale-110'
                  }`}
                  title={f.title}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan tambahan pemeriksaan (opsional, misal: cek selimut beton atau tinggi ducting)..."
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Temuan & Rekomendasi Perbaikan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {review
                ? review.summary
                : 'Klik "Koreksi Otomatis AI" untuk memindai bentrokan MEP, detail pembesian, dan standar SNI secara instan.'}
            </p>
          </div>

          {!review && !loading && (
            <div className="py-10 text-center space-y-2">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Hasil koreksi akan muncul dengan pin bernomor di atas gambar beserta panduan perbaikan teknis langkah demi langkah.
              </p>
            </div>
          )}

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {review?.findings.map((f, idx) => {
              const isSelected = selectedFindingId === f.id;
              return (
                <div
                  key={f.id}
                  onClick={() => setSelectedFindingId(f.id)}
                  className={`p-3.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-mono flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{f.title}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0">
                      {f.severity === 'critical' ? (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                          <span className="text-red-700">Kritis</span>
                        </>
                      ) : f.severity === 'warning' ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span className="text-amber-700">Peringatan</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" />
                          <span className="text-blue-700">Info</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    {f.discipline} · {f.standardRef}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{f.detail}</p>
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-emerald-800">
                      Rekomendasi Perbaikan:
                    </div>
                    <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                      {f.recommendation}
                    </p>
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSyncToProject(f);
                      }}
                      disabled={Boolean(syncedIds[f.id])}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:text-emerald-700 disabled:border-emerald-200"
                    >
                      {syncedIds[f.id] ? 'Tersimpan ke Proyek' : 'Simpan ke Catatan Tim'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
