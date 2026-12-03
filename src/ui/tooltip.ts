import { filterLabel } from '../config/sorter';
import { totalSizeOf } from '../sim/totalizer';
import { DEFAULT_SORTER_FILTER, sorterCycle } from '../sim/sorter';
import { formatFull } from '../core/format';
import { key } from '../core/grid';
import { getLocale, t } from '../i18n';
import { beltStatus, storageCapacity } from '../sim/belts';
import { type Building, OUTPUT_BUFFER } from '../sim/entities';
import { extractorRate } from '../sim/extractor';
import { editionEffect } from '../sim/inventory';
import { partnerOf } from '../sim/teleporter';
import { beaconCoverage, beaconFactor, bestBeacon, coveredBy, fuelOf, isLit } from '../sim/beacon';
import { connectedOutputs } from '../sim/outputs';
import { isGoalOpen, secondsLeft, veinOf } from '../sim/vein';
import { veinGoalLabel } from './labels';
import { isOperator } from '../sim/entities';
import { cycleDuration, passiveSpeed } from '../sim/operators';
import { isSpecial, isTeleporter, operationOf } from '../config/buildings';
import { isUnary, type OutputPort } from '../config/operations';
import { type MessageKey } from '../i18n';
import type { World } from '../sim/world';
import { isExtractable } from '../world/deposits';
import { TUNNEL } from '../config/obstacles';
import { isBuildingUnlocked } from '../sim/state';
import { PI_DIGITS, PI_VEIN } from '../config/piVein';
import { nextPiDigits, piVeinRate } from '../sim/piVein';

/** Tooltip line of each output buffer of an operator. */
const OUTPUT_TIP: Readonly<Record<OutputPort, MessageKey>> = {
  O: 'tip.bufOut',
  Q: 'tip.bufQ',
  R: 'tip.bufR',
};

/** Lines describing what is at tile `(x, y)` (PLAN §9.1, bottom left). Empty if nothing. */
export function describeTile(world: World, x: number, y: number): string[] {
  const lines = describeObject(world, x, y);
  const marker = world.state.markers.get(key(x, y));
  if (marker) lines.push(t('tip.marker', { text: marker.text }));
  return lines;
}

/** A multiplier in the current locale: 1.5 → "1,5" in French. */
function factor(x: number): string {
  return x.toLocaleString(getLocale(), { maximumFractionDigits: 2 });
}

/**
 * The edition of a building (PLAN-recompenses §4.6): its name and effect, then whether it
 * was applied from a card (and what demolishing does) or is native. Nothing for base.
 */
export function editionLines(world: World, b: Building): string[] {
  if (b.edition === undefined) return [];
  const name = t(`edition.${b.edition}`);
  const params = { edition: name, Edition: name.charAt(0).toLocaleUpperCase() + name.slice(1) };
  const fx = editionEffect(b);
  const lines: string[] = [];
  if (fx.speed !== undefined) lines.push(t('tip.editionSpeed', { ...params, x: factor(fx.speed) }));
  if (fx.rate !== undefined) lines.push(t('tip.editionRate', { ...params, x: factor(fx.rate) }));
  if (fx.capacity !== undefined)
    lines.push(t('tip.editionCapacity', { ...params, x: factor(fx.capacity) }));
  if (fx.boost !== undefined) lines.push(t('tip.editionBoost', { ...params, x: factor(fx.boost) }));
  if (lines.length === 0) lines.push(t('tip.editionPlain', params));
  if (b.editionApplied !== true) lines.push(t('tip.editionNative'));
  else if (world.editionRules.returnOnDemolish) lines.push(t('tip.editionApplied'));
  else lines.push(t('tip.editionPermanent'));
  return lines;
}

/**
 * What balises do to building `b` (docs/objets/beacon.md): the best lit one and its factor,
 * and a word when another one reaches it too (they do not stack). Empty if none is lit.
 */
export function beaconLines(world: World, b: Building): string[] {
  const best = bestBeacon(world, b.id);
  if (!best) return [];
  const lines = [
    t('tip.beaconBoost', { x: factor(beaconFactor(best)), n: (best.beacon ?? 0) + 1 }),
  ];
  const others = (beaconCoverage(world).get(b.id) ?? []).filter((o) => o !== best && isLit(o));
  if (others.length > 0) lines.push(t('tip.beaconOther'));
  return lines;
}

function describeObject(world: World, x: number, y: number): string[] {
  const num = (n: number): string => formatFull(n, getLocale());
  const b = world.buildingAt(x, y);
  if (b?.type === 'hub') {
    const r = world.state.levelRequirement;
    if (!r) return [t('tip.hub'), t('hub.finished')];
    return [
      t('tip.hub'),
      t('tip.hubLevel', {
        n: world.state.level,
        value: num(r.value),
        delivered: num(r.delivered),
        required: num(r.required),
      }),
    ];
  }
  if (b?.type === 'satellite') {
    // Hub satellite (docs/objets/satellite.md): the level's goal, as on the hub.
    const r = world.state.levelRequirement;
    if (!r) return [t('tool.satellite'), t('hub.finished')];
    return [
      t('tool.satellite'),
      t('tip.hubLevel', {
        n: world.state.level,
        value: num(r.value),
        delivered: num(r.delivered),
        required: num(r.required),
      }),
      t('tip.satellite'),
    ];
  }
  // Brûleur (docs/objets/burner.md).
  if (b?.type === 'burner') return [t('tool.burner'), t('tip.burner')];
  if (b && isTeleporter(b.type)) {
    // Téléporteur (docs/objets/teleporter.md): which end it is, and how far the other one is.
    const n = (b.pair ?? 0) + 1;
    const other = partnerOf(world.state, b);
    const lines = [t(b.type === 'tele-in' ? 'tip.teleIn' : 'tip.teleOut', { n })];
    if (other) {
      const d = Math.round(Math.hypot(other.x - b.x, other.y - b.y));
      lines.push(t('tip.teleFar', { d }));
    }
    return lines;
  }
  if (b?.type === 'beacon') {
    // Balise (docs/objets/beacon.md): its number, lit or not, what it speeds up.
    const fuel = num(fuelOf(world.state, b));
    const lines = [t('tip.beacon', { n: (b.beacon ?? 0) + 1, fuel })];
    if (isLit(b)) {
      const count = coveredBy(world, b).filter((o) => bestBeacon(world, o.id) === b).length;
      lines.push(t('tip.beaconLit', { count, x: factor(beaconFactor(b)) }));
    } else lines.push(t('tip.beaconOff', { fuel }));
    lines.push(...editionLines(world, b));
    return lines;
  }
  if (b?.type === 'vein') {
    // Filon éphémère (docs/objets/ephemeral-vein.md): what it serves and the time left.
    const vein = veinOf(world.state, b);
    if (!vein) return [t('tool.vein')];
    const value = num(vein.value);
    const left = Math.ceil(secondsLeft(world.state, b));
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const open = isGoalOpen(world.state, vein);
    const outs = connectedOutputs(world, b);
    return [
      t('tip.vein', { value }),
      open ? t('offer.gives.vein', { value, goal: veinGoalLabel(vein.goal) }) : t('tip.veinStale'),
      t('tip.veinLeft', { time }),
      t('tip.veinMade', { n: num(b.veinMade ?? 0), total: num(vein.amount) }),
      outs > 0 ? t('tip.outputs', { n: outs }) : t('tip.noOutput'),
      t('tip.veinGone'),
    ];
  }
  if (b?.type === 'pi-vein') {
    // Filon π (docs/objets/pi-vein.md): the next digits, where it is in the loop, its rate.
    const outs = connectedOutputs(world, b);
    return [
      t('tool.pi-vein'),
      t('tip.piVein', { digits: nextPiDigits(world.state, PI_VEIN.details).join(' ') }),
      t('tip.piVeinPos', { n: world.state.piPos + 1, total: PI_DIGITS.length }),
      t('tip.rate', {
        rate: piVeinRate(world, b).toLocaleString(getLocale(), { maximumFractionDigits: 3 }),
      }),
      outs > 0 ? t('tip.outputs', { n: outs }) : t('tip.noOutput'),
      ...beaconLines(world, b),
      ...editionLines(world, b),
    ];
  }
  if (b?.type === 'extractor') {
    const outs = connectedOutputs(world, b);
    return [
      t('tip.extractor'),
      t('tip.extractValue', { value: num(b.extractValue ?? 0) }),
      t('tip.rate', {
        rate: extractorRate(world, b).toLocaleString(getLocale(), { maximumFractionDigits: 3 }),
      }),
      outs > 0 ? t('tip.outputs', { n: outs }) : t('tip.noOutput'),
      ...beaconLines(world, b),
      ...editionLines(world, b),
    ];
  }
  if (b?.type === 'storage') {
    const count = b.storeCount ?? 0;
    return [
      t('tool.storage'),
      count > 0 && b.storeValue != null
        ? t('tip.storeValue', { value: num(b.storeValue) })
        : t('tip.storeEmpty'),
      t('tip.storeFill', { n: num(count), max: num(storageCapacity(b)) }),
      ...editionLines(world, b),
    ];
  }
  if (b?.type === 'sorter') {
    const list = (buf: number[] | undefined): string =>
      buf && buf.length > 0 ? buf.map(num).join(', ') : t('tip.none');
    const filter = b.filter ?? DEFAULT_SORTER_FILTER;
    const rate = 1 / sorterCycle(world.state, b);
    return [
      t('tool.sorter'),
      t('tip.sorterFilter', { filter: filterLabel(filter, num) }),
      t('tip.bufIn', { items: list(b.inA) }),
      t('tip.bufPass', { items: list(b.outQ) }),
      t('tip.bufRest', { items: list(b.outR) }),
      t('tip.sorterSpeed', {
        rate: rate.toLocaleString(getLocale(), { maximumFractionDigits: 3 }),
      }),
      ...editionLines(world, b),
    ];
  }
  if (b && isOperator(b.type)) {
    const list = (buf: number[] | undefined): string =>
      buf && buf.length > 0 ? buf.map(num).join(', ') : t('tip.none');
    const dur = cycleDuration(world, { type: b.type, edition: b.edition, id: b.id });
    const lines = [t(`tool.${b.type}` as MessageKey)];
    lines.push(t('tip.bufA', { items: list(b.inA) }));
    // Totaliseur (docs/objets/totalizer.md): where the running total stands.
    if (operationOf(b.type).folds) {
      lines.push(
        t('tip.totalizer', {
          size: totalSizeOf(b),
          count: b.totalCount ?? 0,
          sum: num(b.totalSum ?? 0),
        }),
      );
    }
    // Copieur (docs/objets/copier.md): B is fuel, and both outputs hold the same copies.
    if (b.type === 'copier') {
      lines.push(t('tip.bufFuel', { items: list(b.inB) }));
      lines.push(t('tip.bufCopy', { items: list([...(b.outQ ?? []), ...(b.outR ?? [])]) }));
    } else {
      if (!isUnary(operationOf(b.type))) lines.push(t('tip.bufB', { items: list(b.inB) }));
      for (const port of operationOf(b.type).outputs) {
        lines.push(t(OUTPUT_TIP[port], { items: list(b[OUTPUT_BUFFER[port]]) }));
      }
    }
    const cycle = b.cycle ?? -1;
    lines.push(
      cycle < 0 ? t('tip.idle') : t('tip.cycle', { pct: Math.round(100 * (1 - cycle / dur)) }),
      t('tip.speed', { rate: (1 / dur).toLocaleString(getLocale(), { maximumFractionDigits: 3 }) }),
    );
    // The passive cards are in that speed: say by how much (PLAN-recompenses §5.3).
    const passive = passiveSpeed(world.state);
    if (passive !== 1) lines.push(t('tip.passive', { x: factor(passive) }));
    if (isSpecial(b.type)) lines.push(t('tip.special'));
    lines.push(...beaconLines(world, b));
    lines.push(...editionLines(world, b));
    return lines;
  }
  const bridge = world.bridgeAt(x, y);
  if (bridge) {
    const lane = (l: typeof bridge.h): string => (l?.item ? num(l.item.value) : t('tip.none'));
    return [
      t('tip.bridge'),
      t('tip.laneH', { item: lane(bridge.h) }),
      t('tip.laneV', { item: lane(bridge.v) }),
    ];
  }
  const obstacle = world.obstacleAt(x, y);
  if (obstacle) {
    // An object of the board (docs/obstacles), maybe with a tunnel under it.
    const about = [t(`tip.obstacle.${obstacle.kind}` as MessageKey), t('tip.obstacleNoBuild')];
    const under = world.beltAt(x, y);
    if (under) {
      const items = world
        .tunnelRun(under)
        .belts.flatMap((b) => (b.item ? [num(b.item.value)] : []));
      return [
        t('tip.tunnel', { object: t(`obstacle.${obstacle.kind}` as MessageKey) }),
        t('tip.tunnelItems', { items: items.length > 0 ? items.join(', ') : t('tip.none') }),
        about[0] ?? '',
      ];
    }
    if (isBuildingUnlocked(world.state, 'tunnel'))
      about.push(t('tip.obstacleTunnel', { n: TUNNEL.maxLength }));
    return about;
  }
  const belt = world.beltAt(x, y);
  if (belt) {
    const lines = [t('tip.belt')];
    lines.push(belt.item ? t('tip.item', { value: num(belt.item.value) }) : t('tip.empty'));
    const status = beltStatus(world, belt);
    if (status === 'noInput') lines.push(t('tip.blockedNoInput'));
    else if (status === 'waiting') lines.push(t('tip.waiting'));
    return lines;
  }
  const d = world.deposits.depositAt(x, y);
  if (d) {
    return [
      t('tip.deposit', { value: num(d.value) }),
      isExtractable(d.value, world.state.maxExtraction) ? t('tip.extractable') : t('tip.locked'),
    ];
  }
  return [];
}

/** Bottom-left contextual tooltip. */
export class Tooltip {
  private readonly el: HTMLElement;
  private last = '';

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'tooltip';
    this.el.setAttribute('role', 'status');
    this.el.hidden = true;
    root.append(this.el);
  }

  update(lines: string[]): void {
    const text = lines.join('\n');
    if (text === this.last) return;
    this.last = text;
    this.el.hidden = lines.length === 0;
    this.el.replaceChildren();
    lines.forEach((line, i) => {
      const div = document.createElement('div');
      div.textContent = line;
      if (i === 0) div.className = 'tooltip-title';
      this.el.append(div);
    });
  }
}
