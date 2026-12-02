import { EDIT } from '../config/balance';
import { cleanPlanName, decodePlan } from '../build/plans';
import { type MessageKey, t } from '../i18n';
import type { Clip } from '../sim/clip';
import { el, releaseFocus, trapTab } from './dom';
import { defaultPlanName, planLabel, planMeta } from './planNames';
import { planThumbnail } from './planScene';
import { PlanViewer } from './planViewer';

/** Size of a plan's picture in the list, in CSS pixels. */
const THUMB_W = 112;
const THUMB_H = 84;
/** How long "Copied!" stays on the copy button (ms). */
const COPIED_MS = 1600;

export interface PlansActions {
  /** The plans: the clipboard history, most recent first. */
  plans: () => Clip[];
  /** Text code of a plan (docs/plans.md). */
  encode: (clip: Clip) => Promise<string>;
  /** Read a code and add the plan in front of the list; resolves to false if invalid. */
  importCode: (code: string) => Promise<boolean>;
  /** Close the window and paste plan `index` on the map. */
  paste: (index: number) => void;
  remove: (index: number) => void;
  /** The plans changed (a rename): save them. */
  changed: () => void;
}

/** Copy text to the system clipboard; false when the browser refuses. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Shared plans (docs/plans.md): every copy of the factory is a plan. The list shows each one
 * with its picture, its name (editable), its code with a copy button, and Preview and Paste.
 * Below, a field reads another player's code.
 */
export class PlansWindow {
  private readonly overlay: HTMLElement;
  private readonly card = el('section', 'plans-card');
  private readonly list = el('ul', 'plans-list');
  private readonly input = el('textarea', 'plans-import-input');
  private readonly status = el('p', 'plans-status');
  readonly viewer: PlanViewer;
  /** Plan to show as just made (yellow frame), until the window closes. */
  private fresh: Clip | null = null;

  constructor(
    root: HTMLElement,
    private readonly actions: PlansActions,
  ) {
    const title = el('h2', undefined, t('plans.title'));
    title.id = 'plans-title';
    const close = el('button', 'secondary-btn', t('plans.close'));
    close.type = 'button';
    close.addEventListener('click', () => this.close());
    this.input.rows = 2;
    this.input.placeholder = t('plans.importPlaceholder');
    this.input.spellcheck = false;
    this.input.id = 'plans-import';
    this.input.addEventListener('input', () => this.setStatus(null));
    const label = el('label', 'menu-label', t('plans.import'));
    label.htmlFor = this.input.id;
    const importBtn = el('button', 'primary-btn', t('plans.importBtn'));
    importBtn.type = 'button';
    importBtn.addEventListener('click', () => void this.importCode());
    const previewBtn = el('button', 'secondary-btn', t('plans.preview'));
    previewBtn.type = 'button';
    previewBtn.addEventListener('click', () => void this.previewCode());
    this.status.setAttribute('aria-live', 'polite');
    this.card.append(
      el('header', 'menu-header', title, close),
      el('p', 'menu-note', t('plans.intro')),
      this.list,
      el(
        'div',
        'plans-import',
        label,
        this.input,
        el('div', 'plans-import-actions', this.status, previewBtn, importBtn),
      ),
    );
    this.overlay = el('div', 'overlay menu-overlay plans-overlay', this.card);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-labelledby', title.id);
    this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.overlay.addEventListener('keydown', (e) => {
      trapTab(this.card, e);
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    });
    root.append(this.overlay);
    this.viewer = new PlanViewer(root);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden || this.viewer.isOpen;
  }

  /** Open the list; `fresh` marks a plan just made, whose name is ready to be typed. */
  open(fresh: Clip | null = null): void {
    this.fresh = fresh;
    this.overlay.hidden = false;
    this.input.value = '';
    this.setStatus(null);
    this.render();
    const name = this.list.querySelector<HTMLInputElement>('.plan-item.is-fresh .plan-name');
    if (name) {
      name.focus();
      name.select();
    } else {
      this.card.querySelector<HTMLElement>('button')?.focus();
    }
  }

  close(): void {
    this.viewer.close();
    releaseFocus(this.overlay);
    this.overlay.hidden = true;
    this.fresh = null;
    this.list.replaceChildren();
  }

  private setStatus(key: MessageKey | null): void {
    this.status.textContent = key ? t(key) : '';
    this.status.classList.toggle('is-error', key === 'plans.invalid');
  }

  private render(): void {
    const plans = this.actions.plans();
    this.list.replaceChildren(...plans.map((clip, i) => this.item(clip, i)));
    if (plans.length === 0) {
      this.list.append(el('li', 'plans-empty', t('plans.empty')));
    }
    this.list.setAttribute('aria-label', t('plans.count', { n: plans.length }));
  }

  private item(clip: Clip, index: number): HTMLElement {
    const a = this.actions;
    // Picture: a press opens the preview.
    const thumb = el('button', 'plan-thumb', planThumbnail(clip, THUMB_W, THUMB_H));
    thumb.type = 'button';
    thumb.title = t('plans.preview');
    thumb.setAttribute('aria-label', t('plans.previewOf', { name: planLabel(clip) }));
    thumb.addEventListener('click', () => this.preview(clip, index));

    // Code: read-only, with a copy button over its right end (shown on hover and focus).
    const code = el('input', 'plan-code');
    code.type = 'text';
    code.readOnly = true;
    code.spellcheck = false;
    code.value = '…';
    code.setAttribute('aria-label', t('plans.code'));
    code.addEventListener('focus', () => code.select());
    let codeText = '';
    let version = 0;
    // The code holds the name: written again after a rename (the last one wins).
    const encode = (): void => {
      codeText = '';
      const mine = ++version;
      void a.encode(clip).then((text) => {
        if (mine !== version) return;
        codeText = text;
        code.value = text;
      });
    };
    encode();
    // Name: typed in place, kept on blur or Enter; empty gives the default name back.
    const name = el('input', 'plan-name');
    name.type = 'text';
    name.value = planLabel(clip);
    name.maxLength = EDIT.planNameMaxLength;
    name.spellcheck = false;
    name.autocomplete = 'off';
    name.setAttribute('aria-label', t('plans.name'));
    const commit = (): void => {
      const next = cleanPlanName(name.value, defaultPlanName(clip));
      if (next !== clip.name) {
        if (next === undefined) delete clip.name;
        else clip.name = next;
        a.changed();
        encode();
      }
      name.value = planLabel(clip);
      thumb.setAttribute('aria-label', t('plans.previewOf', { name: planLabel(clip) }));
    };
    name.addEventListener('change', commit);
    name.addEventListener('blur', commit);
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        name.blur();
      } else if (e.key === 'Escape' && document.activeElement === name) {
        // First Escape gives the name back, the next one closes the window.
        const shown = planLabel(clip);
        if (name.value !== shown) {
          e.preventDefault();
          e.stopPropagation();
          name.value = shown;
        }
      }
    });
    const pencil = el('span', 'plan-name-pen', '✎');
    pencil.setAttribute('aria-hidden', 'true');

    const copy = el('button', 'plan-copy', t('plans.copyShort'));
    copy.type = 'button';
    copy.title = t('plans.copy');
    copy.setAttribute('aria-label', t('plans.copy'));
    let timer = 0;
    copy.addEventListener('click', () => {
      const text = codeText;
      if (!text) return;
      void writeClipboard(text).then((ok) => {
        if (!ok) {
          code.focus();
          code.select();
        }
        copy.textContent = t(ok ? 'plans.copied' : 'plans.copyFailed');
        copy.classList.add('done');
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          copy.textContent = t('plans.copyShort');
          copy.classList.remove('done');
        }, COPIED_MS);
      });
    });

    const preview = el('button', 'secondary-btn plan-btn', t('plans.preview'));
    preview.type = 'button';
    preview.addEventListener('click', () => this.preview(clip, index));
    const paste = el('button', 'secondary-btn plan-btn plan-paste', t('plans.paste'));
    paste.type = 'button';
    paste.addEventListener('click', () => {
      this.close();
      a.paste(index);
    });
    const remove = el('button', 'plan-remove', '⌫');
    remove.type = 'button';
    remove.title = t('plans.remove');
    remove.setAttribute('aria-label', t('plans.remove'));
    remove.addEventListener('click', () => {
      a.remove(index);
      this.render();
      this.list.querySelector<HTMLElement>('button')?.focus();
    });

    const li = el(
      'li',
      'plan-item',
      thumb,
      el(
        'div',
        'plan-body',
        el(
          'div',
          'plan-top',
          el('label', 'plan-name-box', name, pencil),
          el('span', 'plan-meta', planMeta(clip)),
          remove,
        ),
        el('div', 'plan-code-box', code, copy),
        el('div', 'plan-actions', preview, paste),
      ),
    );
    if (clip === this.fresh) li.classList.add('is-fresh');
    return li;
  }

  private preview(clip: Clip, index: number): void {
    this.viewer.open(clip, planLabel(clip), planMeta(clip), {
      paste: () => {
        this.close();
        this.actions.paste(index);
      },
      copyCode: async () => writeClipboard(await this.actions.encode(clip)),
    });
  }

  /** Read the code typed below the list: the plan joins the list, at the top. */
  private async importCode(): Promise<boolean> {
    const ok = await this.actions.importCode(this.input.value);
    if (!ok) {
      this.setStatus('plans.invalid');
      return false;
    }
    this.input.value = '';
    this.fresh = this.actions.plans()[0] ?? null;
    this.render();
    this.setStatus('plans.imported');
    this.list.scrollTop = 0;
    return true;
  }

  /** Look at the plan of the code typed below before adding it. */
  private async previewCode(): Promise<void> {
    let clip: Clip;
    try {
      clip = await decodePlan(this.input.value);
    } catch {
      this.setStatus('plans.invalid');
      return;
    }
    this.viewer.open(clip, planLabel(clip), planMeta(clip), {
      paste: () => {
        void this.importCode().then((ok) => {
          if (!ok) return;
          this.close();
          this.actions.paste(0);
        });
      },
      copyCode: async () => writeClipboard(await this.actions.encode(clip)),
    });
  }
}
