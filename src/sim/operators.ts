import { OUTPUT_BUFFER_SIZE, TICK_DT } from '../config/balance';
import { PASSIVE_EFFECTS, type SpecialEdition } from '../config/cards';
import { operationOf, trackOf } from '../config/buildings';
import { isUnary, type OperationResult } from '../config/operations';
import { operatorSpeedFactor } from '../config/tuning';
import { EPS } from './belts';
import {
  type Building,
  isOperator,
  OPERATOR_TYPES,
  type OperatorType,
  OUTPUT_BUFFER,
} from './entities';
import { editionEffect } from './inventory';
import { beaconSpeed } from './beacon';
import { outputGroup, pushOut } from './outputs';
import { totalSizeOf } from './totalizer';
import { trackValue } from './upgrades';
import type { GameState } from './state';
import type { World } from './world';

/** Result(s) of one cycle of `type`, from the operations registry (`config/operations.ts`). */
export function compute(type: OperatorType, a: number, b: number): OperationResult {
  return operationOf(type).compute(a, b);
}

/** Tuned speed factor of each computing building (`config/tuning.ts`), read once. */
const TUNED_SPEED = Object.fromEntries(
  OPERATOR_TYPES.map((t) => [t, operatorSpeedFactor(t)]),
) as Record<OperatorType, number>;

/**
 * Seconds per operation of an operator: its track's upgrade level, the passives, its tuned
 * factor (PLAN-objets §5, 1 unless tuned), its own edition (PLAN-recompenses §3.4) and, for a
 * placed building (`id`), the best lit balise reaching it (docs/objets/beacon.md), all speed
 * factors multiplied.
 */
export function cycleDuration(
  world: World,
  b: { type: OperatorType; edition?: SpecialEdition | undefined; id?: number },
): number {
  const track = trackOf(b.type);
  // `trackValue`: the Totaliseur runs on the belt track (items per second of a belt).
  const speed =
    trackValue(track, world.state.upgrades[track]) *
    passiveSpeed(world.state) *
    TUNED_SPEED[b.type];
  const beacon = b.id === undefined ? 1 : beaconSpeed(world, b.id);
  return 1 / (speed * (editionEffect(b).speed ?? 1) * beacon);
}

/** Operator speed factor of the passive cards owned (PLAN-recompenses §5.3, placeholder). */
export function passiveSpeed(state: GameState): number {
  let factor = 1;
  for (const id of state.passives) factor *= PASSIVE_EFFECTS[id].operatorSpeed;
  return factor;
}

function hasRoom(buf: number[] | undefined): boolean {
  return buf !== undefined && buf.length < OUTPUT_BUFFER_SIZE;
}

/** Every input holds an item and every output port of the operation has room. */
function canStart(b: Building, type: OperatorType): boolean {
  const op = operationOf(type);
  if (!b.inA?.length) return false;
  if (!isUnary(op) && !b.inB?.length) return false;
  for (const port of op.outputs) {
    if (!hasRoom(b[OUTPUT_BUFFER[port]])) return false;
  }
  return true;
}

function finishCycle(world: World, b: Building, type: OperatorType): void {
  const op = operationOf(type);
  const a = b.inA?.shift();
  // A unary operation (the Inverseur) reads A only.
  const c = isUnary(op) ? 0 : b.inB?.shift();
  if (a === undefined || c === undefined) return;
  if (op.folds) {
    // Totaliseur: fold A into the sum; the total leaves after N numbers.
    const sum = op.compute(a, b.totalSum ?? 0).O ?? 0;
    const count = (b.totalCount ?? 0) + 1;
    if (count >= totalSizeOf(b)) {
      b.out?.push(sum);
      b.totalSum = 0;
      b.totalCount = 0;
      b.flashTick = world.state.tick;
    } else {
      b.totalSum = sum;
      b.totalCount = count;
    }
    return;
  }
  const res = op.compute(a, c);
  for (const port of op.outputs) {
    const v = res[port];
    if (v !== undefined) b[OUTPUT_BUFFER[port]]?.push(v);
  }
  b.flashTick = world.state.tick;
}

/** Step 3 of the tick: buildings empty their output buffers (PLAN §11.2), Trieurs too. */
export function stepOutputs(world: World): void {
  for (const b of world.state.buildings.values()) {
    if (!isOperator(b.type) && b.type !== 'sorter') continue;
    drain(world, b, b.out, 'O');
    drain(world, b, b.outQ, 'Q');
    drain(world, b, b.outR, 'R');
  }
}

function drain(world: World, b: Building, buf: number[] | undefined, kind: 'O' | 'Q' | 'R'): void {
  if (!buf || buf.length === 0) return;
  // Each face takes at most one item per tick: try as many times as there are faces.
  const faces = outputGroup(world, b, kind).ports.length;
  for (let i = 0; i < faces && buf.length > 0; i++) {
    const value = buf[0];
    if (value === undefined || !pushOut(world, b, kind, value)) break;
    buf.shift();
  }
}

/**
 * Step 4: operators advance their cycle (PLAN §6.2). A cycle starts when every input holds
 * an item and the output(s) have room; at its end one A and one B (none for a unary
 * operation) are consumed and the result pushed. Leftover time carries into the next cycle so the cadence stays exact.
 */
export function stepOperators(world: World): void {
  for (const b of world.state.buildings.values()) {
    if (!isOperator(b.type)) continue;
    const type = b.type;
    let cycle = b.cycle ?? -1;
    if (cycle < 0) {
      if (!canStart(b, type)) continue;
      cycle = cycleDuration(world, { type, edition: b.edition, id: b.id });
      b.cycleLen = cycle;
    }
    cycle -= TICK_DT;
    while (cycle <= EPS) {
      finishCycle(world, b, type);
      if (!canStart(b, type)) {
        cycle = -1;
        break;
      }
      const next = cycleDuration(world, { type, edition: b.edition, id: b.id });
      cycle += next;
      b.cycleLen = next;
    }
    b.cycle = cycle;
  }
}
