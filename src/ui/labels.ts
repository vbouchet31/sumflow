import { CARDS, type CardDef, type Edition, PASSIVE_EFFECTS } from '../config/cards';
import { buildingCode, RULE_BUILDINGS, type Rules, type RulesError } from '../config/rules';
import { type Family, multipleOf } from '../core/families';
import { getLocale, t } from '../i18n';
import { cardDef } from '../sim/rewards';
import type { GameState } from '../sim/state';
import type { VeinGoal } from '../config/vein';

/**
 * What a filon éphémère serves (docs/objets/ephemeral-vein.md), in a sentence ("la cible du
 * niveau 18", "amélioration Extracteur"), or "no longer asked for" when its goal is gone.
 */
export function veinGoalLabel(goal: VeinGoal | null, open = true): string {
  if (!goal || !open) return t('vein.goalNone');
  return goal.kind === 'level'
    ? t('vein.goalLevel', { n: goal.level })
    : t('vein.goalUpgrade', { track: t(`track.${goal.track}`) });
}

/** The ribbon of a vein card: its goal, capitalised ("Cible du niveau 18"). */
export function veinRibbon(goal: VeinGoal | null): string {
  if (!goal) return '';
  return goal.kind === 'level'
    ? t('vein.ribbonLevel', { n: goal.level })
    : t('vein.ribbonUpgrade', { track: t(`track.${goal.track}`) });
}

/** Placeholders of a card's title and text: its value (`n`) and a passive's percentage. */
export function cardParams(def: CardDef, value?: number): Record<string, string | number> {
  const e = def.effect;
  const pct =
    e.kind === 'passive' ? Math.round((PASSIVE_EFFECTS[e.id].operatorSpeed - 1) * 100) : 0;
  return { n: value ?? '', pct };
}

/** Name of a card, with its value and, for a special building, its native edition. */
export function cardLabel(card: { card: string; edition?: Edition; value?: number }): string {
  const def = cardDef(card.card);
  if (!def) return card.card;
  const e = def.effect;
  const name = t(def.title, cardParams(def, card.value));
  // Special buildings and balises carry a native edition (docs/objets/beacon.md).
  if ((e.kind !== 'special' && e.kind !== 'beacon') || !card.edition || card.edition === 'base')
    return name;
  return t('card.withEdition', { name, edition: t(`edition.${card.edition}`) });
}

/** Name of a family of numbers (docs/themes.md): "nombres pairs", "multiples de 7". */
function familyLabel(f: Exclude<Family, 'all'>): string {
  if (f === 'even' || f === 'odd' || f === 'prime' || f === 'palindrome') return t(`family.${f}`);
  return t('family.multiple', { n: multipleOf(f) ?? 1 });
}

/** The rules of a themed game in words, one line per rule; empty for a normal game. */
export function rulesLines(rules: Rules): string[] {
  const list = (of: Rules['start']): string => of.map((b) => t(`tool.${b}`)).join(', ');
  const out: string[] = [];
  if (rules.mine !== 'all') out.push(t('rule.mine', { family: familyLabel(rules.mine) }));
  if (rules.goal !== 'all') out.push(t('rule.goal', { family: familyLabel(rules.goal) }));
  if (rules.start.length > 0) out.push(t('rule.start', { list: list(rules.start) }));
  if (rules.ban.length > 0) out.push(t('rule.ban', { list: list(rules.ban) }));
  if (rules.end !== null) out.push(t('rule.end', { n: rules.end }));
  return out;
}

/** Every rule and what it accepts, for the help of the new game form: `[text, meaning]`. */
export function rulesHelp(): [string, string][] {
  const codes = RULE_BUILDINGS.map(buildingCode).join(', ');
  return [
    ['mine=even', t('rulesHelp.mine')],
    ['goal=odd', t('rulesHelp.goal')],
    ['start=add+div', t('rulesHelp.start')],
    ['ban=mul', t('rulesHelp.ban')],
    ['end=10', t('rulesHelp.end')],
    ['mine, goal', t('rulesHelp.families')],
    ['start, ban', codes],
  ];
}

/** Why a text of rules is refused, in a sentence. */
export function rulesProblem(e: RulesError): string {
  const text = e.text.length > 40 ? `${e.text.slice(0, 40)}…` : e.text;
  return t(`rules.${e.problem}`, { text });
}

/**
 * The passive cards owned and what they do (PLAN-recompenses §5.3), one line per passive,
 * its copies multiplied: "Opérateurs +5 % : vitesse des opérateurs × 1,05". Empty if none.
 */
export function activeEffects(state: GameState): string[] {
  const lines: string[] = [];
  for (const id of new Set(state.passives)) {
    const n = state.passives.filter((p) => p === id).length;
    const def = CARDS.find((c) => c.effect.kind === 'passive' && c.effect.id === id);
    const name = def ? t(def.title, cardParams(def)) : id;
    const x = (PASSIVE_EFFECTS[id].operatorSpeed ** n).toLocaleString(getLocale(), {
      maximumFractionDigits: 3,
    });
    lines.push(
      t('effects.line', {
        name: n > 1 ? `${name} ×${n}` : name,
        effect: t('effects.operatorSpeed', { x }),
      }),
    );
  }
  return lines;
}

/** "1 h 05 min" / "12 min" from milliseconds. */
export function formatDuration(ms: number): string {
  const totalMin = Math.floor(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? t('time.hm', { h, m: String(m).padStart(2, '0') }) : t('time.m', { m });
}
