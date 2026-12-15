import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ScheduleTask, WorkCategory } from '../types/bim';

interface ScheduleGanttPanelProps {
  tasks: ScheduleTask[];
  ownerId: string;
  onChangeTasks: (next: ScheduleTask[]) => void;
}

const DISCIPLINES: WorkCategory[] = ['Persiapan', 'Struktur', 'Arsitektur', 'MEP'];

export const ScheduleGanttPanel: React.FC<ScheduleGanttPanelProps> = ({
  tasks,
  ownerId,
  onChangeTasks,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newDisc, setNewDisc] = useState<WorkCategory>('Arsitektur');
  const [newStart, setNewStart] = useState('4');
  const [newDur, setNewDur] = useState('3');
  const [newWeight, setNewWeight] = useState('8');

  const totalWeeks = useMemo(() => {
    let maxW = 12;
    for (const t of tasks) {
      maxW = Math.max(maxW, t.startWeek + t.durationWeeks - 1);
    }
    return Math.min(52, maxW);
  }, [tasks]);

  const totalWeight = useMemo(
    () => tasks.reduce((acc, t) => acc + (Number(t.weightPct) || 0), 0),
    [tasks]
  );

  const actualProgressPct = useMemo(() => {
    if (totalWeight <= 0) return 0;
    const sum = tasks.reduce(
      (acc, t) => acc + ((Number(t.weightPct) || 0) * (Number(t.progress) || 0)) / 100,
      0
    );
    return Number(((sum / totalWeight) * 100).toFixed(1));
  }, [tasks, totalWeight]);

  // Calculate Kurva-S Planned vs Actual cumulative curves
  const sCurvePoints = useMemo(() => {
    const weeks = Array.from({ length: totalWeeks + 1 }, (_, w) => w);
    const planned: number[] = [];
    const actual: number[] = [];

    for (const w of weeks) {
      if (w === 0) {
        planned.push(0);
        actual.push(0);
        continue;
      }
      let pCum = 0;
      let aCum = 0;
      for (const t of tasks) {
        const wNorm = totalWeight > 0 ? (t.weightPct / totalWeight) * 100 : 0;
        const start = t.startWeek;
        const end = t.startWeek + t.durationWeeks - 1;
        let ratio = 0;
        if (w >= end) ratio = 1;
        else if (w >= start) ratio = (w - start + 1) / t.durationWeeks;
        pCum += wNorm * ratio;
        aCum += wNorm * ratio * (t.progress / 100);
      }
      planned.push(Math.min(100, Number(pCum.toFixed(1))));
      actual.push(Math.min(100, Number(aCum.toFixed(1))));
    }
    return { weeks, planned, actual };
  }, [tasks, totalWeeks, totalWeight]);

  const handleProgressChange = (id: string, val: number) => {
    const clamped = Math.min(100, Math.max(0, val));
    onChangeTasks(
      tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              progress: clamped,
              status: clamped === 100 ? 'done' : clamped > 0 ? 'in_progress' : 'planned',
            }
          : t
      )
    );
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const task: ScheduleTask = {
      id: `sch_${Date.now()}`,
      ownerId,
      title: newTitle.trim(),
      discipline: newDisc,
      startWeek: Math.max(1, Number(newStart) || 1),
      durationWeeks: Math.max(1, Number(newDur) || 1),
      weightPct: Math.max(1, Number(newWeight) || 5),
      progress: 0,
      status: 'planned',
    };
    onChangeTasks([...tasks, task]);
    setNewTitle('');
  };

  const handleDelete = (id: string) => {
    onChangeTasks(tasks.filter((t) => t.id !== id));
  };

  // Build SVG polylines for Kurva-S
  const svgW = 760;
  const svgH = 200;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toCoords = (vals: number[]) =>
    vals
      .map((v, idx) => {
        const x = padL + (idx / Math.max(1, totalWeeks)) * plotW;
        const y = padT + plotH - (v / 100) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-6">
      {/* Summary & Kurva-S Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Penjadwalan Proyek & Kurva-S Realisasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Durasi terencana {totalWeeks} minggu · Bobot total{' '}
              <span className="font-mono tabular-nums">{totalWeight.toFixed(0)}%</span>
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div>
              <div className="text-xs text-slate-500">Progres Aktual Tertimbang</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700">
                {actualProgressPct}%
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-blue-700 inline-block" />
                Rencana (Kurva-S)
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                Realisasi Aktual
              </span>
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[520px] h-52"
            role="img"
            aria-label="Grafik Kurva-S Rencana dan Realisasi Konstruksi"
          >
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = padT + plotH - (pct / 100) * plotH;
              return (
                <g key={pct}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                    {pct}%
                  </text>
                </g>
              );
            })}

            {sCurvePoints.weeks.map((w) => {
              if (w % Math.max(1, Math.ceil(totalWeeks / 8)) !== 0 && w !== totalWeeks) return null;
              const x = padL + (w / Math.max(1, totalWeeks)) * plotW;
              return (
                <text key={w} x={x} y={svgH - 6} textAnchor="middle" fontSize="10" fill="#64748b">
                  M{w}
                </text>
              );
            })}

            <polyline
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="2.5"
              points={toCoords(sCurvePoints.planned)}
            />
            <polyline
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeDasharray="5 3"
              points={toCoords(sCurvePoints.actual)}
            />
          </svg>
        </div>
      </div>

      {/* Gantt Chart Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                <th className="py-2 pr-3 min-w-[210px]">Tahapan Pekerjaan</th>
                <th className="py-2 px-2">Disiplin</th>
                <th className="py-2 px-2 text-right">Bobot</th>
                <th className="py-2 px-2 min-w-[260px]">
                  Linimasa Mingguan (M1 – M{totalWeeks})
                </th>
                <th className="py-2 px-2 text-right">Progres</th>
                <th className="py-2 pl-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {tasks.map((task) => {
                const leftPct = ((task.startWeek - 1) / totalWeeks) * 100;
                const widthPct = (task.durationWeeks / totalWeeks) * 100;
                const barColor =
                  task.discipline === 'Struktur'
                    ? 'bg-slate-700'
                    : task.discipline === 'Arsitektur'
                      ? 'bg-teal-700'
                      : task.discipline === 'MEP'
                        ? 'bg-amber-600'
                        : 'bg-blue-700';

                return (
                  <tr key={task.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-3 font-medium text-slate-900">{task.title}</td>
                    <td className="py-3 px-2 text-slate-600 whitespace-nowrap">{task.discipline}</td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-600">
                      {task.weightPct}%
                    </td>
                    <td className="py-3 px-2">
                      <div className="relative h-6 bg-slate-100 rounded-md overflow-hidden">
                        <div
                          className={`absolute top-1 bottom-1 rounded ${barColor} opacity-25`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                        <div
                          className={`absolute top-1 bottom-1 rounded ${barColor}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${(widthPct * task.progress) / 100}%`,
                          }}
                        />
                        <span className="relative z-10 px-2 leading-6 text-[10px] font-mono tabular-nums text-slate-800">
                          M{task.startWeek}–M{task.startWeek + task.durationWeeks - 1}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={task.progress}
                          onChange={(e) => handleProgressChange(task.id, Number(e.target.value))}
                          className="w-16 accent-blue-700 cursor-pointer"
                          aria-label={`Progres ${task.title}`}
                        />
                        <span className="w-9 text-right font-mono tabular-nums text-slate-700">
                          {task.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <button
                        onClick={() => handleDelete(task.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                        aria-label={`Hapus ${task.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Schedule Task */}
        <form
          onSubmit={handleAddTask}
          className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Disiplin</label>
            <select
              value={newDisc}
              onChange={(e) => setNewDisc(e.target.value as WorkCategory)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Pekerjaan Baru</label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: Pemasangan Waterproofing Dak"
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Mulai M</label>
            <input
              type="number"
              min="1"
              value={newStart}
              onChange={(e) => setNewStart(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Durasi</label>
            <input
              type="number"
              min="1"
              value={newDur}
              onChange={(e) => setNewDur(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Bobot (%)</label>
            <input
              type="number"
              min="1"
              max="100"
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full px-3 py-2 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition-colors flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Jadwal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
