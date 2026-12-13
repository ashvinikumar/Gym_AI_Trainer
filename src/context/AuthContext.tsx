import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { authClient } from "../lib/auth";
import { AuthContext } from "./useAuth";
import type { TrainingPlan, User, UserProfile } from "../types";

function storageKey(userId: string, kind: "profile" | "plan") {
  return `gymai:${userId}:${kind}`;
}

function readLocal<T>(userId: string, kind: "profile" | "plan"): T | null {
  const raw = localStorage.getItem(storageKey(userId, kind));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function createStarterPlan(user: User, profile: UserProfile): TrainingPlan {
  const focusBySplit: Record<string, string[]> = {
    full_body: ["Full Body A", "Full Body B", "Full Body C"],
    upper_lower: ["Upper Body", "Lower Body", "Upper Body", "Lower Body"],
    ppl: ["Push", "Pull", "Legs", "Push", "Pull", "Legs"],
    custom: ["Full Body", "Upper Body", "Lower Body", "Conditioning"],
  };
  const exercises = [
    { name: "Squat or leg press", sets: 3, reps: "8-10", rest: "90 sec", rpe: 7 },
    { name: "Dumbbell bench press", sets: 3, reps: "8-12", rest: "90 sec", rpe: 7 },
    { name: "Romanian deadlift", sets: 3, reps: "8-10", rest: "90 sec", rpe: 7 },
    { name: "Lat pulldown or band row", sets: 3, reps: "10-12", rest: "60 sec", rpe: 7 },
    { name: "Plank", sets: 3, reps: "30-45 sec", rest: "45 sec", rpe: 6 },
  ];
  const focus = focusBySplit[profile.preferredSplit] ?? focusBySplit.upper_lower;
  const workoutCount = Math.min(profile.daysPerWeek, focus.length);

  return {
    id: crypto.randomUUID(),
    userId: user.id,
    overview: {
      goal: `A ${profile.goal} program for ${profile.experience} lifters`,
      frequency: `${profile.daysPerWeek} days per week`,
      split: profile.preferredSplit.replaceAll("_", "/"),
      notes:
        "Start with comfortable weights and leave two or three good repetitions in reserve. This is a starter template; adjust any movement that causes discomfort.",
    },
    weeklySchedule: Array.from({ length: workoutCount }, (_, index) => ({
      day: `Day ${index + 1}`,
      focus: focus[index % focus.length],
      exercises: exercises.map((exercise) => ({ ...exercise })),
    })),
    progression:
      "When you can complete the top end of the rep range on every set with good form, add a small amount of weight next time. If recovery suffers, reduce the load or take an extra rest day.",
    version: 1,
    createdAt: new Date().toISOString(),
  };
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [plan, setPlan] = useState<TrainingPlan | null>(null);
  const isRefreshingRef = useRef(false);

  const loadAccountData = useCallback(async (currentUser: User) => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;

    try {
      const apiUrl = import.meta.env.VITE_API_URL?.trim();
      if (apiUrl) {
        const [profileRes, planRes] = await Promise.all([
          fetch(`${apiUrl}/api/profile/${currentUser.id}`).catch(() => null),
          fetch(`${apiUrl}/api/plan/current/${currentUser.id}`).catch(() => null),
        ]);

        if (profileRes?.ok) {
          const remoteProfile = (await profileRes.json()) as UserProfile;
          localStorage.setItem(
            storageKey(currentUser.id, "profile"),
            JSON.stringify(remoteProfile),
          );
          setProfile(remoteProfile);
        } else {
          setProfile(readLocal<UserProfile>(currentUser.id, "profile"));
        }

        if (planRes?.ok) {
          const remotePlan = (await planRes.json()) as TrainingPlan;
          localStorage.setItem(
            storageKey(currentUser.id, "plan"),
            JSON.stringify(remotePlan),
          );
          setPlan(remotePlan);
        } else {
          setPlan(readLocal<TrainingPlan>(currentUser.id, "plan"));
        }
      } else {
        setProfile(readLocal<UserProfile>(currentUser.id, "profile"));
        setPlan(readLocal<TrainingPlan>(currentUser.id, "plan"));
      }
    } finally {
      isRefreshingRef.current = false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadUser() {
      try {
        const result = await authClient.getSession();
        if (!active) return;
        const authUser = result.data?.user;
        const normalizedUser: User | null = authUser
          ? {
              id: authUser.id,
              email: authUser.email,
              createdAt:
                "createdAt" in authUser && typeof authUser.createdAt === "string"
                  ? authUser.createdAt
                  : new Date().toISOString(),
            }
          : null;
        setUser(normalizedUser);

        if (normalizedUser) {
          await loadAccountData(normalizedUser);
        } else {
          setProfile(null);
          setPlan(null);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadUser();
    return () => {
      active = false;
    };
  }, [loadAccountData]);

  const refreshData = useCallback(async () => {
    if (!user) return;
    await loadAccountData(user);
  }, [user, loadAccountData]);

  async function saveProfile(
    data: Omit<UserProfile, "userId" | "updatedAt">,
  ) {
    if (!user) throw new Error("Sign in before saving your training profile.");
    const nextProfile: UserProfile = {
      ...data,
      userId: user.id,
      updatedAt: new Date().toISOString(),
    };
    const apiUrl = import.meta.env.VITE_API_URL?.trim();
    if (apiUrl) {
      const response = await fetch(`${apiUrl}/api/profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, ...data }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(result.error ?? "Could not save your profile.");
      }
    }
    localStorage.setItem(
      storageKey(user.id, "profile"),
      JSON.stringify(nextProfile),
    );
    setProfile(nextProfile);
  }

  async function generatePlan() {
    if (!user || !profile) {
      throw new Error("Save your training profile before generating a plan.");
    }
    const apiUrl = import.meta.env.VITE_API_URL?.trim();
    let nextPlan: TrainingPlan;
    if (apiUrl) {
      const response = await fetch(`${apiUrl}/api/plan/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(result.error ?? "Could not generate your plan.");
      }
      nextPlan = (await response.json()) as TrainingPlan;
    } else {
      nextPlan = createStarterPlan(user, profile);
    }
    localStorage.setItem(storageKey(user.id, "plan"), JSON.stringify(nextPlan));
    setPlan(nextPlan);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        profile,
        plan,
        saveProfile,
        generatePlan,
        refreshData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
