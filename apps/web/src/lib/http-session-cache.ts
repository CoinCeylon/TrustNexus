/**
 * Revision 2 cleanup helper for retired Phase 4B.1 sessionStorage caches.
 *
 * Member 2's updated Evidence API (Revision 2) persists public passport and
 * inspection history directly in SQLite and uses role-based demo bearer tokens
 * held only in memory. Browser storage (sessionStorage / localStorage) MUST NOT
 * store bearer tokens, raw identifiers, private keys, or credentials.
 *
 * Mock mode localStorage (`truecircuit.mock.state.v2`) remains completely
 * separate and untouched.
 */

const RETIRED_CREDENTIALS_SESSION_KEY = "truecircuit.http.credentials.v1";
const RETIRED_INSPECTOR_SESSION_KEY = "truecircuit.http.inspector.v1";

export function clearDeprecatedHttpSessionCaches(storageOverride?: Storage): void {
  const storage =
    storageOverride ??
    (typeof window !== "undefined" ? window.sessionStorage : undefined);
  if (!storage) return;
  try {
    storage.removeItem(RETIRED_CREDENTIALS_SESSION_KEY);
    storage.removeItem(RETIRED_INSPECTOR_SESSION_KEY);
  } catch {
    // Ignore storage access failures cleanly.
  }
}
