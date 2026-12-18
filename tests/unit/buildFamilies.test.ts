import { describe, expect, it } from 'vitest';
import type { ToolId } from '../../src/build/tools';
import { PLACEABLE_TYPES } from '../../src/config/balance';
import { SPECIAL_TYPES } from '../../src/config/buildings';
import { FAMILIES, familyOf, FIT_STEPS, isFolded, shownTool } from '../../src/ui/buildFamilies';

describe('build bar families', () => {
  it('put every tool in exactly one family', () => {
    const all = FAMILIES.flatMap((f) => f.tools);
    expect(new Set(all).size).toBe(all.length);
    // Every placeable building has a tool (the tunnel is drawn with the bridge tool).
    for (const type of PLACEABLE_TYPES) {
      if (type !== 'tunnel') expect(all, type).toContain(type);
    }
    for (const type of SPECIAL_TYPES) expect(familyOf(type)?.id).toBe('calc');
    for (const tool of ['belt', 'teleporter', 'beacon', 'priority', 'edition', 'marker'] as const)
      expect(familyOf(tool), tool).toBeDefined();
    // The marker is set on a tile like a priority (issue 144).
    expect(familyOf('marker')?.id).toBe('settings');
    expect(familyOf('none')).toBeUndefined();
    expect(familyOf('paste')).toBeUndefined();
  });

  it('show the last tool used while it is available, otherwise the first available', () => {
    const calc = FAMILIES.find((f) => f.id === 'calc');
    if (!calc) throw new Error('no calc family');
    const unlocked = new Set<ToolId>(['adder', 'multiplier']);
    const available = (tool: ToolId): boolean => unlocked.has(tool);
    expect(shownTool(calc, undefined, available)).toBe('adder');
    expect(shownTool(calc, 'multiplier', available)).toBe('multiplier');
    // Locked (or from another family): back to the first one.
    expect(shownTool(calc, 'divider', available)).toBe('adder');
    expect(shownTool(calc, 'belt', available)).toBe('adder');
    expect(shownTool(calc, 'adder', () => false)).toBeNull();
  });

  it('fold from the most open bar to the most compact', () => {
    expect(FIT_STEPS[0]).toEqual({ fold: 'none', labels: true });
    expect(FIT_STEPS.at(-1)).toEqual({ fold: 'all', labels: false });
    const edit = FAMILIES.find((f) => f.id === 'edit');
    const transport = FAMILIES.find((f) => f.id === 'transport');
    if (!edit || !transport) throw new Error('missing family');
    expect(isFolded(transport, 'none')).toBe(false);
    expect(isFolded(transport, 'families')).toBe(true);
    // The editing tools stay in line until the very last step.
    expect(isFolded(edit, 'families')).toBe(false);
    expect(isFolded(edit, 'all')).toBe(true);
  });
});
