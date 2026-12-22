import { LINKS } from '../config/links';
import {
  GAME_TEXT_MAX_LENGTH,
  type GameChoice,
  parseGame,
  RULES_EXAMPLE,
  RulesError,
  withRules,
} from '../config/rules';
import { getLocale, LOCALES, type Locale, type MessageKey, t } from '../i18n';
import type { GameInfo } from '../save/library';
import { AUTOSAVE_CHOICES, type AutosaveSeconds, type Settings } from '../save/settings';
import { el, releaseFocus, trapTab } from './dom';
import type { HelpTip } from './help';
import { formatDuration, rulesHelp, rulesLines, rulesProblem } from './labels';

export interface MenuActions {
  /** My games (docs/parties.md): the one being played first, then the last played. */
  games: () => GameInfo[];
  openGame: (game: GameInfo) => void;
  restartGame: (game: GameInfo) => void;
  deleteGame: (id: string) => void;
  /** The game already started with this seed and these rules, or null. */
  startedGame: (choice: GameChoice) => GameInfo | null;
  /** Start a game from scratch, in place of the same one if it is already started. */
  newGame: (choice: GameChoice) => void;
  randomSeed: () => number;
  save: () => void;
  exportGame: () => void;
  importGame: (file: File) => void;
  /** Shared plans (docs/plans.md): the menu closes and the plans window opens. */
  openPlans: () => void;
  /** Current settings; `changeSettings` receives the full updated object. */
  settings: () => Settings;
  changeSettings: (next: Settings) => void;
  autoBuy: () => boolean;
  setAutoBuy: (on: boolean) => void;
  knownTips: () => HelpTip[];
  /** Show one tutorial card again (the menu closes first). */
  replayTip: (tip: HelpTip) => void;
  reshowHelp: () => void;
}

type View = 'main' | 'games' | 'newGame' | 'options' | 'help' | 'about';

/** Rows of the read-only controls list (PLAN §9.4). */
const CONTROLS = [
  'pan',
  'panMouse',
  'zoom',
  'home',
  'build',
  'rotate',
  'move',
  'priority',
  'demolish',
  'clear',
  'copy',
  'paste',
  'marker',
  'pick',
  'undo',
  'cancel',
  'pause',
  'panels',
  'perf',
] as const;

/** Rows of the touch controls list (PLAN-tactile §3.1). */
const TOUCH_CONTROLS = [
  'pan',
  'zoom',
  'build',
  'edge',
  'cancel',
  'actions',
  'paste',
  'inspect',
  'move',
  'pick',
] as const;

/** A question asked in the menu card before something is lost. */
interface Question {
  title: MessageKey;
  text: string;
  answers: { label: MessageKey; run: () => void; cls?: string }[];
  /** View shown again by Back, Cancel and Escape. */
  back: View;
}

function levelText(game: GameInfo): string {
  return game.level === null ? t('games.levelUnknown') : t('games.level', { n: game.level });
}

/** Name of a game with its rules, as typed: two games may differ by their rules only. */
function fullName(game: GameInfo): string {
  return withRules(game.name, game.rules);
}

/** The level in the middle of a sentence. */
function levelInline(game: GameInfo): string {
  return levelText(game).toLocaleLowerCase(getLocale());
}

/** Date and time of the last save, in the player's language. */
function dateText(iso: string): string {
  return new Date(iso).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Game menu (PLAN §9.4, Escape): resume, new game, my games, save, export, import, options, help,
 * about. A modal card whose content switches between views; Escape goes back, then closes.
 */
export class GameMenu {
  private readonly overlay: HTMLElement;
  private readonly card = el('section', 'menu-card');
  private readonly fileInput = el('input');
  private view: View | 'question' = 'main';
  /** Where Escape and Back go from the current view. */
  private backTo: View = 'main';

  constructor(
    root: HTMLElement,
    private readonly actions: MenuActions,
  ) {
    this.fileInput.type = 'file';
    this.fileInput.accept = '.json,application/json,text/plain';
    this.fileInput.hidden = true;
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (file) {
        this.close();
        actions.importGame(file);
      }
    });
    this.overlay = el('div', 'overlay menu-overlay', this.card, this.fileInput);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', t('menu.title'));
    this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.overlay.addEventListener('keydown', (e) => {
      trapTab(this.card, e);
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (this.view === 'main') this.close();
      else this.show(this.backTo);
    });
    root.append(this.overlay);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  open(view: View = 'main'): void {
    this.overlay.hidden = false;
    this.show(view);
  }

  close(): void {
    releaseFocus(this.overlay);
    this.overlay.hidden = true;
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private button(label: MessageKey, onClick: () => void, cls = 'menu-btn'): HTMLButtonElement {
    const b = el('button', cls, t(label));
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  private header(title: MessageKey, back: boolean): HTMLElement {
    const h = el('h2', undefined, t(title));
    if (!back) return el('header', 'menu-header', h);
    const b = this.button('menu.back', () => this.show(this.backTo), 'secondary-btn');
    return el('header', 'menu-header', h, b);
  }

  private show(view: View): void {
    this.backTo = 'main';
    const views: Record<View, () => HTMLElement[]> = {
      main: () => this.mainView(),
      games: () => this.gamesView(),
      newGame: () => this.newGameView(),
      options: () => this.optionsView(),
      help: () => this.helpView(),
      about: () => this.aboutView(),
    };
    this.render(view, views[view]());
    const focus = this.card.querySelector<HTMLElement>('input, select, button.menu-btn, button');
    focus?.focus();
  }

  private render(view: View | 'question', content: HTMLElement[]): void {
    this.view = view;
    this.card.dataset['view'] = view;
    this.card.replaceChildren(...content);
    this.card.scrollTop = 0;
  }

  /** Ask before something is lost: the answers, then Cancel, which has the focus. */
  private ask(q: Question): void {
    this.backTo = q.back;
    const cancel = this.button('games.cancel', () => this.show(q.back), 'secondary-btn');
    const answers = q.answers.map((a) => this.button(a.label, a.run, a.cls ?? 'primary-btn'));
    this.render('question', [
      this.header(q.title, false),
      el('p', 'menu-question', q.text),
      el('div', 'menu-answers', ...answers, cancel),
    ]);
    cancel.focus();
  }

  /** An imported file holds a game whose seed is already played. */
  confirmImport(game: GameInfo, replace: () => void): void {
    this.overlay.hidden = false;
    this.ask({
      title: 'menu.import',
      text: t('games.askImport', { name: fullName(game), level: levelInline(game) }),
      answers: [{ label: 'games.replace', run: replace, cls: 'secondary-btn danger-btn' }],
      back: 'main',
    });
  }

  private mainView(): HTMLElement[] {
    const a = this.actions;
    return [
      this.header('menu.title', false),
      el(
        'div',
        'menu-list',
        this.button('menu.resume', () => this.close()),
        this.button('menu.newGame', () => this.show('newGame')),
        this.button('games.title', () => this.show('games')),
        this.button('menu.save', () => {
          this.close();
          a.save();
        }),
        this.button('menu.export', () => {
          this.close();
          a.exportGame();
        }),
        this.button('menu.import', () => this.fileInput.click()),
        this.button('plans.menu', () => {
          this.close();
          a.openPlans();
        }),
        this.button('menu.options', () => this.show('options')),
        this.button('menu.help', () => this.show('help')),
        this.button('menu.about', () => this.show('about')),
      ),
    ];
  }

  /** Go on with a game: the one being played is right behind the menu. */
  private resume(game: GameInfo): void {
    if (game.id === this.actions.games()[0]?.id) this.close();
    else this.actions.openGame(game);
  }

  private gamesView(): HTMLElement[] {
    const list = el('ul', 'games-list');
    this.actions.games().forEach((game, i) => {
      const current = i === 0;
      const name = el('strong', 'game-name', game.name);
      const details = [
        levelText(game),
        ...(game.playTimeMs === null ? [] : [formatDuration(game.playTimeMs)]),
        ...(current || game.savedAt === null ? [] : [dateText(game.savedAt)]),
      ];
      const act = (label: MessageKey, run: () => void, cls: string): HTMLButtonElement => {
        const b = this.button(label, run, cls);
        b.setAttribute('aria-label', t('games.action', { action: t(label), name: fullName(game) }));
        return b;
      };
      const restart = (): void =>
        this.ask({
          title: 'games.restart',
          text: t('games.askRestart', { name: fullName(game), level: levelInline(game) }),
          answers: [
            {
              label: 'games.restart',
              run: () => this.actions.restartGame(game),
              cls: 'secondary-btn danger-btn',
            },
          ],
          back: 'games',
        });
      const remove = (): void =>
        this.ask({
          title: 'games.delete',
          text: t('games.askDelete', { name: fullName(game), level: levelInline(game) }),
          answers: [
            {
              label: 'games.delete',
              run: () => {
                this.actions.deleteGame(game.id);
                if (!current) this.show('games');
              },
              cls: 'secondary-btn danger-btn',
            },
          ],
          back: 'games',
        });
      const item = el(
        'li',
        current ? 'game-item is-current' : 'game-item',
        el(
          'div',
          'game-top',
          name,
          ...(current ? [el('span', 'game-tag', t('games.current'))] : []),
        ),
        el('div', 'game-meta', details.join(' · ')),
        ...rulesLines(game.rules).map((line) => el('div', 'game-rule', line)),
        el(
          'div',
          'game-actions',
          act('menu.resume', () => this.resume(game), 'primary-btn'),
          act('games.restart', restart, 'secondary-btn'),
          act('games.delete', remove, 'secondary-btn danger-btn'),
        ),
      );
      item.dataset['game'] = game.id;
      list.append(item);
    });
    return [this.header('games.title', true), el('p', 'menu-note', t('games.note')), list];
  }

  private newGameView(): HTMLElement[] {
    const input = el('input', 'marker-input');
    input.type = 'text';
    input.id = 'new-seed';
    input.maxLength = GAME_TEXT_MAX_LENGTH;
    input.placeholder = t('new.seedPlaceholder');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const label = el('label', 'menu-label', t('new.seedLabel'));
    label.htmlFor = input.id;
    const problem = el('p', 'form-error');
    problem.id = 'new-seed-error';
    problem.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', problem.id);
    input.addEventListener('input', () => {
      problem.textContent = '';
      input.removeAttribute('aria-invalid');
    });
    const form = el(
      'form',
      'menu-form',
      label,
      input,
      problem,
      this.rulesHelpView(),
      el('p', 'menu-note', t('new.warning')),
      this.button('new.start', () => undefined, 'primary-btn'),
    );
    const start = form.querySelector('button');
    if (start) start.type = 'submit';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let choice: GameChoice;
      try {
        choice = parseGame(input.value, this.actions.randomSeed);
      } catch (err) {
        if (!(err instanceof RulesError)) throw err;
        problem.textContent = rulesProblem(err);
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      const started = this.actions.startedGame(choice);
      if (!started) {
        this.actions.newGame(choice);
        return;
      }
      this.ask({
        title: 'games.already',
        text: t('games.askAlready', { name: fullName(started), level: levelInline(started) }),
        answers: [
          { label: 'menu.resume', run: () => this.resume(started) },
          {
            label: 'games.restart',
            run: () => this.actions.newGame(choice),
            cls: 'secondary-btn danger-btn',
          },
        ],
        back: 'newGame',
      });
    });
    return [this.header('menu.newGame', true), form];
  }

  /** How to write rules after the seed (docs/themes.md), folded. */
  private rulesHelpView(): HTMLElement {
    const rows = rulesHelp().map(([text, meaning]) =>
      el(
        'tr',
        undefined,
        el('td', undefined, el('code', undefined, text)),
        el('td', undefined, meaning),
      ),
    );
    return el(
      'details',
      'rules-help',
      el('summary', undefined, t('rulesHelp.title')),
      el('p', 'menu-note', t('rulesHelp.intro')),
      el('code', 'rules-example', RULES_EXAMPLE),
      el('table', 'controls-table', ...rows),
    );
  }

  private optionsView(): HTMLElement[] {
    const a = this.actions;
    const s = a.settings();
    const change = (patch: Partial<Settings>): void =>
      a.changeSettings({ ...a.settings(), ...patch });
    const row = (label: MessageKey, control: HTMLElement, id: string): HTMLElement => {
      control.id = id;
      const l = el('label', undefined, t(label));
      l.htmlFor = id;
      return el('div', 'opt-row', l, control);
    };
    const select = <T extends string | number>(
      values: readonly T[],
      current: T,
      label: (v: T) => string,
      onChange: (v: T) => void,
    ): HTMLSelectElement => {
      const sel = el('select', 'opt-select');
      for (const v of values) {
        const o = el('option', undefined, label(v));
        o.value = String(v);
        o.selected = v === current;
        sel.append(o);
      }
      sel.addEventListener('change', () => {
        const v = values.find((x) => String(x) === sel.value);
        if (v !== undefined) onChange(v);
      });
      return sel;
    };
    const check = (on: boolean, onChange: (v: boolean) => void): HTMLInputElement => {
      const c = el('input');
      c.type = 'checkbox';
      c.checked = on;
      c.addEventListener('change', () => onChange(c.checked));
      return c;
    };
    // Full screen, where the browser offers it and the game is not already installed.
    const fullscreen = this.button('opt.fullscreen.on', () => undefined, 'secondary-btn');
    const syncFullscreen = (): void => {
      fullscreen.textContent = t(
        document.fullscreenElement ? 'opt.fullscreen.off' : 'opt.fullscreen.on',
      );
    };
    fullscreen.addEventListener('click', () => {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      void change.then(syncFullscreen, syncFullscreen);
    });
    syncFullscreen();
    const canFullscreen =
      document.fullscreenEnabled &&
      !window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    const volume = el('input', 'opt-range');
    volume.type = 'range';
    volume.min = '0';
    volume.max = '100';
    volume.step = '5';
    volume.value = String(s.volume);
    volume.addEventListener('input', () => change({ volume: Number(volume.value) }));

    const table = (rows: [MessageKey, MessageKey][]): HTMLElement => {
      const out = el('table', 'controls-table');
      for (const [action, how] of rows) {
        out.append(
          el('tr', undefined, el('td', undefined, t(action)), el('td', 'ctl-keys', t(how))),
        );
      }
      return out;
    };
    const keys = [
      el('h3', undefined, t('opt.keyControls')),
      table(CONTROLS.map((c) => [`ctl.${c}`, `ctlKey.${c}`])),
    ];
    const touch = [
      el('h3', undefined, t('opt.touchControls')),
      table(TOUCH_CONTROLS.map((c) => [`touch.${c}`, `touchKey.${c}`])),
    ];
    // The list that matches the main pointer of the device comes first.
    const touchFirst = window.matchMedia('(pointer: coarse)').matches;
    return [
      this.header('menu.options', true),
      el(
        'div',
        'opt-list',
        row(
          'opt.language',
          select<Locale>(
            LOCALES,
            s.locale,
            (v) => t(`lang.${v}`),
            (locale) => change({ locale }),
          ),
          'opt-lang',
        ),
        el('p', 'menu-note', t('opt.languageNote')),
        ...(canFullscreen ? [row('opt.fullscreen', fullscreen, 'opt-fullscreen')] : []),
        row('opt.volume', volume, 'opt-volume'),
        row(
          'opt.grid',
          check(s.showGrid, (showGrid) => change({ showGrid })),
          'opt-grid',
        ),
        row(
          'opt.itemValues',
          select(
            ['always', 'zoom'] as const,
            s.itemValues,
            (v) => t(`opt.itemValues.${v}`),
            (itemValues) => change({ itemValues }),
          ),
          'opt-values',
        ),
        row(
          'opt.beltDraw',
          select(
            ['l', 'free'] as const,
            s.beltDraw,
            (v) => t(`opt.beltDraw.${v}`),
            (beltDraw) => change({ beltDraw }),
          ),
          'opt-beltdraw',
        ),
        el('p', 'menu-note', t('opt.beltDrawNote')),
        row(
          'opt.autosave',
          select<AutosaveSeconds>(
            AUTOSAVE_CHOICES,
            s.autosave,
            (v) => t(`opt.autosave.${v}`),
            (autosave) => change({ autosave }),
          ),
          'opt-autosave',
        ),
        row(
          'upg.autoBuy',
          check(a.autoBuy(), (on) => a.setAutoBuy(on)),
          'opt-autobuy',
        ),
        row(
          'opt.reduceMotion',
          check(s.reduceMotion, (reduceMotion) => change({ reduceMotion })),
          'opt-motion',
        ),
      ),
      el('h2', 'menu-section', t('opt.controls')),
      ...(touchFirst ? [...touch, ...keys] : [...keys, ...touch]),
    ];
  }

  private helpView(): HTMLElement[] {
    const list = el('div', 'menu-list help-list');
    for (const tip of this.actions.knownTips()) {
      const icon = el('span', 'help-icon', tip.icon);
      icon.setAttribute('aria-hidden', 'true');
      const b = el('button', 'menu-btn help-tip', icon, el('span', undefined, t(tip.title)));
      b.type = 'button';
      b.dataset['tip'] = tip.id;
      b.addEventListener('click', () => {
        this.close();
        this.actions.replayTip(tip);
      });
      list.append(b);
    }
    return [
      this.header('menu.help', true),
      el('p', 'menu-note', t('help.intro')),
      list,
      this.button(
        'help.reshow',
        () => {
          this.actions.reshowHelp();
          this.close();
        },
        'secondary-btn help-reshow',
      ),
    ];
  }

  private aboutView(): HTMLElement[] {
    const link = (href: string, label: MessageKey): HTMLElement => {
      const a = el('a', undefined, t(label));
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return el('li', undefined, a);
    };
    return [
      this.header('menu.about', true),
      el('p', undefined, t('about.body')),
      el('ul', 'about-links', link(LINKS.repo, 'about.repo')),
      el('p', 'menu-note', t('about.license')),
    ];
  }
}
