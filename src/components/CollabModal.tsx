import React, { useState } from 'react';
import {
  Cloud,
  Copy,
  Check,
  Download,
  ExternalLink,
  Globe,
  LogIn,
  LogOut,
  MessageSquare,
  Send,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  BimModelData,
  CollaboratorPresence,
  ConstructionProject,
  Discipline,
  RabItem,
  ScheduleTask,
} from '../types/bim';
import {
  GITHUB_PAGES_WORKFLOW_YML,
  buildGitCommands,
  generateStaticShowcaseHtml,
} from '../lib/githubPagesExport';

interface CollabModalProps {
  open: boolean;
  initialView?: 'collab' | 'github_pages';
  onClose: () => void;
  user: User | null;
  onGoogleLogin: () => void;
  onLogout: () => void;
  cloudSaving: boolean;
  lastSyncedAt: string | null;
  onSaveToCloud: () => void;
  cloudProjects: ConstructionProject[];
  activeProject: ConstructionProject;
  bimModel: BimModelData;
  rabItems: RabItem[];
  scheduleTasks: ScheduleTask[];
  latestRenderSnapshot?: string | null;
  onSelectProject: (proj: ConstructionProject) => void;
  onJoinRoom: (roomId: string, role: 'Arsitek' | 'Sipil' | 'MEP') => void;
  peers: CollaboratorPresence[];
  roomConnected: boolean;
  isStaticHost?: boolean;
  displayName: string;
  discipline: Discipline;
  onChangeIdentity: (name: string, disc: Discipline) => void;
  chatMessages: Array<{
    id: string;
    authorName: string;
    discipline: string;
    text: string;
    timestamp: string;
  }>;
  onSendChat: (text: string) => void;
}

export const CollabModal: React.FC<CollabModalProps> = ({
  open,
  initialView = 'collab',
  onClose,
  user,
  onGoogleLogin,
  onLogout,
  cloudSaving,
  lastSyncedAt,
  onSaveToCloud,
  cloudProjects,
  activeProject,
  bimModel,
  rabItems,
  scheduleTasks,
  latestRenderSnapshot,
  onSelectProject,
  onJoinRoom,
  peers,
  roomConnected,
  isStaticHost = false,
  displayName,
  discipline,
  onChangeIdentity,
  chatMessages,
  onSendChat,
}) => {
  const [modalTab, setModalTab] = useState<'collab' | 'github_pages'>(initialView);
  const [joinCode, setJoinCode] = useState('');
  const [joinRole, setJoinRole] = useState<'Arsitek' | 'Sipil' | 'MEP'>('Sipil');
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');

  // GitHub Pages Builder State
  const [ghUsername, setGhUsername] = useState('');
  const [ghRepo, setGhRepo] = useState('web-SiAsMe');
  const [copiedGhCmd, setCopiedGhCmd] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);

  React.useEffect(() => {
    if (open) {
      setModalTab(initialView);
    }
  }, [open, initialView]);

  if (!open) return null;

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeProject.id)}`;
  const cleanUser = (ghUsername || 'username-github-anda').trim();
  const cleanRepo = (ghRepo || 'web-SiAsMe').trim();
  const previewGhUrl = `https://${cleanUser}.github.io/${cleanRepo}/`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleDownloadWorkflow = () => {
    const blob = new Blob([GITHUB_PAGES_WORKFLOW_YML], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'deploy-pages.yml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadStaticSite = () => {
    const html = generateStaticShowcaseHtml(
      activeProject,
      bimModel,
      rabItems,
      scheduleTasks,
      latestRenderSnapshot
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {modalTab === 'github_pages'
                ? 'Publikasi Web GitHub Pages'
                : 'Kolaborasi Real-Time & Sinkronisasi Cloud'}
            </h3>
            <p className="text-xs text-slate-500">
              {modalTab === 'github_pages'
                ? 'Terbitkan aplikasi BIM lengkap atau web portofolio proyek langsung ke GitHub Pages gratis.'
                : 'Sinkronisasi langsung antar Arsitek, Teknik Sipil, MEP & Owner via WebSocket dan Firebase Cloud.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                onClick={() => setModalTab('collab')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  modalTab === 'collab' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cloud & Tim
              </button>
              <button
                onClick={() => setModalTab('github_pages')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  modalTab === 'github_pages'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-blue-700" />
                GitHub Pages
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              aria-label="Tutup panel kolaborasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {modalTab === 'github_pages' ? (
          <div className="p-5 overflow-y-auto space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username GitHub</label>
                <input
                  type="text"
                  value={ghUsername}
                  onChange={(e) => setGhUsername(e.target.value)}
                  placeholder="misal: nama-studio"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Repositori GitHub</label>
                <input
                  type="text"
                  value={ghRepo}
                  onChange={(e) => setGhRepo(e.target.value)}
                  placeholder="misal: web-SiAsMe"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-500">Alamat Web Publik GitHub Pages Anda</div>
                {ghUsername.trim() ? (
                  <a
                    href={previewGhUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-mono font-semibold text-blue-700 hover:underline inline-flex items-center gap-1.5 break-all"
                  >
                    {previewGhUrl}
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <div className="text-sm font-mono font-semibold text-blue-700 break-all">{previewGhUrl}</div>
                )}
              </div>
              <button
                onClick={handleDownloadStaticSite}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Web Statis (index.html)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-900">1. Opsi Otomatis Penuh (Vite + 3D BIM)</h4>
                  <button
                    onClick={handleDownloadWorkflow}
                    className="text-[11px] font-medium text-blue-700 hover:underline flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    Unduh Workflow
                  </button>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Repositori ini sudah dilengkapi file otomatis <span className="font-mono">.github/workflows/deploy-pages.yml</span> dan konfigurasi <span className="font-mono">npm run build:gh-pages</span>. Aktifkan <strong>Settings → Pages → Source: GitHub Actions</strong> di repositori Anda lalu jalankan perintah berikut:
                </p>
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {buildGitCommands(ghUsername, ghRepo)}
                </pre>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(buildGitCommands(ghUsername, ghRepo));
                      setCopiedGhCmd(true);
                      setTimeout(() => setCopiedGhCmd(false), 2000);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1"
                  >
                    {copiedGhCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedGhCmd ? 'Perintah Disalin' : 'Salin Perintah Git'}
                  </button>
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(GITHUB_PAGES_WORKFLOW_YML);
                      setCopiedWorkflow(true);
                      setTimeout(() => setCopiedWorkflow(false), 2000);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700"
                  >
                    {copiedWorkflow ? 'YAML Disalin' : 'Salin YAML Actions'}
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
                  2. Opsi Kilat Portofolio Proyek (Tanpa Build)
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Klik tombol <strong>Unduh Web Statis (index.html)</strong> di atas untuk mendapatkan satu halaman web mandiri berisi spesifikasi arsitektur, koordinasi MEP, tabel RAB SNI, jadwal mingguan, dan gambar render proyek aktif.
                </p>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
                  <li>Buat atau buka repositori GitHub Anda bernama <span className="font-mono">{cleanRepo}</span>.</li>
                  <li>Unggah file <span className="font-mono">index.html</span> hasil unduhan ke branch <span className="font-mono">main</span>.</li>
                  <li>Buka <strong>Settings → Pages</strong>, pilih <strong>Source: GitHub Actions</strong> (atau branch <span className="font-mono">main</span>), lalu klik alamat <span className="font-mono">{previewGhUrl}</span>.</li>
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Cloud Auth, Save & Room Sharing */}
            <div className="space-y-5">
              {/* Firebase Auth & Sync */}
              <div className="space-y-3 pb-4 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-blue-700" />
                    Akun & Penyimpanan Cloud
                  </span>
                  {lastSyncedAt && (
                    <span className="text-[11px] text-emerald-700">
                      Tersinkron {lastSyncedAt}
                    </span>
                  )}
                </div>

                {user ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {user.displayName || user.email}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                      </div>
                      <button
                        onClick={onLogout}
                        className="text-xs text-slate-600 hover:text-red-600 flex items-center gap-1 shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Keluar
                      </button>
                    </div>

                    <button
                      onClick={onSaveToCloud}
                      disabled={cloudSaving}
                      className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 transition-colors"
                    >
                      {cloudSaving ? 'Menyimpan ke Cloud...' : 'Simpan Proyek Aktif ke Cloud'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={onGoogleLogin}
                    className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    Masuk dengan Google untuk Sinkron Cloud
                  </button>
                )}

                {cloudProjects.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-medium text-slate-600">Proyek Cloud Anda</div>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {cloudProjects.map((cp) => (
                        <button
                          key={cp.id}
                          onClick={() => onSelectProject(cp)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between ${
                            cp.id === activeProject.id
                              ? 'border-blue-600 bg-blue-50/50 font-medium text-blue-900'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="truncate">{cp.title}</span>
                          <span className="font-mono text-[10px] text-slate-400 ml-2 shrink-0">
                            {cp.totalAreaM2.toFixed(0)} m²
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Room Identity & Share Link */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-900 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-teal-700" />
                    Ruang Kolaborasi Real-Time
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {isStaticHost
                      ? 'Mode GitHub Pages (Sinkron Cloud Firebase)'
                      : roomConnected
                        ? `${peers.length + 1} pengguna aktif`
                        : 'Menghubungkan...'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Nama Tampilan</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => onChangeIdentity(e.target.value, discipline)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Peran Disiplin</label>
                    <select
                      value={discipline}
                      onChange={(e) => onChangeIdentity(displayName, e.target.value as Discipline)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Arsitek">Arsitek</option>
                      <option value="Sipil">Sipil / Struktur</option>
                      <option value="MEP">MEP Engineer</option>
                      <option value="Kontraktor">Kontraktor</option>
                      <option value="Owner">Owner</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Tautan Ruang Kolaborasi"
                    className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                  />
                  <button
                    onClick={handleCopyLink}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Disalin' : 'Salin Link'}
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="ID Proyek rekan (misal: villa_tropis_mandala_01)"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                  <select
                    value={joinRole}
                    onChange={(e) => setJoinRole(e.target.value as 'Arsitek' | 'Sipil' | 'MEP')}
                    className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Arsitek">Arsitek</option>
                    <option value="Sipil">Sipil</option>
                    <option value="MEP">MEP</option>
                  </select>
                  <button
                    onClick={() => {
                      if (joinCode.trim()) onJoinRoom(joinCode.trim(), joinRole);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-800 whitespace-nowrap"
                  >
                    Gabung
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Live Room Chat & Active Peers */}
            <div className="flex flex-col border border-slate-200 rounded-xl overflow-hidden h-[380px]">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
                  Diskusi Tim Real-Time
                </span>
                <span className="text-[11px] text-slate-500">
                  Ruang: {activeProject.shareCode}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-white">
                {chatMessages.length === 0 && (
                  <p className="text-xs text-slate-400 text-center pt-10">
                    Belum ada pesan. Kirim catatan koordinasi ke tim Arsitek, Sipil, dan MEP di ruang ini.
                  </p>
                )}
                {chatMessages.map((m) => (
                  <div key={m.id} className="text-xs space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">{m.authorName}</span>
                      <span>·</span>
                      <span>{m.discipline}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-1.5 text-slate-800">
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  onSendChat(chatText.trim());
                  setChatText('');
                }}
                className="p-2.5 border-t border-slate-200 flex items-center gap-2 bg-slate-50"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Tulis pesan koordinasi tim..."
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
