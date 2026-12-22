import type { PlaceableType } from '../config/balance';
import {
  buildingCode,
  type GameChoice,
  gameLink,
  gameText,
  GAME_TEXT_MAX_LENGTH,
  MAX_END,
  minedValue,
  NO_RULES,
  parseGame,
  parseRules,
  RULE_BUILDINGS,
  type Rules,
  RULES_SEPARATOR,
  RulesError,
  rulesText,
  THEME_IDS,
  THEMES,
  withBuilding,
  withRules,
} from '../config/rules';
import { type Family, MAX_MULTIPLE, multipleOf } from '../core/families';
import { getLocale, type MessageKey, t } from '../i18n';
import { checkGame, repairRules } from '../sim/feasible';
import { ensureLevels } from '../sim/levels';
import { el } from './dom';
import { familyLabel, rulesProblem } from './labels';
import { writeClipboard } from './plansWindow';

/** Numbers shown in the preview of the deposits and of the targets. */
const PREVIEW = 6;
/** The families of the lists; `multiple` opens the field of its number. */
const FAMILY_CHOICES = ['all', 'even', 'odd', 'prime', 'palindrome', 'multiple'] as const;
/** Number proposed when "multiples of" is chosen. */
const DEFAULT_MULTIPLE = 7;

type BuildingState = 'normal' | 'start' | 'ban';
const NEXT_STATE: Record<BuildingState, BuildingState> = {
  normal: 'start',
  start: 'ban',
  ban: 'normal',
};

/**
 * The new game form (docs/themes.md): the seed, a theme and its rules, what they give, and
 * whether the game can be finished. The text of the field is the only state: every control
 * reads it and writes it back, so what is typed, pasted or picked always agree.
 */
export class NewGameForm {
  readonly root: HTMLFormElement;
  private readonly input = el('input', 'marker-input');
  private readonly problem = el('p', 'form-error');
  private readonly theme = el('select', 'opt-select');
  private readonly details = el('details', 'rules-editor');
  private readonly mine: FamilyControl;
  private readonly goal: FamilyControl;
  private readonly end = el('input', 'opt-number');
  private readonly buildings = new Map<PlaceableType, HTMLButtonElement>();
  private readonly preview = el('div', 'rules-preview');
  private readonly verdict = el('div', 'rules-verdict');
  /** Seed of a game launched without one: drawn once, so the preview and the link are right. */
  private readonly drawn: number;

  constructor(randomSeed: () => number, start: (choice: GameChoice) => void) {
    this.drawn = randomSeed();
    const input = this.input;
    input.type = 'text';
    input.id = 'new-seed';
    input.maxLength = GAME_TEXT_MAX_LENGTH;
    input.placeholder = t('new.seedPlaceholder');
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.addEventListener('input', () => this.refresh());
    const label = el('label', 'menu-label', t('new.seedLabel'));
    label.htmlFor = input.id;
    this.problem.id = 'new-seed-error';
    this.problem.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', this.problem.id);

    this.theme.id = 'new-theme';
    for (const id of ['none', ...THEME_IDS, 'custom'] as const) {
      const o = el('option', undefined, t(`theme.${id}`));
      o.value = id;
      this.theme.append(o);
    }
    this.theme.addEventListener('change', () => {
      const id = THEME_IDS.find((x) => x === this.theme.value);
      if (this.theme.value === 'custom') this.details.open = true;
      else this.write(id ? parseRules(THEMES[id]) : NO_RULES);
    });

    const change = (patch: Partial<Rules>): void => this.write({ ...this.rules(), ...patch });
    this.mine = new FamilyControl('rule-mine', 'edit.mine', (mine) => change({ mine }));
    this.goal = new FamilyControl('rule-goal', 'edit.goal', (goal) => change({ goal }));
    this.end.type = 'number';
    this.end.id = 'rule-end';
    this.end.min = '1';
    this.end.max = String(MAX_END);
    this.end.placeholder = t('edit.endNone');
    this.end.addEventListener('change', () => {
      const n = Math.round(Number(this.end.value));
      change({ end: n >= 1 ? Math.min(MAX_END, n) : null });
    });

    const chips = el('div', 'rule-buildings');
    for (const b of RULE_BUILDINGS) {
      const chip = el('button', 'rule-building');
      chip.type = 'button';
      chip.dataset['building'] = buildingCode(b);
      chip.addEventListener('click', () => {
        const next = NEXT_STATE[buildingState(this.rules(), b)];
        this.write(withBuilding(this.rules(), b, next === 'normal' ? null : next));
      });
      this.buildings.set(b, chip);
      chips.append(chip);
    }
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', t('edit.buildings'));

    this.details.append(
      el('summary', undefined, t('edit.title')),
      this.mine.row,
      this.goal.row,
      row('edit.end', this.end),
      el('p', 'menu-label', t('edit.buildings')),
      el('p', 'menu-note', t('edit.buildingsNote')),
      chips,
    );
    this.verdict.setAttribute('role', 'status');

    const submit = el('button', 'primary-btn', t('new.start'));
    submit.type = 'submit';
    const copy = el('button', 'secondary-btn', t('edit.copyLink'));
    copy.type = 'button';
    copy.dataset['action'] = 'copy-link';
    copy.addEventListener('click', () => void this.copyLink(copy));

    this.root = el(
      'form',
      'menu-form',
      label,
      input,
      this.problem,
      row('edit.theme', this.theme),
      this.details,
      this.preview,
      this.verdict,
      el('div', 'new-actions', submit, copy),
      el('p', 'menu-note', t('new.warning')),
    );
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      const choice = this.read(true);
      if (choice) start(choice);
      else input.focus();
    });
    this.refresh();
  }

  /** The game typed, or null when its rules are refused (`say`: tell why under the field). */
  private read(say = false): GameChoice | null {
    try {
      return parseGame(this.input.value, () => this.drawn);
    } catch (e) {
      if (!(e instanceof RulesError)) throw e;
      if (say) {
        this.problem.textContent = rulesProblem(e);
        this.input.setAttribute('aria-invalid', 'true');
      }
      return null;
    }
  }

  /** Rules of the text; none while it cannot be read (the controls then start afresh). */
  private rules(): Rules {
    return this.read()?.rules ?? NO_RULES;
  }

  /** Put `rules` after the seed typed, kept as it is. */
  private write(rules: Rules): void {
    const [seed = ''] = this.input.value.split(RULES_SEPARATOR);
    this.input.value = withRules(seed.trim(), rules);
    this.refresh();
  }

  /** Show what the text says on every control. */
  private refresh(): void {
    this.problem.textContent = '';
    this.input.removeAttribute('aria-invalid');
    const choice = this.read();
    const rules = choice?.rules ?? NO_RULES;
    const text = rulesText(rules);
    this.preview.hidden = this.verdict.hidden = !choice || text === '';
    const known = THEME_IDS.find((id) => THEMES[id] === text);
    this.theme.value = choice && text === '' ? 'none' : (known ?? 'custom');
    this.mine.show(rules.mine);
    this.goal.show(rules.goal);
    this.end.value = rules.end === null ? '' : String(rules.end);
    for (const [b, chip] of this.buildings) {
      const state = buildingState(rules, b);
      const name = t(`tool.${b}`);
      chip.dataset['state'] = state;
      chip.textContent = state === 'normal' ? name : `${state === 'start' ? '✓' : '✕'} ${name}`;
      chip.setAttribute(
        'aria-label',
        t('edit.buildingState', { name, state: t(`edit.state.${state}`) }),
      );
    }
    if (choice && !this.preview.hidden) this.describe(choice);
  }

  /** The first numbers of the game, and whether it can be finished. */
  private describe(choice: GameChoice): void {
    const { seed, rules } = choice;
    const list = (numbers: readonly number[], more: boolean): string =>
      numbers.map((n) => n.toLocaleString(getLocale())).join(', ') + (more ? '…' : '');
    const mined = Array.from({ length: PREVIEW }, (_, i) => minedValue(rules.mine, i + 1));
    const levels = ensureLevels(seed, [], PREVIEW, rules);
    const targets = levels.map((l) => l.target);
    this.preview.replaceChildren(
      el('div', undefined, t('rule.mine', { family: list(mined, true) })),
      el(
        'div',
        undefined,
        t('rule.goal', { family: list(targets, levels.at(-1)?.final !== true) }),
      ),
    );

    const { blocked, levels: checked, upgrades } = checkGame(choice);
    this.verdict.dataset['ok'] = String(!blocked);
    if (!blocked) {
      const all = rules.end !== null && rules.end <= checked;
      this.verdict.replaceChildren(
        el('div', undefined, `✓ ${t(all ? 'edit.okAll' : 'edit.ok', { n: checked })}`),
      );
      if (upgrades.length > 0) {
        const tracks = upgrades.map((tr) => t(`track.${tr}`)).join(', ');
        this.verdict.append(el('div', 'menu-note', t('edit.upgrades', { list: tracks })));
      }
      return;
    }
    const target = blocked.target.toLocaleString(getLocale());
    this.verdict.replaceChildren(
      el('div', undefined, `⚠ ${t('edit.blocked', { n: blocked.level, target })}`),
    );
    const fixed = repairRules(seed, rules);
    if (!fixed) return;
    const added = fixed.start.filter((b) => !rules.start.includes(b)).map((b) => t(`tool.${b}`));
    const fix = el('button', 'secondary-btn', t('edit.repair', { list: added.join(', ') }));
    fix.type = 'button';
    fix.dataset['action'] = 'repair';
    fix.addEventListener('click', () => {
      this.write(fixed);
      this.theme.focus(); // the button is gone
    });
    this.verdict.append(fix);
  }

  /** Copy the link of the game. One drawn at random is written down: it is that very game. */
  private async copyLink(button: HTMLButtonElement): Promise<void> {
    const choice = this.read(true);
    if (!choice) {
      this.input.focus();
      return;
    }
    this.input.value = gameText(choice);
    this.refresh();
    const link = gameLink(location.origin + location.pathname, choice);
    if (await writeClipboard(link)) {
      button.textContent = t('plans.copied');
      setTimeout(() => (button.textContent = t('edit.copyLink')), 1500);
      return;
    }
    // Refused by the browser: show the link, selected, to copy it by hand.
    const shown = el('input', 'marker-input');
    shown.readOnly = true;
    shown.value = link;
    shown.setAttribute('aria-label', t('edit.link'));
    button.replaceWith(shown);
    shown.focus();
    shown.select();
  }
}

function buildingState(rules: Rules, b: PlaceableType): BuildingState {
  if (rules.start.includes(b)) return 'start';
  return rules.ban.includes(b) ? 'ban' : 'normal';
}

function row(label: MessageKey, control: HTMLElement, ...more: HTMLElement[]): HTMLElement {
  const l = el('label', undefined, t(label));
  l.htmlFor = control.id;
  return el('div', 'opt-row', l, el('span', 'opt-controls', control, ...more));
}

/** List of the families, with the number of "multiples of". */
class FamilyControl {
  readonly row: HTMLElement;
  private readonly select = el('select', 'opt-select');
  private readonly n = el('input', 'opt-number');

  constructor(id: string, label: MessageKey, change: (f: Family) => void) {
    this.select.id = id;
    for (const f of FAMILY_CHOICES) {
      const text =
        f === 'all' ? t('edit.all') : f === 'multiple' ? t('edit.multiple') : familyLabel(f);
      const o = el('option', undefined, text);
      o.value = f;
      this.select.append(o);
    }
    this.n.type = 'number';
    this.n.min = '2';
    this.n.max = String(MAX_MULTIPLE);
    this.n.setAttribute('aria-label', t('edit.multipleN'));
    this.select.addEventListener('change', () => {
      const f = FAMILY_CHOICES.find((x) => x === this.select.value) ?? 'all';
      change(f === 'multiple' ? `x${DEFAULT_MULTIPLE}` : f);
    });
    this.n.addEventListener('change', () => {
      const n = Math.min(MAX_MULTIPLE, Math.max(2, Math.round(Number(this.n.value)) || 2));
      change(n === 2 ? 'even' : `x${n}`);
    });
    this.row = row(label, this.select, this.n);
  }

  show(f: Family): void {
    const n = f === 'even' ? null : multipleOf(f);
    this.select.value = n === null ? f : 'multiple';
    this.n.hidden = n === null;
    this.n.value = String(n ?? DEFAULT_MULTIPLE);
  }
}
