/**
 * Cache of the eraser wipe traces (docs/obstacles), bounded by memory (issue #138). Every
 * eraser has its own trace, so a cache keyed by eraser would grow with the map explored: here
 * the traces drawn longest ago are released once the bitmaps pass a budget in bytes. A trace
 * drawn in the current frame is never released, so a trace on screen can never blink, even
 * when the budget is passed for a while (it is checked again at the next trace loaded).
 */

/** A bitmap the cache can hold, with its size in pixels. */
export interface TraceBitmap {
  readonly img: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

/**
 * Turns an SVG text into a bitmap, now or later (pictures load asynchronously in a browser),
 * by calling `done` once.
 */
export type TraceLoader = (svg: string, done: (bitmap: TraceBitmap) => void) => void;

interface Entry {
  bitmap: TraceBitmap | null;
  /** Frame in which the trace was last drawn. */
  usedAt: number;
}

/** Bytes of a bitmap in memory (4 bytes per pixel). */
export function bitmapBytes(b: TraceBitmap): number {
  return b.width * b.height * 4;
}

/** Give a canvas's memory back at once (as `RegionCache.clear` does). */
function release(b: TraceBitmap): void {
  if (typeof HTMLCanvasElement !== 'undefined' && b.img instanceof HTMLCanvasElement) {
    b.img.width = 0;
  }
}

export class TraceCache {
  /** Least recently drawn first: a trace moves to the end each time it is drawn. */
  private readonly entries = new Map<string, Entry>();
  private held = 0;
  private frame = 0;

  constructor(
    /** Most bytes of bitmaps kept, but for the traces of the current frame. */
    readonly budget: number,
    private readonly load: TraceLoader,
  ) {}

  /** Start a frame: the traces drawn from now on are those on screen. */
  beginFrame(): void {
    this.frame += 1;
  }

  /** The bitmap of trace `id`, made from `svg` the first time (null while it loads). */
  get(id: string, svg: () => string): CanvasImageSource | null {
    const known = this.entries.get(id);
    if (known) {
      // Drawn again: it becomes the most recent.
      this.entries.delete(id);
      known.usedAt = this.frame;
      this.entries.set(id, known);
      return known.bitmap?.img ?? null;
    }
    const entry: Entry = { bitmap: null, usedAt: this.frame };
    // In the map before loading: a loader may call `done` at once.
    this.entries.set(id, entry);
    this.load(svg(), (bitmap) => {
      // Forgotten (cleared) while it loaded: nothing to keep.
      if (this.entries.get(id) !== entry) {
        release(bitmap);
        return;
      }
      entry.bitmap = bitmap;
      this.held += bitmapBytes(bitmap);
      this.evict();
    });
    return entry.bitmap?.img ?? null;
  }

  /** Release the traces drawn longest ago until the bitmaps fit the budget. */
  private evict(): void {
    for (const [id, e] of this.entries) {
      if (this.held <= this.budget) return;
      // From here on every trace was drawn in this frame: they stay.
      if (e.usedAt === this.frame) return;
      if (!e.bitmap) continue; // still loading: holds nothing yet
      this.entries.delete(id);
      this.held -= bitmapBytes(e.bitmap);
      release(e.bitmap);
    }
  }

  /** Forget every trace. */
  clear(): void {
    for (const e of this.entries.values()) if (e.bitmap) release(e.bitmap);
    this.entries.clear();
    this.held = 0;
  }

  /** Traces held (ready or loading) and bytes of their bitmaps, for tests and debugging. */
  get stats(): { traces: number; bytes: number } {
    return { traces: this.entries.size, bytes: this.held };
  }
}
