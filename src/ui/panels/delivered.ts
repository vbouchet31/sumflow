import { formatFull } from '../../core/format';
import { getLocale, t } from '../../i18n';
import { isFeatureUnlocked } from '../../sim/state';
import type { World } from '../../sim/world';
import { deliveredRows } from '../deliveredRows';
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
  /** Cell of the value: the button with Origine des nombres, the bare value without. */
  cell: HTMLTableCellElement;
  /** The value is shown inside its button. */
  locate: boolean;
  use: HTMLTableCellElement;
  rate: HTMLTableCellElement;
}

/**
 * Delivered numbers panel (PLAN §9.2): values delivered over the last minute with their
 * rate; level target first (highlighted), then upgrade numbers (with their track), then
 * the others (greyed). Unit toggle /s, /min, /h. Unlocked by the Nombres livrés card. With
 * Origine des nombres (docs/objets/sources.md), a value that reached the hub is a button: it
 * shows the buildings it comes from (`SourceNavigator`); before, it is plain text.
 */
export class DeliveredPanel extends Panel {
  private unit: Unit = 's';
  private readonly unitBtn: HTMLButtonElement;
  private readonly body = el('tbody');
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
    this.content.append(el('div', 'deliv-tools', this.unitBtn), table);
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

    const locate = isFeatureUnlocked(state, 'sources');
    const rows = deliveredRows(state, stats);
    const sorted = rows.map((r) => r.value);
    const keep = new Set(sorted);
    for (const v of [...this.rows.keys()]) if (!keep.has(v)) this.rows.delete(v);
    for (const r of rows) {
      const row = this.row(r.value);
      row.tr.className = `is-${r.rank}`;
      row.value.textContent = formatFull(r.value, loc);
      if (row.locate !== locate) {
        row.locate = locate;
        if (locate) row.btn.append(row.value);
        row.cell.replaceChildren(locate ? row.btn : row.value);
      }
      row.btn.disabled = r.sources === 0;
      row.btn.title = r.sources > 0 ? t('src.locate', { n: r.sources }) : t('src.none');
      row.use.textContent =
        r.rank === 'target' ? t('deliv.level') : r.tracks.map((tr) => t(`track.${tr}`)).join(', ');
      const rate = r.rate * FACTOR[this.unit];
      row.rate.textContent = rate.toLocaleString(loc, { maximumFractionDigits: 2 });
    }
    // Rows move only when the order changes: moving the focused one would lose the focus.
    if (sorted.length !== this.order.length || sorted.some((v, i) => v !== this.order[i])) {
      this.body.replaceChildren(...sorted.map((v) => this.row(v).tr));
      this.order = sorted;
    }
  }

  private row(v: number): Row {
    let row = this.rows.get(v);
    if (row) return row;
    const value = el('span', 'deliv-value');
    const btn = el('button', 'deliv-locate');
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      this.onLocate?.(v, e.detail === 0);
      if (e.detail > 0) btn.blur();
    });
    const cell = el('td', 'num', value);
    const use = el('td');
    const rate = el('td', 'num');
    row = { tr: el('tr', undefined, cell, use, rate), btn, value, cell, locate: false, use, rate };
    this.rows.set(v, row);
    return row;
  }
}
