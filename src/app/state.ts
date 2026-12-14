/**
 * What this browser remembers: the decisions made on the exceptions, the pool policy,
 * and which rooms a manager has signed off. The server rebuilds the whole week from
 * these on every request and keeps nothing. "Reset the demo" forgets all three.
 *
 * The key and shape are v1's, so a visitor who decided things on the old page finds
 * them still decided.
 */
import { useCallback, useEffect, useState } from "react";
import type { Approval, Policy, Resolution } from "../core/types.js";

export const STORAGE_KEY = "tasti-tips.v1";

export interface Saved {
  resolutions: Record<string, Resolution>;
  policy: Policy | null;
  approvals: Record<string, Approval>;
}

const blank = (): Saved => ({ resolutions: {}, policy: null, approvals: {} });

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Saved> | null;
    if (s && typeof s.resolutions === "object" && typeof s.approvals === "object") return { ...blank(), ...s } as Saved;
  } catch {
    // A private window or blocked storage: the demo still runs, it just forgets.
  }
  return blank();
}

function persist(s: Saved) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // See load().
  }
}

export function useSaved() {
  const [saved, setSaved] = useState<Saved>(load);

  // Another tab decided something: follow it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setSaved(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((fn: (s: Saved) => Saved) => {
    setSaved((prev) => {
      const next = fn(prev);
      persist(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to forget.
    }
    setSaved(blank());
  }, []);

  return { saved, update, reset };
}
