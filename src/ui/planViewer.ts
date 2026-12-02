import { t } from '../i18n';
import { Camera } from '../render/camera';
import { Renderer } from '../render/renderer';
import type { Clip } from '../sim/clip';
import { el, releaseFocus, trapTab } from './dom';
import { fitZoom, NO_GHOST, PLAN_ORIGIN, planCentre, planWorld } from './planScene';
import type { World } from '../sim/world';

/** Largest zoom of the preview (a tile is then 96 px). */
const MAX_ZOOM = 3;
/** The view can zoom out to this fraction of the zoom that fits the whole plan. */
const MIN_FIT = 0.5;
/** One step of the + and − buttons and keys. */
const STEP = 1.4;
/** Pixels a press of an arrow key moves the view. */
const KEY_PAN = 60;
/** Tiles the view may go past the plan's edges. */
const PAN_MARGIN = 3;

export interface PlanViewerActions {
  /** Close everything and paste the plan on the map. */
  paste: () => void;
  /** Put the plan's code in the system clipboard; resolves to false when it could not. */
  copyCode: () => Promise<boolean>;
}

/**
 * Preview of a plan (docs/plans.md): a second window over the plans list, with the whole
 * plan drawn by the game's renderer. The wheel, a pinch and the + and − buttons zoom; a drag
 * moves the view; "Fit" shows the whole plan again.
 */
export class PlanViewer {
  private readonly overlay: HTMLElement;
  private readonly card = el('section', 'plan-viewer');
  private readonly title = el('h2', 'plan-viewer-title');
  private readonly meta = el('p', 'plan-viewer-meta');
  private readonly stage = el('div', 'plan-viewer-stage');
  private readonly canvas = el('canvas', 'plan-viewer-canvas');
  private readonly zoomLabel = el('span', 'plan-viewer-zoom');
  private readonly copyBtn: HTMLButtonElement;
  private readonly camera = new Camera();
  private readonly renderer: Renderer | null;
  private world: World | null = null;
  private clip: Clip | null = null;
  private actions: PlanViewerActions | null = null;
  private minZoom = 0.05;
  private frame = 0;
  /** Pointers on the canvas, for drags and pinches. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** Focus to give back when the window closes. */
  private returnFocus: HTMLElement | null = null;
  /** Called after the window closed. */
  onClose: (() => void) | null = null;

  constructor(root: HTMLElement) {
    let renderer: Renderer | null = null;
    try {
      renderer = new Renderer(this.canvas, this.camera);
      renderer.reducedMotion = true;
    } catch {
      renderer = null;
    }
    this.renderer = renderer;
    this.canvas.setAttribute('role', 'img');
    this.canvas.tabIndex = 0;
    const close = this.iconButton('✕', t('plans.close'), () => this.close(), 'panel-close');
    const zoomOut = this.iconButton('−', t('plans.zoomOut'), () => this.zoomCentre(1 / STEP));
    const zoomIn = this.iconButton('+', t('plans.zoomIn'), () => this.zoomCentre(STEP));
    const fit = this.iconButton('⤢', t('plans.fit'), () => this.fit());
    fit.classList.add('plan-viewer-fit');
    fit.append(el('span', undefined, t('plans.fit')));
    this.copyBtn = this.textButton('plans.copy', 'secondary-btn', () => this.copy());
    const paste = this.textButton('plans.paste', 'primary-btn', () => this.actions?.paste());
    const hint = el('p', 'plan-viewer-hint', t('plans.viewerHint'));
    hint.dataset['touch'] = t('plans.viewerHintTouch');
    this.stage.append(this.canvas);
    this.card.append(
      el(
        'header',
        'plan-viewer-header',
        el('div', 'plan-viewer-heading', this.title, this.meta),
        close,
      ),
      this.stage,
      el(
        'footer',
        'plan-viewer-footer',
        el('div', 'plan-viewer-tools', zoomOut, this.zoomLabel, zoomIn, fit),
        hint,
        this.copyBtn,
        paste,
      ),
    );
    this.overlay = el('div', 'overlay plan-viewer-overlay', this.card);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.overlay.addEventListener('keydown', (e) => this.onKey(e));
    this.bindStage();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.resize(false)).observe(this.stage);
    }
    root.append(this.overlay);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  open(clip: Clip, name: string, meta: string, actions: PlanViewerActions): void {
    this.returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.clip = clip;
    this.actions = actions;
    this.world = planWorld(clip);
    this.title.textContent = name;
    this.meta.textContent = meta;
    this.overlay.setAttribute('aria-label', t('plans.previewOf', { name }));
    this.canvas.setAttribute('aria-label', t('plans.previewOf', { name }));
    this.copyBtn.textContent = t('plans.copy');
    this.overlay.hidden = false;
    this.resize(true);
    this.canvas.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    releaseFocus(this.overlay);
    this.overlay.hidden = true;
    this.pointers.clear();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.world = null;
    this.returnFocus?.focus();
    this.returnFocus = null;
    this.onClose?.();
  }

  private iconButton(
    icon: string,
    label: string,
    onClick: () => void,
    cls = 'plan-viewer-btn',
  ): HTMLButtonElement {
    const b = el('button', cls, icon);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  }

  private textButton(
    label: 'plans.copy' | 'plans.paste',
    cls: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const b = el('button', cls, t(label));
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  private copy(): void {
    void this.actions?.copyCode().then((ok) => {
      this.copyBtn.textContent = t(ok ? 'plans.copied' : 'plans.copyFailed');
    });
  }

  // ---- view ----------------------------------------------------------------

  /** Size the canvas to the stage; `refit` frames the whole plan again. */
  private resize(refit: boolean): void {
    const { renderer, clip } = this;
    if (!renderer || !clip || !this.isOpen) return;
    const w = Math.max(1, Math.round(this.stage.clientWidth));
    const h = Math.max(1, Math.round(this.stage.clientHeight));
    renderer.resize(w, h, window.devicePixelRatio || 1);
    const fit = fitZoom(clip, w, h);
    this.minZoom = Math.min(fit * MIN_FIT, MAX_ZOOM);
    if (refit) this.fit();
    else this.request();
  }

  /** Show the whole plan. */
  fit(): void {
    const { clip, camera } = this;
    if (!clip) return;
    camera.zoom = Math.min(MAX_ZOOM, fitZoom(clip, camera.viewW, camera.viewH));
    const c = planCentre(clip);
    camera.centerOn(c.x, c.y);
    this.request();
  }

  /** Multiply the zoom, keeping the plan point under `(sx, sy)` in place. */
  private zoomAt(sx: number, sy: number, factor: number): void {
    const cam = this.camera;
    const before = cam.screenToWorld(sx, sy);
    cam.zoom = Math.min(MAX_ZOOM, Math.max(this.minZoom, cam.zoom * factor));
    const after = cam.screenToWorld(sx, sy);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    this.clampView();
    this.request();
  }

  private zoomCentre(factor: number): void {
    this.zoomAt(this.camera.viewW / 2, this.camera.viewH / 2, factor);
  }

  private pan(dx: number, dy: number): void {
    this.camera.x -= dx / this.camera.scale;
    this.camera.y -= dy / this.camera.scale;
    this.clampView();
    this.request();
  }

  /** The centre of the view stays over the plan, give or take a few tiles. */
  private clampView(): void {
    const { clip, camera } = this;
    if (!clip) return;
    const x0 = PLAN_ORIGIN.x - PAN_MARGIN;
    const y0 = PLAN_ORIGIN.y - PAN_MARGIN;
    camera.x = Math.min(x0 + clip.w + PAN_MARGIN * 2, Math.max(x0, camera.x));
    camera.y = Math.min(y0 + clip.h + PAN_MARGIN * 2, Math.max(y0, camera.y));
  }

  /** Draw at the next frame (the plan does not move by itself). */
  private request(): void {
    if (this.frame !== 0) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private draw(): void {
    const { renderer, world } = this;
    if (!renderer || !world || !this.isOpen) return;
    renderer.draw(world, NO_GHOST, performance.now());
    this.zoomLabel.textContent = `${Math.round(this.camera.zoom * 100)} %`;
  }

  // ---- input ---------------------------------------------------------------

  private local(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private bindStage(): void {
    const c = this.canvas;
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = this.local(e);
        // Pixels, lines or pages: about one notch of a mouse wheel is a 15 % zoom.
        const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
        this.zoomAt(p.x, p.y, Math.exp((-e.deltaY * unit) / 650));
      },
      { passive: false },
    );
    c.addEventListener('dblclick', (e) => {
      const p = this.local(e);
      this.zoomAt(p.x, p.y, e.shiftKey ? 1 / 2 : 2);
    });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, this.local(e));
      this.stage.classList.add('dragging');
    });
    c.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const next = this.local(e);
      if (this.pointers.size === 1) {
        this.pan(next.x - prev.x, next.y - prev.y);
      } else {
        // Two fingers: zoom around their midpoint and follow it.
        const other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
          const d1 = Math.hypot(next.x - other.x, next.y - other.y);
          const m0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
          const m1 = { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 };
          if (d0 > 0) this.zoomAt(m0.x, m0.y, d1 / d0);
          this.pan(m1.x - m0.x, m1.y - m0.y);
        }
      }
      this.pointers.set(e.pointerId, next);
    });
    const end = (e: PointerEvent): void => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) this.stage.classList.remove('dragging');
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  private onKey(e: KeyboardEvent): void {
    trapTab(this.card, e);
    // Escape closes this window only, never the plans list under it.
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.close();
      return;
    }
    e.stopPropagation();
    if (e.target !== this.canvas) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_PAN, 0],
      ArrowRight: [-KEY_PAN, 0],
      ArrowUp: [0, KEY_PAN],
      ArrowDown: [0, -KEY_PAN],
    };
    const move = moves[e.key];
    if (move) this.pan(...move);
    else if (e.key === '+' || e.key === '=') this.zoomCentre(STEP);
    else if (e.key === '-') this.zoomCentre(1 / STEP);
    else if (e.key === '0') this.fit();
    else return;
    e.preventDefault();
  }
}
