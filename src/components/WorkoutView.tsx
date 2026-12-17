import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Footprints,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  clampFloat,
  clampInt,
  DailyLog,
  formatPolishDateLabel,
  getWeekDates,
  MUSCLE_GROUPS,
  WORKOUT_TEMPLATES,
  WorkoutExercise,
} from '../types/fitness';

interface WorkoutViewProps {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  dailyLog: DailyLog;
  exercises: WorkoutExercise[];
  calorieGoal: number;
  stepGoal: number;
  onUpdateDailyLog: (
    dateKey: string,
    partial: Partial<Pick<DailyLog, 'planTitle' | 'calories' | 'steps'>>
  ) => Promise<void>;
  onAddExercise: (input: {
    dateKey: string;
    name: string;
    sets: number;
    reps: number;
    weightKg: number;
    muscleGroup: string;
  }) => Promise<void>;
  onUpdateExercise: (id: string, updates: Partial<Omit<WorkoutExercise, 'id'>>) => Promise<void>;
  onDeleteExercise: (id: string) => Promise<void>;
}

function ProgressRing({
  progress,
  colorClass,
  trackClass,
  size = 44,
  strokeWidth = 4.5,
}: {
  progress: number;
  colorClass: string;
  trackClass: string;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - clamped);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className={trackClass}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className={`${colorClass} transition-[stroke-dashoffset] duration-300 ease-out`}
      />
    </svg>
  );
}

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  selectedDate,
  onSelectDate,
  dailyLog,
  exercises,
  calorieGoal,
  stepGoal,
  onUpdateDailyLog,
  onAddExercise,
  onUpdateExercise,
  onDeleteExercise,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [editingPlanTitle, setEditingPlanTitle] = useState(false);
  const [planDraft, setPlanDraft] = useState(dailyLog.planTitle);

  // Metric quick-edit bottom sheet ('calories' | 'steps' | null)
  const [metricSheet, setMetricSheet] = useState<'calories' | 'steps' | null>(null);
  const [metricDraft, setMetricDraft] = useState('');

  // Exercise form state
  const [exName, setExName] = useState('');
  const [exSets, setExSets] = useState(4);
  const [exReps, setExReps] = useState(10);
  const [exWeight, setExWeight] = useState(0);
  const [exMuscle, setExMuscle] = useState<string>('Klatka');

  const weekDays = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const dayExercises = useMemo(
    () =>
      exercises
        .filter((e) => e.dateKey === selectedDate)
        .sort((a, b) => a.order - b.order),
    [exercises, selectedDate]
  );

  const workoutSummary = useMemo(() => {
    let totalSets = 0;
    let completedSets = 0;
    let totalReps = 0;
    for (const ex of dayExercises) {
      totalSets += ex.sets;
      completedSets += ex.completedSets;
      totalReps += ex.sets * ex.reps;
    }
    const pct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
    return { totalSets, completedSets, totalReps, pct };
  }, [dayExercises]);

  const openAddSheet = () => {
    setEditingExerciseId(null);
    setExName('');
    setExSets(4);
    setExReps(10);
    setExWeight(0);
    setExMuscle('Klatka');
    setSheetOpen(true);
  };

  const openEditSheet = (ex: WorkoutExercise) => {
    setEditingExerciseId(ex.id);
    setExName(ex.name);
    setExSets(ex.sets);
    setExReps(ex.reps);
    setExWeight(ex.weightKg);
    setExMuscle(ex.muscleGroup || 'Klatka');
    setSheetOpen(true);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = exName.trim();
    if (!cleaned) return;

    if (editingExerciseId) {
      await onUpdateExercise(editingExerciseId, {
        name: cleaned,
        sets: clampInt(exSets, 1, 30),
        reps: clampInt(exReps, 1, 500),
        weightKg: clampFloat(exWeight, 0, 1000),
        muscleGroup: exMuscle,
      });
    } else {
      await onAddExercise({
        dateKey: selectedDate,
        name: cleaned,
        sets: clampInt(exSets, 1, 30),
        reps: clampInt(exReps, 1, 500),
        weightKg: clampFloat(exWeight, 0, 1000),
        muscleGroup: exMuscle,
      });
    }
    setSheetOpen(false);
  };

  const handleSetTap = (ex: WorkoutExercise, setIndex: number) => {
    const nextCompleted = ex.completedSets === setIndex + 1 ? setIndex : setIndex + 1;
    void onUpdateExercise(ex.id, { completedSets: nextCompleted });
  };

  const handleSavePlanTitle = async () => {
    const cleaned = planDraft.trim().slice(0, 80) || 'Plan treningowy';
    setEditingPlanTitle(false);
    if (cleaned !== dailyLog.planTitle) {
      await onUpdateDailyLog(selectedDate, { planTitle: cleaned });
    }
  };

  const openMetricEditor = (kind: 'calories' | 'steps') => {
    setMetricSheet(kind);
    setMetricDraft(String(kind === 'calories' ? dailyLog.calories : dailyLog.steps));
  };

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricSheet) return;
    const num = parseInt(metricDraft, 10);
    if (metricSheet === 'calories') {
      await onUpdateDailyLog(selectedDate, { calories: clampInt(isNaN(num) ? 0 : num, 0, 20000) });
    } else {
      await onUpdateDailyLog(selectedDate, { steps: clampInt(isNaN(num) ? 0 : num, 0, 200000) });
    }
    setMetricSheet(null);
  };

  const stepProgress = stepGoal > 0 ? dailyLog.steps / stepGoal : 0;
  const calProgress = calorieGoal > 0 ? dailyLog.calories / calorieGoal : 0;

  return (
    <div className="space-y-5">
      {/* Horizontal iOS Date Scroller */}
      <section aria-label="Wybór dnia" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {formatPolishDateLabel(selectedDate)}
            </p>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
              Dziennik treningu
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 7)}
              aria-label="Poprzedni tydzień"
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-zinc-500 hover:text-[#111113] dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => Math.min(0, w + 7))}
              disabled={weekOffset >= 0}
              aria-label="Następny tydzień"
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-zinc-500 hover:text-[#111113] dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((day) => {
            const isSelected = day.dateKey === selectedDate;
            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => onSelectDate(day.dateKey)}
                className={`min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                    : 'bg-white dark:bg-[#1C1C1E] text-zinc-600 dark:text-zinc-400 border border-black/[0.05] dark:border-white/[0.06] hover:border-black/15 dark:hover:border-white/15'
                }`}
              >
                <span className="text-[11px] font-medium opacity-75">{day.weekdayShort}</span>
                <span className="text-sm font-semibold tabular-nums">{day.dayNumber}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* CENTRAL BAR ("Środkowa belka") — Plan treningowy, serie i powtórzenia */}
      <section
        aria-label="Środkowa belka planu treningowego"
        className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] overflow-hidden"
      >
        {/* Header of Central Workout Bar */}
        <div className="p-5 pb-4 border-b border-black/[0.05] dark:border-white/[0.06] flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {editingPlanTitle ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={planDraft}
                  maxLength={80}
                  onChange={(e) => setPlanDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSavePlanTitle();
                    if (e.key === 'Escape') setEditingPlanTitle(false);
                  }}
                  autoFocus
                  className="w-full px-3 py-1.5 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-base font-semibold text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/20"
                />
                <button
                  type="button"
                  onClick={() => void handleSavePlanTitle()}
                  aria-label="Zapisz nazwę planu"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPlanDraft(dailyLog.planTitle);
                  setEditingPlanTitle(true);
                }}
                className="group flex items-center gap-2 text-left max-w-full cursor-pointer"
              >
                <h2 className="text-lg font-semibold tracking-tight text-[#111113] dark:text-[#F5F5F7] truncate">
                  {dailyLog.planTitle || 'Plan treningowy'}
                </h2>
                <Pencil className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 shrink-0 transition-colors" />
              </button>
            )}

            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>{dayExercises.length} ćwiczeń</span>
              <span aria-hidden="true">·</span>
              <span>
                {workoutSummary.completedSets}/{workoutSummary.totalSets} serii
              </span>
              <span aria-hidden="true">·</span>
              <span>{workoutSummary.totalReps} powtórzeń</span>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddSheet}
            className="min-h-[44px] px-4 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Dodaj
          </button>
        </div>

        {/* Hairline completion bar */}
        <div className="h-[3px] w-full bg-black/[0.04] dark:bg-white/[0.06]">
          <div
            className="h-full bg-[#111113] dark:bg-white transition-all duration-300 ease-out"
            style={{ width: `${workoutSummary.pct}%` }}
          />
        </div>

        {/* Exercise list inside the central workout bar */}
        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {dayExercises.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#111113] dark:text-[#F5F5F7]">
                  Brak zapisanych ćwiczeń na ten dzień
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Zapisz ćwiczenia, liczbę serii i powtórzeń, aby śledzić postęp.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {WORKOUT_TEMPLATES.slice(0, 3).map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => void onUpdateDailyLog(selectedDate, { planTitle: tpl })}
                    className="px-3 py-2 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
                  >
                    {tpl}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            dayExercises.map((ex) => {
              const allDone = ex.completedSets >= ex.sets;
              return (
                <div
                  key={ex.id}
                  className="px-5 py-4 space-y-3 transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[15px] font-semibold leading-snug transition-colors ${
                          allDone
                            ? 'text-zinc-400 dark:text-zinc-500 line-through'
                            : 'text-[#111113] dark:text-[#F5F5F7]'
                        }`}
                      >
                        {ex.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        <span>{ex.muscleGroup}</span>
                        {ex.weightKg > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{ex.weightKg} kg</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {ex.sets} {ex.sets === 1 ? 'seria' : ex.sets < 5 ? 'serie' : 'serii'} ×{' '}
                          {ex.reps} powt.
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono-num text-sm font-semibold text-[#111113] dark:text-white pr-1.5">
                        {ex.sets}×{ex.reps}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditSheet(ex)}
                        aria-label={`Edytuj ${ex.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-[#111113] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteExercise(ex.id)}
                        aria-label={`Usuń ${ex.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Interactive set check-off strip */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {Array.from({ length: ex.sets }).map((_, idx) => {
                      const done = idx < ex.completedSets;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSetTap(ex, idx)}
                          aria-label={`Seria ${idx + 1} z ${ex.sets}`}
                          className={`min-h-[36px] min-w-[42px] px-2.5 rounded-xl text-xs font-mono-num font-medium flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer ${
                            done
                              ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                              : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {done ? <Check className="w-3.5 h-3.5" /> : <span>S{idx + 1}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* BOTTOM DUAL METRIC BARS ("Na dole dwie belki"): Left = Kroki, Right = Spalone kalorie */}
      <section aria-label="Dolne belki aktywności" className="grid grid-cols-2 gap-3.5">
        {/* Left Bar: Kroki (Steps) */}
        <div className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Footprints className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold truncate">Kroki</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Cel {stepGoal.toLocaleString('pl-PL')}
              </p>
            </div>
            <ProgressRing
              progress={stepProgress}
              colorClass="text-emerald-500 dark:text-emerald-400"
              trackClass="text-emerald-500/15 dark:text-emerald-400/15"
            />
          </div>

          <button
            type="button"
            onClick={() => openMetricEditor('steps')}
            className="text-left group cursor-pointer"
          >
            <div className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-white group-hover:opacity-80 transition-opacity">
              {dailyLog.steps.toLocaleString('pl-PL')}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
              {Math.min(999, Math.round(stepProgress * 100))}% dziennego celu
            </p>
          </button>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                void onUpdateDailyLog(selectedDate, {
                  steps: clampInt(dailyLog.steps + 500, 0, 200000),
                })
              }
              className="flex-1 min-h-[40px] rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-semibold text-[#111113] dark:text-white hover:bg-black/[0.08] dark:hover:bg-white/[0.12] active:scale-[0.98] transition-all cursor-pointer tabular-nums"
            >
              +500
            </button>
            <button
              type="button"
              onClick={() => openMetricEditor('steps')}
              aria-label="Edytuj kroki"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 flex items-center justify-center hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Bar: Spalone kalorie (Burned Calories) */}
        <div className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[#FF2D55] dark:text-[#FF375F]">
                <Flame className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold truncate">Kalorie</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Cel {calorieGoal.toLocaleString('pl-PL')} kcal
              </p>
            </div>
            <ProgressRing
              progress={calProgress}
              colorClass="text-[#FF2D55] dark:text-[#FF375F]"
              trackClass="text-[#FF2D55]/15 dark:text-[#FF375F]/15"
            />
          </div>

          <button
            type="button"
            onClick={() => openMetricEditor('calories')}
            className="text-left group cursor-pointer"
          >
            <div className="flex items-baseline gap-1">
              <span className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-white group-hover:opacity-80 transition-opacity">
                {dailyLog.calories.toLocaleString('pl-PL')}
              </span>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">kcal</span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
              {Math.min(999, Math.round(calProgress * 100))}% dziennego celu
            </p>
          </button>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                void onUpdateDailyLog(selectedDate, {
                  calories: clampInt(dailyLog.calories + 50, 0, 20000),
                })
              }
              className="flex-1 min-h-[40px] rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-semibold text-[#111113] dark:text-white hover:bg-black/[0.08] dark:hover:bg-white/[0.12] active:scale-[0.98] transition-all cursor-pointer tabular-nums"
            >
              +50 kcal
            </button>
            <button
              type="button"
              onClick={() => openMetricEditor('calories')}
              aria-label="Edytuj spalone kalorie"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 flex items-center justify-center hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Sheet: Add / Edit Exercise */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1C1E] border-t sm:border border-black/[0.06] dark:border-white/[0.08] p-5 pb-7 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#111113] dark:text-white">
                {editingExerciseId ? 'Edytuj ćwiczenie' : 'Nowe ćwiczenie'}
              </h3>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Zamknij"
                className="min-h-[40px] min-w-[40px] rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveExercise(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Nazwa ćwiczenia
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={exName}
                  onChange={(e) => setExName(e.target.value)}
                  placeholder="np. Przysiad ze sztangą"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-sm font-medium text-[#111113] dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Partia mięśniowa
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MUSCLE_GROUPS.map((group) => (
                    <button
                      key={group}
                      type="button"
                      onClick={() => setExMuscle(group)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        exMuscle === group
                          ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                          : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {group}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sets & Reps Steppers */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] space-y-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                    Serie
                  </span>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setExSets((s) => Math.max(1, s - 1))}
                      aria-label="Zmniejsz serie"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-[#111113] dark:text-white cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono-num text-xl font-bold text-[#111113] dark:text-white">
                      {exSets}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExSets((s) => Math.min(30, s + 1))}
                      aria-label="Zwiększ serie"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-[#111113] dark:text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] space-y-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                    Powtórzenia
                  </span>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setExReps((r) => Math.max(1, r - 1))}
                      aria-label="Zmniejsz powtórzenia"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-[#111113] dark:text-white cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono-num text-xl font-bold text-[#111113] dark:text-white">
                      {exReps}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExReps((r) => Math.min(500, r + 1))}
                      aria-label="Zwiększ powtórzenia"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-[#111113] dark:text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Obciążenie w kg (opcjonalnie)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step={0.5}
                  value={exWeight}
                  onChange={(e) => setExWeight(parseFloat(e.target.value) || 0)}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] font-mono-num text-sm font-semibold text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
              >
                {editingExerciseId ? 'Zapisz zmiany' : 'Zapisz w planie'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Edit Steps / Calories */}
      {metricSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMetricSheet(null)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1C1E] border-t sm:border border-black/[0.06] dark:border-white/[0.08] p-5 pb-7 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight text-[#111113] dark:text-white">
                {metricSheet === 'calories' ? 'Spalone kalorie (kcal)' : 'Dzienne kroki'}
              </h3>
              <button
                type="button"
                onClick={() => setMetricSheet(null)}
                aria-label="Zamknij"
                className="min-h-[40px] min-w-[40px] rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMetric(e)} className="space-y-4">
              <input
                type="number"
                min={0}
                max={metricSheet === 'calories' ? 20000 : 200000}
                value={metricDraft}
                onChange={(e) => setMetricDraft(e.target.value)}
                autoFocus
                className="w-full min-h-[54px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] font-mono-num text-2xl font-bold text-center text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
              >
                Zaktualizuj wynik
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
