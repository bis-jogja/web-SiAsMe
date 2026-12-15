import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_FREE_PRIMARY = 'gemini-4-hydrogen';
const MODEL_FREE_FALLBACK = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|overloaded|ETIMEDOUT|ECONNRESET|fetch failed/i.test(
    msg
  );
}

function formatGeminiErrorMessage(err: unknown, fallbackText: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallbackText;
  let parsedMsg = raw;
  let code: number | string | undefined;
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const obj = JSON.parse(jsonMatch[0]);
      const inner = obj.error || obj;
      code = inner.code || inner.status;
      if (typeof inner.message === 'string') parsedMsg = inner.message;
    }
  } catch {
    // ignore JSON parse errors
  }

  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw) || code === 503) {
    return 'Server AI sedang mengalami lonjakan antrean sementara (503 UNAVAILABLE) setelah percobaan ulang otomatis pada model utama & cadangan. Silakan klik Generate lagi dalam beberapa detik.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw) || code === 429) {
    return 'Kuota permintaan AI per menit tercapai sementara (429). Tunggu sekitar 10–15 detik lalu coba kembali.';
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|API key/i.test(raw)) {
    return 'Kunci API Gemini tidak valid atau belum aktif pada panel Settings > Secrets.';
  }
  return parsedMsg || fallbackText;
}

function safeParseJson<T = Record<string, unknown>>(rawText: string | undefined): T {
  const trimmed = (rawText ?? '{}').trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(unfenced || '{}') as T;
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  request: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: MODEL_FREE_PRIMARY, delayMs: 0 },
    { model: MODEL_FREE_FALLBACK, delayMs: 1000 },
    { model: MODEL_FREE_PRIMARY, delayMs: 2200 },
    { model: MODEL_FREE_FALLBACK, delayMs: 3600 },
  ];

  let lastErr: unknown;
  for (const step of attempts) {
    if (step.delayMs > 0) {
      const jitter = Math.floor(Math.random() * 350);
      await new Promise((resolve) => setTimeout(resolve, step.delayMs + jitter));
    }
    try {
      const baseConfig = request.config ? { ...request.config } : {};
      if (step.model === MODEL_FREE_PRIMARY) {
        baseConfig.thinkingConfig = baseConfig.thinkingConfig ?? {
          thinkingLevel: ThinkingLevel.LOW,
        };
      } else {
        delete baseConfig.thinkingConfig;
      }

      return await ai.models.generateContent({
        ...request,
        config: baseConfig,
        model: step.model,
      });
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function stripDataUrlPrefix(base64OrDataUrl: string): { mimeType: string; data: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(base64OrDataUrl);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: base64OrDataUrl };
}

interface RoomPeer {
  clientId: string;
  name: string;
  discipline: string;
  color: string;
  activeTab: string;
  cursor?: { x: number; y: number; z: number };
  ws: WebSocket;
}

interface RoomState {
  peers: Map<string, RoomPeer>;
  bimModel?: unknown;
  rabItems?: unknown[];
  scheduleTasks?: unknown[];
  annotations?: unknown[];
  lightingPreset?: string;
  messages: Array<{
    id: string;
    authorName: string;
    discipline: string;
    text: string;
    timestamp: string;
  }>;
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      peers: new Map(),
      messages: [],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function broadcastToRoom(roomId: string, payload: unknown, excludeClientId?: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const [peerId, peer] of room.peers.entries()) {
    if (peerId !== excludeClientId && peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(serialized);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: MODEL_FREE_PRIMARY, fallbackModel: MODEL_FREE_FALLBACK });
  });

  // 1. 2D Floorplan -> Complete 3D BIM + RAB + Construction Schedule
  app.post('/api/ai/floorplan-to-bim', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType,
        promptDescription,
        floors = 1,
        style = 'Modern Tropis Minimalis',
        projectName = 'Hunian Terpadu AI',
      } = req.body ?? {};

      const ai = getAiClient();

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && typeof imageBase64 === 'string') {
        const cleaned = stripDataUrlPrefix(imageBase64);
        parts.push({
          inlineData: {
            mimeType: mimeType || cleaned.mimeType,
            data: cleaned.data,
          },
        });
      }

      const instruction = `Anda adalah konsultan senior Arsitektur, Teknik Sipil (Struktur), dan MEP (Mekanikal, Elektrikal, Plumbing) di Indonesia.
Analisis denah 2D (atau deskripsi bangunan) yang diberikan secara SUPER PRESISI agar proporsi ruangan, posisi dinding, dan letak pintu/jendela 3D SAMA PERSIS dengan gambar denah 2D:
1. Tata ruang (rooms) dalam meter dengan koordinat pusat bangunan di (0, 0). Pastikan batas tiap ruangan saling menempel rapat (tanpa tumpang tindih dan tanpa celah kosong) membentuk denah ortogonal yang akurat dalam bounding box widthM x depthM sesuai gambar 2D.
2. Dinding (walls) dengan segmen ortogonal x1,z1 ke x2,z2 yang tepat mengikuti garis dinding pada denah 2D, tinggi wallHeightM (3.5m per lantai). Letakkan bukaan pintu masuk utama, pintu kamar, pintu geser teras ('door' / 'sliding_glass'), dan jendela ('window') pada offsetRatio (0.12 - 0.88) dan lebar yang persis sama dengan simbol pintu/jendela pada denah 2D. JANGAN menaruh pintu di area yang seharusnya dinding penuh.
3. Grid kolom struktur beton bertulang / baja (columns) di setiap pertemuan sudut dinding utama dengan tinggi PERSIS sama dengan wallHeightM (3.5m), serta balok struktur (beams) penghubung kolom di elevasi y = wallHeightM - 0.05 (tebal 0.45m, sehingga soffit balok ada di y = wallHeightM - 0.275).
4. Jalur sistem MEP (mepSystems) WAJIB ORTOGONAL (hanya sejajar sumbu X, Y, atau Z — DILARANG rute diagonal memotong ruangan) dan TIDAK BOLEH MELAYANG atau MENABRAK BALOK:
   - pipa air bersih (plumbing_clean, diameterMm 25): naik dari shaft dinding ke plenum plafon y = wallHeightM - 0.48 (di bawah soffit balok), lalu belok siku 90° mengikuti koridor/dinding basah kamar mandi & dapur dan turun vertikal di dinding ke y = 0.9m.
   - pipa air kotor/limbah (plumbing_waste, diameterMm 110): tertanam rapi di bawah pelat lantai pada elevasi y = -0.22m s/d -0.40m menuju bak kontrol luar bangunan.
   - jalur kabel & panel MCB (electrical, diameterMm 28): naik dari panel dinding ke plenum plafon y = wallHeightM - 0.38 dan bercabang ortogonal ke pusat ruangan.
   - ducting/pipa AC HVAC (hvac, diameterMm 150): melintas lurus ortogonal di plenum plafon elevasi y = wallHeightM - 0.62 di bawah balok struktur.
5. RAB (Rencana Anggaran Biaya) lengkap berbasis standar SNI / AHSP Indonesia tahun berjalan dalam Rupiah (IDR), mencakup kategori 'Persiapan', 'Struktur', 'Arsitektur', dan 'MEP'. Pastikan totalPriceIdr = Math.round(volume * unitPriceIdr).
6. Penjadwalan konstruksi (scheduleTasks) mingguan yang logis dari minggu ke-1 hingga selesai, dengan total weightPct = 100%.

Parameter proyek:
- Nama Proyek: ${projectName}
- Jumlah Lantai: ${floors}
- Gaya Arsitektur: ${style}
- Catatan Tambahan: ${promptDescription || 'Ekstrak dimensi, posisi ruang, pintu masuk, dan jendela seakurat mungkin dari gambar denah 2D yang diunggah.'}

Kembalikan HANYA JSON sesuai schema.`;

      parts.push({ text: instruction });

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectMeta: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  buildingType: { type: Type.STRING },
                  totalAreaM2: { type: Type.NUMBER },
                  durationWeeks: { type: Type.INTEGER },
                  materialStyle: { type: Type.STRING },
                  summary: { type: Type.STRING },
                },
                required: ['title', 'buildingType', 'totalAreaM2', 'durationWeeks', 'materialStyle', 'summary'],
              },
              bimModel: {
                type: Type.OBJECT,
                properties: {
                  widthM: { type: Type.NUMBER },
                  depthM: { type: Type.NUMBER },
                  wallHeightM: { type: Type.NUMBER },
                  floors: { type: Type.INTEGER },
                  facadeMotif: { type: Type.STRING },
                  palette: {
                    type: Type.OBJECT,
                    properties: {
                      wallColor: { type: Type.STRING },
                      trimColor: { type: Type.STRING },
                      roofColor: { type: Type.STRING },
                      woodTone: { type: Type.STRING },
                      floorAccent: { type: Type.STRING },
                    },
                    required: ['wallColor', 'trimColor', 'roofColor', 'woodTone', 'floorAccent'],
                  },
                  rooms: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        name: { type: Type.STRING },
                        type: { type: Type.STRING },
                        x: { type: Type.NUMBER },
                        z: { type: Type.NUMBER },
                        width: { type: Type.NUMBER },
                        depth: { type: Type.NUMBER },
                        floor: { type: Type.INTEGER },
                        floorFinish: { type: Type.STRING },
                      },
                      required: ['id', 'name', 'type', 'x', 'z', 'width', 'depth', 'floor', 'floorFinish'],
                    },
                  },
                  walls: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        x1: { type: Type.NUMBER },
                        z1: { type: Type.NUMBER },
                        x2: { type: Type.NUMBER },
                        z2: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                        thickness: { type: Type.NUMBER },
                        floor: { type: Type.INTEGER },
                        isExterior: { type: Type.BOOLEAN },
                        openings: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              type: { type: Type.STRING },
                              offsetRatio: { type: Type.NUMBER },
                              width: { type: Type.NUMBER },
                              height: { type: Type.NUMBER },
                              sillHeight: { type: Type.NUMBER },
                            },
                            required: ['type', 'offsetRatio', 'width', 'height', 'sillHeight'],
                          },
                        },
                      },
                      required: ['id', 'x1', 'z1', 'x2', 'z2', 'height', 'thickness', 'floor', 'isExterior'],
                    },
                  },
                  columns: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        x: { type: Type.NUMBER },
                        z: { type: Type.NUMBER },
                        width: { type: Type.NUMBER },
                        depth: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                        floor: { type: Type.INTEGER },
                        material: { type: Type.STRING },
                      },
                      required: ['id', 'x', 'z', 'width', 'depth', 'height', 'floor', 'material'],
                    },
                  },
                  beams: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        x1: { type: Type.NUMBER },
                        z1: { type: Type.NUMBER },
                        x2: { type: Type.NUMBER },
                        z2: { type: Type.NUMBER },
                        width: { type: Type.NUMBER },
                        depth: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        floor: { type: Type.INTEGER },
                      },
                      required: ['id', 'x1', 'z1', 'x2', 'z2', 'width', 'depth', 'y', 'floor'],
                    },
                  },
                  mepSystems: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        system: { type: Type.STRING },
                        label: { type: Type.STRING },
                        diameterMm: { type: Type.NUMBER },
                        points: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                              z: { type: Type.NUMBER },
                            },
                            required: ['x', 'y', 'z'],
                          },
                        },
                      },
                      required: ['id', 'system', 'label', 'diameterMm', 'points'],
                    },
                  },
                },
                required: ['widthM', 'depthM', 'wallHeightM', 'floors', 'palette', 'rooms', 'walls', 'columns', 'beams', 'mepSystems'],
              },
              rabItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    code: { type: Type.STRING },
                    category: { type: Type.STRING },
                    name: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    volume: { type: Type.NUMBER },
                    unitPriceIdr: { type: Type.NUMBER },
                    totalPriceIdr: { type: Type.NUMBER },
                  },
                  required: ['code', 'category', 'name', 'unit', 'volume', 'unitPriceIdr', 'totalPriceIdr'],
                },
              },
              scheduleTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    discipline: { type: Type.STRING },
                    startWeek: { type: Type.INTEGER },
                    durationWeeks: { type: Type.INTEGER },
                    weightPct: { type: Type.NUMBER },
                    progress: { type: Type.NUMBER },
                    status: { type: Type.STRING },
                  },
                  required: ['title', 'discipline', 'startWeek', 'durationWeeks', 'weightPct', 'progress', 'status'],
                },
              },
            },
            required: ['projectMeta', 'bimModel', 'rabItems', 'scheduleTasks'],
          },
        },
      });

      const parsed = safeParseJson(response.text);
      res.json(parsed);
    } catch (err) {
      const status = isTransientError(err) ? 503 : 500;
      res.status(status).json({ error: formatGeminiErrorMessage(err, 'Gagal memproses denah 2D dengan AI.') });
    }
  });

  // 2. Free AI Architectural Design & Material Palette Generator
  app.post('/api/ai/design-assistant', async (req, res) => {
    try {
      const { stylePrompt, preferredMotif, preferredFloor, preferredLighting, currentSummary } = req.body ?? {};
      const ai = getAiClient();

      const response = await generateContentWithRetry(ai, {
        contents: `Anda adalah arsitek dan desainer interior kelas dunia. Rancang spesifikasi desain arsitektur dan material PBR yang persis sesuai keinginan pengguna:
- Permintaan pengguna: "${stylePrompt || 'Tropis Kontemporer Kayu Jati & Batu Andesit'}"
- Preferensi Motif Fasad (jika dipilih): ${preferredMotif || 'bebas sesuai gaya'}
- Preferensi Lantai Utama (jika dipilih): ${preferredFloor || 'bebas sesuai gaya'}
- Preferensi Pencahayaan (jika dipilih): ${preferredLighting || 'bebas sesuai gaya'}
- Konteks bangunan saat ini: ${JSON.stringify(currentSummary || {})}

Pilih nilai yang tepat dari opsi berikut:
- facadeMotif: 'stone_teak' | 'board_concrete' | 'brick_terracotta' | 'travertine_minimal' | 'slate_charcoal' | 'wood_cladding' | 'marble_fluted' | 'white_stucco'
- primaryFloorFinish: 'marble' | 'nero_marble' | 'oak_wood' | 'walnut_wood' | 'herringbone_oak' | 'ceramic_tile' | 'granite_matte' | 'deck_timber'
- roofFinish: 'standing_seam' | 'terracotta_tile' | 'shingle_dark' | 'concrete_deck'
- lightingPreset: 'golden_hour' | 'daylight_studio' | 'evening_warm' | 'overcast_soft'

Berikan skema warna hex harmonis untuk wallColor, trimColor, roofColor, woodTone, dan floorAccent serta catatan desain arsitektural dalam Bahasa Indonesia.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              styleName: { type: Type.STRING },
              facadeMotif: { type: Type.STRING },
              primaryFloorFinish: { type: Type.STRING },
              roofFinish: { type: Type.STRING },
              lightingPreset: { type: Type.STRING },
              palette: {
                type: Type.OBJECT,
                properties: {
                  wallColor: { type: Type.STRING },
                  trimColor: { type: Type.STRING },
                  roofColor: { type: Type.STRING },
                  woodTone: { type: Type.STRING },
                  floorAccent: { type: Type.STRING },
                },
                required: ['wallColor', 'trimColor', 'roofColor', 'woodTone', 'floorAccent'],
              },
              designNotes: { type: Type.STRING },
              materialSpecs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['styleName', 'facadeMotif', 'primaryFloorFinish', 'roofFinish', 'lightingPreset', 'palette', 'designNotes', 'materialSpecs'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const status = isTransientError(err) ? 503 : 500;
      res.status(status).json({ error: formatGeminiErrorMessage(err, 'Gagal menghasilkan desain AI.') });
    }
  });

  // 3. Instant Render Studio AI Enhancement & Architectural Critique
  app.post('/api/ai/render-enhance', async (req, res) => {
    try {
      const { snapshotBase64, lightingPreset, style, projectTitle } = req.body ?? {};
      const ai = getAiClient();

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (snapshotBase64 && typeof snapshotBase64 === 'string') {
        const cleaned = stripDataUrlPrefix(snapshotBase64);
        parts.push({ inlineData: { mimeType: cleaned.mimeType, data: cleaned.data } });
      }
      parts.push({
        text: `Evaluasi hasil tangkapan render 3D proyek "${projectTitle || 'Arsiteka BIM'}" dengan preset pencahayaan "${lightingPreset}" dan gaya "${style}".
Berikan parameter kalibrasi fotorealistik instan (exposure, contrast, warmth, saturation) serta catatan kualitas pencahayaan alami (lux), bayangan, dan refleksi material dalam Bahasa Indonesia yang ringkas dan profesional.`,
      });

      const response = await generateContentWithRetry(ai, {
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              renderTitle: { type: Type.STRING },
              estimatedLux: { type: Type.STRING },
              atmosphereNote: { type: Type.STRING },
              materialHighlight: { type: Type.STRING },
              grading: {
                type: Type.OBJECT,
                properties: {
                  contrast: { type: Type.NUMBER },
                  brightness: { type: Type.NUMBER },
                  saturate: { type: Type.NUMBER },
                  warmthSepia: { type: Type.NUMBER },
                },
                required: ['contrast', 'brightness', 'saturate', 'warmthSepia'],
              },
            },
            required: ['renderTitle', 'estimatedLux', 'atmosphereNote', 'materialHighlight', 'grading'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const status = isTransientError(err) ? 503 : 500;
      res.status(status).json({ error: formatGeminiErrorMessage(err, 'Gagal menganalisis render instan.') });
    }
  });

  // 4. Automated Structural, Architectural & MEP Engineering Consultant
  app.post('/api/ai/consultant', async (req, res) => {
    try {
      const { discipline = 'Semua', question, projectContext } = req.body ?? {};
      const ai = getAiClient();

      const response = await generateContentWithRetry(ai, {
        contents: `Anda adalah Konsultan Teknik Terpadu (Teknik Sipil/Struktur, Arsitektur, dan MEP) bersertifikat di Indonesia.
Fokus Disiplin yang diminta: ${discipline}
Konteks Proyek Aktif: ${JSON.stringify(projectContext || {})}

Pertanyaan / Permintaan Audit:
"${question || 'Lakukan audit menyeluruh pada struktur, tata ruang arsitektur, dan sistem MEP proyek ini sesuai standar SNI.'}"

Berikan jawaban teknis yang presisi, mudah dipahami oleh kontraktor maupun pemilik proyek, merujuk SNI terkait (misalnya SNI 2847 Beton, SNI 1726 Gempa, PUIL 2011 Listrik, SNI Plumbing), serta sertakan 3-4 poin metrik pemeriksaan utama (highlights).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              highlights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                    status: { type: Type.STRING },
                  },
                  required: ['label', 'value', 'status'],
                },
              },
            },
            required: ['answer', 'highlights'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const status = isTransientError(err) ? 503 : 500;
      res.status(status).json({ error: formatGeminiErrorMessage(err, 'Gagal menghubungi konsultan AI.') });
    }
  });

  // 5. Real-time Shopdrawing Defect Detector & Repair Recommendations
  app.post('/api/ai/shopdrawing-review', async (req, res) => {
    try {
      const { imageBase64, mimeType, disciplineFocus = 'Semua Disiplin', notes = '' } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Gambar shopdrawing wajib disertakan.' });
        return;
      }

      const cleaned = stripDataUrlPrefix(imageBase64);
      const ai = getAiClient();

      const response = await generateContentWithRetry(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || cleaned.mimeType,
                data: cleaned.data,
              },
            },
            {
              text: `Anda adalah QA/QC Engineer & Reviewer Shopdrawing senior untuk disiplin Struktur, Arsitektur, dan MEP.
Periksa gambar shopdrawing ini secara teliti (Fokus: ${disciplineFocus}). Catatan pengguna: ${notes || 'Periksa potensi bentrokan (clash), kesalahan detail tulangan, elevasi, kemiringan pipa, atau standar gambar kerja.'}

Identifikasi 3 hingga 6 temuan konkret lengkap dengan koordinat posisi pada gambar dalam persentase (xPct: 0-100 dari kiri, yPct: 0-100 dari atas), tingkat keparahan ('critical' | 'warning' | 'info'), disiplin ('Struktur' | 'Arsitek' | 'MEP'), referensi standar (SNI/PUIL/ASHRAE), penjelasan masalah, dan rekomendasi perbaikan teknis langkah demi langkah.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              drawingTitle: { type: Type.STRING },
              overallStatus: { type: Type.STRING },
              summary: { type: Type.STRING },
              findings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    discipline: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                    standardRef: { type: Type.STRING },
                    xPct: { type: Type.NUMBER },
                    yPct: { type: Type.NUMBER },
                  },
                  required: ['id', 'discipline', 'severity', 'title', 'detail', 'recommendation', 'standardRef', 'xPct', 'yPct'],
                },
              },
            },
            required: ['drawingTitle', 'overallStatus', 'summary', 'findings'],
          },
        },
      });

      res.json(safeParseJson(response.text));
    } catch (err) {
      const status = isTransientError(err) ? 503 : 500;
      res.status(status).json({ error: formatGeminiErrorMessage(err, 'Gagal memeriksa shopdrawing dengan AI.') });
    }
  });

  // Vite dev middleware or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Real-time WebSocket Collaboration Server at /ws
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let joinedRoomId: string | null = null;
    let currentClientId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:join') {
          const roomId = String(msg.roomId || 'default').slice(0, 64);
          const clientId = String(msg.clientId || `peer_${Date.now()}`).slice(0, 64);
          joinedRoomId = roomId;
          currentClientId = clientId;

          const room = getOrCreateRoom(roomId);
          const peer: RoomPeer = {
            clientId,
            name: String(msg.name || 'Insinyur Tamu').slice(0, 48),
            discipline: String(msg.discipline || 'Arsitek').slice(0, 24),
            color: String(msg.color || '#1D4ED8').slice(0, 16),
            activeTab: String(msg.activeTab || 'studio'),
            ws,
          };
          room.peers.set(clientId, peer);

          const peersList = Array.from(room.peers.values()).map((p) => ({
            clientId: p.clientId,
            name: p.name,
            discipline: p.discipline,
            color: p.color,
            activeTab: p.activeTab,
            cursor: p.cursor,
            lastSeen: Date.now(),
          }));

          ws.send(
            JSON.stringify({
              type: 'room:state',
              roomId,
              peers: peersList,
              bimModel: room.bimModel,
              rabItems: room.rabItems,
              scheduleTasks: room.scheduleTasks,
              annotations: room.annotations,
              lightingPreset: room.lightingPreset,
              messages: room.messages.slice(-40),
            })
          );

          broadcastToRoom(
            roomId,
            {
              type: 'user:joined',
              peer: {
                clientId: peer.clientId,
                name: peer.name,
                discipline: peer.discipline,
                color: peer.color,
                activeTab: peer.activeTab,
                lastSeen: Date.now(),
              },
            },
            clientId
          );
          return;
        }

        if (!joinedRoomId || !currentClientId) return;
        const room = getOrCreateRoom(joinedRoomId);

        if (msg.type === 'presence:update') {
          const peer = room.peers.get(currentClientId);
          if (peer) {
            if (msg.activeTab) peer.activeTab = String(msg.activeTab);
            if (msg.cursor) peer.cursor = msg.cursor;
            broadcastToRoom(
              joinedRoomId,
              {
                type: 'presence:moved',
                clientId: currentClientId,
                activeTab: peer.activeTab,
                cursor: peer.cursor,
              },
              currentClientId
            );
          }
        } else if (msg.type === 'bim:patch') {
          room.bimModel = msg.bimModel;
          if (msg.lightingPreset) room.lightingPreset = msg.lightingPreset;
          broadcastToRoom(
            joinedRoomId,
            {
              type: 'bim:updated',
              senderId: currentClientId,
              bimModel: msg.bimModel,
              lightingPreset: msg.lightingPreset,
            },
            currentClientId
          );
        } else if (msg.type === 'rab:patch') {
          room.rabItems = msg.rabItems;
          broadcastToRoom(
            joinedRoomId,
            {
              type: 'rab:updated',
              senderId: currentClientId,
              rabItems: msg.rabItems,
            },
            currentClientId
          );
        } else if (msg.type === 'schedule:patch') {
          room.scheduleTasks = msg.scheduleTasks;
          broadcastToRoom(
            joinedRoomId,
            {
              type: 'schedule:updated',
              senderId: currentClientId,
              scheduleTasks: msg.scheduleTasks,
            },
            currentClientId
          );
        } else if (msg.type === 'annotation:patch') {
          room.annotations = msg.annotations;
          broadcastToRoom(
            joinedRoomId,
            {
              type: 'annotation:updated',
              senderId: currentClientId,
              annotations: msg.annotations,
            },
            currentClientId
          );
        } else if (msg.type === 'chat:message') {
          const entry = {
            id: String(msg.id || `msg_${Date.now()}`),
            authorName: String(msg.authorName || 'Kolaborator').slice(0, 48),
            discipline: String(msg.discipline || 'Umum').slice(0, 24),
            text: String(msg.text || '').slice(0, 500),
            timestamp: new Date().toISOString(),
          };
          if (entry.text.trim()) {
            room.messages.push(entry);
            if (room.messages.length > 100) room.messages.shift();
            broadcastToRoom(joinedRoomId, { type: 'chat:new', message: entry });
          }
        }
      } catch {
        // Ignore malformed socket payloads
      }
    });

    ws.on('close', () => {
      if (joinedRoomId && currentClientId) {
        const room = rooms.get(joinedRoomId);
        if (room) {
          room.peers.delete(currentClientId);
          broadcastToRoom(joinedRoomId, {
            type: 'user:left',
            clientId: currentClientId,
          });
          if (room.peers.size === 0) {
            // Keep room data briefly or leave in memory for quick reconnect
          }
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Arsiteka BIM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
