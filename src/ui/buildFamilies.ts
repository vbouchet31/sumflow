import type { ToolId } from '../build/tools';
import { SPECIAL_TYPES } from '../config/buildings';
import { VEIN_TOOLS } from '../config/vein';
import type { MessageKey } from '../i18n';

/**
 * Families of the build bar: what a folded bar shows instead of every tool, each with the
 * last tool used in it. Order of the families, then of the tools, is the order of the bar.
 * A new tool goes into one family (the bar complains otherwise, see buildBar.ts).
 */
export type FamilyId = 'transport' | 'production' | 'calc' | 'settings' | 'edit';

export interface Family {
  id: FamilyId;
  label: MessageKey;
  tools: readonly ToolId[];
}

export const FAMILIES: readonly Family[] = [
  { id: 'transport', label: 'family.transport', tools: ['belt', 'bridge', 'sorter', 'teleporter'] },
  {
    id: 'production',
    label: 'family.production',
    // Filons éphémères held (docs/objets/ephemeral-vein.md) close the family.
    tools: ['extractor', 'storage', 'satellite', 'burner', 'beacon', ...VEIN_TOOLS],
  },
  {
    id: 'calc',
    label: 'family.calc',
    tools: [
      'adder',
      'multiplier',
      'subtractor',
      'divider',
      'exponent',
      'square',
      'negate',
      'reverse',
      'reducer',
      // Special buildings compute too (PLAN-recompenses §4.5).
      ...SPECIAL_TYPES,
    ],
  },
  // The marker is set on a tile like a priority: neither is a real building (issue 144).
  { id: 'settings', label: 'family.settings', tools: ['priority', 'edition', 'marker'] },
  { id: 'edit', label: 'family.edit', tools: ['select', 'demolish', 'clear'] },
];

/** The family of a tool, if it has one (`none` and `paste` have none). */
export function familyOf(tool: ToolId): Family | undefined {
  return FAMILIES.find((f) => f.tools.includes(tool));
}

/**
 * Tool a folded family shows and takes on a press: the last one used in it while it is
 * still available, otherwise its first available tool. Null when none is available.
 */
export function shownTool(
  family: Family,
  last: ToolId | undefined,
  available: (tool: ToolId) => boolean,
): ToolId | null {
  if (last !== undefined && family.tools.includes(last) && available(last)) return last;
  return family.tools.find(available) ?? null;
}

/**
 * How much of the bar is folded, from the most open to the most compact. Each step is
 * tried in turn and the first one that fits is kept (buildBar.ts):
 * - `none`: every tool in line, the families only marked by a gap;
 * - `families`: one button per family, the editing tools still in line;
 * - `all`: one button per family, editing tools included.
 */
export type Fold = 'none' | 'families' | 'all';

export const FIT_STEPS: readonly { fold: Fold; labels: boolean }[] = [
  { fold: 'none', labels: true },
  { fold: 'none', labels: false },
  { fold: 'families', labels: true },
  { fold: 'families', labels: false },
  { fold: 'all', labels: false },
];

/** Whether a family shows as one button at this fold. */
export function isFolded(family: Family, fold: Fold): boolean {
  return fold === 'all' || (fold === 'families' && family.id !== 'edit');
}
