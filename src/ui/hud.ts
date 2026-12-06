import { formatFull } from '../core/format';
import { getLocale, t } from '../i18n';
import { levelPaliers } from '../sim/progression';
import type { World } from '../sim/world';
import { el } from './dom';

/**
 * Top-left HUD (PLAN §9.1): the target and its progress bar, with one mark per palier
 * (PLAN-paliers §4.3). The level and the count are not shown (the Hub and the Levels panel
 * have them) but are read out by assistive tech through the section and the bar.
 */
export class Hud {
  private readonly target = el('div', 'hud-target');
  private readonly bar = el('div', 'hud-bar-fill');
  /** One mark per palier on the bar, `is-reached` once passed. */
  private readonly ticks = el('div', 'hud-ticks');
  private readonly barTrack = el('div', 'hud-bar', this.bar, this.ticks);
  private readonly box: HTMLElement;
  private last = '';

  constructor(root: HTMLElement) {
    this.box = el('section', 'hud', this.target, this.barTrack);
    this.barTrack.setAttribute('role', 'progressbar');
    this.barTrack.setAttribute('aria-valuemin', '0');
    root.append(this.box);
  }

  update(world: World): void {
    const { state } = world;
    const req = state.levelRequirement;
    const loc = getLocale();
    const key = `${state.level}|${req?.value}|${req?.delivered}|${req?.required}|${loc}`;
    if (key === this.last) return;
    this.last = key;
    this.box.setAttribute('aria-label', t('hud.level', { n: state.level }));
    if (!req) {
      this.box.classList.add('is-finished');
      this.target.textContent = t('hud.finished');
      this.barTrack.hidden = true;
      this.ticks.replaceChildren();
      return;
    }
    this.box.classList.remove('is-finished');
    this.barTrack.hidden = false;
    this.target.textContent = formatFull(req.value, loc);
    const pct = req.required > 0 ? (100 * req.delivered) / req.required : 100;
    this.bar.style.width = `${Math.min(100, pct)}%`;
    this.barTrack.setAttribute('aria-valuemax', String(req.required));
    this.barTrack.setAttribute('aria-valuenow', String(req.delivered));
    this.barTrack.setAttribute(
      'aria-valuetext',
      `${formatFull(req.delivered, loc)} / ${formatFull(req.required, loc)}`,
    );
    this.ticks.replaceChildren(
      ...levelPaliers(state).map((at) => {
        const tick = el('span', at <= req.delivered ? 'hud-tick is-reached' : 'hud-tick');
        tick.style.left = `${(100 * at) / Math.max(1, req.required)}%`;
        return tick;
      }),
    );
  }
}
