import React, { useState } from 'react';
import { Send, Loader2, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type {
  BimModelData,
  ConsultantMessage,
  ConstructionProject,
  RabItem,
} from '../types/bim';

interface AiConsultantPanelProps {
  project: ConstructionProject;
  bimModel: BimModelData;
  rabItems: RabItem[];
}

const DISCIPLINES = ['Semua', 'Struktur', 'Arsitektur', 'MEP'] as const;

const QUICK_PROMPTS = [
  {
    label: 'Audit Struktur & Dimensi Balok-Kolom (SNI 2847)',
    disc: 'Struktur' as const,
    prompt: 'Evaluasi jarak bentang kolom dan dimensi balok pada proyek ini terhadap standar beton bertulang SNI 2847 dan ketahanan gempa SNI 1726.',
  },
  {
    label: 'Evaluasi Pencahayaan Alami & Sirkulasi Ruang',
    disc: 'Arsitektur' as const,
    prompt: 'Analisis tata letak ruang, rasio bukaan kaca, dan ventilasi silang tropis pada desain arsitektur ini.',
  },
  {
    label: 'Audit Instalasi Plumbing, Daya Listrik & HVAC',
    disc: 'MEP' as const,
    prompt: 'Hitung kecukupan daya listrik (PUIL), kemiringan pipa air kotor 1:100, serta kebutuhan kapasitas pendinginan AC (BTU/PK) berdasarkan luas ruangan.',
  },
  {
    label: 'Value Engineering & Efisiensi Biaya RAB',
    disc: 'Semua' as const,
    prompt: 'Berikan rekomendasi value engineering agar biaya RAB lebih efisien tanpa menurunkan mutu struktur dan estetika arsitektur.',
  },
];

export const AiConsultantPanel: React.FC<AiConsultantPanelProps> = ({
  project,
  bimModel,
  rabItems,
}) => {
  const [discipline, setDiscipline] = useState<'Semua' | 'Struktur' | 'Arsitektur' | 'MEP'>('Semua');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConsultantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      discipline: 'Semua',
      content:
        'Konsultan Teknik Terpadu siap membantu memeriksa kelayakan struktur sipil, tata ruang arsitektur, dan sistem MEP proyek Anda berdasarkan standar SNI dan PUIL. Pilih audit cepat di bawah atau ajukan pertanyaan spesifik.',
      highlights: [
        { label: 'Luas Bangunan', value: `${project.totalAreaM2.toFixed(1)} m²`, status: 'ok' },
        { label: 'Kolom & Balok', value: `${bimModel.columns.length} Kolom · ${bimModel.beams.length} Balok`, status: 'ok' },
        { label: 'Sistem MEP', value: `${bimModel.mepSystems.length} Jalur Utama`, status: 'ok' },
      ],
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const askConsultant = async (
    questionText: string,
    targetDisc: 'Semua' | 'Struktur' | 'Arsitektur' | 'MEP' = discipline
  ) => {
    const q = questionText.trim();
    if (!q || loading) return;

    setError(null);
    const userMsg: ConsultantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      discipline: targetDisc,
      content: q,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const totalRab = rabItems.reduce((a, b) => a + b.totalPriceIdr, 0);
      const res = await fetch('/api/ai/consultant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discipline: targetDisc,
          question: q,
          projectContext: {
            title: project.title,
            buildingType: project.buildingType,
            totalAreaM2: project.totalAreaM2,
            dimensions: `${bimModel.widthM}m x ${bimModel.depthM}m`,
            floors: bimModel.floors,
            rooms: bimModel.rooms.map((r) => ({ name: r.name, w: r.width, d: r.depth })),
            columnCount: bimModel.columns.length,
            beamCount: bimModel.beams.length,
            mepSystems: bimModel.mepSystems.map((m) => m.label),
            estimatedRabIdr: totalRab,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mendapatkan jawaban konsultan AI.');

      const assistantMsg: ConsultantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        discipline: targetDisc,
        content: data.answer,
        highlights: data.highlights || [],
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan koneksi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Discipline Controls & Audit Presets */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Konsultan AI Terpadu
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Otomatis menganalisis data 3D BIM, dimensi struktur, sistem MEP, dan RAB proyek aktif.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Fokus Disiplin</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {DISCIPLINES.map((d) => (
                <button
                  key={d}
                  onClick={() => setDiscipline(d)}
                  className={`py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                    discipline === d
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-medium text-slate-700">Audit Otomatis Cepat</span>
            <div className="space-y-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  onClick={() => {
                    setDiscipline(qp.disc);
                    askConsultant(qp.prompt, qp.disc);
                  }}
                  disabled={loading}
                  className="w-full text-left px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 transition-colors text-xs text-slate-800 disabled:opacity-50"
                >
                  <div className="font-medium">{qp.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{qp.disc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Engineering Dialogue */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[600px]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900">
            Ruang Konsultasi Teknik · {project.title}
          </div>
          <span className="text-xs text-slate-500">Mode Aktif: {discipline}</span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 text-[11px] opacity-75 mb-1">
                  <span>{msg.role === 'user' ? 'Anda' : `Konsultan ${msg.discipline}`}</span>
                  <span>·</span>
                  <span>{msg.timestamp}</span>
                </div>
                <div className="whitespace-pre-line text-[13px]">{msg.content}</div>

                {msg.highlights && msg.highlights.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/80">
                    {msg.highlights.map((h, i) => (
                      <div key={i} className="bg-white border border-slate-200 rounded-lg p-2.5">
                        <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                          <span>{h.label}</span>
                          {h.status === 'ok' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : h.status === 'warn' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs font-semibold font-mono tabular-nums text-slate-900 mt-1">
                          {h.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
              Menganalisis perhitungan struktur, arsitektur, dan MEP...
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askConsultant(input);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan dimensi tulangan, kapasitas septic tank, jalur ducting, atau estimasi material..."
            className="flex-1 px-3.5 py-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 rounded-lg text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Konsultasi
          </button>
        </form>
      </div>
    </div>
  );
};
