import { EDIT } from '../config/balance';
import type { Change } from '../sim/journal';
import type { World } from '../sim/world';
import { NOTHING_TOUCHED, type Touched, touchedBy } from './touched';

/**
 * Undo / redo stacks (PLAN §8.2), 100 actions deep. Each action is recorded by the world's
 * journal while it runs. Undo restores the layout (buildings, belts, bridges, priorities,
 * markers), never the items destroyed by the action.
 */
export class History {
  private readonly undoStack: Change[] = [];
  private readonly redoStack: Change[] = [];
  private listeners = new Set<() => void>();
  /** The change the latest action, undo or redo applied, and from which side. */
  private last: { change: Change; side: 'before' | 'after' } | null = null;
  private depth = 0;

  constructor(private readonly world: World) {}

  /** Run `fn` as one undoable action. Nested calls join the outer action. */
  run<T>(fn: () => T): T {
    if (this.depth++ === 0) this.last = null;
    this.world.beginChange();
    try {
      return fn();
    } finally {
      // A tunnel cut by the action goes with it, in the same undoable change.
      if (this.depth === 1) this.world.pruneTunnels();
      this.depth--;
      const change = this.world.endChange();
      if (change) {
        this.last = { change, side: 'after' };
        this.push(change);
      }
    }
  }

  /**
   * What the latest action (`run`), undo or redo did to the layout: nothing when it
   * changed nothing. For the chalk effects.
   */
  lastTouched(): Touched {
    return this.last ? touchedBy(this.last.change, this.last.side) : NOTHING_TOUCHED;
  }

  private push(change: Change): void {
    this.undoStack.push(change);
    if (this.undoStack.length > EDIT.historySize) this.undoStack.shift();
    this.redoStack.length = 0;
    this.notify();
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoSize(): number {
    return this.undoStack.length;
  }

  undo(): boolean {
    const change = this.undoStack.pop();
    if (!change) return false;
    this.world.applyChange(change, 'before');
    this.last = { change, side: 'before' };
    this.redoStack.push(change);
    this.notify();
    return true;
  }

  redo(): boolean {
    const change = this.redoStack.pop();
    if (!change) return false;
    this.world.applyChange(change, 'after');
    this.last = { change, side: 'after' };
    this.undoStack.push(change);
    this.notify();
    return true;
  }

  /** Subscribe to stack changes (undo / redo buttons). */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }
}
