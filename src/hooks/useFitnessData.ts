import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import {
  clampFloat,
  clampInt,
  createDemoSeedData,
  DailyLog,
  generateSafeId,
  getTodayKey,
  SvgLayerCard,
  ThemeMode,
  UserProfile,
  WorkoutExercise,
} from '../types/fitness';

const THEME_STORAGE_KEY = 'kinetik_theme_v1';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useFitnessData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

  const demoInit = useRef(createDemoSeedData());

  const [profile, setProfile] = useState<UserProfile>({
    uid: 'local',
    displayName: 'Twój Profil',
    calorieGoal: 650,
    stepGoal: 10000,
    theme: getInitialTheme(),
  });

  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLog>>(demoInit.current.dailyLogs);
  const [exercises, setExercises] = useState<WorkoutExercise[]>(demoInit.current.exercises);
  const [svgCards, setSvgCards] = useState<SvgLayerCard[]>([]);
  const [profileDocReady, setProfileDocReady] = useState(false);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  // Ensure parent /users/{uid} exists before subcollection reads/writes (Master Gate)
  const ensureParentUserDoc = useCallback(async (u: User, activeTheme: ThemeMode) => {
    const userPath = `users/${u.uid}`;
    const userRef = doc(db, 'users', u.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data();
        const loadedProfile: UserProfile = {
          uid: u.uid,
          displayName: typeof data.displayName === 'string' ? data.displayName : u.displayName || 'Użytkownik',
          calorieGoal: typeof data.calorieGoal === 'number' ? data.calorieGoal : 650,
          stepGoal: typeof data.stepGoal === 'number' ? data.stepGoal : 10000,
          theme: data.theme === 'dark' ? 'dark' : 'light',
        };
        setProfile(loadedProfile);
        setThemeState(loadedProfile.theme);
      } else {
        const displayName = (u.displayName || 'Użytkownik').slice(0, 100);
        await setDoc(userRef, {
          uid: u.uid,
          displayName,
          calorieGoal: 650,
          stepGoal: 10000,
          theme: activeTheme,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile({
          uid: u.uid,
          displayName,
          calorieGoal: 650,
          stepGoal: 10000,
          theme: activeTheme,
        });
      }
      setProfileDocReady(true);
    } catch (error) {
      setSyncError('Nie udało się zsynchronizować profilu w chmurze.');
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);
      if (nextUser) {
        setProfileDocReady(false);
        try {
          await ensureParentUserDoc(nextUser, getInitialTheme());
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfileDocReady(false);
        const freshDemo = createDemoSeedData();
        setDailyLogs(freshDemo.dailyLogs);
        setExercises(freshDemo.exercises);
        setSvgCards([]);
        setProfile((prev) => ({
          ...prev,
          uid: 'local',
          displayName: 'Tryb lokalny',
        }));
      }
    });
    return unsub;
  }, [ensureParentUserDoc]);

  const uid = user?.uid ?? null;

  // Live Firestore subscriptions gated on authReady && uid && profileDocReady
  useEffect(() => {
    if (!authReady || !uid || !profileDocReady) return;

    const logsPath = `users/${uid}/dailyLogs`;
    const logsQuery = query(
      collection(db, logsPath),
      where('ownerId', '==', uid),
      limit(60)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const nextMap: Record<string, DailyLog> = {};
        snap.forEach((d) => {
          const data = d.data();
          const key = typeof data.dateKey === 'string' ? data.dateKey : d.id;
          nextMap[key] = {
            dateKey: key,
            planTitle: typeof data.planTitle === 'string' ? data.planTitle : 'Plan treningowy',
            calories: typeof data.calories === 'number' ? data.calories : 0,
            steps: typeof data.steps === 'number' ? data.steps : 0,
          };
        });
        setDailyLogs(nextMap);
      },
      (error) => {
        setSyncError('Błąd odczytu dziennika aktywności.');
        handleFirestoreError(error, OperationType.LIST, logsPath);
      }
    );

    const exPath = `users/${uid}/exercises`;
    const exQuery = query(
      collection(db, exPath),
      where('ownerId', '==', uid),
      limit(120)
    );
    const unsubEx = onSnapshot(
      exQuery,
      (snap) => {
        const list: WorkoutExercise[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            dateKey: typeof data.dateKey === 'string' ? data.dateKey : getTodayKey(),
            name: typeof data.name === 'string' ? data.name : '',
            sets: typeof data.sets === 'number' ? data.sets : 3,
            reps: typeof data.reps === 'number' ? data.reps : 10,
            weightKg: typeof data.weightKg === 'number' ? data.weightKg : 0,
            completedSets: typeof data.completedSets === 'number' ? data.completedSets : 0,
            muscleGroup: typeof data.muscleGroup === 'string' ? data.muscleGroup : 'Klatka',
            order: typeof data.order === 'number' ? data.order : 0,
          });
        });
        list.sort((a, b) => a.order - b.order);
        setExercises(list);
      },
      (error) => {
        setSyncError('Błąd odczytu planu treningowego.');
        handleFirestoreError(error, OperationType.LIST, exPath);
      }
    );

    const cardsPath = `users/${uid}/svgCards`;
    const cardsQuery = query(
      collection(db, cardsPath),
      where('ownerId', '==', uid),
      limit(20)
    );
    const unsubCards = onSnapshot(
      cardsQuery,
      (snap) => {
        const list: SvgLayerCard[] = [];
        snap.forEach((d) => {
          const data = d.data();
          const ts = data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : Date.now();
          list.push({
            id: d.id,
            title: typeof data.title === 'string' ? data.title : 'Karta SVG',
            prompt: typeof data.prompt === 'string' ? data.prompt : '',
            svgContent: typeof data.svgContent === 'string' ? data.svgContent : '',
            updatedAtMs: ts,
          });
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setSvgCards(list);
      },
      (error) => {
        setSyncError('Błąd odczytu kart SVG.');
        handleFirestoreError(error, OperationType.LIST, cardsPath);
      }
    );

    return () => {
      unsubLogs();
      unsubEx();
      unsubCards();
    };
  }, [authReady, uid, profileDocReady]);

  // Theme toggle (persisted locally + synced to Firestore if signed in)
  const setTheme = useCallback(
    async (next: ThemeMode) => {
      setThemeState(next);
      setProfile((prev) => ({ ...prev, theme: next }));
      if (!uid || !profileDocReady) return;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          theme: next,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid, profileDocReady]
  );

  const toggleTheme = useCallback(() => {
    void setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  // Update goals & display name
  const updateProfileGoals = useCallback(
    async (updates: { displayName: string; calorieGoal: number; stepGoal: number }) => {
      const displayName = updates.displayName.trim().slice(0, 100) || 'Użytkownik';
      const calorieGoal = clampInt(updates.calorieGoal, 100, 10000);
      const stepGoal = clampInt(updates.stepGoal, 500, 100000);

      setProfile((prev) => ({ ...prev, displayName, calorieGoal, stepGoal }));
      if (!uid || !profileDocReady) return;

      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          displayName,
          calorieGoal,
          stepGoal,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid, profileDocReady]
  );

  // Upsert daily log (calories, steps, or planTitle)
  const upsertDailyLog = useCallback(
    async (dateKey: string, partial: Partial<Pick<DailyLog, 'planTitle' | 'calories' | 'steps'>>) => {
      const existing = dailyLogs[dateKey];
      const nextLog: DailyLog = {
        dateKey,
        planTitle: (partial.planTitle ?? existing?.planTitle ?? 'Plan treningowy').slice(0, 80),
        calories: clampInt(partial.calories ?? existing?.calories ?? 0, 0, 20000),
        steps: clampInt(partial.steps ?? existing?.steps ?? 0, 0, 200000),
      };

      setDailyLogs((prev) => ({ ...prev, [dateKey]: nextLog }));
      if (!uid || !profileDocReady) return;

      const path = `users/${uid}/dailyLogs/${dateKey}`;
      const ref = doc(db, 'users', uid, 'dailyLogs', dateKey);
      try {
        if (existing) {
          await updateDoc(ref, {
            planTitle: nextLog.planTitle,
            calories: nextLog.calories,
            steps: nextLog.steps,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            dateKey,
            planTitle: nextLog.planTitle,
            calories: nextLog.calories,
            steps: nextLog.steps,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [dailyLogs, uid, profileDocReady]
  );

  // Add workout exercise
  const addExercise = useCallback(
    async (input: {
      dateKey: string;
      name: string;
      sets: number;
      reps: number;
      weightKg: number;
      muscleGroup: string;
    }) => {
      const name = input.name.trim().slice(0, 100);
      if (!name) return;
      const sets = clampInt(input.sets, 1, 30);
      const reps = clampInt(input.reps, 1, 500);
      const weightKg = clampFloat(input.weightKg, 0, 1000);
      const muscleGroup = (input.muscleGroup || 'Klatka').slice(0, 40);
      const dayItems = exercises.filter((e) => e.dateKey === input.dateKey);
      const order = clampInt(dayItems.length, 0, 1000);
      const id = generateSafeId('ex');

      const nextEx: WorkoutExercise = {
        id,
        dateKey: input.dateKey,
        name,
        sets,
        reps,
        weightKg,
        completedSets: 0,
        muscleGroup,
        order,
      };

      setExercises((prev) => [...prev, nextEx]);
      if (!uid || !profileDocReady) return;

      const path = `users/${uid}/exercises/${id}`;
      try {
        await setDoc(doc(db, 'users', uid, 'exercises', id), {
          ownerId: uid,
          dateKey: input.dateKey,
          name,
          sets,
          reps,
          weightKg,
          completedSets: 0,
          muscleGroup,
          order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [exercises, uid, profileDocReady]
  );

  // Update exercise (sets, reps, name, weight, completedSets)
  const updateExercise = useCallback(
    async (id: string, updates: Partial<Omit<WorkoutExercise, 'id'>>) => {
      const current = exercises.find((e) => e.id === id);
      if (!current) return;

      const nextSets = clampInt(updates.sets ?? current.sets, 1, 30);
      const nextCompleted = clampInt(
        updates.completedSets ?? current.completedSets,
        0,
        nextSets
      );
      const nextReps = clampInt(updates.reps ?? current.reps, 1, 500);
      const nextWeight = clampFloat(updates.weightKg ?? current.weightKg, 0, 1000);
      const nextName = (updates.name ?? current.name).trim().slice(0, 100) || current.name;
      const nextGroup = (updates.muscleGroup ?? current.muscleGroup).slice(0, 40);
      const nextOrder = clampInt(updates.order ?? current.order, 0, 1000);

      const updatedItem: WorkoutExercise = {
        ...current,
        name: nextName,
        sets: nextSets,
        reps: nextReps,
        weightKg: nextWeight,
        completedSets: nextCompleted,
        muscleGroup: nextGroup,
        order: nextOrder,
      };

      setExercises((prev) => prev.map((item) => (item.id === id ? updatedItem : item)));

      // Automatically credit ~18 kcal when completing an extra set
      const deltaSets = nextCompleted - current.completedSets;
      if (deltaSets !== 0) {
        const dayLog = dailyLogs[current.dateKey];
        const nextCals = clampInt((dayLog?.calories ?? 0) + deltaSets * 18, 0, 20000);
        void upsertDailyLog(current.dateKey, { calories: nextCals });
      }

      if (!uid || !profileDocReady) return;

      const path = `users/${uid}/exercises/${id}`;
      try {
        const onlyCompletedChanged =
          updates.name === undefined &&
          updates.sets === undefined &&
          updates.reps === undefined &&
          updates.weightKg === undefined &&
          updates.muscleGroup === undefined &&
          updates.order === undefined &&
          updates.dateKey === undefined;

        if (onlyCompletedChanged) {
          await updateDoc(doc(db, 'users', uid, 'exercises', id), {
            completedSets: nextCompleted,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', uid, 'exercises', id), {
            name: nextName,
            sets: nextSets,
            reps: nextReps,
            weightKg: nextWeight,
            completedSets: nextCompleted,
            muscleGroup: nextGroup,
            order: nextOrder,
            dateKey: current.dateKey,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [exercises, dailyLogs, upsertDailyLog, uid, profileDocReady]
  );

  // Delete exercise
  const deleteExercise = useCallback(
    async (id: string) => {
      setExercises((prev) => prev.filter((item) => item.id !== id));
      if (!uid || !profileDocReady) return;

      const path = `users/${uid}/exercises/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'exercises', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, profileDocReady]
  );

  // Save SVG Layer Card
  const saveSvgCard = useCallback(
    async (input: { id?: string; title: string; prompt: string; svgContent: string }) => {
      const title = input.title.trim().slice(0, 100) || 'Karta treningowa';
      const prompt = input.prompt.trim().slice(0, 600);
      const svgContent = input.svgContent.slice(0, 250000);
      if (!svgContent) return null;

      const id = input.id || generateSafeId('svg');
      const card: SvgLayerCard = {
        id,
        title,
        prompt,
        svgContent,
        updatedAtMs: Date.now(),
      };

      setSvgCards((prev) => {
        const exists = prev.some((c) => c.id === id);
        return exists ? prev.map((c) => (c.id === id ? card : c)) : [card, ...prev];
      });

      if (!uid || !profileDocReady) return card;

      const path = `users/${uid}/svgCards/${id}`;
      try {
        const existsInState = Boolean(input.id);
        if (existsInState) {
          await updateDoc(doc(db, 'users', uid, 'svgCards', id), {
            title,
            svgContent,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'svgCards', id), {
            ownerId: uid,
            title,
            prompt,
            svgContent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return card;
      } catch (error) {
        handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid, profileDocReady]
  );

  const deleteSvgCard = useCallback(
    async (id: string) => {
      setSvgCards((prev) => prev.filter((c) => c.id !== id));
      if (!uid || !profileDocReady) return;
      const path = `users/${uid}/svgCards/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'svgCards', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, profileDocReady]
  );

  // Explicit user-triggered demo data seeding into Firestore (<= 10 docs batch)
  const seedCloudSampleWeek = useCallback(async () => {
    if (!uid || !profileDocReady) return;
    const demo = createDemoSeedData();
    const recentKeys = Object.keys(demo.dailyLogs).sort().slice(-7);
    const batch = writeBatch(db);

    for (const key of recentKeys) {
      const log = demo.dailyLogs[key];
      batch.set(doc(db, 'users', uid, 'dailyLogs', key), {
        ownerId: uid,
        dateKey: log.dateKey,
        planTitle: log.planTitle,
        calories: log.calories,
        steps: log.steps,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ex of demo.exercises.slice(0, 3)) {
      const id = generateSafeId('ex');
      batch.set(doc(db, 'users', uid, 'exercises', id), {
        ownerId: uid,
        dateKey: ex.dateKey,
        name: ex.name,
        sets: ex.sets,
        reps: ex.reps,
        weightKg: ex.weightKg,
        completedSets: ex.completedSets,
        muscleGroup: ex.muscleGroup,
        order: ex.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/dailyLogs`);
    }
  }, [uid, profileDocReady]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nie udało się zalogować przez Google.';
      setSyncError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signOutUser();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nie udało się wylogować.';
      setSyncError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  return {
    user,
    authReady,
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
  };
}
