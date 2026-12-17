export type ThemeMode = 'light' | 'dark';
export type AppTab = 'workout' | 'stats' | 'coach' | 'layers' | 'profile';

export interface UserProfile {
  uid: string;
  displayName: string;
  calorieGoal: number;
  stepGoal: number;
  theme: ThemeMode;
}

export interface DailyLog {
  dateKey: string; // YYYY-MM-DD
  planTitle: string;
  calories: number;
  steps: number;
}

export interface WorkoutExercise {
  id: string;
  dateKey: string; // YYYY-MM-DD
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  completedSets: number;
  muscleGroup: string;
  order: number;
}

export interface SvgLayerCard {
  id: string;
  title: string;
  prompt: string;
  svgContent: string;
  updatedAtMs: number;
}

export const MUSCLE_GROUPS = [
  'Klatka',
  'Plecy',
  'Nogi',
  'Barki',
  'Ramiona',
  'Core',
  'Cardio',
] as const;

export const WORKOUT_TEMPLATES = [
  'Góra ciała · Siła',
  'Nogi i Pośladki',
  'Push · Klatka i Barki',
  'Pull · Plecy i Biceps',
  'Full Body · Mobilność',
  'Core i Kondycja',
] as const;

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayKey(): string {
  return formatDateKey(new Date());
}

export function getOffsetDateKey(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatDateKey(d);
}

export function getWeekDates(centerOffset = 0): Array<{
  dateKey: string;
  weekdayShort: string;
  dayNumber: number;
  isToday: boolean;
}> {
  const todayKey = getTodayKey();
  const days = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
  const result = [];
  for (let i = -5 + centerOffset; i <= 1 + centerOffset; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = formatDateKey(d);
    result.push({
      dateKey: key,
      weekdayShort: days[d.getDay()],
      dayNumber: d.getDate(),
      isToday: key === todayKey,
    });
  }
  return result;
}

export function formatPolishDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  const months = [
    'stycznia',
    'lutego',
    'marca',
    'kwietnia',
    'maja',
    'czerwca',
    'lipca',
    'sierpnia',
    'września',
    'października',
    'listopada',
    'grudnia',
  ];
  const weekdays = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
  return `${weekdays[date.getDay()]}, ${d} ${months[date.getMonth()]}`;
}

export function formatShortChartDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}`;
}

export function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function clampFloat(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val * 10) / 10));
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createDemoSeedData(): {
  dailyLogs: Record<string, DailyLog>;
  exercises: WorkoutExercise[];
} {
  const todayKey = getTodayKey();
  const sampleCal = [520, 610, 440, 720, 580, 690, 390, 640, 760, 510, 680, 740, 595, 485];
  const sampleSteps = [8420, 10340, 7210, 11850, 9460, 10920, 6540, 9810, 12430, 8190, 10670, 11320, 9150, 8420];
  const samplePlans = [
    'Push · Klatka i Barki',
    'Nogi i Pośladki',
    'Core i Kondycja',
    'Pull · Plecy i Biceps',
    'Góra ciała · Siła',
    'Full Body · Mobilność',
    'Regeneracja · Spacer',
  ];

  const dailyLogs: Record<string, DailyLog> = {};
  for (let i = 13; i >= 0; i--) {
    const key = getOffsetDateKey(-i);
    const idx = 13 - i;
    dailyLogs[key] = {
      dateKey: key,
      planTitle: i === 0 ? 'Góra ciała · Siła' : samplePlans[idx % samplePlans.length],
      calories: sampleCal[idx],
      steps: sampleSteps[idx],
    };
  }

  const exercises: WorkoutExercise[] = [
    {
      id: 'demo_ex_1',
      dateKey: todayKey,
      name: 'Wyciskanie sztangi na ławce płaskiej',
      sets: 4,
      reps: 8,
      weightKg: 75,
      completedSets: 3,
      muscleGroup: 'Klatka',
      order: 0,
    },
    {
      id: 'demo_ex_2',
      dateKey: todayKey,
      name: 'Podciąganie na drążku nachwytem',
      sets: 4,
      reps: 10,
      weightKg: 0,
      completedSets: 2,
      muscleGroup: 'Plecy',
      order: 1,
    },
    {
      id: 'demo_ex_3',
      dateKey: todayKey,
      name: 'Wyciskanie hantli nad głowę siedząc',
      sets: 3,
      reps: 12,
      weightKg: 22,
      completedSets: 1,
      muscleGroup: 'Barki',
      order: 2,
    },
    {
      id: 'demo_ex_4',
      dateKey: todayKey,
      name: 'Wiosłowanie hantlem w opadzie',
      sets: 3,
      reps: 12,
      weightKg: 28,
      completedSets: 0,
      muscleGroup: 'Plecy',
      order: 3,
    },
  ];

  return { dailyLogs, exercises };
}
