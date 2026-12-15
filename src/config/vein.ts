/**
 * Filon éphémère (docs/objets/ephemeral-vein.md): a palier card gives a golden 3×3 vein of
 * one number something asks for (a level target, an upgrade term). It is held until placed;
 * once placed it gives out its numbers by itself for `seconds` of game time, then fades.
 * Balance and drawing values only; the rules are in `sim/vein.ts`.
 */
import type { Track } from './balance';

/** Id of the reward card: one card = one vein. */
export const VEIN_CARD = 'ephemeral-vein';

export const EPHEMERAL_VEIN = {
  /** Seconds of game time between placing a vein and its fading. */
  seconds: 120,
  /** Veins held (not placed) at most: with that many, the card is no longer offered. */
  maxHeld: 2,
  /**
   * Weights of the goals a drawn vein may serve: the current level's target, the next
   * level's, the one after, and an upgrade term (shared among the open ones).
   */
  sources: { current: 3, next: 2, afterNext: 1, upgrade: 2 },
  /** The numbers a vein gives in all are rounded to this step (at least one step). */
  rounding: 10,
  /** Last seconds drawn in red chalk. */
  warnSeconds: 10,
} as const;

/** Tools of the veins held, one per slot (`maxHeld`): the k-th held vein. */
export const VEIN_TOOLS = ['vein-0', 'vein-1'] as const;
export type VeinTool = (typeof VEIN_TOOLS)[number];

export function isVeinTool(tool: string): tool is VeinTool {
  return (VEIN_TOOLS as readonly string[]).includes(tool);
}

/** What a vein serves: a level's target or an upgrade term (named by its track). */
export type VeinGoal = { kind: 'level'; level: number } | { kind: 'upgrade'; track: Track };

/** Chalk of a vein: an extractor in golden chalk (`wash`, `hatch`, `outline` of `chalkSquare`). */
export const VEIN_CHALK = {
  gold: { wash: '#e0b44a', hatch: '#866c2c', outline: '#e5bf65' },
  /** In its last seconds. */
  warn: { wash: '#d9786b', hatch: '#a8574c', outline: '#f29b8f' },
  /** Opacity of the square when its time is out (the number stays sharp). */
  fadeTo: 0.08,
  /** Ribbon of its card (the goal under the vein). */
  ribbon: 'rgba(242, 198, 90, 0.4)',
  text: '#fbe7b0',
} as const;
