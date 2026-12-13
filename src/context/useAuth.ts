import { createContext, useContext } from "react";
import type { TrainingPlan, User, UserProfile } from "../types";

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  profile: UserProfile | null;
  plan: TrainingPlan | null;
  saveProfile: (
    profile: Omit<UserProfile, "userId" | "updatedAt">,
  ) => Promise<void>;
  generatePlan: () => Promise<void>;
  refreshData: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
