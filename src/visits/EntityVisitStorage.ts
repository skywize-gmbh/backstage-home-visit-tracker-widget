/**
 * Browser-local store for entity visit counts. Everything here is per-user and
 * per-browser (backed by `window.localStorage`, one key per signed-in user) —
 * no backend is required, which keeps the plugin self-contained and
 * privacy-friendly.
 */
import { parseEntityRef } from '@backstage/catalog-model';

export type EntityVisitEntry = {
  /** Stringified entity ref, e.g. `component:default/my-service`. */
  ref: string;
  /** Total number of recorded visits. */
  count: number;
  /** ISO timestamp of the most recent visit. */
  lastVisited: string;
};

/** Pre-0.2 key, shared by every user of the browser. Removed on first read. */
const LEGACY_KEY = 'entity-visits:v1';
const KEY_PREFIX = 'entity-visits:';
const USER_KEY_PREFIX = `${KEY_PREFIX}v2:`;

/** Cap the store so a long-lived browser cannot grow it without bound. */
const MAX_ENTRIES = 500;

/** Visits older than this are dropped on read (90 days). */
export const VISIT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

const normalize = (ref: string) => ref.toLocaleLowerCase('en-US');
const keyFor = (userEntityRef: string) =>
  `${USER_KEY_PREFIX}${normalize(userEntityRef)}`;

/**
 * Anything on the same origin can write to localStorage, so only well-formed
 * entries are accepted; everything else is ignored instead of crashing the
 * entity page or the widgets.
 */
function isEntry(value: unknown): value is EntityVisitEntry {
  if (typeof value !== 'object' || value === null) return false;
  const { ref, count, lastVisited } = value as Record<string, unknown>;
  if (typeof ref !== 'string' || typeof lastVisited !== 'string') return false;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) {
    return false;
  }
  if (Number.isNaN(Date.parse(lastVisited))) return false;
  try {
    parseEntityRef(ref);
    return true;
  } catch {
    return false;
  }
}

let legacyDropped = false;

/** The v1 data cannot be attributed to a user, so it is discarded once. */
function dropLegacyOnce() {
  if (legacyDropped) return;
  legacyDropped = true;
  try {
    window.localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}

function readRaw(userEntityRef: string): EntityVisitEntry[] {
  dropLegacyOnce();
  try {
    const raw = window.localStorage.getItem(keyFor(userEntityRef));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - VISIT_RETENTION_MS;
    return parsed
      .filter(isEntry)
      .filter(e => Date.parse(e.lastVisited) >= cutoff)
      .map(({ ref, count, lastVisited }) => ({ ref, count, lastVisited }));
  } catch {
    return [];
  }
}

function writeRaw(userEntityRef: string, list: EntityVisitEntry[]) {
  try {
    window.localStorage.setItem(keyFor(userEntityRef), JSON.stringify(list));
  } catch {
    // ignore quota / private-mode errors
  }
}

/** Returns a copy of all recorded visits of the given user. */
export function readAll(userEntityRef: string): EntityVisitEntry[] {
  return readRaw(userEntityRef);
}

/**
 * Removes the visit history of every user of this browser. Backs the
 * "Visited entities" reset.
 */
export function clearAll(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(KEY_PREFIX)) keys.push(key);
    }
    keys.forEach(key => window.localStorage.removeItem(key));
  } catch {
    // ignore
  }
}

/**
 * Records a single visit of `userEntityRef` to `ref`, incrementing its count
 * and bumping its `lastVisited` timestamp. Refs are matched
 * case-insensitively.
 */
export function recordVisit(userEntityRef: string, ref: string): void {
  const now = new Date().toISOString();
  const refKey = normalize(ref);
  const list = readRaw(userEntityRef);

  const existing = list.find(e => normalize(e.ref) === refKey);
  if (existing) {
    existing.count += 1;
    existing.lastVisited = now;
  } else {
    list.push({ ref, count: 1, lastVisited: now });
  }

  // On overflow, drop the entries that were visited longest ago.
  list.sort((a, b) => b.lastVisited.localeCompare(a.lastVisited));
  writeRaw(userEntityRef, list.slice(0, MAX_ENTRIES));
}
