import { EventBus } from '../core/events';
import type { World } from '../sim/world';
import { SHARED_KEY, sharedText, withoutShared, writeGame } from './library';
import { encodeSave, encodeSaveSync, type WriteResult, writeStorage } from './persist';
import { type CameraState, serialize } from './serialize';

export type SaveEvents = {
  saved: { result: WriteResult; manual: boolean };
};

/**
 * Writes the game to its slot in localStorage (PLAN §11.3, `save/library.ts`): on demand, on a
 * timer, when the tab is hidden and when the page closes. Compressed when possible; the
 * closing save is plain JSON because it must be synchronous.
 */
export class SaveManager {
  readonly events = new EventBus<SaveEvents>();
  /** `performance.now()` of the last successful save, or null. */
  lastSavedAt: number | null = null;
  /** Autosave interval in seconds (0 = never). */
  intervalSec = 60;
  private suspended = false;
  private writing: Promise<WriteResult> | null = null;
  private nextAuto = 0;
  /** Shared data as last written or loaded: only a change here overwrites another tab's. */
  private shared: string;

  constructor(
    private readonly world: World,
    private readonly camera: CameraState,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.nextAuto = this.now() + this.intervalSec * 1000;
    this.shared = sharedText(world.state);
  }

  /** Stop all writes (before leaving for another game). */
  suspend(): void {
    this.suspended = true;
  }

  setInterval(sec: number): void {
    this.intervalSec = sec;
    this.nextAuto = this.now() + sec * 1000;
  }

  /** Save now. A save already being written is the one returned. */
  save(manual = false): Promise<WriteResult> {
    if (this.suspended) return Promise.resolve('ok');
    this.writing ??= this.write(manual).finally(() => {
      this.writing = null;
    });
    return this.writing;
  }

  /** Save the game as it is at this moment, after any save already being written. */
  async flush(): Promise<WriteResult> {
    await this.writing;
    return this.save();
  }

  private async write(manual: boolean): Promise<WriteResult> {
    const data = withoutShared(serialize(this.world, this.camera, new Date().toISOString()));
    const text = await encodeSave(data);
    // Suspended while compressing: the slot may belong to a new game by now.
    if (this.suspended) return 'ok';
    const result = this.store(data, text);
    this.done(result, manual);
    return result;
  }

  /** Synchronous save (page closing). */
  saveSync(): void {
    if (this.suspended) return;
    const data = withoutShared(serialize(this.world, this.camera, new Date().toISOString()));
    this.done(this.store(data, encodeSaveSync(data)), false);
  }

  private store(data: ReturnType<typeof withoutShared>, text: string): WriteResult {
    const result = writeGame(data, text);
    const shared = sharedText(this.world.state);
    if (shared === this.shared) return result;
    const sharedResult = writeStorage(SHARED_KEY, shared);
    if (sharedResult === 'ok') this.shared = shared;
    return result === 'ok' ? sharedResult : result;
  }

  private done(result: WriteResult, manual: boolean): void {
    if (result === 'ok') this.lastSavedAt = this.now();
    this.nextAuto = this.now() + this.intervalSec * 1000;
    this.events.emit('saved', { result, manual });
  }

  /** Call every frame: saves when the autosave interval has elapsed. */
  update(): void {
    if (this.intervalSec <= 0 || this.suspended) return;
    if (this.now() >= this.nextAuto) void this.save();
  }
}
