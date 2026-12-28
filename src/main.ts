import './ui/styles.css';
import { Sfx } from './audio/sfx';
import { ToolController } from './build/tools';
import { CATCH_UP, HUB } from './config/balance';
import { isBeaconType, isSpecial } from './config/buildings';
import { ownedPairs } from './sim/teleporter';
import { beaconCentre, beaconRadius, ownedBeacons } from './sim/beacon';
import { beaconChalk } from './render/layers/beacon';
import { heldVeins } from './sim/vein';
import { formatFull } from './core/format';
import { FONT_NUM, FONT_TITLE } from './config/colors';
import { CAMERA, OPENING, TOUCH } from './config/keymap';
import { toSeed } from './core/rng';
import { TICK_RATE } from './config/balance';
import {
  type GameChoice,
  gameText,
  NO_RULES,
  parseGame,
  parseRules,
  RULES_SEPARATOR,
  RulesError,
} from './config/rules';
import { installDebugApi, isDebugEnabled } from './debug/debugApi';
import { PerfMeter } from './debug/perfMeter';
import { countItems } from './debug/reference';
import { detectLocale, getLocale, setLocale } from './i18n';
import { Keyboard } from './input/keyboard';
import { PointerInput } from './input/pointer';
import { Camera } from './render/camera';
import { openingView } from './render/opening';
import { Renderer } from './render/renderer';
import { objectSeenFrom } from './render/layers/tunnels';

import { effectEvents } from './render/layers/effects';
import { SimLoop } from './sim/loop';
import { hasEditionCards } from './sim/inventory';
import { createInitialState, isFeatureUnlocked, offerKey } from './sim/state';
import { World } from './sim/world';
import { BuildBar, toolGlyph } from './ui/buildBar';
import { CatchUpBar } from './ui/catchUp';
import { PerfOverlay } from './ui/perfOverlay';
import { DebugPanel } from './ui/debugPanel';
import { EndScreen } from './ui/endScreen';
import { Hud } from './ui/hud';
import { cardLabel } from './ui/labels';
import { watchLayout } from './ui/layout';
import { Toasts } from './ui/toasts';
import { TopBar } from './ui/topBar';
import { UpgradesPanel } from './ui/panels/upgrades';
import { DeliveredPanel } from './ui/panels/delivered';
import { SourceNavigator } from './ui/sourceNavigator';
import { Magnifier } from './ui/magnifier';
import { TRACKS } from './config/balance';
import { isTrackUnlocked, isUpgradeReady } from './sim/upgrades';
import { StatusBar } from './ui/statusBar';
import { MarkerEditor } from './ui/markerEditor';
import { FilterEditor } from './ui/filterEditor';
import { DEFAULT_SORTER_FILTER, ownedFilterModes } from './sim/sorter';
import { ToolActions } from './ui/toolActions';
import { PlansWindow } from './ui/plansWindow';
import { decodePlan, encodePlan } from './build/plans';
import { SelectionBubble } from './ui/selectionBubble';
import { describeTile, Tooltip } from './ui/tooltip';
import { t } from './i18n';
import { DepositMap } from './world/chunks';
import { chooseCard, ensureOffer, setAutoBuy } from './sim/progression';
import { parsePickMode, resolvePending } from './sim/autoPick';
import type { GameState, StoredOffer } from './sim/state';
import { SaveManager } from './save/manager';
import {
  decodeSave,
  encodeSave,
  exportFileName,
  exportText,
  migrateLegacyStorage,
  readStorage,
  requestPersistence,
  CORRUPT_KEY,
  writeStorage,
} from './save/persist';
import {
  adoptSingleSave,
  choiceOf,
  compactGames,
  currentGame,
  deleteGame,
  gameId,
  type GameInfo,
  gameInfo,
  gameKey,
  hasGame,
  idOfSave,
  listGames,
  keepOldCopy,
  mergeShared,
  readShared,
  setCurrentGame,
  withoutShared,
  writeGame,
} from './save/library';
import { type SaveData, SaveError } from './save/schema';
import { type CameraState, deserialize, serialize } from './save/serialize';
import { defaultSettings, loadSettings, storeSettings } from './save/settings';
import {
  DELIVERED_OPENED_ID,
  deliveredHint,
  CLIPBOARD_USED_ID,
  clipboardHint,
  ERASER_USED_ID,
  eraserHint,
  MARKER_PLACED_ID,
  markersHint,
  knownTips,
  markSeen,
  pendingTips,
  tipContent,
  UPGRADES_OPENED_ID,
  upgradesHint,
} from './ui/help';
import { TutorialCard } from './ui/tutorial';
import { OfferScreen } from './ui/offerScreen';
import { canOpenOffer, OFFER_INTRO_ID, OfferSeries, offerView } from './ui/offerInfo';
import { rulesProblem } from './ui/labels';
import { GameMenu } from './ui/menu';

/** Nothing seen through (docs/obstacles/tunnel-visuels.html). */
const NO_XRAY: ReadonlySet<string> = new Set();

/** Longest frame delta honoured, in seconds (avoids a jump after a hitch). */
const MAX_FRAME_DT = 0.25;
/** Wheel pixels per clipboard step with Shift+wheel in paste mode. */
const WHEEL_STEP = 50;

/** A random seed (outside the simulation, so allowed). */
function randomSeed(): number {
  return toSeed(Math.random() * 2 ** 32);
}

/** Why the saved game could not be loaded, if it could not. */
type LoadError = 'invalid' | 'outdated' | RulesError | null;
type Loaded = { state: GameState; camera: CameraState | null; error: LoadError };

function loadErrorOf(e: unknown): LoadError {
  if (e === null) return null;
  return e instanceof SaveError && e.reason === 'outdated' ? 'outdated' : 'invalid';
}

/**
 * The game of a link, `?seed=` (a seed, `chalkflow`, or a seed and rules, `chalkflow::mine=even`);
 * null without one. Throws `RulesError`. The seed drawn for a link without one is written in the
 * address: a reload keeps the same game.
 */
function gameOfLink(search: string): GameChoice | null {
  const text = new URLSearchParams(search).get('seed')?.trim() ?? '';
  if (text === '') return null;
  const choice = parseGame(text, randomSeed);
  if (text.startsWith(RULES_SEPARATOR)) {
    const url = new URL(location.href);
    url.searchParams.set('seed', gameText(choice));
    history.replaceState(null, '', url);
  }
  return choice;
}

/**
 * The game of `?seed=` when given, saved or new;
 * else the game last played; else a new one with a random seed (docs/parties.md).
 */
async function loadGame(search: string): Promise<Loaded> {
  let error = loadErrorOf(await adoptSingleSave());
  let asked: GameChoice | null = null;
  try {
    asked = gameOfLink(search);
  } catch (e) {
    // Rules that cannot be read: say so and open the last game, never another one instead.
    if (!(e instanceof RulesError)) throw e;
    error = e;
  }
  const id = asked ? gameId(asked) : currentGame();
  const choice =
    asked ?? (id === null ? { seed: randomSeed(), rules: NO_RULES } : choiceOf(gameInfo(id)));
  let state = createInitialState(choice.seed, choice.name, choice.rules);
  let camera: CameraState | null = null;
  const text = id === null ? null : readStorage(gameKey(id));
  let saved: SaveData | null = null;
  if (text !== null) {
    try {
      saved = await decodeSave(text);
      ({ state, camera } = deserialize(saved));
      // A game made before names were kept gets its own when opened by it.
      if (state.seedName === undefined && choice.name !== undefined) state.seedName = choice.name;
    } catch (e) {
      // Keep the unreadable (or too old) save aside rather than overwrite it.
      writeStorage(CORRUPT_KEY, text);
      error = loadErrorOf(e);
    }
  }
  Object.assign(state, readShared());
  if (saved) keepOldCopy(state, saved);
  setCurrentGame(gameId(state));
  return { state, camera, error };
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('world');
  const uiRoot = document.getElementById('ui-root');
  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) {
    throw new Error('Missing #world canvas or #ui-root');
  }
  migrateLegacyStorage();

  const systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let settings = loadSettings(
    defaultSettings(detectLocale(navigator.language), systemReducedMotion),
  );
  setLocale(settings.locale);
  document.documentElement.lang = getLocale();

  const loaded = await loadGame(location.search);
  const { state } = loaded;
  const world = new World(state, new DepositMap(state.seed, state.rules.mine));
  const loop = new SimLoop(world);
  const camera = new Camera();
  if (loaded.camera) {
    camera.x = loaded.camera.x;
    camera.y = loaded.camera.y;
    camera.zoom = Math.min(CAMERA.maxZoom, Math.max(CAMERA.minZoom, loaded.camera.zoom));
  }
  const marksCanvas = document.getElementById('board-marks');
  const renderer = new Renderer(
    canvas,
    camera,
    marksCanvas instanceof HTMLCanvasElement ? marksCanvas : undefined,
  );
  // The map is written with the handwriting font: once it has loaded, redraw what was cached
  // with the fallback font (numbers on deposits and items).
  void document.fonts.load(`16px ${FONT_NUM}`).then(() => renderer.refreshText());
  // The hub's title is in board lettering: load it now, the hub is drawn every frame.
  void document.fonts.load(`16px ${FONT_TITLE}`);
  const sfx = new Sfx();
  const saves = new SaveManager(world, camera);
  let markerEditor: MarkerEditor | null = null;
  // Chalk effects follow the clock of the frames (`requestAnimationFrame`).
  const fx = effectEvents(renderer.effects, () => performance.now());
  const tools = new ToolController(world, {
    onBuild: (touched) => {
      sfx.place();
      fx.onBuild(touched);
    },
    onEdition: fx.onEdition,
    onDemolish: (touched) => {
      sfx.demolish();
      fx.onDemolish(touched);
    },
    onError: () => sfx.error(),
    onCopy: () => markSeen(state, CLIPBOARD_USED_ID),
    onClear: (n, area) => {
      if (n > 0) {
        sfx.demolish();
        markSeen(state, ERASER_USED_ID);
      } else sfx.error();
      fx.onClear(n, area);
    },
    onRestore: fx.onRestore,
    onMarker: (x, y, text) => {
      markerEditor?.open(text, (value) => {
        if (value === null) return;
        tools.setMarker(x, y, value);
        if (value.trim() !== '') markSeen(state, MARKER_PLACED_ID);
        sfx.place();
      });
    },
  });
  const applySettings = (): void => {
    renderer.reducedMotion = settings.reduceMotion;
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
    renderer.showGrid = settings.showGrid;
    renderer.itemValuesAlways = settings.itemValues === 'always';
    sfx.volume = settings.volume / 100;
    saves.setInterval(settings.autosave);
    tools.beltMode = settings.beltDraw;
  };
  applySettings();

  // HUD and help bubble stack in one column, whatever the height of the HUD.
  const topLeft = document.createElement('div');
  topLeft.className = 'top-left';
  uiRoot.append(topLeft);
  const hud = new Hud(topLeft);
  let compactLayout = false;
  watchLayout(document.documentElement, (layout) => {
    compactLayout = layout.compact;
    hud.setCompact(layout.compact);
  });
  const goHome = (): void => camera.centerOn(0, 0);
  const upgradesPanel = new UpgradesPanel(uiRoot, world);
  const deliveredPanel = new DeliveredPanel(uiRoot, world);
  const panels = [upgradesPanel, deliveredPanel];
  for (const p of panels) p.onOpen = () => panels.forEach((o) => o !== p && o.close());
  // Where a delivered number comes from: the view goes to its sources one by one.
  const sourceNav = new SourceNavigator(uiRoot, world, camera);
  deliveredPanel.onLocate = (value, byKeyboard) => {
    if (!isFeatureUnlocked(state, 'sources') || !sourceNav.open(value)) {
      sfx.error();
      return;
    }
    magnifier.close();
    // A sheet on a phone hides the map: it gives way to the pill.
    if (compactLayout) {
      deliveredPanel.close();
      if (byKeyboard) sourceNav.focus();
    }
  };
  /** The ∑ panel and its N key come with the Nombres livrés card (docs/objets/delivered.md). */
  const toggleDelivered = (): void => {
    if (!isFeatureUnlocked(state, 'delivered')) return;
    deliveredPanel.toggle();
    if (deliveredPanel.isOpen) markSeen(state, DELIVERED_OPENED_ID);
  };
  // Loupe (docs/objets/magnifier.md): the ⌕ button and its L key come with the card.
  const magnifier = new Magnifier(uiRoot, world, camera);
  const toggleMagnifier = (): void => {
    if (!isFeatureUnlocked(state, 'magnifier')) return;
    if (!magnifier.isOpen) sourceNav.close();
    magnifier.toggle();
  };
  const upgradesAvailable = (): boolean => TRACKS.some((tr) => isTrackUnlocked(state, tr));
  const toggleUpgrades = (): void => {
    if (!upgradesAvailable()) return;
    upgradesPanel.toggle();
    if (upgradesPanel.isOpen) markSeen(state, UPGRADES_OPENED_ID);
  };
  const undo = (): void => {
    if (!tools.undo()) sfx.error();
  };
  const redo = (): void => {
    if (!tools.redo()) sfx.error();
  };
  const togglePause = (): void => {
    loop.paused = !loop.paused;
    statusBar.setPaused(loop.paused);
  };
  const topBar = new TopBar(uiRoot, {
    pause: togglePause,
    undo,
    redo,
    home: goHome,
    delivered: toggleDelivered,
    magnifier: toggleMagnifier,
    upgrades: toggleUpgrades,
    menu: () => menu.toggle(),
    reward: () => reopenOffer(),
  });
  const tooltip = new Tooltip(uiRoot);
  const buildBar = new BuildBar(uiRoot, tools);
  const statusBar = new StatusBar(uiRoot, isDebugEnabled(location.search));
  const toasts = new Toasts(uiRoot);
  const endScreen = new EndScreen(uiRoot);
  const toolActions = new ToolActions(uiRoot, tools, (x, y) => describeTile(world, x, y)[0] ?? '');
  // The tool in hand is drawn as on its button (« En main »).
  toolActions.picture = {
    key: (tool, size) => buildBar.pictureKey(tool, size),
    paint: (canvas, tool, size) => buildBar.paintTool(canvas, tool, size),
    glyph: toolGlyph,
    name: (tool) => buildBar.toolName(tool),
  };
  const selectionBubble = new SelectionBubble(uiRoot, tools, camera);
  // Shared plans (docs/plans.md): every copy is a plan, named, shared as a text code.
  const plansWindow = new PlansWindow(uiRoot, {
    plans: () => state.clipboard,
    encode: encodePlan,
    importCode: async (code) => {
      try {
        tools.addPlan(await decodePlan(code));
      } catch {
        sfx.error();
        return false;
      }
      void saves.save();
      return true;
    },
    paste: (index) => tools.usePlan(index),
    remove: (index) => {
      tools.removePlan(index);
      void saves.save();
    },
    changed: () => void saves.save(),
  });
  buildBar.onPlans = (fresh) => plansWindow.open(fresh);
  tools.onChange(() => {
    // Paste mode without a hovering pointer (touch): show the preview at once, in the
    // middle of the screen, ready to be moved and confirmed.
    if (tools.tool === 'paste' && !pointer.hovering && !tools.pastePending) {
      const centre = pointer.tileAt(camera.viewW / 2, camera.viewH / 2);
      tools.placePastePreview(centre.x, centre.y);
    }
  });
  // Téléporteur (docs/objets/teleporter.md): centre the view on the other end of the pair.
  selectionBubble.onGoToPartner = (x, y) => camera.centerOn(x, y);
  markerEditor = new MarkerEditor(uiRoot);
  // Trieur (docs/objets/sorter.md): its bubble button opens the filter dialog.
  const filterEditor = new FilterEditor(uiRoot);
  selectionBubble.onFilter = (id) => {
    const b = state.buildings.get(id);
    if (b?.type !== 'sorter') return;
    filterEditor.open(
      b.filter ?? DEFAULT_SORTER_FILTER,
      ownedFilterModes(state),
      state.levelRequirement?.value ?? 1,
      (filter) => {
        if (filter) tools.setSorterFilter(id, filter.mode, filter.n);
      },
    );
  };
  const tutorial = new TutorialCard(uiRoot);
  // Demos show a finger or a mouse arrow, after the pointer the player last used.
  let lastPointer: string | null = null;
  window.addEventListener('pointerdown', (e) => (lastPointer = e.pointerType), {
    capture: true,
    passive: true,
  });
  const usesTouch = (): boolean =>
    lastPointer === null ? window.matchMedia('(pointer: coarse)').matches : lastPointer !== 'mouse';
  const openTutorial: TutorialCard['show'] = (tip, options) => {
    tutorial.touch = usesTouch();
    tutorial.still = settings.reduceMotion;
    // Picture and text parameters read from the game when the card opens (value, editions…).
    tutorial.show(tip, { ...options, ...tipContent(tip, state) });
  };
  // `?tutorial=0` keeps the cards from opening by themselves (end-to-end tests).
  const autoTutorials = new URLSearchParams(location.search).get('tutorial') !== '0';
  // `?pick=first|random` chooses the pending offers by itself (end-to-end tests);
  // without it (or with `none`) the player chooses on the screen.
  const pickMode = parsePickMode(new URLSearchParams(location.search).get('pick'));
  const choiceScreen = pickMode === 'none';
  /** Cards shown one after the other: position in the series and its length. */
  const series = { index: 0, total: 0 };
  /** Open the next pending card when nothing else is on screen. Cheap: call every frame. */
  const showPendingTip = (): void => {
    if (!autoTutorials || tutorial.isOpen || menu.isOpen || endScreen.isOpen) return;
    if (plansWindow.isOpen) return;
    if (offerScreen.isOpen) return;
    if (markerEditor?.isOpen || filterEditor.isOpen) return;
    const pending = pendingTips(state);
    const tip = pending[0];
    if (!tip) {
      series.index = 0;
      series.total = 0;
      return;
    }
    series.index += 1;
    series.total = Math.max(series.total, series.index - 1 + pending.length);
    openTutorial(tip, {
      index: series.index,
      total: series.total,
      onClose: () => {
        markSeen(state, tip.id);
        // The series ends with its last card, so the next unlock starts a new one.
        if (pendingTips(state).length === 0) series.index = series.total = 0;
      },
    });
  };

  // ---- Reward choice screen (PLAN-recompenses §4.2, §4.4) ----
  /**
   * Newest waiting offer (`offerKey`) when the screen was closed with "Choose later": those
   * offers wait for the badge or the hub, the next palier reached opens the screen again.
   */
  let minimizedLevel: number | null = null;
  const newestOffer = (): number | null => {
    const last = state.pendingOffers.at(-1);
    return last ? offerKey(last) : null;
  };
  /** Offer on screen (identity: a forced or re-drawn offer is a new object). */
  let shownOffer: StoredOffer | null = null;
  const offerSeries = new OfferSeries();
  /** Show the first pending offer (drawn now if needed), or close the screen if none. */
  const showOffer = (): void => {
    const offer = ensureOffer(state, world.emit);
    shownOffer = offer;
    if (!offer) {
      offerScreen.close();
      return;
    }
    const position = offerSeries.position(offerKey(offer), state.pendingOffers.length);
    offerScreen.show(offerView(state, offer, position));
    markSeen(state, OFFER_INTRO_ID);
  };
  /** The badge (top bar or hub): open the waiting offer again, whatever was closed. */
  const reopenOffer = (): void => {
    if (!choiceScreen || state.pendingOffers.length === 0 || offerScreen.isOpen) return;
    minimizedLevel = null;
    showOffer();
  };
  /** Whether the screen may open by itself now (§4.4). */
  const offerMayOpen = (): boolean =>
    canOpenOffer({
      newest: newestOffer(),
      minimized: minimizedLevel,
      modal:
        menu.isOpen ||
        plansWindow.isOpen ||
        tutorial.isOpen ||
        endScreen.isOpen ||
        (markerEditor?.isOpen ?? false) ||
        filterEditor.isOpen,
      gesture: pointer.pressed || tools.gesturing,
      catchingUp: loop.catchUpProgress !== null,
      tipPending: autoTutorials && pendingTips(state).length > 0,
    });
  /** Every frame: open the screen when allowed, follow the offer while it is open. */
  const syncOffer = (): void => {
    if (!choiceScreen) return;
    if (state.pendingOffers.length === 0) {
      offerSeries.reset();
      minimizedLevel = null;
      shownOffer = null;
      offerScreen.close();
      return;
    }
    if (offerScreen.isOpen) {
      // The offer changed under the screen (debug choice or forced offer): show the new one,
      // unless that choice brought tutorial cards. They come first, as after a click (§4.3).
      if (state.currentOffer === shownOffer) return;
      if (autoTutorials && pendingTips(state).length > 0) offerScreen.close();
      else showOffer();
    } else if (offerMayOpen()) showOffer();
  };
  const offerScreen = new OfferScreen(uiRoot, {
    choose: (index) => {
      if (!chooseCard(state, index, world.emit)) return;
      sfx.cardChosen();
      // Next offer at once, unless the choice brought a tutorial card or the end screen:
      // they come first, and the screen opens again after them.
      if (state.pendingOffers.length > 0 && offerMayOpen()) showOffer();
      else offerScreen.close();
    },
    later: () => {
      minimizedLevel = newestOffer();
      offerScreen.close();
    },
    flip: () => sfx.cardFlip(),
  });

  const catchUpBar = new CatchUpBar(uiRoot);
  const perfOverlay = new PerfOverlay(uiRoot);
  const perf = new PerfMeter();

  /** Leave this page for game `choice` (the last one played if null), without saving. */
  const leaveFor = (choice: GameChoice | null): void => {
    saves.suspend();
    const url = new URL(location.href);
    url.searchParams.delete('seed');
    // Without storage, the address is the only way to say which game to open.
    if (choice && setCurrentGame(gameId(choice)) !== 'ok')
      url.searchParams.set('seed', gameText(choice));
    // Always a real load, even when the address does not change.
    history.replaceState(null, '', url);
    location.reload();
  };
  /**
   * Save this game, then leave it for another one. Not when the storage is full: the player
   * would lose what was built since the last save (the `saved` event tells them).
   */
  const switchTo = async (choice: GameChoice): Promise<void> => {
    if ((await saves.flush()) !== 'quota') leaveFor(choice);
  };
  /** Put `data` in its slot, in place of any game there, and open it. */
  const openSave = async (data: SaveData, shared = false): Promise<void> => {
    // The game being replaced does not have to fit any more.
    if ((await saves.flush()) === 'quota' && idOfSave(data) !== gameId(state)) return;
    const text = await encodeSave(withoutShared(data));
    // No pause from here on: an autosave must not slip in between the write and the exit.
    if (writeGame(data, text) === 'quota') {
      toasts.show(t('toast.saveQuota'));
      return;
    }
    if (shared) mergeShared(data);
    leaveFor({
      seed: data.seed,
      ...(data.seedName === undefined ? {} : { name: data.seedName }),
      rules: parseRules(data.rules ?? ''),
    });
  };
  /** Start `choice` from scratch, in place of its saved game if there is one. */
  const startAfresh = (choice: GameChoice): Promise<void> => {
    const fresh = new World(
      createInitialState(choice.seed, choice.name, choice.rules),
      new DepositMap(0),
    );
    return openSave(serialize(fresh, { x: 0, y: 0, zoom: 1 }, new Date().toISOString()));
  };
  /** The game being played, as it is now (its save may be a minute old). */
  const currentInfo = (): GameInfo => ({
    id: gameId(state),
    name: state.seedName ?? String(state.seed),
    rules: state.rules,
    level: state.level,
    playTimeMs: (state.tick * 1000) / TICK_RATE,
    savedAt: new Date().toISOString(),
  });
  /** The game already started under this id, or null. */
  const startedGame = (id: string): GameInfo | null => {
    if (id === gameId(state)) return currentInfo();
    return hasGame(id) ? gameInfo(id) : null;
  };
  const menu = new GameMenu(uiRoot, {
    games: () => [currentInfo(), ...listGames().filter((g) => g.id !== gameId(state))],
    openGame: (game) => void switchTo(choiceOf(game)),
    restartGame: (game) => void startAfresh(choiceOf(game)),
    deleteGame: (id) => {
      const current = id === gameId(state);
      if (current) saves.suspend();
      deleteGame(id);
      // The next page opens the most recent game left, or a new one.
      if (current) leaveFor(null);
    },
    startedGame: (choice) => startedGame(gameId(choice)),
    randomSeed,
    newGame: (choice) => void startAfresh(choice),
    save: () => void saves.save(true),
    exportGame: () => {
      const name = exportFileName(new Date());
      const blob = new Blob([exportText(serialize(world, camera, new Date().toISOString()))], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toasts.show(t('toast.exported', { file: name }));
    },
    importGame: (file) => {
      void file
        .text()
        .then((text) => decodeSave(text))
        .then((data) => {
          const open = (): void =>
            void openSave({ ...data, savedAt: new Date().toISOString() }, true);
          const started = startedGame(idOfSave(data));
          if (started) menu.confirmImport(started, open);
          else open();
        })
        .catch((e: unknown) => {
          sfx.error();
          const outdated = e instanceof SaveError && e.reason === 'outdated';
          toasts.show(t(outdated ? 'toast.importOutdated' : 'toast.importError'));
        });
    },
    openPlans: () => plansWindow.open(),
    plansAvailable: () => tools.canCopy,
    settings: () => settings,
    changeSettings: (next) => {
      const localeChanged = next.locale !== settings.locale;
      settings = next;
      storeSettings(settings);
      applySettings();
      if (localeChanged) {
        saves.saveSync();
        saves.suspend();
        location.reload();
      }
    },
    autoBuy: () => state.autoBuyUpgrades,
    setAutoBuy: (on) => setAutoBuy(state, on, world.emit),
    knownTips: () => knownTips(state),
    replayTip: (tip) => openTutorial(tip),
    reshowHelp: () => {
      state.helpSeen.length = 0;
    },
  });

  // Once there is progress worth keeping, ask the browser not to evict the save.
  let persistenceAsked = false;
  saves.events.on('saved', ({ result }) => {
    if (persistenceAsked || result !== 'ok' || state.level < 2) return;
    persistenceAsked = true;
    void requestPersistence();
  });
  saves.events.on('saved', ({ result, manual }) => {
    if (result === 'quota') toasts.show(t('toast.saveQuota'));
    else if (result === 'unavailable') toasts.show(t('toast.saveFailed'));
    else if (manual) toasts.show(t('toast.saved'));
  });
  // Time spent with the tab hidden is simulated when it comes back (PLAN §11.1).
  let hiddenAt: number | null = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = performance.now();
      void saves.save();
    } else if (hiddenAt !== null) {
      const away = (performance.now() - hiddenAt) / 1000;
      hiddenAt = null;
      if (away >= CATCH_UP.minSeconds) loop.queueCatchUp(away);
    }
  });
  window.addEventListener('beforeunload', () => saves.saveSync());
  // Mobile browsers often skip `beforeunload` and may kill the tab before the async save
  // of `visibilitychange` ends: `pagehide` writes synchronously.
  window.addEventListener('pagehide', () => saves.saveSync());
  if (loaded.error instanceof RulesError)
    toasts.show(t('toast.badLink'), rulesProblem(loaded.error), 8000);
  else if (loaded.error === 'outdated') toasts.show(t('toast.loadOutdated'));
  else if (loaded.error) toasts.show(t('toast.loadError'));
  // Soft click on every UI button (PLAN §12), but those with a sound of their own.
  uiRoot.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button:not([data-silent])')) sfx.click();
  });

  world.events.on('levelCompleted', ({ level, reward, final }) => {
    renderer.waveStart = performance.now();
    sfx.levelComplete();
    // Every level gives its fil rouge card at once (PLAN-paliers §3.1).
    toasts.show(
      t('toast.levelDone', { n: level }),
      reward ? t('toast.unlocked', { reward: cardLabel(reward) }) : undefined,
    );
    // The end screen opens after the final level, once no palier offer waits.
    if (final && world.state.pendingOffers.length === 0) endScreen.show(world.state);
  });
  world.events.on('palierReached', ({ level, palier, of }) => {
    sfx.palierReached();
    toasts.show(t('toast.palier', { i: palier, n: of, level }));
  });
  world.events.on('cardChosen', (card) => {
    toasts.show(t('toast.obtained', { reward: cardLabel(card) }));
    // The end screen opens once the last waiting offer of a finished game is chosen.
    if (card.final) endScreen.show(world.state);
  });
  world.events.on('upgradeReady', ({ track }) => {
    if (state.autoBuyUpgrades) return;
    sfx.upgradeReady();
    toasts.show(t('toast.upgradeReady', { track: t(`track.${track}`) }));
  });
  // Filon éphémère (docs/objets/ephemeral-vein.md): wiped by the sponge at its time.
  world.events.on('veinSpent', ({ value, x, y }) => {
    renderer.effects.sponge([{ x, y, w: 3, h: 3, type: 'vein' }], null, performance.now());
    toasts.show(t('toast.veinSpent', { value: formatFull(value, getLocale()) }));
  });
  world.events.on('upgradeBought', ({ track, level }) => {
    toasts.show(t('toast.upgradeBought', { track: t(`track.${track}`), n: level }));
  });
  // The audio context needs a user gesture (PLAN §12).
  // Kept for the whole session: the context may be suspended again later (mobile). In the
  // capture phase, so the sound of the very gesture that unlocks it can play.
  const unlockAudio = (): void => sfx.unlock();
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlockAudio, { capture: true, passive: true });
  }

  const keyboard = new Keyboard(
    window,
    {
      onHome: goHome,
      onUpgrades: toggleUpgrades,
      onDelivered: toggleDelivered,
      onMagnifier: toggleMagnifier,
      onTogglePerf: () => perfOverlay.toggle(),
      onTool: (tool) => {
        // A special building's key: its tool, then its next native edition.
        if (isSpecial(tool)) {
          if (!tools.specialKey(tool)) sfx.error();
        } else if (tool === 'beacon') {
          // O: the balise tool, then the next free balise (docs/objets/big-beacon.md).
          if (!tools.beaconKey()) sfx.error();
        } else if (tool === 'paste' && !tools.isAvailable('paste')) {
          // Nothing to paste. Before the Copier-coller card, the key does nothing at all.
          if (tools.canCopy) sfx.error();
        }
        // Ctrl+C / Ctrl+X on a selected zone or building copy it at once.
        else if ((tool === 'copy' || tool === 'cut') && tools.copyTarget) {
          tools.copyTargetRect(tool === 'cut');
        } else tools.setTool(tool);
      },
      onRotate: (delta) => tools.rotate(delta),
      onMirror: () => tools.mirror(),
      onEdition: () => {
        if (!tools.editionKey()) sfx.error();
      },
      onPick: () => tools.pick(),
      onUndo: undo,
      onRedo: redo,
      onCancel: () => {
        const open = panels.find((p) => p.isOpen);
        if (tutorial.isOpen) tutorial.close();
        else if (endScreen.isOpen) endScreen.hide();
        else if (open) open.close();
        else if (sourceNav.isOpen) sourceNav.close();
        else if (magnifier.isOpen) magnifier.close();
        else if (tools.tool !== 'none') tools.cancel();
        else if (tools.selection) tools.clearSelection();
        else menu.open();
      },
      onQuickDemolish: () => tools.deletePressed(),
      onTogglePause: togglePause,
    },
    () =>
      menu.isOpen ||
      plansWindow.isOpen ||
      endScreen.isOpen ||
      tutorial.isOpen ||
      offerScreen.isOpen ||
      (markerEditor?.isOpen ?? false) ||
      filterEditor.isOpen,
  );
  /** A press without a tool that starts and ends on the hub reopens a waiting offer. */
  let hubPress = false;
  const onHub = (x: number, y: number): boolean =>
    (x >= HUB.x && x < HUB.x + HUB.size && y >= HUB.y && y < HUB.y + HUB.size) ||
    world.buildingAt(x, y)?.type === 'satellite';
  /** Tiles too small for a finger to do what the active tool does. */
  const tooFar = (): boolean => tools.needsPrecision && camera.scale < TOUCH.minBuildPx;
  const pointer = new PointerInput(canvas, camera, {
    onDown: (x, y, mods) => {
      hubPress = tools.tool === 'none' && onHub(x, y);
      tools.pointerDown(x, y, mods);
    },
    onMove: (x, y, mods) => tools.pointerMove(x, y, mods),
    onUp: (x, y, mods) => {
      tools.pointerUp(x, y, mods);
      if (hubPress && onHub(x, y)) reopenOffer();
      hubPress = false;
    },
    onCancel: () => tools.pointerCancel(),
    onLeave: () => tools.clearHover(),
    // Touch: a tap without a tool selects the object (in `pointerUp`, as a click does). A
    // long press selects it too and lifts a building to move it; with a tool, it picks the
    // object instead (like `E`), once released: a finger that rests to aim, then draws, keeps
    // its tool and its drawing.
    onLongPress: (x, y) => {
      const building = tools.tool !== 'none';
      if (!(building ? tools.canPick(x, y) : tools.select(x, y) !== null)) return false;
      sfx.click();
      navigator.vibrate?.(10);
      if (building) return 'hold';
      return tools.grabsAt(x, y, true) ? 'grab' : true;
    },
    onHoldRelease: (x, y) => tools.pick({ x, y }),
    onTwoFingerTap: undo,
    // Touch: with a tool one finger builds, without one it moves the map, unless it starts
    // on the selected building: then it moves the building. Too far out to build, it moves
    // the map as well, except for the zone tools.
    buildsOnDrag: (x, y) =>
      tools.tool === 'none' ? tools.grabsAt(x, y, true) : tools.dragsZone || !tooFar(),
    tooFar,
    onWheel: (delta, mods) => {
      if (!mods.shift || tools.tool !== 'paste') return false;
      // Accumulate so a trackpad does not skip through the history.
      wheelAcc += delta;
      if (Math.abs(wheelAcc) >= WHEEL_STEP) {
        tools.cycleClip(wheelAcc > 0 ? 1 : -1);
        wheelAcc = 0;
      }
      return true;
    },
  });

  pointer.bottomBar = () => buildBar.rect;

  let wheelAcc = 0;
  const debug = isDebugEnabled(location.search);
  const debugPanel = debug ? new DebugPanel(uiRoot, () => world.state) : null;
  if (debug) installDebugApi({ world, camera, loop, tools, saves, perf, renderer });

  const resize = (): void => {
    renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
  };
  window.addEventListener('resize', resize);
  resize();
  // A new game opens on the hub and a deposit of its first number: on a phone, the usual view
  // often shows none. Part of the introduction, like the tutorial cards.
  const first = state.levelRequirement?.value;
  if (!loaded.camera && autoTutorials && first !== undefined) {
    const topBarRect = uiRoot.querySelector('.top-bar')?.getBoundingClientRect();
    const view = openingView(
      {
        width: camera.viewW,
        height: camera.viewH,
        free: {
          left: 0,
          top: topBarRect?.bottom ?? 0,
          right: camera.viewW,
          bottom: buildBar.rect.top,
        },
        hud: uiRoot.querySelector('.hud')?.getBoundingClientRect() ?? null,
      },
      world.deposits.findAll(first, 0, OPENING.maxDist),
    );
    camera.centerOn(view.x, view.y);
    camera.zoom = view.zoom;
  }

  let unlockedKey = '';
  let last = performance.now();
  const frame = (now: number): void => {
    // Ask for the next frame first: an error while drawing one frame must not freeze the
    // game for good (simulation, HUD and camera all run from this loop).
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME_DT, Math.max(0, (now - last) / 1000));
    last = now;

    const pan = keyboard.panVector();
    if (pan.dx !== 0 || pan.dy !== 0) {
      const speed = CAMERA.panSpeedPx * (pan.fast ? CAMERA.panShiftFactor : 1) * Math.min(dt, 0.1);
      const len = Math.hypot(pan.dx, pan.dy);
      // Keys move the view, so the world moves the opposite way.
      camera.panScreen((-pan.dx / len) * speed, (-pan.dy / len) * speed);
    }
    pointer.inertia = !settings.reduceMotion;
    pointer.update(now);
    const hover = pointer.tileAt(pointer.x, pointer.y);
    // Keep the drag preview in sync with Ctrl even when the mouse is still. A finger
    // leaves no hovered tile behind: the gestures drive the tools themselves.
    if (pointer.hovering) {
      tools.pointerMove(hover.x, hover.y, { ctrl: keyboard.ctrl, shift: false, alt: false });
    }
    // While a building is dragged, its ghost shows where it goes.
    const sel = tools.isMoving ? null : tools.selectionRect;
    renderer.selection = sel
      ? { x: sel.x0, y: sel.y0, w: sel.x1 - sel.x0 + 1, h: sel.y1 - sel.y0 + 1 }
      : null;
    // A selected téléporteur shows the dotted line to the other end of its pair.
    const link = tools.isMoving ? null : tools.selectedLink;
    renderer.teleporterLink = link
      ? {
          from: { x: link.from.x, y: link.from.y },
          to: { x: link.to.x, y: link.to.y },
          pair: link.pair,
        }
      : null;

    // A selected balise shows its exact zone (docs/objets/beacon.md).
    const picked = tools.isMoving ? null : tools.selectedBuilding;
    if (picked && isBeaconType(picked.type)) {
      const c = beaconCentre(picked);
      renderer.beaconZone = {
        x: c.x,
        y: c.y,
        radius: beaconRadius(picked),
        chalk: beaconChalk(picked.edition, true),
      };
    } else renderer.beaconZone = null;

    // Looking through an object of the board or a building (a tunnel under it): the one under
    // the pointer or the selected tile.
    const looked = pointer.inside ? hover : tools.selectionTile;
    const seen = looked ? objectSeenFrom(world, looked.x, looked.y) : null;
    renderer.xray = seen === null ? NO_XRAY : new Set([seen]);
    renderer.sourceMark = sourceNav.mark() ?? magnifier.mark();
    renderer.depositHighlight = magnifier.highlighted;

    const simStart = performance.now();
    const ticks = loop.advance(dt, () => performance.now() - simStart > CATCH_UP.frameBudgetMs);
    const drawStart = performance.now();
    renderer.draw(world, tools.ghost(), now);
    const drawEnd = performance.now();
    catchUpBar.update(loop.catchUpProgress);
    if (perf.frame(now, drawStart - simStart, ticks, drawEnd - drawStart) && perfOverlay.visible) {
      perfOverlay.update(perf.stats, {
        tick: state.tick,
        items: countItems(world),
        belts: state.belts.size,
        buildings: state.buildings.size - 1,
      });
    }
    resolvePending(state, pickMode, world.emit);
    hud.update(world);
    for (const p of panels) p.update();
    topBar.setVisible('upgrades', upgradesAvailable());
    const deliveredOn = isFeatureUnlocked(state, 'delivered');
    topBar.setVisible('delivered', deliveredOn);
    topBar.setHint('delivered', deliveredHint(state));
    // A state without the panel (a debug reset): nothing of it stays on screen.
    if (!deliveredOn && deliveredPanel.isOpen) deliveredPanel.close();
    if (!isFeatureUnlocked(state, 'sources') && sourceNav.isOpen) sourceNav.close();
    const magnifierOn = isFeatureUnlocked(state, 'magnifier');
    topBar.setVisible('magnifier', magnifierOn);
    if (!magnifierOn && magnifier.isOpen) magnifier.close();
    // The Marqueur tool comes with its card (docs/objets/markers.md): the build bar and the
    // B key follow `tools.isAvailable`.
    if (!tools.isAvailable('marker') && tools.tool === 'marker') tools.setTool('none');
    buildBar.setHint('marker', markersHint(state));
    // Tampon (docs/objets/eraser.md): same rule.
    if (!tools.isAvailable('clear') && tools.tool === 'clear') tools.setTool('none');
    buildBar.setHint('clear', eraserHint(state));
    // Copier-coller (docs/objets/clipboard.md): it starts with the Sélection tool.
    buildBar.setHint('select', clipboardHint(state));
    topBar.setReward(choiceScreen && !offerScreen.isOpen ? state.pendingOffers.length : 0);
    topBar.setBadge(
      'upgrades',
      TRACKS.some((tr) => isUpgradeReady(state, tr)),
    );
    topBar.setHint('upgrades', upgradesAvailable() && upgradesHint(state));
    const barKey = `${state.unlockedBuildings.length}|${state.unlockedFeatures.length}|${state.clipboard.length}|${hasEditionCards(state)}|${Object.keys(state.specials).length}|${ownedPairs(state)}|${ownedBeacons(state).length}|${heldVeins(
      state,
    )
      .map((v) => v.index)
      .join()}`;
    if (barKey !== unlockedKey) {
      unlockedKey = barKey;
      buildBar.refresh();
    }
    topBar.setEnabled('undo', tools.history.canUndo);
    topBar.setEnabled('redo', tools.history.canRedo);
    topBar.setPaused(loop.paused);
    buildBar.reducedMotion = settings.reduceMotion;
    selectionBubble.solo = compactLayout;
    const bubbleOnly = selectionBubble.standsAlone;
    buildBar.bubbleOnly = bubbleOnly;
    toolActions.bubbleOnly = bubbleOnly;
    buildBar.update(now);
    toolActions.tooFar = !pointer.hovering && tooFar();
    toolActions.update();
    buildBar.updateTrayLift();
    selectionBubble.update();
    showPendingTip();
    syncOffer();
    saves.update();
    statusBar.update(
      saves.lastSavedAt === null ? null : now - saves.lastSavedAt,
      pointer.inside ? hover : null,
    );
    const pinned = bubbleOnly && !selectionBubble.infos ? null : tools.selectionTile;
    const inspected = pointer.inside ? hover : pinned;
    tooltip.update(inspected ? describeTile(world, inspected.x, inspected.y) : []);
    debugPanel?.update({
      seed: state.seed,
      tick: state.tick,
      cursorX: hover.x,
      cursorY: hover.y,
      zoom: camera.zoom,
      deposit: world.deposits.depositAt(hover.x, hover.y)?.value ?? null,
    });
  };
  requestAnimationFrame(frame);
  void compactGames(gameId(state));
}

void bootstrap();
