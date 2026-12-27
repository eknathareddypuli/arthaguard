import type { Portfolio } from "./types";
import { portfolioSchema } from "./validation";

/** Swap this for a Supabase implementation (see db/schema.sql) without touching the UI. */
export interface PortfolioStore {
  load(): Promise<Portfolio | null>;
  save(p: Portfolio): Promise<boolean>;
}

const KEY = "arthaguard:portfolio:v1";

export const localStore: PortfolioStore = {
  async load() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = portfolioSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  },
  async save(p) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(p));
      return true;
    } catch {
      return false;
    }
  },
};
