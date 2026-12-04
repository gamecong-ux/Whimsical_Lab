import './styles.css';
import { VERBS, VERB_BY_ID, groupVerbs } from './data/verbs';
import { IN_DEV, TOYS } from './toys';
import { showPlay } from './player';

const app = document.getElementById('app')!;
// Debug mode: the local dev server, or the page opened with ?debug (e.g. a preview build).
const DEBUG = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
// Toys still in development only exist in debug mode.
const hasToy = (id: string) => Boolean(TOYS[id]) && (DEBUG || !IN_DEV.has(id));
let onlyPlayable = false;
let onlyDev = false; // debug: show only the toys in development
const shown = () => VERBS.filter((v) => hasToy(v.id) && (!onlyDev || IN_DEV.has(v.id)));
let stop: (() => void) | null = null;
let listScroll = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showList() {
  app.replaceChildren();
  const page = el('main', 'page');

  const head = el('header', 'head');
  const h1 = el('h1', 'logo');
  h1.setAttribute('aria-label', '動詞玩具 Verb Box');
  const tiles = el('span', 'logo-tiles');
  for (const ch of '動詞玩具') tiles.append(el('span', 'logo-tile', ch));
  h1.append(tiles, el('span', 'logo-en', 'VERB BOX'));
  const bar = el('div', 'head-bar');
  const stat = el('div', 'stat block');
  const statBody = el('div', 'stat-body', String(VERBS.filter((v) => hasToy(v.id) && !IN_DEV.has(v.id)).length));
  statBody.append(el('small', undefined, `/ ${VERBS.length}`));
  stat.append(el('span', 'label-bar', 'あそべる'), statBody);
  const lead = el('div', 'lead-box block');
  lead.append(el('span', 'label-bar', 'あそびかた'), el('p', undefined, '動詞をひとつ選んで、さわってみる。'));
  const toggle = el('button', 'btn-block', onlyPlayable ? 'すべて表示' : '遊べるものだけ');
  toggle.setAttribute('aria-pressed', String(onlyPlayable));
  toggle.addEventListener('click', () => {
    onlyPlayable = !onlyPlayable;
    showList();
  });
  bar.append(stat, lead, toggle);
  if (DEBUG) {
    const dev = el('button', 'btn-block debug', onlyDev ? `開発中だけ：ON（${IN_DEV.size}）` : `開発中だけ（${IN_DEV.size}）`);
    dev.setAttribute('aria-pressed', String(onlyDev));
    dev.title = 'デバッグ用：開発中のおもちゃだけを表示';
    dev.addEventListener('click', () => {
      onlyDev = !onlyDev;
      showList();
    });
    bar.append(dev);
  }
  head.append(h1, bar);
  page.append(head);

  const list = shown();
  if (onlyDev && !list.length) page.append(el('p', 'empty block', '開発中のおもちゃはありません。'));
  for (const group of groupVerbs(VERBS)) {
    const rows = group.rows
      .map((r) => ({ ...r, verbs: onlyDev || onlyPlayable ? r.verbs.filter((v) => list.includes(v)) : r.verbs }))
      .filter((r) => r.verbs.length);
    if (!rows.length) continue;
    const sec = el('section', 'group block');
    sec.append(el('h2', 'group-title label-bar', group.major));
    const body = el('div', 'group-body');
    for (const row of rows) {
      const line = el('div', 'row');
      line.append(el('div', 'row-label', row.minor));
      const chips = el('div', 'chips');
      for (const v of row.verbs) {
        if (hasToy(v.id)) {
          const a = el('a', IN_DEV.has(v.id) ? 'verb on dev' : 'verb on', v.label);
          if (IN_DEV.has(v.id)) a.title = '開発中';
          a.href = `#/${encodeURIComponent(v.id)}`;
          chips.append(a);
        } else {
          const s = el('span', 'verb off', v.label);
          s.setAttribute('aria-disabled', 'true');
          chips.append(s);
        }
      }
      line.append(chips);
      body.append(line);
    }
    sec.append(body);
    page.append(sec);
  }
  app.append(page);
  document.title = '動詞玩具 / Verb Box';
}

function route() {
  stop?.();
  stop = null;
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const verb = VERB_BY_ID.get(id);
  const def = verb && hasToy(verb.id) ? TOYS[verb.id] : undefined;
  if (verb && def) {
    if (!document.querySelector('.stage')) listScroll = window.scrollY;
    // Prev/next follow what the list shows (only the toys in development while that filter is on).
    const playable = shown().includes(verb) ? shown() : VERBS.filter((v) => hasToy(v.id));
    const i = playable.indexOf(verb);
    const nav = {
      prev: playable[(i - 1 + playable.length) % playable.length],
      next: playable[(i + 1) % playable.length],
    };
    document.body.classList.add('playing');
    stop = showPlay(app, verb, def, nav);
    document.title = `${verb.label} — 動詞玩具`;
  } else {
    document.body.classList.remove('playing');
    showList();
    window.scrollTo(0, listScroll);
  }
}

window.addEventListener('hashchange', route);
route();
