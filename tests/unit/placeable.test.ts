import { describe, expect, it } from 'vitest';
import { PLACEABLE_TYPES } from '../../src/config/balance';
import { BUILDINGS, isSpecial } from '../../src/config/buildings';

describe('placeable buildings', () => {
  it('the single list holds every ordinary building but the hub, and the bridge', () => {
    // A new building must join PLACEABLE_TYPES: the save schema and `unlockAll` read it.
    const ordinary = Object.keys(BUILDINGS).filter((t) => t !== 'hub' && !isSpecial(t));
    expect([...PLACEABLE_TYPES].sort()).toEqual([...ordinary, 'bridge'].sort());
  });
});
