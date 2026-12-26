import { describe, expect, it } from 'vitest';
import { copyArea, pushClip } from '../../src/build/clipboard';
import { cleanPlanName, decodePlan, encodePlan, planObjects } from '../../src/build/plans';
import { ToolController } from '../../src/build/tools';
import { EDIT } from '../../src/config/balance';
import { E, S } from '../../src/core/grid';
import { toBase64 } from '../../src/save/persist';
import { validateSave } from '../../src/save/schema';
import { serialize } from '../../src/save/serialize';
import type { Clip } from '../../src/sim/clip';
import { dirMask } from '../../src/sim/entities';
import { makeWorld } from './helpers/scenario';

/** A plan holding an adder and two belts, copied from a real world. */
function samplePlan(): Clip {
  const world = makeWorld();
  world.state.unlockedBuildings.push('adder');
  world.addBuilding('adder', 20, 20, 0);
  world.setBelt(20, 22, dirMask(S));
  world.setBelt(21, 22, dirMask(E));
  const clip = copyArea(world, { x0: 20, y0: 20, x1: 21, y1: 22 });
  if (!clip) throw new Error('nothing copied');
  return clip;
}

const tiny = (name?: string): Clip => ({
  ...(name === undefined ? {} : { name }),
  w: 1,
  h: 1,
  belts: [{ x: 0, y: 0, outputs: dirMask(E), priority: null }],
  bridges: [],
  buildings: [],
});

/** The code of a plan written by hand: base64 of plain JSON (format 0). */
const plainCode = (value: unknown): string =>
  `CHALKFLOW-PLAN:0:${toBase64(new TextEncoder().encode(JSON.stringify(value)))}`;

describe('plan codes', () => {
  it('a plan comes back the same from its code, name included', async () => {
    const clip = { ...samplePlan(), name: 'Doubleur' };
    const code = await encodePlan(clip);
    expect(code.startsWith('CHALKFLOW-PLAN:1:')).toBe(true);
    expect(await decodePlan(code)).toEqual(clip);
  });

  it('reads a code cut over several lines, and the uncompressed format', async () => {
    const clip = samplePlan();
    const code = await encodePlan(clip);
    const wrapped = code.replace(/(.{20})/g, '$1\n  ');
    expect(await decodePlan(wrapped)).toEqual(clip);
    expect(await decodePlan(plainCode(clip))).toEqual(clip);
  });

  it('still reads codes made while the game was called Sumflow', async () => {
    const clip = samplePlan();
    const code = await encodePlan(clip);
    const legacy = code.replace('CHALKFLOW-PLAN:', 'SUMFLOW-PLAN:');
    expect(await decodePlan(legacy)).toEqual(clip);
    expect(await decodePlan(plainCode(clip).replace('CHALKFLOW-', 'SUMFLOW-'))).toEqual(clip);
  });

  it('refuses what is not a valid plan', async () => {
    const bad = [
      '',
      'hello',
      'CHALKFLOW-PLAN:1:!!!',
      'CHALKFLOW-PLAN:9:AAAA',
      plainCode({ w: 1, h: 1 }),
      // An object outside the plan's box, a building the plan cannot hold, no object.
      plainCode({ ...tiny(), belts: [{ x: 3, y: 0, outputs: 2, priority: null }] }),
      plainCode({
        ...tiny(),
        w: 6,
        h: 6,
        buildings: [{ type: 'hub', x: 0, y: 0, rot: 0, mirror: false, priority: null }],
      }),
      plainCode({ ...tiny(), belts: [] }),
      // Larger than the largest selection.
      plainCode({ ...tiny(), w: EDIT.maxSelection + 1 }),
      // A name too long, or with spaces around it.
      plainCode(tiny('x'.repeat(EDIT.planNameMaxLength + 1))),
      plainCode(tiny(' padded ')),
    ];
    for (const code of bad) await expect(decodePlan(code)).rejects.toThrow();
  });

  it('counts belts, bridges and buildings', () => {
    expect(planObjects(samplePlan())).toBe(3);
  });
});

describe('plan names', () => {
  it('trims, cuts to the longest name, and empty or default means no name', () => {
    expect(cleanPlanName('  Mon diviseur  ', '2×2 · 3 objets')).toBe('Mon diviseur');
    expect(cleanPlanName('   ', '2×2 · 3 objets')).toBeUndefined();
    expect(cleanPlanName('2×2 · 3 objets', '2×2 · 3 objets')).toBeUndefined();
    expect(cleanPlanName('a'.repeat(60), 'x')).toHaveLength(EDIT.planNameMaxLength);
  });

  it('a named plan is saved and read back with its name', () => {
    const world = makeWorld();
    world.state.clipboard.push({ ...samplePlan(), name: 'Mon plan' });
    const data = validateSave(
      JSON.parse(JSON.stringify(serialize(world, { x: 0, y: 0, zoom: 1 }))),
    );
    expect(data.clipboard[0]?.name).toBe('Mon plan');
  });
});

describe('clipboard with named plans', () => {
  it('a full clipboard drops its oldest unnamed plan first', () => {
    const list: Clip[] = [];
    pushClip(list, tiny('Gardé'));
    for (let i = 0; i < EDIT.clipboardSize; i++) pushClip(list, tiny());
    expect(list).toHaveLength(EDIT.clipboardSize);
    expect(list.at(-1)?.name).toBe('Gardé');
  });

  it('when every older plan is named, the oldest one goes', () => {
    const list: Clip[] = [];
    for (let i = 0; i < EDIT.clipboardSize; i++) pushClip(list, tiny(`Plan ${i}`));
    pushClip(list, tiny());
    expect(list).toHaveLength(EDIT.clipboardSize);
    expect(list[0]?.name).toBeUndefined();
    expect(list.some((c) => c.name === 'Plan 0')).toBe(false);
  });

  it('"Create a plan" copies the selection and keeps the tool', () => {
    const world = makeWorld();
    world.state.unlockedFeatures.push('clipboard');
    world.setBelt(30, 30, dirMask(E));
    const tools = new ToolController(world);
    tools.setTool('select');
    const mods = { ctrl: false, shift: false, alt: false };
    tools.pointerDown(29, 29, mods);
    tools.pointerMove(31, 31, mods);
    tools.pointerUp(31, 31, mods);
    const plan = tools.savePlan();
    expect(plan).not.toBeNull();
    expect(world.state.clipboard[0]).toBe(plan);
    expect(tools.tool).toBe('select');
    // Removing a plan before the selected one keeps the same plan selected.
    tools.addPlan(tiny('B'));
    tools.clipIndex = 1;
    tools.removePlan(0);
    expect(tools.selectedClip).toBe(plan);
  });
});
