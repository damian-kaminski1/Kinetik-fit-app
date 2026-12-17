import React, { useMemo, useState } from 'react';
import { Flame, Footprints } from 'lucide-react';
import {
  DailyLog,
  formatShortChartDate,
  getOffsetDateKey,
  WorkoutExercise,
} from '../types/fitness';

interface StatsViewProps {
  dailyLogs: Record<string, DailyLog>;
  exercises: WorkoutExercise[];
  calorieGoal: number;
  stepGoal: number;
  compact?: boolean;
}

interface ChartPoint {
  dateKey: string;
  label: string;
  value: number;
}

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function MetricLineChart({
  title,
  unit,
  accentHex,
  gradientId,
  icon,
  points,
  goal,
}: {
  title: string;
  unit: string;
  accentHex: string;
  gradientId: string;
  icon: React.ReactNode;
  points: ChartPoint[];
  goal: number;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const summary = useMemo(() => {
    const values = points.map((p) => p.value);
    const total = values.reduce((a, b) => a + b, 0);
    const avg = values.length > 0 ? Math.round(total / values.length) : 0;
    const max = values.length > 0 ? Math.max(...values) : 0;
    return { total, avg, max };
  }, [points]);

  const width = 560;
  const height = 196;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const yMax = Math.max(goal * 1.15, summary.max * 1.15, 10);

  const coords = useMemo(() => {
    const denom = Math.max(1, points.length - 1);
    return points.map((pt, i) => ({
      x: padLeft + (i / denom) * innerW,
      y: padTop + innerH - (pt.value / yMax) * innerH,
    }));
  }, [points, innerW, innerH, yMax]);

  const linePath = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const last = coords[coords.length - 1];
    const first = coords[0];
    return `${linePath} L ${last.x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${first.x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;
  }, [coords, linePath, innerH]);

  const goalY = padTop + innerH - (Math.min(goal, yMax) / yMax) * innerH;
  const displayIdx = activeIndex !== null ? activeIndex : points.length - 1;
  const activePoint = points[displayIdx];
  const activeCoord = coords[displayIdx];

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setActiveIndex(closest);
  };

  // Pick 4 evenly spaced x-axis labels
  const tickIndices = useMemo(() => {
    if (points.length <= 5) return points.map((_, i) => i);
    const step = Math.floor((points.length - 1) / 3);
    return [0, step, step * 2, points.length - 1];
  }, [points]);

  return (
    <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: accentHex }}>
            {icon}
            <span>{title}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono-num text-3xl font-bold tracking-tight text-[#111113] dark:text-white">
              {(activePoint?.value ?? 0).toLocaleString('pl-PL')}
            </span>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{unit}</span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {activeIndex !== null ? `Dzień ${activePoint?.label}` : 'Ostatni dzień'} · Cel{' '}
            {goal.toLocaleString('pl-PL')} {unit}
          </p>
        </div>

        <div className="text-right space-y-0.5 tabular-nums">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Średnia</p>
          <p className="font-mono-num text-sm font-semibold text-[#111113] dark:text-white">
            {summary.avg.toLocaleString('pl-PL')}
          </p>
        </div>
      </div>

      {/* Interactive SVG Line Chart */}
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible touch-none select-none cursor-crosshair"
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActiveIndex(null)}
          role="img"
          aria-label={`Wykres liniowy: ${title}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.24" />
              <stop offset="100%" stopColor={accentHex} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal grid hairlines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + innerH * ratio;
            return (
              <line
                key={ratio}
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                className="stroke-black/[0.05] dark:stroke-white/[0.06]"
                strokeWidth="1"
              />
            );
          })}

          {/* Daily Goal reference dashed line */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={goalY}
            y2={goalY}
            stroke={accentHex}
            strokeOpacity="0.4"
            strokeDasharray="4 4"
            strokeWidth="1.25"
          />

          {/* Soft gradient area under spline */}
          <path d={areaPath} fill={`url(#${gradientId})`} />

          {/* Smooth line curve */}
          <path
            d={linePath}
            fill="none"
            stroke={accentHex}
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Vertical scrub hairline + active focus dot */}
          {activeCoord && (
            <>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={padTop}
                y2={padTop + innerH}
                className="stroke-black/15 dark:stroke-white/20"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="7"
                fill={accentHex}
                fillOpacity="0.18"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="4"
                fill={accentHex}
                className="stroke-white dark:stroke-[#1C1C1E]"
                strokeWidth="2"
              />
            </>
          )}

          {/* X-axis date ticks */}
          {tickIndices.map((idx) => {
            const c = coords[idx];
            const p = points[idx];
            if (!c || !p) return null;
            return (
              <text
                key={idx}
                x={c.x}
                y={height - 4}
                textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
                className="fill-zinc-400 dark:fill-zinc-500 text-[11px] font-mono-num"
              >
                {p.label}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Bottom concise metrics strip (unboxed typography) */}
      <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.06] grid grid-cols-3 gap-2 text-xs tabular-nums">
        <div>
          <p className="text-zinc-500 dark:text-zinc-400">Średnia</p>
          <p className="font-mono-num font-semibold text-[#111113] dark:text-white mt-0.5">
            {summary.avg.toLocaleString('pl-PL')}
          </p>
        </div>
        <div>
          <p className="text-zinc-500 dark:text-zinc-400">Rekord</p>
          <p className="font-mono-num font-semibold text-[#111113] dark:text-white mt-0.5">
            {summary.max.toLocaleString('pl-PL')}
          </p>
        </div>
        <div>
          <p className="text-zinc-500 dark:text-zinc-400">Łącznie</p>
          <p className="font-mono-num font-semibold text-[#111113] dark:text-white mt-0.5">
            {summary.total.toLocaleString('pl-PL')}
          </p>
        </div>
      </div>
    </section>
  );
}

export const StatsView: React.FC<StatsViewProps> = ({
  dailyLogs,
  exercises,
  calorieGoal,
  stepGoal,
  compact = false,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);

  const { caloriePoints, stepPoints, completedSetsTotal, totalVolumeReps, activeDays } = useMemo(() => {
    const cPts: ChartPoint[] = [];
    const sPts: ChartPoint[] = [];
    const keySet = new Set<string>();
    let active = 0;

    for (let i = rangeDays - 1; i >= 0; i--) {
      const key = getOffsetDateKey(-i);
      keySet.add(key);
      const log = dailyLogs[key];
      const cal = log?.calories ?? 0;
      const st = log?.steps ?? 0;
      if (cal > 0 || st > 0) active++;

      cPts.push({ dateKey: key, label: formatShortChartDate(key), value: cal });
      sPts.push({ dateKey: key, label: formatShortChartDate(key), value: st });
    }

    let setsDone = 0;
    let repsPlanned = 0;
    for (const ex of exercises) {
      if (keySet.has(ex.dateKey)) {
        setsDone += ex.completedSets;
        repsPlanned += ex.completedSets * ex.reps;
      }
    }

    return {
      caloriePoints: cPts,
      stepPoints: sPts,
      completedSetsTotal: setsDone,
      totalVolumeReps: repsPlanned,
      activeDays: active,
    };
  }, [dailyLogs, exercises, rangeDays]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Analiza aktywności
          </p>
          {compact ? (
            <h2 className="text-xl font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
              Statystyki
            </h2>
          ) : (
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
              Statystyki
            </h1>
          )}
        </div>

        {/* Native iOS Segmented Control for timeframe */}
        <div
          role="tablist"
          aria-label="Zakres czasu statystyk"
          className="inline-flex items-center p-1 rounded-2xl bg-black/[0.05] dark:bg-[#1C1C1E] border border-black/[0.04] dark:border-white/[0.06]"
        >
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              role="tab"
              aria-selected={rangeDays === days}
              onClick={() => setRangeDays(days)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                rangeDays === days
                  ? 'bg-white dark:bg-[#2C2C2E] text-[#111113] dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-white'
              }`}
            >
              {days} dni
            </button>
          ))}
        </div>
      </div>

      {/* Line Chart 1: Burned Calories */}
      <MetricLineChart
        title="Spalone kalorie"
        unit="kcal"
        accentHex="#FF2D55"
        gradientId="kinetikCalGradient"
        icon={<Flame className="w-4 h-4" />}
        points={caloriePoints}
        goal={calorieGoal}
      />

      {/* Line Chart 2: Steps */}
      <MetricLineChart
        title="Kroki"
        unit="kroków"
        accentHex="#10B981"
        gradientId="kinetikStepGradient"
        icon={<Footprints className="w-4 h-4" />}
        points={stepPoints}
        goal={stepGoal}
      />

      {/* Training Volume Overview */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5">
        <h2 className="text-sm font-semibold text-[#111113] dark:text-white mb-3.5">
          Podsumowanie treningowe ({rangeDays} dni)
        </h2>
        <div className="grid grid-cols-3 gap-3 tabular-nums">
          <div className="space-y-0.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Aktywne dni</p>
            <p className="font-mono-num text-xl font-bold text-[#111113] dark:text-white">
              {activeDays}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Ukończone serie</p>
            <p className="font-mono-num text-xl font-bold text-[#111113] dark:text-white">
              {completedSetsTotal}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Powtórzenia</p>
            <p className="font-mono-num text-xl font-bold text-[#111113] dark:text-white">
              {totalVolumeReps.toLocaleString('pl-PL')}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
