"use client";

import { createContext, useContext } from "react";
import type { Account } from "@/lib/client/dashboard";

export type DashboardContextValue = {
  account: Account;
  readOnly: boolean;
  reloadAccount: () => void;
  // Session expirée ou commerce absent : le cadre du tableau de bord reprend la main.
  onAuthError: (error: unknown) => boolean;
};

export const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (!value) throw new Error("useDashboard hors du tableau de bord");
  return value;
}
