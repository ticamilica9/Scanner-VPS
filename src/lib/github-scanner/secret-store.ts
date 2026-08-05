/**
 * Server-side finding secret store.
 *
 * Findings are emitted to the client with the secret masked (rawSecret is
 * stripped before emission). This module keeps the full value server-side so
 * the validation API can re-validate a key on demand — keyed by the finding's
 * stable `id`, which is the only thing the client ever references.
 *
 * The store is intentionally tiny and in-memory:
 *  - bounded (oldest entries are evicted past MAX_ENTRIES),
 *  - cleared when live-scan findings are cleared,
 *  - never serialized or exposed through any API response.
 */

interface StoredSecret {
  /** Full unmasked key value. NEVER ship this to the client. */
  secret: string;
  vendor: string;
  type: string;
}

const store = new Map<string, StoredSecret>();

const MAX_ENTRIES = 2000;

export function registerSecret(id: string, entry: StoredSecret): void {
  if (!id || !entry.secret) return;
  store.set(id, entry);
  // Evict oldest entries (Map iterates in insertion order) to bound memory.
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export function getSecret(id: string): StoredSecret | undefined {
  return store.get(id);
}

export function clearSecrets(): void {
  store.clear();
}

export function secretStoreSize(): number {
  return store.size;
}
