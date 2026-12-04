import { useSyncExternalStore } from 'react';
import { getOrCreateGlobalSingleton } from '@backstage/version-bridge';

/**
 * A single row in the shared "Local data" settings tab. Every plugin that
 * stores per-browser data contributes one entry describing what it stores and
 * how to clear it.
 */
export type LocalDataResetEntry = {
  /**
   * Stable identifier, unique across all contributing plugins. Used for
   * de-duplication and as the React key. e.g. `visited-entities`.
   */
  id: string;
  /** Short human-readable name, e.g. "Visited entities". */
  title: string;
  /** One-line explanation of what clearing this removes. */
  description: string;
  /** Runs when the user clicks the reset button. */
  action: () => void | Promise<void>;
  /** Toast shown after a successful reset. Defaults to `${title} cleared.`. */
  successMessage?: string;
  /** Button label. Defaults to "Clear". */
  buttonLabel?: string;
  /**
   * Ordering hint (ascending). Entries without a weight sort after those with
   * one, then alphabetically by title. Defaults to `undefined`.
   */
  order?: number;
};

/**
 * Registry state. Keep this shape stable across releases: it is shared by
 * every copy of this package that ends up in the same page.
 */
type RegistryState = {
  entries: Map<string, LocalDataResetEntry>;
  listeners: Set<() => void>;
  snapshot: LocalDataResetEntry[];
};

/**
 * Page-wide registry shared across plugins. It is a plain singleton rather
 * than an extension input so it behaves identically under the legacy app and
 * the New Frontend System, and so future plugins (homepage layout, feeds, …)
 * can contribute without depending on any particular host wiring — they only
 * need to import {@link registerLocalDataReset}.
 *
 * It lives on the global object, so the tab stays complete even if two
 * versions of this package are bundled.
 */
const state = getOrCreateGlobalSingleton<RegistryState>(
  'skywize:local-data-reset-registry',
  () => ({ entries: new Map(), listeners: new Set(), snapshot: [] }),
);

function recompute() {
  state.snapshot = [...state.entries.values()].sort((a, b) => {
    const aw = a.order ?? Number.POSITIVE_INFINITY;
    const bw = b.order ?? Number.POSITIVE_INFINITY;
    return aw - bw || a.title.localeCompare(b.title);
  });
  state.listeners.forEach(l => l());
}

/**
 * Registers (or replaces, by `id`) a reset entry in the shared "Local data"
 * settings tab. Safe to call at module-evaluation time. Returns an unregister
 * function. Replacing an existing entry logs a warning.
 */
export function registerLocalDataReset(entry: LocalDataResetEntry): () => void {
  const existing = state.entries.get(entry.id);
  if (existing && existing !== entry) {
    // eslint-disable-next-line no-console
    console.warn(
      `[local-data] Reset entry "${entry.id}" was registered twice; the later registration replaces the earlier one.`,
    );
  }
  state.entries.set(entry.id, entry);
  recompute();
  return () => {
    if (state.entries.get(entry.id) === entry) {
      state.entries.delete(entry.id);
      recompute();
    }
  };
}

/** Current registered entries, sorted for display. */
export function getLocalDataResets(): LocalDataResetEntry[] {
  return state.snapshot;
}

function subscribe(listener: () => void): () => void {
  state.listeners.add(listener);
  return () => state.listeners.delete(listener);
}

/** React hook returning the live, sorted list of registered reset entries. */
export function useLocalDataResets(): LocalDataResetEntry[] {
  return useSyncExternalStore(subscribe, getLocalDataResets, getLocalDataResets);
}
