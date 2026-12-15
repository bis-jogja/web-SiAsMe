import React, { useState } from 'react';
import {
  Cloud,
  Copy,
  Check,
  LogIn,
  LogOut,
  MessageSquare,
  Send,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CollaboratorPresence, ConstructionProject, Discipline } from '../types/bim';

interface CollabModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onGoogleLogin: () => void;
  onLogout: () => void;
  cloudSaving: boolean;
  lastSyncedAt: string | null;
  onSaveToCloud: () => void;
  cloudProjects: ConstructionProject[];
  activeProject: ConstructionProject;
  onSelectProject: (proj: ConstructionProject) => void;
  onJoinRoom: (roomId: string, role: 'Arsitek' | 'Sipil' | 'MEP') => void;
  peers: CollaboratorPresence[];
  roomConnected: boolean;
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
  onClose,
  user,
  onGoogleLogin,
  onLogout,
  cloudSaving,
  lastSyncedAt,
  onSaveToCloud,
  cloudProjects,
  activeProject,
  onSelectProject,
  onJoinRoom,
  peers,
  roomConnected,
  displayName,
  discipline,
  onChangeIdentity,
  chatMessages,
  onSendChat,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [joinRole, setJoinRole] = useState<'Arsitek' | 'Sipil' | 'MEP'>('Sipil');
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');

  if (!open) return null;

  const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(activeProject.id)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Kolaborasi Real-Time & Sinkronisasi Cloud
            </h3>
            <p className="text-xs text-slate-500">
              Sinkronisasi langsung antar Arsitek, Teknik Sipil, MEP & Owner via WebSocket dan Firebase Cloud.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            aria-label="Tutup panel kolaborasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
                  {roomConnected ? `${peers.length + 1} pengguna aktif` : 'Menghubungkan...'}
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
      </div>
    </div>
  );
};
