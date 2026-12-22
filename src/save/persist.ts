import { isOutdated, migrate } from './migrations';
import { type SaveData, SaveError, validateSave } from './schema';
import { deserialize } from './serialize';

/** The single save of earlier versions, adopted by `save/library.ts`. */
export const SAVE_KEY = 'chalkflow.save.v1';
export const SETTINGS_KEY = 'chalkflow.settings';
/** Where an unreadable save is kept instead of being overwritten. */
export const CORRUPT_KEY = 'chalkflow.save.v1.corrupt';

/** Keys used while the game was called Sumflow, and the key each one moved to. */
const LEGACY_KEYS: readonly (readonly [string, string])[] = [
  ['sumflow.save.v1', SAVE_KEY],
  ['sumflow.settings', SETTINGS_KEY],
  ['sumflow.save.v1.corrupt', CORRUPT_KEY],
];

/**
 * Move the save and options written under the old name (Sumflow) to the current keys, once.
 * A key already written under the new name wins; the old one is removed only once copied.
 */
export function migrateLegacyStorage(): void {
  for (const [from, to] of LEGACY_KEYS) {
    const text = readStorage(from);
    if (text === null) continue;
    if (readStorage(to) === null && writeStorage(to, text) !== 'ok') continue;
    removeStorage(from);
  }
}

/** Prefix of the compressed format: deflate-raw, then base64. Plain JSON starts with `{`. */
const COMPRESSED_PREFIX = 'Z1:';

export function hasCompression(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: GenericTransformStream,
): Promise<Uint8Array> {
  const out = new Blob([bytes])
    .stream()
    .pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Compressed text of a save (PLAN §11.3), or plain JSON when compression is missing. */
export async function encodeSave(data: SaveData): Promise<string> {
  return compressSave(JSON.stringify(data));
}

export function isCompressed(text: string): boolean {
  return text.startsWith(COMPRESSED_PREFIX);
}

/** Compress the plain JSON text of a save, or return it as is when compression is missing. */
export async function compressSave(json: string): Promise<string> {
  if (!hasCompression()) return json;
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return COMPRESSED_PREFIX + toBase64(packed);
}

/** Plain JSON text, synchronous (used when the page is closing). */
export function encodeSaveSync(data: SaveData): string {
  return JSON.stringify(data);
}

/**
 * Parse a save in either format, migrate it to the current version and validate it.
 * Throws `SaveError` on any problem (reason `outdated` for a format too old to read, such as
 * version 1); never touches storage.
 */
export async function decodeSave(text: string): Promise<SaveData> {
  const trimmed = text.trim();
  let json: string;
  if (trimmed.startsWith(COMPRESSED_PREFIX)) {
    if (!hasCompression()) throw new SaveError('$ (compression unavailable)');
    try {
      const bytes = await pipe(
        fromBase64(trimmed.slice(COMPRESSED_PREFIX.length)),
        new DecompressionStream('deflate-raw'),
      );
      json = new TextDecoder().decode(bytes);
    } catch {
      throw new SaveError('$ (corrupted data)');
    }
  } else {
    json = trimmed;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new SaveError('$ (not JSON)');
  }
  if (isOutdated(raw)) throw new SaveError('$.version', 'outdated');
  const migrated = migrate(raw);
  if (!migrated) throw new SaveError('$.version');
  const data = validateSave(migrated);
  deserialize(data); // throws on overlapping objects
  return data;
}

export type WriteResult = 'ok' | 'quota' | 'unavailable';

/** Write text under a key; reports a full quota instead of throwing. */
export function writeStorage(storageKey: string, text: string): WriteResult {
  try {
    localStorage.setItem(storageKey, text);
    return 'ok';
  } catch (e) {
    const quota =
      e instanceof DOMException &&
      (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return quota ? 'quota' : 'unavailable';
  }
}

export function readStorage(storageKey: string): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

export function removeStorage(storageKey: string): void {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

/** Every key of the storage; empty when it is unavailable. */
export function storageKeys(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
  } catch {
    return [];
  }
}

/** Export file name: `chalkflow-AAAAMMJJ-HHMM.json` (local time). */
export function exportFileName(date: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `chalkflow-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}.json`;
}

/** Readable export (uncompressed, indented). */
export function exportText(data: SaveData): string {
  return JSON.stringify(data, null, 1);
}

/**
 * Ask the browser to keep this site's storage (PLAN-tactile §6.4): without it, a mobile
 * browser may erase the save of a site left unvisited for a few days. Returns true when
 * the storage is persistent. Some browsers ask the player, others decide on their own
 * (installed on the home screen, visited often).
 */
export async function requestPersistence(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator
    ?.storage,
): Promise<boolean> {
  if (!storage?.persist || !storage.persisted) return false;
  try {
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return false;
  }
}
