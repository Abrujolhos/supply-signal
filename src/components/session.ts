/**
 * The work (files, findings, reviews, filters, chosen currency, impact inputs) belongs to one browser session:
 * a reload keeps it, a fresh open starts empty. It is saved under the session's own key, so another tab
 * opened meanwhile never wipes it. The activity log, bug reports and settings stay across opens.
 */
export interface Lasting {
  events: unknown;
  reports: unknown;
  settings: unknown;
}

export const LASTING_KEY = "lasting";
/** Where versions before 0.8.0 kept everything; read once for the log, reports and settings, then removed. */
export const LEGACY_KEY = "workspace";
export const WORK_PREFIX = "work:";
export const workKey = (session: string) => `${WORK_PREFIX}${session}`;
/** Work of other sessions not saved for this long is removed, unless their tab is still open. */
export const WORK_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * An open tab holds a Web Lock named after its session for as long as it lives, so other tabs can tell
 * its work is still in use. A browser without Web Locks falls back on the 12-hour rule alone.
 */
const LOCK_PREFIX = "supply-signal:session:";
export const sessionLock = (session: string) => `${LOCK_PREFIX}${session}`;
export const sessionOfLock = (name: string) => (name.startsWith(LOCK_PREFIX) ? name.slice(LOCK_PREFIX.length) : null);

/** Splits what is saved into what lasts and what belongs to the session. */
export function splitWorkspace<S extends Lasting>(saved: S): { lasting: Lasting; work: Omit<S, keyof Lasting> } {
  const { events, reports, settings, ...work } = saved;
  return { lasting: { events, reports, settings }, work };
}

export function restoreWorkspace<S extends Lasting, F>(
  lasting: Partial<Lasting> | undefined,
  work: (Partial<S> & { filters?: F; savedAt?: number }) | undefined,
  empty: S,
): { saved: S; filters: F | null; fresh: boolean } {
  const kept = { events: lasting?.events ?? empty.events, reports: lasting?.reports ?? empty.reports, settings: lasting?.settings ?? empty.settings };
  if (!work) return { saved: { ...empty, ...kept }, filters: null, fresh: true };
  const { filters, ...rest } = work;
  delete rest.savedAt;
  return { saved: { ...empty, ...rest, ...kept } as S, filters: filters ?? null, fresh: false };
}

/** Keys of other sessions' work last saved before the cut-off, leaving out the sessions of open tabs. */
export const staleWork = (saved: { key: string; savedAt?: number }[], current: string, now: number, open: ReadonlySet<string> = new Set()) =>
  saved
    .filter((s) => s.key.startsWith(WORK_PREFIX) && s.key !== workKey(current) && !open.has(s.key.slice(WORK_PREFIX.length)) && (s.savedAt ?? 0) < now - WORK_TTL_MS)
    .map((s) => s.key);
