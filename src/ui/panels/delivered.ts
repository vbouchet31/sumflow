import { LEVELS, type Track, TRACKS } from '../../config/balance';
import { formatFull } from '../../core/format';
import { getLocale, t } from '../../i18n';
import { ensureLevels } from '../../sim/levels';
import type { World } from '../../sim/world';
import { el } from '../dom';
import { Panel } from './panel';

type Unit = 's' | 'min' | 'h';
const UNITS: readonly Unit[] = ['s', 'min', 'h'];
const FACTOR: Record<Unit, number> = { s: 1, min: 60, h: 3600 };

/** Refresh period of the list, in ms (rates move slowly). */
const REFRESH_MS = 500;

/** One row of the table, kept from one refresh to the next (a click must not land on a
 * row that was just replaced). */
interface Row {
  tr: HTMLTableRowElement;
  btn: HTMLButtonElement;
  value: HTMLElement;
  pin: HTMLElement;
  use: HTMLTableCellElement;
  rate: HTMLTableCellElement;
}

/**
 * Delivered numbers panel (PLAN §9.2): values delivered over the last minute with their
 * rate; level target first (highlighted), then upgrade numbers (with their track), then
 * the others (greyed). Unit toggle /s, /min, /h. Next 12 level targets below. A value that
 * reached the hub is a button: it shows the buildings it comes from (`SourceNavigator`).
 */
export class DeliveredPanel extends Panel {
  private unit: Unit = 's';
  private readonly unitBtn: HTMLButtonElement;
  private readonly body = el('tbody');
  private readonly next = el('div', 'next-targets');
  private lastRender = 0;
  private readonly rows = new Map<number, Row>();
  private order: number[] = [];
  /** A value was pressed: show where it comes from. */
  onLocate: ((value: number, byKeyboard: boolean) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly world: World,
  ) {
    super(parent, 'deliv.title', 'delivered-panel');
    this.unitBtn = el('button', 'unit-btn');
    this.unitBtn.type = 'button';
    this.unitBtn.addEventListener('click', () => {
      this.unit = UNITS[(UNITS.indexOf(this.unit) + 1) % UNITS.length] ?? 's';
      this.update(true);
    });
    const table = el(
      'table',
      'deliv-table',
      el(
        'thead',
        undefined,
        el(
          'tr',
          undefined,
          el('th', undefined, t('deliv.colValue')),
          el('th', undefined, t('deliv.colUse')),
          el('th', 'num', t('deliv.colRate')),
        ),
      ),
      this.body,
    );
    this.content.append(
      el('div', 'deliv-tools', this.unitBtn),
      table,
      el('h3', undefined, t('deliv.nextTargets')),
      this.next,
    );
  }

  update(force = false): void {
    if (!this.isOpen && !force) return;
    const now = performance.now();
    if (!force && now - this.lastRender < REFRESH_MS) return;
    this.lastRender = now;
    const { state, stats } = this.world;
    const loc = getLocale();
    this.unitBtn.textContent = t(`deliv.unit.${this.unit}`);
    this.unitBtn.setAttribute('aria-label', t('deliv.unitToggle'));

    const target = state.levelRequirement?.value ?? null;
    const usedBy = new Map<number, Track[]>();
    for (const track of TRACKS) {
      for (const r of state.upgradeReqs[track]) {
        const list = usedBy.get(r.value) ?? [];
        if (!list.includes(track)) list.push(track);
        usedBy.set(r.value, list);
      }
    }
    const rates = stats.rates();
    const values = new Set<number>(rates.keys());
    if (target !== null) values.add(target);
    for (const v of usedBy.keys()) values.add(v);
    const rank = (v: number): number => (v === target ? 0 : usedBy.has(v) ? 1 : 2);
    const sorted = [...values].sort(
      (a, b) => rank(a) - rank(b) || (rates.get(b) ?? 0) - (rates.get(a) ?? 0) || a - b,
    );

    const keep = new Set(sorted);
    for (const v of [...this.rows.keys()]) if (!keep.has(v)) this.rows.delete(v);
    for (const v of sorted) {
      const r = rank(v);
      const row = this.row(v);
      row.tr.className = r === 0 ? 'is-target' : r === 1 ? 'is-upgrade' : 'is-other';
      row.value.textContent = formatFull(v, loc);
      const n = stats.sources(v).length;
      row.btn.disabled = n === 0;
      row.pin.textContent = n > 1 ? `◎${n}` : n === 1 ? '◎' : '';
      row.btn.title = n > 0 ? t('src.locate', { n }) : t('src.none');
      row.use.textContent =
        r === 0
          ? t('deliv.level')
          : r === 1
            ? (usedBy.get(v) ?? []).map((tr) => t(`track.${tr}`)).join(', ')
            : '';
      const rate = (rates.get(v) ?? 0) * FACTOR[this.unit];
      row.rate.textContent = rate.toLocaleString(loc, { maximumFractionDigits: 2 });
    }
    // Rows move only when the order changes: moving the focused one would lose the focus.
    if (sorted.length !== this.order.length || sorted.some((v, i) => v !== this.order[i])) {
      this.body.replaceChildren(...sorted.map((v) => this.row(v).tr));
      this.order = sorted;
    }

    ensureLevels(state.seed, state.levels, state.level + LEVELS.lookahead);
    const items: HTMLElement[] = [];
    if (state.levelRequirement) {
      for (let n = state.level; n < state.level + LEVELS.preview; n++) {
        const def = state.levels[n - 1];
        if (!def) break;
        items.push(
          el('span', n === state.level ? 'chip current' : 'chip', formatFull(def.target, loc)),
        );
        if (def.final) break;
      }
    }
    this.next.replaceChildren(...items);
  }

  private row(v: number): Row {
    let row = this.rows.get(v);
    if (row) return row;
    const value = el('span', 'deliv-value');
    const pin = el('span', 'deliv-pin');
    pin.setAttribute('aria-hidden', 'true');
    const btn = el('button', 'deliv-locate', value, pin);
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      this.onLocate?.(v, e.detail === 0);
      if (e.detail > 0) btn.blur();
    });
    const use = el('td');
    const rate = el('td', 'num');
    row = { tr: el('tr', undefined, el('td', 'num', btn), use, rate), btn, value, pin, use, rate };
    this.rows.set(v, row);
    return row;
  }
}
