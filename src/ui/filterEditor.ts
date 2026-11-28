import {
  clampFilterValue,
  FILTER_SYMBOL,
  type FilterMode,
  makeFilter,
  type SorterFilter,
} from '../config/sorter';
import { type MessageKey, t } from '../i18n';
import { el, releaseFocus, trapTab } from './dom';

/**
 * Small dialog to set a Trieur's filter (docs/objets/sorter.md): one button per filter the
 * player owns, the number with − and + buttons (big enough for a finger), and a shortcut to
 * the target of the level. Enter validates, Escape cancels.
 */
export class FilterEditor {
  private readonly overlay: HTMLElement;
  private readonly modesBox = el('div', 'filter-modes');
  private readonly input = el('input', 'filter-input');
  private readonly targetBtn = el('button', 'secondary-btn filter-target');
  private mode: FilterMode = 'eq';
  private target = 1;
  private onDone: ((filter: SorterFilter | null) => void) | null = null;

  constructor(root: HTMLElement) {
    this.input.type = 'text';
    this.input.inputMode = 'numeric';
    this.input.autocomplete = 'off';
    this.input.setAttribute('aria-label', t('filter.value'));
    const minus = this.stepButton('−', 'filter.minus', -1);
    const plus = this.stepButton('+', 'filter.plus', 1);
    this.targetBtn.type = 'button';
    this.targetBtn.addEventListener('click', () => {
      this.input.value = String(clampFilterValue(this.mode, this.target));
      this.input.focus();
    });
    const ok = el('button', 'primary-btn', t('filter.ok'));
    ok.type = 'submit';
    const cancel = el('button', 'secondary-btn', t('marker.cancel'));
    cancel.type = 'button';
    const form = el(
      'form',
      'filter-card',
      el('h2', undefined, t('filter.title')),
      this.modesBox,
      el('div', 'filter-value', minus, this.input, plus),
      el('div', 'filter-actions', this.targetBtn, cancel, ok),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.finish(makeFilter(this.mode, this.value()));
    });
    cancel.addEventListener('click', () => this.finish(null));
    form.addEventListener('keydown', (e) => {
      trapTab(form, e);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.finish(null);
      }
    });
    this.overlay = el('div', 'overlay filter-overlay', form);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-label', t('filter.title'));
    this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.finish(null);
    });
    root.append(this.overlay);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  /**
   * Open on `filter`, offering the `modes` the player owns; `target` is the level target
   * (its shortcut button). `done` gets the new filter, or null if cancelled.
   */
  open(
    filter: SorterFilter,
    modes: readonly FilterMode[],
    target: number,
    done: (filter: SorterFilter | null) => void,
  ): void {
    this.onDone = done;
    this.target = target;
    this.mode = modes.includes(filter.mode) ? filter.mode : (modes[0] ?? 'eq');
    this.modesBox.replaceChildren(
      ...modes.map((m) => {
        const btn = el(
          'button',
          'secondary-btn filter-mode',
          el('b', undefined, FILTER_SYMBOL[m]),
          el('span', undefined, t(`filter.mode.${m}` as MessageKey)),
        );
        btn.type = 'button';
        btn.dataset['mode'] = m;
        btn.addEventListener('click', () => this.setMode(m));
        return btn;
      }),
    );
    // A single filter needs no choice: only the number.
    this.modesBox.hidden = modes.length < 2;
    this.setMode(this.mode);
    this.input.value = String(filter.n);
    this.targetBtn.textContent = `${t('filter.target')} (${target})`;
    this.overlay.hidden = false;
    this.input.focus();
    this.input.select();
  }

  private setMode(mode: FilterMode): void {
    this.mode = mode;
    for (const btn of this.modesBox.querySelectorAll<HTMLButtonElement>('button')) {
      const on = btn.dataset['mode'] === mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  /** The number typed, clamped to the mode (anything unreadable counts as 0). */
  private value(): number {
    const n = Number.parseInt(this.input.value.replace(/[\s  ]/g, ''), 10);
    return clampFilterValue(this.mode, Number.isNaN(n) ? 0 : n);
  }

  private stepButton(text: string, label: MessageKey, delta: number): HTMLButtonElement {
    const btn = el('button', 'secondary-btn filter-step', text);
    btn.type = 'button';
    btn.setAttribute('aria-label', t(label));
    btn.addEventListener('click', () => {
      this.input.value = String(clampFilterValue(this.mode, this.value() + delta));
    });
    return btn;
  }

  private finish(filter: SorterFilter | null): void {
    if (this.overlay.hidden) return;
    releaseFocus(this.overlay);
    this.overlay.hidden = true;
    const done = this.onDone;
    this.onDone = null;
    done?.(filter);
  }
}
