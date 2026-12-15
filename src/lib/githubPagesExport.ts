import type { BimModelData, ConstructionProject, RabItem, ScheduleTask } from '../types/bim';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(n || 0));
}

export const GITHUB_PAGES_WORKFLOW_YML = `name: Deploy Arsiteka BIM to GitHub Pages

on:
  push:
    branches: ["main"]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: |
          if [ -f package-lock.json ]; then
            npm ci --legacy-peer-deps --no-audit --no-fund
          else
            npm install --legacy-peer-deps --no-audit --no-fund
          fi
      - env:
          VITE_BASE_PATH: /\${{ github.event.repository.name }}/
        run: |
          npm run build
          cp dist/index.html dist/404.html
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist
  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
`;

export function buildGitCommands(username: string, repo: string): string {
  const cleanUser = (username || 'username-anda').trim();
  const cleanRepo = (repo || 'arsiteka-bim-proyek').trim();
  return `git init
git add .
git commit -m "Deploy Arsiteka BIM web ke GitHub Pages"
git branch -M main
git remote add origin https://github.com/${cleanUser}/${cleanRepo}.git
git push -u origin main`;
}

export function generateStaticShowcaseHtml(
  project: ConstructionProject,
  bimModel: BimModelData,
  rabItems: RabItem[],
  scheduleTasks: ScheduleTask[],
  snapshotDataUrl?: string | null
): string {
  const totalRab = rabItems.reduce((s, r) => s + (Number(r.totalPriceIdr) || 0), 0);
  const roomRows = bimModel.rooms
    .map(
      (r) =>
        `<tr><td>${esc(r.name)}</td><td>Lt ${r.floor}</td><td>${r.width.toFixed(1)} × ${r.depth.toFixed(1)} m</td><td>${esc(r.floorFinish)}</td></tr>`
    )
    .join('');

  const mepRows = bimModel.mepSystems
    .map(
      (m) =>
        `<tr><td>${esc(m.label)}</td><td>${esc(m.system)}</td><td>Ø ${m.diameterMm} mm</td><td>${m.points.length} titik ortogonal</td></tr>`
    )
    .join('');

  const rabRows = rabItems
    .map(
      (item) =>
        `<tr><td>${esc(item.code)}</td><td>${esc(item.category)}</td><td>${esc(item.name)}</td><td class="num">${item.volume} ${esc(item.unit)}</td><td class="num">${formatRupiah(item.unitPriceIdr)}</td><td class="num bold">${formatRupiah(item.totalPriceIdr)}</td></tr>`
    )
    .join('');

  const taskRows = scheduleTasks
    .map(
      (t) =>
        `<tr><td>${esc(t.title)}</td><td>${esc(t.discipline)}</td><td class="num">Minggu ${t.startWeek}–${t.startWeek + t.durationWeeks - 1}</td><td class="num">${t.weightPct}%</td><td class="num">${t.progress}%</td></tr>`
    )
    .join('');

  const heroMedia = snapshotDataUrl
    ? `<div class="hero-img-wrap"><img src="${snapshotDataUrl}" alt="${esc(project.title)}" /></div>`
    : '';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(project.title)} — Portofolio BIM & RAB</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.55; }
    .wrap { max-width: 1120px; margin: 0 auto; padding: 32px 20px 64px; }
    header { border-bottom: 1px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 28px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; }
    h1 { font-size: clamp(1.5rem, 3vw, 2.25rem); margin: 0 0 6px; letter-spacing: -0.02em; }
    .meta { color: #475569; font-size: 0.9rem; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 28px; }
    .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; }
    .kpi-label { font-size: 0.78rem; color: #64748b; }
    .kpi-val { font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 4px; }
    .hero-img-wrap { margin-bottom: 28px; background: #0f172a; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; }
    .hero-img-wrap img { display: block; width: 100%; max-height: 480px; object-fit: cover; }
    section { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; margin-bottom: 22px; overflow-x: auto; }
    h2 { font-size: 1.05rem; margin: 0 0 14px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; text-align: left; }
    th { font-weight: 600; color: #475569; background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold { font-weight: 700; color: #0f172a; }
    footer { text-align: center; font-size: 0.8rem; color: #64748b; margin-top: 32px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>${esc(project.title)}</h1>
        <div class="meta">${esc(project.buildingType)} · ${esc(project.materialStyle)} · Arsiteka BIM</div>
      </div>
      <div class="meta">Kode Proyek: ${esc(project.shareCode)}</div>
    </header>

    ${heroMedia}

    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Dimensi Tapak Bangunan</div><div class="kpi-val">${bimModel.widthM.toFixed(1)} × ${bimModel.depthM.toFixed(1)} m</div></div>
      <div class="kpi"><div class="kpi-label">Luas Total Lantai</div><div class="kpi-val">${project.totalAreaM2.toFixed(1)} m²</div></div>
      <div class="kpi"><div class="kpi-label">Estimasi RAB (SNI)</div><div class="kpi-val">${formatRupiah(totalRab)}</div></div>
      <div class="kpi"><div class="kpi-label">Durasi Konstruksi</div><div class="kpi-val">${project.durationWeeks} Minggu</div></div>
    </div>

    <section>
      <h2>Program Ruang Arsitektur & Material Lantai</h2>
      <table>
        <thead><tr><th>Ruangan</th><th>Lantai</th><th>Dimensi</th><th>Material Finishing</th></tr></thead>
        <tbody>${roomRows}</tbody>
      </table>
    </section>

    <section>
      <h2>Koordinasi Jalur MEP Bebas Bentrokan</h2>
      <table>
        <thead><tr><th>Sistem</th><th>Kategori</th><th>Diameter</th><th>Rute Ortogonal</th></tr></thead>
        <tbody>${mepRows}</tbody>
      </table>
    </section>

    <section>
      <h2>Rencana Anggaran Biaya (RAB SNI)</h2>
      <table>
        <thead><tr><th>Kode</th><th>Kategori</th><th>Uraian Pekerjaan</th><th class="num">Volume</th><th class="num">Harga Satuan</th><th class="num">Total</th></tr></thead>
        <tbody>${rabRows}</tbody>
      </table>
    </section>

    <section>
      <h2>Jadwal Konstruksi Mingguan</h2>
      <table>
        <thead><tr><th>Pekerjaan</th><th>Disiplin</th><th class="num">Rentang</th><th class="num">Bobot</th><th class="num">Progres</th></tr></thead>
        <tbody>${taskRows}</tbody>
      </table>
    </section>

    <footer>Dipublikasikan sebagai web statis GitHub Pages dari Arsiteka BIM</footer>
  </div>
</body>
</html>`;
}
