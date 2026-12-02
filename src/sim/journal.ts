import type { BuildingType } from '../config/buildings';
import type { SpecialEdition } from '../config/cards';
import type { SorterFilter } from '../config/sorter';
import type { Dir, Rot } from '../core/grid';

/**
 * Structural snapshots used by undo / redo (PLAN §8.2). They describe the layout only:
 * restoring one never brings back destroyed items (documented in the plan).
 */
export type TileSnap =
  | { kind: 'belt'; outputs: number; priority: Dir | null }
  | { kind: 'bridge'; h: Dir | null; v: Dir | null };

export interface BuildingSnap {
  type: BuildingType;
  x: number;
  y: number;
  rot: Rot;
  mirror: boolean;
  priority: number | null;
  extractValue: number | null;
  /** Edition, or null for base (PLAN-recompenses §3.5): applying one is undoable. */
  edition: SpecialEdition | null;
  /** The edition comes from an edition card (false for none or a native edition). */
  editionApplied: boolean;
  /** Trieur filter (docs/objets/sorter.md): changing it is undoable. Absent otherwise. */
  filter?: SorterFilter;
  /** Totaliseur N (docs/objets/totalizer.md): changing it is undoable. Absent otherwise. */
  totalSize?: number;
  /** Téléporteur pair number (docs/objets/teleporter.md). Absent otherwise. */
  pair?: number;
  /** Balise index (docs/objets/beacon.md). Absent otherwise. */
  beacon?: number;
  /** Filon éphémère index (docs/objets/ephemeral-vein.md). Absent otherwise. */
  vein?: number;
}

export interface SlotChange<T> {
  before: T | null;
  after: T | null;
}

/** One undoable action: the before / after state of every slot it touched. */
export interface Change {
  /** By tile key: the belt or bridge on that tile. */
  tiles: Map<number, SlotChange<TileSnap>>;
  /** By building id. */
  buildings: Map<number, SlotChange<BuildingSnap>>;
  /** By tile key: marker text. */
  markers: Map<number, SlotChange<string>>;
  /**
   * Edition cards the action lost for good (`GameState.editionsLost` after minus before),
   * only with permanent editions. Undo takes them back, redo loses them again.
   */
  lost?: Record<SpecialEdition, number>;
}

export function sameSnap(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
