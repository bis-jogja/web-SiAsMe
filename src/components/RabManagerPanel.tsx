import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import type { RabItem, WorkCategory } from '../types/bim';

interface RabManagerPanelProps {
  items: RabItem[];
  ownerId: string;
  onChangeItems: (next: RabItem[]) => void;
}

const CATEGORIES: WorkCategory[] = ['Persiapan', 'Struktur', 'Arsitektur', 'MEP'];

export function formatIdr(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export const RabManagerPanel: React.FC<RabManagerPanelProps> = ({
  items,
  ownerId,
  onChangeItems,
}) => {
  const [filterCat, setFilterCat] = useState<'Semua' | WorkCategory>('Semua');
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<WorkCategory>('Struktur');
  const [newUnit, setNewUnit] = useState('m2');
  const [newVol, setNewVol] = useState('10');
  const [newPrice, setNewPrice] = useState('450000');

  const totalsByCategory = useMemo(() => {
    const map: Record<WorkCategory, number> = {
      Persiapan: 0,
      Struktur: 0,
      Arsitektur: 0,
      MEP: 0,
    };
    for (const item of items) {
      if (map[item.category] !== undefined) {
        map[item.category] += Number(item.totalPriceIdr) || 0;
      }
    }
    return map;
  }, [items]);

  const grandTotal = useMemo(
    () => Object.values(totalsByCategory).reduce((a, b) => a + b, 0),
    [totalsByCategory]
  );

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (filterCat !== 'Semua' && it.category !== filterCat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          it.name.toLowerCase().includes(q) ||
          it.code.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filterCat, search]);

  const handleUpdateField = (id: string, field: 'volume' | 'unitPriceIdr', raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    const updated = items.map((it) => {
      if (it.id !== id) return it;
      const volume = field === 'volume' ? num : it.volume;
      const unitPriceIdr = field === 'unitPriceIdr' ? num : it.unitPriceIdr;
      return {
        ...it,
        volume,
        unitPriceIdr,
        totalPriceIdr: Math.round(volume * unitPriceIdr),
      };
    });
    onChangeItems(updated);
  };

  const handleDelete = (id: string) => {
    onChangeItems(items.filter((it) => it.id !== id));
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const vol = Math.max(0, Number(newVol) || 0);
    const price = Math.max(0, Number(newPrice) || 0);
    const nextItem: RabItem = {
      id: `rab_${Date.now()}`,
      ownerId,
      category: newCat,
      code: `${newCat[0]}.${items.length + 1}`,
      name: newName.trim(),
      unit: newUnit.trim() || 'ls',
      volume: vol,
      unitPriceIdr: price,
      totalPriceIdr: Math.round(vol * price),
    };
    onChangeItems([...items, nextItem]);
    setNewName('');
  };

  const handleExportCsv = () => {
    const header = 'Kode,Kategori,Uraian Pekerjaan,Satuan,Volume,Harga Satuan (IDR),Total Harga (IDR)\n';
    const rows = items
      .map(
        (it) =>
          `"${it.code}","${it.category}","${it.name.replace(/"/g, '""')}","${it.unit}",${it.volume},${it.unitPriceIdr},${it.totalPriceIdr}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RAB_Arsiteka_BIM.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Rencana Anggaran Biaya (RAB) Terpadu
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estimasi otomatis berbasis volume BIM 3D & analisa harga satuan SNI · PPN belum termasuk
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500">Total Estimasi Konstruksi</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700">
                {formatIdr(grandTotal)}
              </div>
            </div>
            <button
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          {CATEGORIES.map((cat) => {
            const val = totalsByCategory[cat];
            const pct = grandTotal > 0 ? Math.round((val / grandTotal) * 100) : 0;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{cat}</span>
                  <span className="font-mono tabular-nums text-slate-500">{pct}%</span>
                </div>
                <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {formatIdr(val)}
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      cat === 'Struktur'
                        ? 'bg-slate-700'
                        : cat === 'Arsitektur'
                          ? 'bg-teal-700'
                          : cat === 'MEP'
                            ? 'bg-amber-600'
                            : 'bg-blue-700'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter & Add Item Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['Semua', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterCat === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari item pekerjaan atau kode..."
            className="w-full sm:w-64 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>

        {/* High-Density Tabular Ledger */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                <th className="py-2.5 pr-3">Kode</th>
                <th className="py-2.5 pr-3">Disiplin</th>
                <th className="py-2.5 pr-3">Uraian Pekerjaan</th>
                <th className="py-2.5 px-2 text-right">Volume</th>
                <th className="py-2.5 px-2">Sat</th>
                <th className="py-2.5 px-2 text-right">Harga Satuan (Rp)</th>
                <th className="py-2.5 pl-2 text-right">Jumlah Harga (Rp)</th>
                <th className="py-2.5 pl-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 pr-3 font-mono text-slate-500 whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-700 whitespace-nowrap">
                    {item.category}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-900 min-w-[220px]">{item.name}</td>
                  <td className="py-2.5 px-2 text-right">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={item.volume}
                      onChange={(e) => handleUpdateField(item.id, 'volume', e.target.value)}
                      className="w-20 text-right font-mono tabular-nums px-2 py-1 border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                      aria-label={`Volume ${item.name}`}
                    />
                  </td>
                  <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap">{item.unit}</td>
                  <td className="py-2.5 px-2 text-right">
                    <input
                      type="number"
                      step="5000"
                      min="0"
                      value={item.unitPriceIdr}
                      onChange={(e) => handleUpdateField(item.id, 'unitPriceIdr', e.target.value)}
                      className="w-28 text-right font-mono tabular-nums px-2 py-1 border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                      aria-label={`Harga satuan ${item.name}`}
                    />
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatIdr(item.totalPriceIdr)}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                      aria-label={`Hapus ${item.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Tidak ada item pekerjaan yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Add Custom RAB Item Form */}
        <form
          onSubmit={handleAddItem}
          className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Disiplin</label>
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as WorkCategory)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Uraian Pekerjaan Baru</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Pemasangan Panel Surya Rooftop 3kWp"
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Sat</label>
            <input
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Vol</label>
            <input
              type="number"
              step="0.1"
              value={newVol}
              onChange={(e) => setNewVol(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Harga Satuan</label>
            <input
              type="number"
              step="1000"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full px-3 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Item
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
