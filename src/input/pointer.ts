import { CAMERA, MOUSE_HANDLE_PX, TOUCH } from '../config/keymap';
import type { Camera } from '../render/camera';
import { edgeScroll, Gestures, PanInertia } from './gestures';

export interface PointerMods {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  /** The press comes from a finger (or a pen on the screen), not from a mouse. */
  touch?: boolean;
  /** How far from a handle the press still takes it, in tiles at the current zoom. */
  reach?: number;
}

export interface PointerHandlers {
  /** Left button or building finger, in world tile coordinates. */
  onDown: (tx: number, ty: number, mods: PointerMods) => void;
  onMove: (tx: number, ty: number, mods: PointerMods) => void;
  onUp: (tx: number, ty: number, mods: PointerMods) => void;
  /** The gesture was interrupted (system, second finger): nothing must be built. */
  onCancel?: () => void;
  /** Touch: no finger is on the map any more (there is no hover on a touch screen). */
  onLeave?: () => void;
  /**
   * Touch: tiles are too small for a tap to do what the active tool does. The tap zooms in
   * on that place instead.
   */
  tooFar?: () => boolean;
  /** Touch: the finger only moves the map (hand button). A brief press does nothing. */
  handOnly?: () => boolean;
  /** Touch: a brief press ended (after its `onDown` / `onUp`). */
  onTap?: (tx: number, ty: number) => void;
  /**
   * Touch: the finger stayed still on a tile. Return true if that did something, `'grab'`
   * to go on as a drag that builds (moving a building), `'hold'` to act on release only
   * (`onHoldRelease`): a finger that moves instead builds as usual.
   */
  onLongPress?: (tx: number, ty: number) => boolean | 'grab' | 'hold';
  /** Touch: a `'hold'` long press was released without moving. */
  onHoldRelease?: (tx: number, ty: number) => void;
  /**
   * Touch: true when a one-finger drag from this tile builds (a tool is active, or it
   * grabs the selected building) instead of panning.
   */
  buildsOnDrag?: (tx: number, ty: number) => boolean;
  /** Touch: two fingers touched the map briefly without moving. */
  onTwoFingerTap?: () => void;
  /** Wheel; return true to consume it (no zoom). `delta` > 0 = scroll down. */
  onWheel?: (delta: number, mods: PointerMods) => boolean;
}

/**
 * Pointer input on the map, by pointer type rather than by device (PLAN-tactile §2).
 * - Mouse: left button → tools; right or middle drag pans; wheel zooms around the cursor
 *   (PLAN §8.1).
 * - Touch and pen contact: gestures (`Gestures`). A hovering pen moves the ghost like a mouse.
 */
export class PointerInput {
  private panPointer: number | null = null;
  private buildPointer: number | null = null;
  private lastX = 0;
  private lastY = 0;
  /** Pointers currently handled as touches. */
  private readonly touches = new Set<number>();
  private readonly gestures: Gestures;
  private readonly glide = new PanInertia();
  /** Zoom in progress towards `scale`, around a point of the screen. */
  private zoom: { x: number; y: number; from: number; to: number; t: number } | null = null;
  /** `timeStamp` of the pointer event being handled, and time of the last `update`. */
  private eventTime = 0;
  private lastUpdate = 0;
  /** The map keeps gliding after a quick pan, and zooms smoothly (off with "reduce animations"). */
  inertia = true;
  /** The bar over the bottom of the map: a building finger scrolls the map in front of it. */
  bottomBar: () => { left: number; right: number; top: number } | null = () => null;
  /** Last known pointer position in CSS pixels, relative to the canvas. */
  x = 0;
  y = 0;
  /** A hovering pointer (mouse, pen) is over the map. */
  inside = false;
  /**
   * The last pointer to act can hover (mouse, pen in the air): the tile under it is the
   * hovered tile. False after a touch, which leaves nothing behind once the finger is up.
   */
  hovering = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly camera: Camera,
    private readonly handlers: PointerHandlers,
  ) {
    this.gestures = new Gestures({
      buildsOnDrag: (x, y) => {
        const t = this.tileAt(x, y);
        return handlers.buildsOnDrag?.(t.x, t.y) ?? false;
      },
      down: (x, y) => this.toTile(x, y, handlers.onDown),
      move: (x, y) => this.toTile(x, y, handlers.onMove),
      up: (x, y) => this.toTile(x, y, handlers.onUp),
      divertTap: (x, y) => {
        if (handlers.handOnly?.()) return true;
        if (!handlers.tooFar?.()) return false;
        this.zoom = { x, y, from: camera.scale, to: TOUCH.buildZoomPx, t: 0 };
        return true;
      },
      cancel: () => handlers.onCancel?.(),
      leave: () => {
        this.glide.release(this.eventTime);
        handlers.onLeave?.();
      },
      tap: (x, y) => {
        const t = this.tileAt(x, y);
        handlers.onTap?.(t.x, t.y);
      },
      longPress: (x, y) => {
        const t = this.tileAt(x, y);
        return handlers.onLongPress?.(t.x, t.y) ?? false;
      },
      holdRelease: (x, y) => {
        const t = this.tileAt(x, y);
        handlers.onHoldRelease?.(t.x, t.y);
      },
      pan: (dx, dy) => {
        camera.panScreen(dx, dy);
        this.glide.track(dx, dy, this.eventTime);
      },
      pinch: (px, py, cx, cy, factor) => {
        this.glide.stop();
        camera.pinch(px, py, cx, cy, factor);
      },
      twoFingerTap: () => handlers.onTwoFingerTap?.(),
    });
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', (e) => this.onCancel(e));
    el.addEventListener('pointerleave', (e) => {
      if (!this.isTouch(e)) this.inside = false;
    });
    el.addEventListener('pointerenter', (e) => {
      if (!this.isTouch(e)) this.inside = true;
    });
    el.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Prevent middle-click autoscroll.
    el.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    // Safari's own pinch events would zoom the page whatever `touch-action` says.
    for (const type of ['gesturestart', 'gesturechange']) {
      el.ownerDocument.addEventListener(type, (e) => e.preventDefault());
    }
  }

  /**
   * Call every frame (same clock as the events' `timeStamp`): long press, map scroll when
   * a building finger nears an edge, glide after a pan.
   */
  update(now: number): void {
    const dt = Math.min(100, Math.max(0, now - this.lastUpdate));
    this.lastUpdate = now;
    this.gestures.update(now);
    const finger = this.gestures.buildPoint;
    if (finger) {
      const v = edgeScroll(
        finger.x,
        finger.y,
        this.camera.viewW,
        this.camera.viewH,
        TOUCH.edgePx,
        TOUCH.edgeSpeedPx,
        this.bottomBar(),
      );
      if (v.dx !== 0 || v.dy !== 0) {
        this.camera.panScreen((v.dx * dt) / 1000, (v.dy * dt) / 1000);
        // The finger did not move but the map did: another tile is under it now.
        this.toTile(finger.x, finger.y, this.handlers.onMove);
      }
    }
    if (this.zoom) {
      const z = this.zoom;
      z.t = this.inertia ? Math.min(1, z.t + dt / TOUCH.zoomMs) : 1;
      // Eased out, and even to the eye: the same factor for the same share of the way.
      const k = 1 - (1 - z.t) ** 2;
      const scale = z.from * (z.to / z.from) ** k;
      this.camera.zoomAt(z.x, z.y, scale / this.camera.scale);
      if (z.t >= 1) this.zoom = null;
    }
    if (!this.inertia) this.glide.stop();
    const step = this.glide.step(dt);
    if (step) this.camera.panScreen(step.dx, step.dy);
  }

  /** A button or a finger is down on the map (a drag, a pan or a pinch may be going on). */
  get pressed(): boolean {
    return this.buildPointer !== null || this.panPointer !== null || this.touches.size > 0;
  }

  /** Finger contact, or a pen touching the screen. */
  private isTouch(e: PointerEvent): boolean {
    return e.pointerType === 'touch' || this.touches.has(e.pointerId);
  }

  private local(e: MouseEvent): { x: number; y: number } {
    const rect = this.el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /** Tile under the given screen point. */
  tileAt(sx: number, sy: number): { x: number; y: number } {
    const w = this.camera.screenToWorld(sx, sy);
    return { x: Math.floor(w.x), y: Math.floor(w.y) };
  }

  private toTile(
    sx: number,
    sy: number,
    fn: (tx: number, ty: number, mods: PointerMods) => void,
  ): void {
    const t = this.tileAt(sx, sy);
    const reach = this.reach(TOUCH.handlePx);
    fn(t.x, t.y, { ctrl: false, shift: false, alt: false, touch: true, reach });
  }

  /** `px` CSS pixels as a whole number of tiles. */
  private reach(px: number): number {
    return Math.round(px / this.camera.scale);
  }

  private mods(e: MouseEvent): PointerMods {
    return {
      ctrl: e.ctrlKey || e.metaKey,
      shift: e.shiftKey,
      alt: e.altKey,
      reach: this.reach(MOUSE_HANDLE_PX),
    };
  }

  private onDown(e: PointerEvent): void {
    const p = this.local(e);
    this.x = p.x;
    this.y = p.y;
    this.eventTime = e.timeStamp;
    this.glide.stop();
    this.zoom = null;
    if (e.pointerType !== 'mouse') {
      this.touches.add(e.pointerId);
      // No compatibility mouse events after the touch: their `mousedown` would take the
      // focus away from a dialog the tap has just opened (marker editor).
      e.preventDefault();
      this.hovering = false;
      this.inside = false;
      this.gestures.pointerDown(e.pointerId, p.x, p.y, e.timeStamp);
      return;
    }
    this.inside = true;
    this.hovering = true;
    if (e.button === 1 || e.button === 2) {
      this.panPointer = e.pointerId;
      this.lastX = p.x;
      this.lastY = p.y;
      this.el.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.button === 0) {
      this.buildPointer = e.pointerId;
      this.el.setPointerCapture(e.pointerId);
      const t = this.tileAt(p.x, p.y);
      this.handlers.onDown(t.x, t.y, this.mods(e));
    }
  }

  private onMove(e: PointerEvent): void {
    const p = this.local(e);
    this.x = p.x;
    this.y = p.y;
    if (this.touches.has(e.pointerId)) {
      this.eventTime = e.timeStamp;
      this.gestures.pointerMove(e.pointerId, p.x, p.y);
      return;
    }
    if (e.pointerType === 'touch') return;
    this.inside = true;
    this.hovering = true;
    if (this.panPointer === e.pointerId) {
      this.camera.panScreen(p.x - this.lastX, p.y - this.lastY);
      this.lastX = p.x;
      this.lastY = p.y;
    }
    const t = this.tileAt(p.x, p.y);
    this.handlers.onMove(t.x, t.y, this.mods(e));
  }

  private onUp(e: PointerEvent): void {
    if (this.touches.delete(e.pointerId)) {
      const p = this.local(e);
      this.eventTime = e.timeStamp;
      this.gestures.pointerUp(e.pointerId, p.x, p.y, e.timeStamp);
      return;
    }
    if (this.panPointer === e.pointerId) this.panPointer = null;
    if (this.buildPointer === e.pointerId && e.button === 0) {
      this.buildPointer = null;
      const p = this.local(e);
      const t = this.tileAt(p.x, p.y);
      this.handlers.onUp(t.x, t.y, this.mods(e));
    }
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
  }

  private onCancel(e: PointerEvent): void {
    if (this.touches.delete(e.pointerId)) {
      this.gestures.pointerCancel(e.pointerId);
      // Not a release: the map must not glide away.
      this.glide.stop();
      return;
    }
    if (this.panPointer === e.pointerId) this.panPointer = null;
    if (this.buildPointer === e.pointerId) {
      this.buildPointer = null;
      this.handlers.onCancel?.();
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    // Shift+wheel often arrives as a horizontal scroll.
    const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    if (this.handlers.onWheel?.(delta, this.mods(e))) return;
    this.zoom = null;
    // Normalise line/page deltas to pixels.
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.camera.viewH : 1;
    const p = this.local(e);
    this.camera.zoomAt(p.x, p.y, Math.exp(-e.deltaY * unit * CAMERA.wheelZoomRate));
  }
}
