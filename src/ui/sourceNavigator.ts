import { formatFull } from '../core/format';
import { getLocale, type MessageKey, t } from '../i18n';
import type { Camera } from '../render/camera';
import { LOD } from '../render/lod';
import type { SourceMark } from '../render/layers/sourceMark';
import { type Building, footprintTiles } from '../sim/entities';
import type { DeliverySource } from '../sim/stats';
import type { World } from '../sim/world';
import { el } from './dom';

/**
 * Where a delivered number comes from: the delivered panel opens this pill on a value. The
 * view goes to the building whose items of that value reach the hub (or a satellite), the
 * biggest rate first; ‹ › (or the arrow keys on the pill) go through the others.
 */
export class SourceNavigator {
  private readonly root: HTMLElement;
  private readonly valueEl = el('strong', 'source-nav-value');
  private readonly nameEl = el('span', 'source-nav-name');
  private readonly countEl = el('span', 'source-nav-count');
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private value: number | null = null;
  private sources: DeliverySource[] = [];
  private index = 0;
  private markSince = 0;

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
    this.prevBtn = button('source-nav-prev', '‹', 'src.prev');
    this.nextBtn = button('source-nav-next', '›', 'src.next');
    this.closeBtn = button('source-nav-close', '✕', 'btn.close');
    this.prevBtn.addEventListener('click', (e) => this.click(e, () => this.step(-1)));
    this.nextBtn.addEventListener('click', (e) => this.click(e, () => this.step(1)));
    this.closeBtn.addEventListener('click', () => this.close());
    const text = el('span', 'source-nav-text', this.valueEl, this.nameEl, this.countEl);
    text.setAttribute('aria-live', 'polite');
    this.root = el('div', 'source-nav', this.prevBtn, text, this.nextBtn, this.closeBtn);
    this.root.setAttribute('role', 'group');
    this.root.hidden = true;
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        this.step(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === 'Escape') {
        this.close();
      } else return;
      // The arrows would also pan the view, Escape would open the menu.
      e.preventDefault();
      e.stopPropagation();
    });
    parent.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Value whose sources are shown, null when closed. */
  get shownValue(): number | null {
    return this.isOpen ? this.value : null;
  }

  /**
   * Show the sources of `value`, the first one in view. Asked again for the value already
   * shown, go to the next source. False when no building of the map delivers it.
   */
  open(value: number): boolean {
    if (this.isOpen && this.value === value && this.sources.length > 0) {
      this.step(1);
      return true;
    }
    const sources = this.world.stats
      .sources(value)
      .filter((s) => this.world.state.buildings.has(s.id));
    if (sources.length === 0) return false;
    this.value = value;
    this.sources = sources;
    this.index = 0;
    this.root.hidden = false;
    this.root.setAttribute('aria-label', t('src.title', { value: formatFull(value, getLocale()) }));
    this.show();
    return true;
  }

  close(): void {
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.root.hidden = true;
    this.value = null;
    this.sources = [];
  }

  /** Give the keyboard to the pill (its "next" button, or "close" for a single source). */
  focus(): void {
    (this.sources.length > 1 ? this.nextBtn : this.closeBtn).focus();
  }

  /** Go `delta` sources further, round the list. */
  step(delta: number): void {
    if (!this.isOpen) return;
    this.sources = this.sources.filter((s) => this.world.state.buildings.has(s.id));
    const n = this.sources.length;
    if (n === 0) {
      this.close();
      return;
    }
    this.index = (((this.index + delta) % n) + n) % n;
    this.show();
  }

  /**
   * Frame around the building in view, or null. Closes the pill when its building was
   * removed meanwhile and no other one is left.
   */
  mark(): SourceMark | null {
    if (!this.isOpen) return null;
    const s = this.sources[this.index];
    const b = s ? this.world.state.buildings.get(s.id) : undefined;
    if (!b) {
      this.step(0);
      return null;
    }
    const r = bounds(b);
    return { ...r, since: this.markSince };
  }

  private click(e: MouseEvent, run: () => void): void {
    run();
    // Mouse clicks give the keyboard back to the game; keyboard users keep their place.
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  }

  /**
   * On a short screen the pill sits over the middle of the map: if it hides the building,
   * move the view so the building is centred between the top bar and the pill.
   */
  private clearPill(r: { x: number; y: number; w: number; h: number }): void {
    const cam = this.camera;
    const pillTop = this.root.getBoundingClientRect().top;
    const bottom = cam.worldToScreen(r.x, r.y + r.h).y;
    if (pillTop <= 0 || bottom < pillTop - 8) return;
    const bar = document.querySelector('.top-bar')?.getBoundingClientRect().bottom ?? 0;
    const top = bar < pillTop ? bar : 0;
    const wanted = (top + pillTop) / 2;
    cam.y = r.y + r.h / 2 - (wanted - cam.viewH / 2) / cam.scale;
  }

  /** Bring the current source into view and describe it. */
  private show(): void {
    const s = this.sources[this.index];
    const b = s ? this.world.state.buildings.get(s.id) : undefined;
    if (!s || !b || this.value === null) return;
    const loc = getLocale();
    const r = bounds(b);
    // Far out, buildings are mere dots: come close enough to read them.
    if (this.camera.zoom < LOD.buildingText) this.camera.zoom = LOD.full;
    this.camera.centerOn(r.x + r.w / 2, r.y + r.h / 2);
    this.clearPill(r);
    this.markSince = performance.now();
    const n = this.sources.length;
    this.valueEl.textContent = formatFull(this.value, loc);
    this.nameEl.textContent = t('src.from', {
      name: t(`tool.${b.type}` as MessageKey),
      rate: s.rate.toLocaleString(loc, { maximumFractionDigits: 2 }),
    });
    this.countEl.textContent = n > 1 ? `${this.index + 1}/${n}` : '';
    this.prevBtn.hidden = n < 2;
    this.nextBtn.hidden = n < 2;
  }
}

/** Tile rectangle covered by a building. */
export function bounds(b: Building): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const tile of footprintTiles(b.type, b.x, b.y, b.rot, b.mirror)) {
    x0 = Math.min(x0, tile.x);
    y0 = Math.min(y0, tile.y);
    x1 = Math.max(x1, tile.x);
    y1 = Math.max(y1, tile.y);
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
