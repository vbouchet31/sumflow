/**
 * Choice strip: a row of variants above a tool button, in the style of an open family panel
 * (`.build-fly`). The tool stays taken while the strip is open; a click on a variant chooses
 * it. First used by the balises (docs/objets/big-beacon.md: which free balise to place), meant
 * for other tools that hold variants (the belt tools, issue #141).
 */

/** One variant of the strip. */
export interface StripItem {
  /** Id given back when it is chosen. */
  id: string;
  /** Short name under the picture. */
  label: string;
  /** Full name (title and accessible name). */
  title: string;
  /** The variant the tool uses now. */
  pressed: boolean;
  /** Draw its picture in a `size` × `size` square at the origin (CSS pixels). */
  draw: (ctx: CanvasRenderingContext2D, size: number) => void;
}

/** Distance kept from the screen edges (px). */
const MARGIN = 8;

export class ChoiceStrip {
  readonly el = document.createElement('div');
  private readonly title = document.createElement('span');
  /** What was last shown: items rebuilt only when it changes. */
  private key = '';
  private anchor: HTMLElement | null = null;

  constructor(
    root: HTMLElement,
    private readonly onChoose: (id: string) => void,
  ) {
    const el = this.el;
    el.className = 'build-fly choice-strip';
    el.setAttribute('role', 'group');
    el.hidden = true;
    this.title.className = 'build-fly-title';
    this.title.setAttribute('aria-hidden', 'true');
    el.append(this.title);
    root.append(el);
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  /**
   * Show `items` under `title`, centred over `anchor` and kept inside the screen. Cheap when
   * nothing changed: the buttons are rebuilt only when the items or the anchor change.
   */
  show(anchor: HTMLElement, title: string, items: readonly StripItem[], labels: boolean): void {
    const key = `${title}|${labels}|${items.map((i) => `${i.id}:${i.label}:${i.pressed}`).join()}`;
    const rebuilt = key !== this.key;
    if (rebuilt) {
      this.key = key;
      this.build(title, items, labels);
    }
    if (this.el.hidden) this.el.hidden = false;
    if (rebuilt || anchor !== this.anchor) this.place(anchor);
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.anchor = null;
  }

  /** Redraw the pictures (a new pixel ratio, a resize). */
  invalidate(): void {
    this.key = '';
  }

  private build(title: string, items: readonly StripItem[], labels: boolean): void {
    const el = this.el;
    this.title.textContent = title;
    el.setAttribute('aria-label', title);
    el.dataset['labels'] = labels ? 'on' : 'off';
    for (const old of el.querySelectorAll('.build-btn')) old.remove();
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build-btn build-btn-piece';
      btn.dataset['choice'] = item.id;
      btn.title = item.title;
      btn.setAttribute('aria-label', item.title);
      btn.setAttribute('aria-pressed', String(item.pressed));
      const canvas = document.createElement('canvas');
      canvas.className = 'build-piece';
      canvas.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'build-label';
      label.textContent = item.label;
      btn.append(canvas, label);
      btn.addEventListener('click', (e) => {
        this.onChoose(item.id);
        if (e.detail > 0) btn.blur();
      });
      el.append(btn);
      // Drawn once in the page: its size comes from the style sheet.
      const size = canvas.clientWidth;
      if (size > 0) {
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          item.draw(ctx, size);
        }
      }
    }
  }

  /** Centre the strip over `anchor`, its arrow on the anchor's middle. */
  private place(anchor: HTMLElement): void {
    this.anchor = anchor;
    const el = this.el;
    const a = anchor.getBoundingClientRect();
    const width = el.offsetWidth;
    const centre = a.left + a.width / 2;
    const left = Math.max(MARGIN, Math.min(centre - width / 2, window.innerWidth - MARGIN - width));
    el.style.left = `${Math.round(left)}px`;
    el.style.setProperty('--arrow-x', `${Math.round(centre - left)}px`);
  }
}
