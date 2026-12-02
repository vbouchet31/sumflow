import { planObjects } from '../build/plans';
import { t } from '../i18n';
import type { Clip } from '../sim/clip';

/** Name shown for a plan: the player's, or its size and number of objects. */
export function planLabel(clip: Clip): string {
  return clip.name ?? defaultPlanName(clip);
}

function objects(clip: Clip): string {
  const n = planObjects(clip);
  return n === 1 ? t('plans.objectOne') : t('plans.objects', { n });
}

export function defaultPlanName(clip: Clip): string {
  return t('plans.defaultName', { w: clip.w, h: clip.h, objects: objects(clip) });
}

export function planMeta(clip: Clip): string {
  return t('plans.meta', { w: clip.w, h: clip.h, objects: objects(clip) });
}
