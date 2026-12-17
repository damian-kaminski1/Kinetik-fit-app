import React, { useMemo, useState } from 'react';
import {
  Activity,
  Dumbbell,
  Layers,
  Mic,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useFitnessData } from './hooks/useFitnessData';
import { AppTab, getTodayKey } from './types/fitness';
import { WorkoutView } from './components/WorkoutView';
import { StatsView } from './components/StatsView';
import { LiveCoachView } from './components/LiveCoachView';
import { SvgLayersView } from './components/SvgLayersView';
import { ProfileView } from './components/ProfileView';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'workout', label: 'Trening', icon: Dumbbell },
  { id: 'stats', label: 'Statystyki', icon: Activity },
  { id: 'coach', label: 'Trener AI', icon: Mic },
  { id: 'layers', label: 'Warstwy', icon: Layers },
  { id: 'profile', label: 'Profil', icon: UserIcon },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('workout');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());

  const {
    user,
    authBusy,
    syncError,
    theme,
    setTheme,
    toggleTheme,
    profile,
    dailyLogs,
    exercises,
    svgCards,
    updateProfileGoals,
    upsertDailyLog,
    addExercise,
    updateExercise,
    deleteExercise,
    saveSvgCard,
    deleteSvgCard,
    seedCloudSampleWeek,
    handleGoogleSignIn,
    handleSignOut,
  } = useFitnessData();

  const currentDailyLog = useMemo(
    () =>
      dailyLogs[selectedDate] ?? {
        dateKey: selectedDate,
        planTitle: 'Plan treningowy',
        calories: 0,
        steps: 0,
      },
    [dailyLogs, selectedDate]
  );

  const dayExercises = useMemo(
    () =>
      exercises
        .filter((e) => e.dateKey === selectedDate)
        .sort((a, b) => a.order - b.order),
    [exercises, selectedDate]
  );

  return (
    <div className="min-h-dvh bg-[#F5F5F7] dark:bg-[#000000] text-[#111113] dark:text-[#F5F5F7] flex flex-col">
      {/* Sticky Minimalist iOS / Desktop Top Bar (3-zone contract on desktop, compact 52px on mobile) */}
      <header className="sticky top-0 z-30 h-[54px] bg-[#F5F5F7]/85 dark:bg-[#000000]/85 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('workout')}
            className="text-lg font-bold tracking-tight text-[#111113] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kinetik
          </button>

          {/* Zone 2: Desktop single-line text navigation */}
          <nav
            aria-label="Nawigacja główna"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-500 dark:text-zinc-400"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#111113] dark:text-white font-semibold'
                      : 'hover:text-[#111113] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle + Account action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Przełącz na tryb jasny' : 'Przełącz na tryb ciemny'}
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                aria-label="Otwórz profil"
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profil'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-black/[0.08] dark:border-white/[0.15]"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-bold flex items-center justify-center">
                    {(user.displayName || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="min-h-[38px] px-3.5 rounded-full bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Zaloguj
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Canvas: Full mobile ergonomics + multi-column desktop companion */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'workout' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <WorkoutView
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                dailyLog={currentDailyLog}
                exercises={exercises}
                calorieGoal={profile.calorieGoal}
                stepGoal={profile.stepGoal}
                onUpdateDailyLog={upsertDailyLog}
                onAddExercise={addExercise}
                onUpdateExercise={updateExercise}
                onDeleteExercise={deleteExercise}
              />
            </div>

            {/* Desktop companion right column: Live statistics line charts */}
            <aside className="hidden lg:block lg:col-span-5 space-y-5">
              <StatsView
                dailyLogs={dailyLogs}
                exercises={exercises}
                calorieGoal={profile.calorieGoal}
                stepGoal={profile.stepGoal}
                compact
              />
            </aside>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="max-w-3xl mx-auto">
            <StatsView
              dailyLogs={dailyLogs}
              exercises={exercises}
              calorieGoal={profile.calorieGoal}
              stepGoal={profile.stepGoal}
            />
          </div>
        )}

        {activeTab === 'coach' && (
          <div className="max-w-2xl mx-auto">
            <LiveCoachView
              dailyLog={currentDailyLog}
              dayExercises={dayExercises}
              calorieGoal={profile.calorieGoal}
              stepGoal={profile.stepGoal}
            />
          </div>
        )}

        {activeTab === 'layers' && (
          <div className="max-w-5xl mx-auto">
            <SvgLayersView
              dailyLog={currentDailyLog}
              dayExercises={dayExercises}
              calorieGoal={profile.calorieGoal}
              stepGoal={profile.stepGoal}
              savedCards={svgCards}
              onSaveCard={saveSvgCard}
              onDeleteCard={deleteSvgCard}
            />
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="max-w-xl mx-auto">
            <ProfileView
              user={user}
              authBusy={authBusy}
              syncError={syncError}
              profile={profile}
              theme={theme}
              onSetTheme={setTheme}
              onUpdateGoals={updateProfileGoals}
              onSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onSeedSampleWeek={seedCloudSampleWeek}
              hasCloudLogs={Object.keys(dailyLogs).length > 0}
            />
          </div>
        )}
      </main>

      {/* Fixed iOS Translucent Bottom Tab Bar (Mobile Only, compact 60px) */}
      <nav
        aria-label="Dolna nawigacja iOS"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/88 dark:bg-[#0A0A0C]/88 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px] max-w-lg mx-auto px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#111113] dark:text-white'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
