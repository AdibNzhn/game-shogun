/** Small HTML builders and the patcher that applies them without disturbing the page. */
import { GOODS } from '../game/data';
import type { GoodId, GoodsMap, GameState } from '../game/types';
import { iconUrl } from '../render/icons';
import type { IconId } from '../render/icons';

const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text: string | number): string => String(text).replace(/[&<>"']/g, (c) => MAP[c]);
export const each = <T>(list: readonly T[], make: (item: T, i: number) => string): string => list.map(make).join('');
export const when = (test: unknown, make: () => string): string => (test ? make() : '');
export const num = (n: number): string => (n >= 1e6 ? `${(Math.floor(n / 1e4) / 100).toFixed(2)}m` : n >= 1e5 ? `${Math.floor(n / 1000)}k` : Math.floor(n).toLocaleString('en'));
export const many = (n: number, one: string, more = `${one}s`): string => `${num(n)} ${n === 1 ? one : more}`;

export const icon = (id: IconId, alt = ''): string => `<img class="i" src="${iconUrl(id)}" alt="${esc(alt)}">`;
export const good = (id: GoodId): string => icon(id, GOODS[id].name);

interface ButtonOptions {
  a?: string | number;
  b?: string | number;
  cls?: string;
  /** Why the button cannot be used. It stays focusable and says so when pressed. */
  off?: string | null;
  on?: boolean;
  label?: string;
}
export const button = (act: string, text: string, o: ButtonOptions = {}): string =>
  `<button type="button" class="${o.cls ?? 'btn'}${o.off ? ' off' : ''}" data-act="${act}"${o.a === undefined ? '' : ` data-a="${esc(o.a)}"`}${o.b === undefined ? '' : ` data-b="${esc(o.b)}"`}${
    o.off ? ` aria-disabled="true" title="${esc(o.off)}"` : ''}${o.on === undefined ? '' : ` aria-pressed="${o.on}"`}${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${text}</button>`;

export const meter = (share: number, tone = 'green', label = ''): string =>
  `<span class="meter ${tone}" role="img" aria-label="${esc(label || `${Math.round(share * 100)}%`)}"><i style="width:${Math.round(Math.max(0, Math.min(1, share)) * 100)}%"></i></span>`;

/** A price, with whatever the village lacks marked. */
export function price(s: GameState, p: { coins: number; goods: GoodsMap }): string {
  const parts: string[] = [];
  if (p.coins) parts.push(`<span class="cost${s.coins < p.coins ? ' lack' : ''}">${icon('coins', 'Coins')}${num(p.coins)}</span>`);
  for (const key in p.goods) {
    const g = key as GoodId;
    const need = p.goods[g] as number;
    parts.push(`<span class="cost${s.stock[g] < need ? ' lack' : ''}">${good(g)}${need}</span>`);
  }
  return parts.length ? parts.join('') : '<span class="cost">Free</span>';
}

export const tabs = (act: string, list: readonly (readonly [string, string])[], now: string): string =>
  `<div class="tabs" role="group">${each(list, ([id, name]) => button(act, esc(name), { a: id, cls: 'tab', on: id === now }))}</div>`;

// ---------------------------------------------------------------- patching

const template = document.createElement('template');
const last = new WeakMap<Element, string>();

/**
 * Make `el` contain `html`, touching only what differs. Focus, scroll positions,
 * half-finished clicks and typed text survive, so panels can refresh while in use.
 */
export function render(el: Element, html: string): void {
  if (last.get(el) === html) return;
  last.set(el, html);
  template.innerHTML = html;
  patch(el, template.content);
}

function patch(to: Node, from: Node): void {
  let a = to.firstChild;
  let b = from.firstChild;
  while (b) {
    const next = b.nextSibling;
    if (!a) to.appendChild(b);
    else {
      const after = a.nextSibling;
      if (a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a as Element).id === (b as Element).id) {
        if (a instanceof Element) {
          attributes(a, b as Element);
          patch(a, b);
        } else if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      } else to.replaceChild(b, a);
      a = after;
    }
    b = next;
  }
  while (a) {
    const after: ChildNode | null = a.nextSibling;
    a.remove();
    a = after;
  }
}

function attributes(a: Element, b: Element): void {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}
