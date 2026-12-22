import type { Family } from '../core/families';
import { firstDistance, isSearchable, MAGNIFIER } from '../config/magnifier';
import { MAPGEN } from '../config/balance';
import { getLocale, type MessageKey, t } from '../i18n';
import type { Camera } from '../render/camera';
import type { SourceMark } from '../render/layers/sourceMark';
import type { World } from '../sim/world';
import type { Deposit } from '../world/deposits';
import { el } from './dom';

/**
 * Loupe (docs/objets/magnifier.md): a pill where the player types a value; the view goes to
 * the deposit of that value nearest to the hub, ‹ › go through the others. While the pill is
 * open, the deposits of that value stay circled and readable at every zoom.
 */
export class Magnifier {
  private readonly root: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly statusEl = el('span', 'magnifier-status');
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  /** Value searched (and highlighted), null before the first search. */
  private value: number | null = null;
  private found: Deposit[] = [];
  private index = 0;
  private markSince = 0;
  /** Last value searched, offered again when the pill reopens. */
  private last: number | null = null;

  constructor(
    parent: HTMLElement,
    private readonly world: World,
    private readonly camera: Camera,
  ) {
    const button = (cls: string, text: string, label: MessageKey): HTMLButtonElement => {
      const b = el('button', `source-nav-btn ${cls}`, text);
      b.type = 'button';
      b.title = t(label);
      b.setAttribute('aria-label', t(label));
      return b;
    };
    const icon = el('span', 'magnifier-icon', '⌕');
    icon.setAttribute('aria-hidden', 'true');
    this.input = el('input', 'magnifier-input');
    this.input.type = 'text';
    this.input.inputMode = 'numeric';
    this.input.autocomplete = 'off';
    this.input.maxLength = String(MAGNIFIER.maxValue).length;
    this.input.setAttribute('aria-label', t('mag.value'));
    this.prevBtn = button('magnifier-prev', '‹', 'mag.prev');
    this.nextBtn = button('magnifier-next', '›', 'mag.next');
    const closeBtn = button('source-nav-close magnifier-close', '✕', 'btn.close');
    this.prevBtn.addEventListener('click', (e) => this.click(e, () => this.go(-1)));
    this.nextBtn.addEventListener('click', (e) => this.click(e, () => this.go(1)));
    closeBtn.addEventListener('click', () => this.close());
    this.input.addEventListener('input', () => {
      // Digits only; a new value starts a new search at the next Enter or arrow.
      const digits = this.input.value.replace(/\D/g, '');
      if (digits !== this.input.value) this.input.value = digits;
      this.statusEl.textContent = '';
    });
    this.statusEl.setAttribute('aria-live', 'polite');
    this.root = el(
      'div',
      'magnifier',
      icon,
      this.input,
      this.prevBtn,
      this.nextBtn,
      this.statusEl,
      closeBtn,
    );
    this.root.setAttribute('role', 'search');
    this.root.setAttribute('aria-label', t('mag.title'));
    this.root.hidden = true;
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.go(e.shiftKey ? -1 : 1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') this.go(e.key === 'ArrowUp' ? -1 : 1);
      else if (e.key === 'Escape') this.close();
      else return;
      // Arrows would also pan the view, Escape would open the menu.
      e.preventDefault();
      e.stopPropagation();
    });
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Value whose deposits are highlighted on the map, null when closed or not searched yet. */
  get highlighted(): number | null {
    return this.isOpen ? this.value : null;
  }

  /** Open the pill on the last value searched (else the highest extractable one), focused. */
  open(): void {
    if (!this.isOpen) {
      this.root.hidden = false;
      const start = this.last ?? this.world.state.maxExtraction;
      this.input.value = isSearchable(start, this.mine) ? String(start) : '';
      this.statusEl.textContent = '';
      this.value = null;
      this.found = [];
    }
    this.input.focus();
    this.input.select();
  }

  close(): void {
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.root.hidden = true;
    this.value = null;
    this.found = [];
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /**
   * Go `delta` deposits further for the value typed (round the list). A new value starts
   * again from the deposit nearest to the hub.
   */
  go(delta: number): void {
    if (!this.isOpen) return;
    const typed = Number(this.input.value);
    if (this.input.value === '' || !isSearchable(typed, this.mine)) {
      this.found = [];
      this.value = null;
      this.statusEl.textContent = this.refusal(typed);
      return;
    }
    if (typed !== this.value) {
      this.value = typed;
      this.last = typed;
      const from = firstDistance(typed, this.mine);
      this.found = this.world.deposits.findAll(typed, from, from + MAGNIFIER.searchSpan);
      this.index = delta < 0 ? this.found.length - 1 : 0;
    } else if (this.found.length > 0) {
      const n = this.found.length;
      this.index = (((this.index + delta) % n) + n) % n;
    }
    this.show();
  }

  /** Family of the deposits of this game (docs/themes.md). */
  private get mine(): Family {
    return this.world.deposits.mine;
  }

  /** Why no deposit has `typed`; empty for a number nobody would look for. */
  private refusal(typed: number): string {
    if (typed === MAPGEN.forbiddenValue) return t('mag.forbidden');
    const normal = Number.isInteger(typed) && typed >= 1 && typed <= MAGNIFIER.maxValue;
    return normal ? t('mag.notMined', { value: typed.toLocaleString(getLocale()) }) : '';
  }

  /** Yellow frame around the deposit in view, or null. */
  mark(): SourceMark | null {
    const d = this.isOpen ? this.found[this.index] : undefined;
    return d ? { x: d.x - 1, y: d.y - 1, w: 3, h: 3, since: this.markSince } : null;
  }

  private click(e: MouseEvent, run: () => void): void {
    run();
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  }

  /** Bring the current deposit into view. */
  private show(): void {
    const d = this.found[this.index];
    if (!d || this.value === null) {
      const value = this.value === null ? '' : this.value.toLocaleString(getLocale());
      this.statusEl.textContent = t('mag.none', { value });
      return;
    }
    this.statusEl.textContent = '';
    if (this.camera.zoom > MAGNIFIER.maxZoom) this.camera.zoom = MAGNIFIER.maxZoom;
    this.camera.centerOn(d.x + 0.5, d.y + 0.5);
    this.markSince = performance.now();
  }
}
