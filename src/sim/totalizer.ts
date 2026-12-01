import { TOTALIZER_SIZE } from '../config/totalizer';
import type { Building } from './entities';

/** How many numbers make one total on Totaliseur `b` (docs/objets/totalizer.md). */
export function totalSizeOf(b: Pick<Building, 'totalSize'>): number {
  return b.totalSize ?? TOTALIZER_SIZE.default;
}
