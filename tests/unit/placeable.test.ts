import { describe, expect, it } from 'vitest';
import { PLACEABLE_TYPES } from '../../src/config/balance';
import { BUILDINGS, isBeaconType, isSpecial, isTeleporter } from '../../src/config/buildings';

describe('placeable buildings', () => {
  it('the single list holds every ordinary building but the hub, the bridge and the tunnel', () => {
    // A new building must join PLACEABLE_TYPES: the save schema and `unlockAll` read it.
    // The téléporteur pieces go by pairs (a card gives a pair), the balises one by one (a card
    // gives one, docs/objets/beacon.md), the filons éphémères too (docs/objets/ephemeral-vein.md),
    // not by unlocking.
    const ordinary = Object.keys(BUILDINGS).filter(
      (t) => t !== 'hub' && !isSpecial(t) && !isTeleporter(t) && !isBeaconType(t) && t !== 'vein',
    );
    expect([...PLACEABLE_TYPES].sort()).toEqual([...ordinary, 'bridge', 'tunnel'].sort());
  });
});
