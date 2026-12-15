import { afterEach, describe, expect, it, vi } from 'vitest';
import { rasterize } from '../../src/render/obstacleArt';

/** A loaded picture of `w` × `h` pixels (only what `rasterize` reads). */
function picture(w: number, h: number): HTMLImageElement {
  return { naturalWidth: w, naturalHeight: h } as HTMLImageElement;
}

describe('obstacle pictures (issue #130)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('copies a loaded SVG into a bitmap of its own size, drawn once', () => {
    const drawImage = vi.fn();
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }) };
    vi.stubGlobal('document', { createElement: vi.fn(() => canvas) });
    const img = picture(48, 30);
    const out = rasterize(img);
    expect(out).toBe(canvas);
    expect(canvas.width).toBe(48);
    expect(canvas.height).toBe(30);
    expect(drawImage).toHaveBeenCalledOnce();
    expect(drawImage).toHaveBeenCalledWith(img, 0, 0, 48, 30);
  });

  it('keeps the image when no canvas can be made', () => {
    const canvas = { width: 0, height: 0, getContext: () => null };
    vi.stubGlobal('document', { createElement: () => canvas });
    const img = picture(48, 30);
    expect(rasterize(img)).toBe(img);
  });

  it('keeps an image without a size (nothing to copy)', () => {
    const createElement = vi.fn();
    vi.stubGlobal('document', { createElement });
    const img = picture(0, 0);
    expect(rasterize(img)).toBe(img);
    expect(createElement).not.toHaveBeenCalled();
  });
});
