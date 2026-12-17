import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Cloud, LogIn, LogOut, Moon, Sparkles, Sun } from 'lucide-react';
import { ThemeMode, UserProfile } from '../types/fitness';

interface ProfileViewProps {
  user: User | null;
  authBusy: boolean;
  syncError: string | null;
  profile: UserProfile;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => Promise<void>;
  onUpdateGoals: (updates: {
    displayName: string;
    calorieGoal: number;
    stepGoal: number;
  }) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSeedSampleWeek: () => Promise<void>;
  hasCloudLogs: boolean;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  authBusy,
  syncError,
  profile,
  theme,
  onSetTheme,
  onUpdateGoals,
  onSignIn,
  onSignOut,
  onSeedSampleWeek,
  hasCloudLogs,
}) => {
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [calDraft, setCalDraft] = useState(String(profile.calorieGoal));
  const [stepDraft, setStepDraft] = useState(String(profile.stepGoal));
  const [savedToast, setSavedToast] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setNameDraft(profile.displayName);
    setCalDraft(String(profile.calorieGoal));
    setStepDraft(String(profile.stepGoal));
  }, [profile.displayName, profile.calorieGoal, profile.stepGoal]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateGoals({
      displayName: nameDraft,
      calorieGoal: parseInt(calDraft, 10) || 650,
      stepGoal: parseInt(stepDraft, 10) || 10000,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleWeek();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Konto i personalizacja
        </p>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
          Profil
        </h1>
      </div>

      {/* Firebase Google Auth Card */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Awatar użytkownika'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-black/[0.06] dark:border-white/[0.1]"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] flex items-center justify-center text-[#111113] dark:text-white font-semibold text-base">
              {(profile.displayName || 'K').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-[#111113] dark:text-white truncate">
              {user ? user.displayName || profile.displayName : 'Tryb lokalny'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {user
                ? `${user.email} · Zsynchronizowano z Firebase`
                : 'Zaloguj się przez Google, aby zapisywać treningi w chmurze'}
            </p>
          </div>
        </div>

        {syncError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-2xl px-3.5 py-2.5">
            {syncError}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5">
          {user ? (
            <>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignOut()}
                className="min-h-[44px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#111113] dark:text-white text-xs font-semibold flex items-center gap-2 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Wyloguj się
              </button>
              {!hasCloudLogs && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeed()}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {seeding ? 'Zapisywanie...' : 'Wczytaj przykładowy tydzień'}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignIn()}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {authBusy ? 'Łączenie z Google...' : 'Zaloguj przez Google'}
            </button>
          )}
        </div>
      </section>

      {/* Appearance: Dynamic Light & Dark OLED Theme Switch */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[#111113] dark:text-white">Wygląd aplikacji</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Przełączaj między jasnym alabastrem a głęboką czernią OLED.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void onSetTheme('light')}
            className={`min-h-[48px] px-4 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              theme === 'light'
                ? 'bg-[#111113] text-white'
                : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Sun className="w-4 h-4" />
            Jasny
          </button>
          <button
            type="button"
            onClick={() => void onSetTheme('dark')}
            className={`min-h-[48px] px-4 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              theme === 'dark'
                ? 'bg-white text-[#111113]'
                : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Moon className="w-4 h-4" />
            Ciemny OLED
          </button>
        </div>
      </section>

      {/* Daily Targets Form */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111113] dark:text-white">Dzienne cele</h2>
            {user && (
              <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                <Cloud className="w-3.5 h-3.5" />
                Firestore
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Imię lub nazwa
            </label>
            <input
              type="text"
              maxLength={100}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-sm font-medium text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Cel kroków
              </label>
              <input
                type="number"
                min={500}
                max={100000}
                value={stepDraft}
                onChange={(e) => setStepDraft(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] font-mono-num text-sm font-semibold text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Cel kalorii (kcal)
              </label>
              <input
                type="number"
                min={100}
                max={10000}
                value={calDraft}
                onChange={(e) => setCalDraft(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] font-mono-num text-sm font-semibold text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
          >
            {savedToast ? (
              <>
                <Check className="w-4 h-4" />
                Zapisano cele
              </>
            ) : (
              'Zapisz cele'
            )}
          </button>
        </form>
      </section>
    </div>
  );
};
