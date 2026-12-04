import './styles.css';
import { VERBS, VERB_BY_ID, groupVerbs } from './data/verbs';
import { TOYS } from './toys';
import { showPlay } from './player';

const app = document.getElementById('app')!;
const playable = VERBS.filter((v) => TOYS[v.id]);
let onlyPlayable = false;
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
  const statBody = el('div', 'stat-body', String(playable.length));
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
  head.append(h1, bar);
  page.append(head);

  for (const group of groupVerbs(VERBS)) {
    const rows = group.rows
      .map((r) => ({ ...r, verbs: onlyPlayable ? r.verbs.filter((v) => TOYS[v.id]) : r.verbs }))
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
        if (TOYS[v.id]) {
          const a = el('a', 'verb on', v.label);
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
  const def = verb && TOYS[verb.id];
  if (verb && def) {
    if (!document.querySelector('.stage')) listScroll = window.scrollY;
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
