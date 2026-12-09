import { EDIT } from '../config/balance';
import { footprintTiles } from '../sim/entities';
import { fromBase64, hasCompression, toBase64 } from '../save/persist';
import { validateClip } from '../save/schema';
import type { Clip } from '../sim/clip';

/**
 * Shared plans (docs/plans.md): a clipboard entry written as a line of text that can be
 * sent in a chat or a forum post, and read back by another player.
 *
 * `CHALKFLOW-PLAN:1:` + base64 of the deflate-raw JSON, or `CHALKFLOW-PLAN:0:` + base64 of the
 * plain JSON where the browser cannot compress. Codes made while the game was called Sumflow
 * (`SUMFLOW-PLAN:`) are still read.
 */
export const PLAN_PREFIX = 'CHALKFLOW-PLAN:';
const LEGACY_PREFIX = 'SUMFLOW-PLAN:';
const COMPRESSED = `${PLAN_PREFIX}1:`;
const PLAIN = `${PLAN_PREFIX}0:`;
/** Longest code read (characters): a full 128 × 128 plan stays far below. */
const MAX_CODE_LENGTH = 400_000;
/** Longest JSON read once inflated (bytes): no code may blow up in memory. */
const MAX_JSON_BYTES = 4_000_000;

export class PlanError extends Error {}

/** Number of objects of a plan: belts, bridges and buildings. */
export function planObjects(clip: Clip): number {
  return clip.belts.length + clip.bridges.length + clip.buildings.length;
}

/**
 * A name as the player typed it: spaces trimmed, cut to the longest name. Empty, or the
 * default name, means no name (the plan shows its default one).
 */
export function cleanPlanName(text: string, defaultName: string): string | undefined {
  const name = [...text.trim()].slice(0, EDIT.planNameMaxLength).join('').trim();
  return name === '' || name === defaultName ? undefined : name;
}

/** Bytes through a (de)compression stream; stops with `PlanError` past `max` bytes. */
async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: GenericTransformStream,
  max = Infinity,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>)
    .getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new PlanError('too large');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Text code of a plan, name included. */
export async function encodePlan(clip: Clip): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(clip));
  if (!hasCompression()) return PLAIN + toBase64(json);
  return COMPRESSED + toBase64(await pipe(json, new CompressionStream('deflate-raw')));
}

/**
 * Read a plan code back. Throws `PlanError` on anything that is not a valid plan: wrong
 * prefix, bad base64 or JSON, a layout the save schema refuses, larger than the largest
 * selection, or an object outside the plan's box. A pasted code is never trusted.
 */
export async function decodePlan(code: string): Promise<Clip> {
  const raw = code.replace(/\s+/g, '');
  const text = raw.startsWith(LEGACY_PREFIX) ? PLAN_PREFIX + raw.slice(LEGACY_PREFIX.length) : raw;
  if (text.length > MAX_CODE_LENGTH) throw new PlanError('too long');
  const compressed = text.startsWith(COMPRESSED);
  if (!compressed && !text.startsWith(PLAIN)) throw new PlanError('not a plan');
  let clip: Clip;
  try {
    const bytes = fromBase64(text.slice(COMPRESSED.length));
    const json = compressed
      ? await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_JSON_BYTES)
      : bytes;
    clip = validateClip(JSON.parse(new TextDecoder().decode(json)), '$plan');
  } catch {
    throw new PlanError('unreadable');
  }
  if (clip.w > EDIT.maxSelection || clip.h > EDIT.maxSelection) throw new PlanError('too big');
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < clip.w && y < clip.h;
  const tiles = [
    ...clip.belts,
    ...clip.bridges,
    ...clip.buildings.flatMap((b) => footprintTiles(b.type, b.x, b.y, b.rot, b.mirror)),
  ];
  if (!tiles.every((t) => inside(t.x, t.y))) throw new PlanError('outside');
  if (planObjects(clip) === 0) throw new PlanError('empty');
  return clip;
}
