import { offer } from './belts';
import { simLists } from './order';
import { outputGroup } from './outputs';
import type { World } from './world';

/**
 * Step 5 (PLAN §11.2): storages output at full speed. Each tick, every face with an
 * adjacent belt that does not point into the storage (an output face) and whose tile is
 * free receives one item. Back to 0, the value is released.
 */
export function stepStorages(world: World): void {
  for (const b of simLists(world).storages) {
    if ((b.storeCount ?? 0) <= 0) continue;
    const g = outputGroup(world, b, 'dynamic');
    for (let i = 0; i < g.targets.length; i++) {
      const target = g.targets[i];
      const count = b.storeCount ?? 0;
      if (count <= 0 || b.storeValue === null || b.storeValue === undefined) break;
      // Belts only: storages do not feed buildings directly.
      if (target?.kind !== 'belt') continue;
      if (!offer(world, target, b.storeValue, 0, null, b.id, g.keys[i])) continue;
      b.storeCount = count - 1;
      if (b.storeCount === 0) b.storeValue = null;
    }
  }
}
