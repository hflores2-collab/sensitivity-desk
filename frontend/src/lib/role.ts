import { useSyncExternalStore } from "react";

export type AppRole = "engineer" | "reviewer";
export interface Identity {
  role: AppRole;
  name: string;
}

const KEY = "feddgcai.identity";
const listeners = new Set<() => void>();
let cached: Identity | null | undefined;

function read(): Identity | null {
  if (cached !== undefined) return cached;
  try {
    const raw = localStorage.getItem(KEY);
    cached = raw ? (JSON.parse(raw) as Identity) : null;
  } catch {
    cached = null;
  }
  return cached;
}

export function setIdentity(identity: Identity | null) {
  cached = identity;
  if (identity) localStorage.setItem(KEY, JSON.stringify(identity));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useIdentity(): Identity | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
