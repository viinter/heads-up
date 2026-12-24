/* Heads Up — forehead guessing game. Plain script, no build step. */
{
const $ = s => document.querySelector(s);
const app = $('#app');
/* 'quote ~ film' shows the film as a small hint; keyOf ignores the hint when comparing words */
const keyOf = w => String(w).split(' ~ ')[0].toLowerCase();
const face = w => { const [a, ...h] = String(w).split(' ~ '); return esc(a) + (h.length ? `<small class="hintline">${esc(h.join(' ~ '))}</small>` : ''); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const KEY = 'noggin.v1';
const TIMES = [30, 45, 60, 90, 120];
const isArtic = () => S.settings.mode === 'artic';
/* tilt sensitivity: how far to tip (out of ~9.8), how upright to return, how long to hold (ms) */
const SENS = { low: { go: 9.0, back: 2.5, hold: 250, label: 'Low' }, med: { go: 8.3, back: 3, hold: 150, label: 'Medium' }, high: { go: 7, back: 4, hold: 0, label: 'High' } };
const MAX_WORDS = 1500, MAX_LEN = 60;

/* ---------- decks ---------- */
const GROUPS = (window.NOGGIN_DECKS || []).map(g => ({
  group: g.group, icon: g.icon || '📦',
  decks: g.decks.map(d => ({ ...d, words: (Array.isArray(d.words) ? d.words : String(d.words).split('|')).map(w => w.trim()).filter(Boolean) }))
}));
const DECK = {};
GROUPS.forEach(g => g.decks.forEach(d => DECK[d.id] = d));
/* a deck can pull in other decks with includes: [...]; parts() lists the real decks behind it */
function parts(id, seen = new Set()) {
  const d = DECK[id]; if (!d || seen.has(id)) return []; seen.add(id);
  return [id].concat(...(d.includes || []).map(x => parts(x, seen)));
}
Object.values(DECK).forEach(d => {
  const out = [], k = new Set();
  parts(d.id).forEach(p => DECK[p].words.forEach(w => { const l = keyOf(w); if (!k.has(l)) { k.add(l); out.push(w); } }));
  d.all = out;
});

/* ---------- saved state ---------- */
let S = {
  settings: { time: 60, sound: true, vibe: true, tilt: true, swap: false, sign: 0, sens: 'med', mode: 'heads', challenge: false },
  sel: [], lists: [], used: {}, removed: [],
  teams: { n: 1, names: ['Team 1', 'Team 2', 'Team 3', 'Team 4'], scores: [0, 0, 0, 0], turn: 0 }
};
try {
  const d = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (d) S = { ...S, ...d, settings: { ...S.settings, ...d.settings }, teams: { ...S.teams, ...d.teams } };
} catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {} };

const listById = id => S.lists.find(l => l.id === id);
const firstChar = t => { t = String(t || '').trim(); if (!t) return ''; try { return [...new Intl.Segmenter().segment(t)][0].segment; } catch (e) { return [...t][0]; } };
function source(id) {
  if (id.startsWith('L:')) { const l = listById(id.slice(2)); return l && { id, name: l.name, words: l.words }; }
  const d = DECK[id]; return d && { id, name: d.name, words: d.all };
}
S.sel = S.sel.filter(source);

/* ---------- helpers ---------- */
function cleanWords(arr) {
  const seen = new Set(), out = [];
  for (let w of arr) {
    w = String(w).replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
    const k = w.toLowerCase();
    if (w && !seen.has(k)) { seen.add(k); out.push(w); }
    if (out.length >= MAX_WORDS) break;
  }
  return out;
}
const parseWords = t => cleanWords(t.split(/[\n,]+/));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hide'), 2600); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); return; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
  ta.remove(); toast(ok ? 'Copied' : 'Could not copy — press and hold the text to copy it');
}

/* ---------- share links (list packed into the link itself) ---------- */
function b64u(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
async function pack(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (window.CompressionStream) {
    try {
      const st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return 'z' + b64u(new Uint8Array(await new Response(st).arrayBuffer()));
    } catch (e) {}
  }
  return 'p' + b64u(bytes);
}
const normList = o => ({ name: String(o.n || o.name || 'Shared list').slice(0, 60), folder: String(o.f || o.folder || '').slice(0, 40), icon: firstChar(o.i || o.icon), words: cleanWords(Array.isArray(o.w) ? o.w : Array.isArray(o.words) ? o.words : []) });
async function unpackRaw(code) {
  let bytes = unb64u(code.slice(1));
  if (code[0] === 'z') {
    const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(st).arrayBuffer());
  } else if (code[0] !== 'p') throw new Error('bad');
  return JSON.parse(new TextDecoder().decode(bytes));
}
/* turn any backup (link, file or old single-list link) into an array of lists */
function toLists(o) {
  const arr = Array.isArray(o) ? o : Array.isArray(o && o.L) ? o.L : Array.isArray(o && o.lists) ? o.lists : (o && (o.w || o.words)) ? [o] : [];
  return arr.slice(0, 200).map(normList).filter(l => l.words.length);
}
function exportCode() {
  const used = new Set(Object.keys(DECK)), q = t => JSON.stringify(String(t).replace(/"/g, "'"));
  const lines = S.lists.map(l => {
    let base = 'my-' + (l.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'list'), id = base, n = 2;
    while (used.has(id)) id = base + '-' + n++;
    used.add(id);
    return `    { id: ${q(id)}, icon: ${q(l.icon || '📝')}, name: ${q(l.name)}, note: ${q(l.folder || 'My list')},\n      words: ${q(l.words.map(w => w.replace(/\|/g, '/')).join('|'))} },`;
  });
  return `  { group: "My decks", icon: "⭐", decks: [\n${lines.join('\n')}\n  ]},`;
}
async function unpack(code) {
  let bytes = unb64u(code.slice(1));
  if (code[0] === 'z') {
    const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(st).arrayBuffer());
  } else if (code[0] !== 'p') throw new Error('bad');
  const o = JSON.parse(new TextDecoder().decode(bytes));
  if (!o || !Array.isArray(o.w)) throw new Error('bad');
  return { name: String(o.n || 'Shared list').slice(0, 60), folder: String(o.f || '').slice(0, 40), icon: firstChar(o.i), words: cleanWords(o.w) };
}
const baseUrl = () => location.href.split('#')[0];

/* ---------- views ---------- */
let rm = null; /* Set of words ticked for removal, or null when not removing */
let view = 'home', param = null, pending = null, delArm = false, depth = 0;
function go(v, p = null, push = true) {
  view = v; param = p; rm = null;
  if (push) { try { history.pushState({ v, p }, ''); depth++; } catch (e) {} }
  render(); window.scrollTo(0, 0);
}
function back() { if (depth > 0) history.back(); else go('home', null, false); }
addEventListener('popstate', e => {
  depth = Math.max(0, depth - 1);
  if (R) { finish(); return; }
  const st = e.state || { v: 'home' }; go(st.v, st.p, false);
});

const bar = (title, right = '') => `<header class="bar"><button class="icon" data-act="back" aria-label="Back">←</button><h1>${esc(title)}</h1>${right}</header>`;

function poolInfo() {
  const seen = new Set(); let n = 0;
  for (const id of S.sel) { const s = source(id); if (!s) continue; for (const w of s.words) { const k = keyOf(w); if (!seen.has(k)) { seen.add(k); n++; } } }
  return n;
}
function dock() {
  if (!S.mix) return '';
  const n = S.sel.length, w = poolInfo();
  const team = S.teams.n > 1 ? ` · ${esc(S.teams.names[S.teams.turn])} next` : '';
  return `<div class="dock"><div class="in"><div class="sum"><b>${n ? plural(n, 'deck') : 'No decks picked'}</b>${n ? plural(w, 'word') + team : 'Tick one or more to play'}</div><button class="play" data-act="start" ${w < 3 ? 'disabled' : ''}>Play</button></div></div>`;
}

const HEAD_SVG = `<svg viewBox="0 0 230 200" aria-hidden="true"><ellipse cx="120" cy="150" rx="88" ry="78" fill="#f2b27a" stroke="#141414" stroke-width="5"/><path d="M40 120c6-48 46-70 84-70s76 22 82 66c-30-14-60-22-82-22s-56 8-84 26z" fill="#141414"/><rect x="66" y="20" width="110" height="72" rx="12" fill="#141414"/><rect x="74" y="28" width="94" height="56" rx="6" fill="#ff3d7f"/><text x="121" y="63" text-anchor="middle" font-family="Bungee,sans-serif" font-size="17" fill="#fff">LLAMA</text><circle cx="92" cy="150" r="7" fill="#141414"/><circle cx="150" cy="150" r="7" fill="#141414"/><path d="M100 182q22 16 44 0" fill="none" stroke="#141414" stroke-width="5" stroke-linecap="round"/></svg>`;

const mixBtn = () => `<button class="icon" data-act="mix" aria-pressed="${!!S.mix}">${S.mix ? 'Mixing' : 'Mix'}</button>`;
function deckBtn(id, icon, name, small) {
  const inner = `<em class="ic">${esc(icon)}</em><span><b>${esc(name)}</b><small>${small}</small></span>`;
  return S.mix
    ? `<button class="deck" data-act="toggle" data-id="${esc(id)}" aria-pressed="${S.sel.includes(id)}"><span class="box"></span>${inner}</button>`
    : `<button class="deck" data-act="playdeck" data-id="${esc(id)}">${inner}<span class="go" aria-hidden="true">▶</span></button>`;
}
const V = {
  home() {
    const mineSel = S.sel.filter(id => id.startsWith('L:')).length;
    const tiles = [`<button class="tile mine" data-act="lists">${S.mix && mineSel ? `<i class="badge">${mineSel}</i>` : ''}<em class="ic">✏️</em><b>Your lists</b><span>${S.lists.length ? plural(S.lists.length, 'list') : 'Make your own'}</span></button>`]
      .concat(GROUPS.map((g, i) => {
        const picked = g.decks.filter(d => S.sel.includes(d.id)).length;
        return `<button class="tile" data-act="group" data-i="${i}">${S.mix && picked ? `<i class="badge">${picked}</i>` : ''}<em class="ic">${esc(g.icon)}</em><b>${esc(g.group)}</b><span>${plural(g.decks.length, 'deck')}</span></button>`;
      })).join('');
    return `<header class="hero"><div class="top"><div class="modes" role="group" aria-label="Game mode"><button data-act="mode" data-m="heads" aria-pressed="${!isArtic()}">Heads Up</button><button data-act="mode" data-m="artic" aria-pressed="${isArtic()}">Articulate</button></div><span class="sp"></span><button class="icon" data-act="teams" aria-label="Teams"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.3" fill="currentColor"/><circle cx="16.6" cy="9" r="2.7" fill="currentColor"/><path d="M2.5 20c0-3.7 2.9-6.3 6.5-6.3s6.5 2.6 6.5 6.3z" fill="currentColor"/><path d="M16 20c0-2.4-.8-4.3-2-5.5.8-.5 1.7-.8 2.6-.8 2.9 0 4.9 2.3 4.9 6.3z" fill="currentColor"/></svg><span class="lbl">Teams</span></button><button class="icon" data-act="settings" aria-label="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="4.5" stroke-dasharray="3.4 2.5"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg><span class="lbl">Settings</span></button></div><h1>${isArtic() ? 'Articulate' : 'Heads Up'}</h1><p>${isArtic() ? 'Describe the word. Your team shouts the answer.' : 'Phone on your forehead. Friends shout clues.'}</p>${HEAD_SVG}</header>
      <main class="wrap"><h2>Pick a deck</h2><p class="hint">Open a group and tap a deck to play.${S.mix ? ' Mixing is on: tick decks, then tap Play.' : ''}</p><div class="tiles">${tiles}</div>
      <h2>How to play</h2><p class="hint" style="opacity:.9">${isArtic() ? 'Articulate mode: the describer holds the phone so only they can see it, and describes each word without saying it. Tap Got it when your team guesses, or Pass to skip. Switch back to Heads Up in the top corner.' : `Hold the phone sideways on your forehead, screen facing your friends. They describe or act out the word. Tilt down if you got it, up to pass, or tap the right or left side. Turn off your phone's rotation lock first.`}</p></main>${dock()}`;
  },
  group() {
    const g = GROUPS[param]; if (!g) return V.home();
    const all = g.decks.every(d => S.sel.includes(d.id));
    return bar(g.group, mixBtn()) +
      `<main class="wrap">${S.mix ? `<p class="hint">Tick the decks to mix, then tap Play. <button class="link" data-act="all" data-i="${param}">${all ? 'Untick all' : 'Tick all'}</button></p>` : ''}<div class="decks">${g.decks.map(d => {
        const used = parts(d.id).reduce((n, p) => n + (S.used[p] || []).length, 0);
        return `<div class="deckrow">${deckBtn(d.id, d.icon || '🃏', d.name, `${esc(d.note || '')} · ${plural(d.all.length, 'word')}${used ? ` · ${used} played` : ''}`)}</div>`;
      }).join('')}</div>
      <div class="btns"><button class="btn" data-act="resetgroup" data-i="${param}">Reset played words</button></div></main>${dock()}`;
  },
  lists() {
    const folders = {};
    S.lists.forEach(l => (folders[l.folder || ''] = folders[l.folder || ''] || []).push(l));
    const keys = Object.keys(folders).sort((a, b) => a === '' ? -1 : b === '' ? 1 : a.localeCompare(b));
    const body = S.lists.length ? keys.map(f => `${keys.length > 1 || f ? `<div class="folder">${esc(f || 'No folder')}</div>` : ''}<div class="decks">${folders[f].map(l => {
      const id = 'L:' + l.id;
      return `<div class="deckrow">${deckBtn(id, l.icon || '📝', l.name, plural(l.words.length, 'word'))}<button class="mini" data-act="edit" data-id="${esc(l.id)}">Edit</button><button class="mini" data-act="share" data-id="${esc(l.id)}">Share</button></div>`;
    }).join('')}</div>`).join('') : `<div class="empty">No lists yet. Make one with your own words: in-jokes, people you know, anything.</div>`;
    return bar('Your lists', mixBtn()) + `<main class="wrap"><div class="btns" style="margin:0 0 16px"><button class="btn main" data-act="edit">+ New list</button>${S.lists.length ? '<button class="btn" data-act="export">Export</button>' : ''}<label class="btn" style="display:inline-flex;align-items:center;justify-content:center;cursor:pointer">Import file<input type="file" id="f-import" accept=".json,.txt,application/json,text/plain" hidden></label></div>${body}
      <p class="hint" style="margin-top:18px">To add a list a friend shared, just open their link.</p></main>${dock()}`;
  },
  edit() {
    const l = param ? listById(param) : null;
    const folders = [...new Set(S.lists.map(x => x.folder).filter(Boolean))];
    return bar(l ? 'Edit list' : 'New list') + `<main class="wrap">
      <label class="f" for="f-name">Name</label><input type="text" id="f-name" maxlength="60" value="${esc(l ? l.name : '')}" placeholder="e.g. Family in-jokes">
      <label class="f" for="f-icon">Icon (optional)</label><div class="iconpick">${['📝','😂','🎉','👨‍👩‍👧','🎄','🐶','🍔','🎬','⚽','🎤','💼','🏖️','🧙','🦄','🔥','❤️'].map(e => `<button type="button" class="pill" data-act="pickicon" data-e="${e}" aria-pressed="${(l ? l.icon || '📝' : '📝') === e}">${e}</button>`).join('')}<input type="text" id="f-icon" maxlength="8" value="${esc(l ? l.icon || '📝' : '📝')}" aria-label="Or type any emoji" style="width:72px;text-align:center"></div>
      <label class="f" for="f-folder">Folder (optional)</label><input type="text" id="f-folder" maxlength="40" list="folders" value="${esc(l ? l.folder || '' : '')}" placeholder="e.g. Christmas 2026">
      <datalist id="folders">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist>
      <label class="f" for="f-words">Words</label><textarea id="f-words" placeholder="One per line, or separated by commas. You can paste a whole list.">${esc(l ? l.words.join('\n') : '')}</textarea>
      <p class="hint" id="f-count" style="margin-top:6px"></p>
      <div class="btns"><button class="btn main" data-act="savelist">Save</button>${l ? `<button class="btn" data-act="share" data-id="${esc(l.id)}">Share</button><button class="btn warn" data-act="dellist" id="delbtn">Delete</button>` : ''}</div></main>`;
  },
  share() {
    const l = listById(param); if (!l) return V.lists();
    return bar('Share list') + `<main class="wrap"><h2>${esc(l.icon || '📝')} ${esc(l.name)}</h2><p class="hint">${plural(l.words.length, 'word')}. Anyone who opens this link gets a copy of the list on their phone.</p>
      <textarea id="s-link" readonly style="min-height:110px;font-size:14px">Making link…</textarea>
      <div class="btns">${navigator.share ? '<button class="btn main" data-act="sharenative">Share…</button>' : ''}<button class="btn ${navigator.share ? '' : 'main'}" data-act="copylink">Copy link</button><button class="btn" data-act="copywords">Copy words as text</button></div>
      <p class="hint" style="margin-top:14px">Very long lists make very long links. If a link won't send, use "Copy words as text" and your friend can paste them into a new list.</p></main>`;
  },
  export() {
    return bar('Export your lists') + `<main class="wrap"><p class="hint">${plural(S.lists.length, 'list')}, ${plural(S.lists.reduce((n, l) => n + l.words.length, 0), 'word')} in all.</p>
      <h2>Backup link</h2><p class="hint">Opening this link on any phone adds all your lists there. Save it somewhere safe, like a note or an email to yourself.</p>
      <textarea id="x-link" readonly style="min-height:90px;font-size:14px">Making link…</textarea>
      <div class="btns" style="margin-top:10px"><button class="btn main" data-act="xcopylink">Copy link</button>${navigator.share ? '<button class="btn" data-act="xsharelink">Share…</button>' : ''}</div>
      <h2>Backup file</h2><p class="hint">Saves a file you can keep. Bring it back with Import file on the Your lists screen.</p>
      <div class="btns" style="margin-top:0"><button class="btn" data-act="xfile">Download backup file</button></div>
      <h2>Build them into the game</h2><p class="hint">Code for decks.js. On GitHub, paste it on a new line just before the very last line of decks.js (the one that says <code>];</code>). Your lists then appear for everyone, in a group called My decks.</p>
      <textarea id="x-code" readonly style="min-height:160px;font-size:13px;font-family:ui-monospace,monospace">${esc(exportCode())}</textarea>
      <div class="btns" style="margin-top:10px"><button class="btn" data-act="xcopycode">Copy code</button></div></main>`;
  },
  import() {
    if (!pending) return V.home();
    if (pending.multi) return bar('Add lists') + `<main class="wrap"><h2>${plural(pending.multi.length, 'list')} to add</h2>
      <ul class="words">${pending.multi.map(l => `<li>${esc(l.icon || '📝')} ${esc(l.name)}<span>${l.words.length}</span></li>`).join('')}</ul>
      <p class="hint" style="margin-top:12px">Lists you already have with the same name and words are skipped.</p>
      <div class="btns"><button class="btn main" data-act="addimport">Add all</button><button class="btn" data-act="home">No thanks</button></div></main>`;
    return bar('Shared list') + `<main class="wrap"><h2>${esc(pending.icon || '📝')} ${esc(pending.name)}</h2><p class="hint">${plural(pending.words.length, 'word')}${pending.folder ? ' · folder: ' + esc(pending.folder) : ''}</p>
      <ul class="words">${pending.words.slice(0, 12).map(w => `<li>${esc(w)}</li>`).join('')}${pending.words.length > 12 ? `<li>+ ${pending.words.length - 12} more</li>` : ''}</ul>
      <div class="btns"><button class="btn main" data-act="addimport">Add to my lists</button><button class="btn" data-act="home">No thanks</button></div></main>`;
  },
  teams() {
    const t = S.teams;
    return bar('Teams') + `<main class="wrap"><h2>How many teams?</h2><div class="pills">${[1, 2, 3, 4].map(n => `<button class="pill" data-act="teamn" data-n="${n}" aria-pressed="${t.n === n}">${n === 1 ? 'No teams' : n}</button>`).join('')}</div>
      ${t.n > 1 ? `<h2>Names and scores</h2>${Array.from({ length: t.n }, (_, i) => `<div class="teamrow"><input type="text" id="team-${i}" maxlength="24" value="${esc(t.names[i])}" aria-label="Team ${i + 1} name"><b>${t.scores[i]}</b></div>`).join('')}
      <p class="hint">${esc(t.names[t.turn])} plays next.</p>
      <div class="btns"><button class="btn" data-act="endgame">See who's winning</button><button class="btn warn" data-act="resetscores">New game (reset scores)</button></div>` : '<p class="hint" style="margin-top:12px">Just pass the phone around and play for fun.</p>'}</main>${dock()}`;
  },
  settings() {
    const s = S.settings;
    const sw = (k, t, sub) => `<button class="sw" role="switch" data-act="sw" data-k="${k}" aria-checked="${!!s[k]}"><span>${t}${sub ? `<small>${sub}</small>` : ''}</span><i></i></button>`;
    return bar('Settings') + `<main class="wrap"><h2>Round length</h2><div class="pills">${TIMES.map(x => `<button class="pill" data-act="time" data-t="${x}" aria-pressed="${s.time === x}">${x}s</button>`).join('')}</div>
      <h2>Controls</h2>${sw('tilt', 'Tilt controls (Heads Up)', 'Tilt down if you got it, up to pass')}${sw('swap', 'Swap tilt directions', 'If down and up are the wrong way round')}
      <p class="f" style="font-weight:700;margin:14px 0 6px">Tilt sensitivity</p><div class="pills">${Object.entries(SENS).map(([k, v]) => `<button class="pill" data-act="sens" data-s="${k}" aria-pressed="${s.sens === k}">${v.label}</button>`).join('')}</div>
      <p class="hint" style="margin-top:6px">Lower means you have to tip the phone further and hold it there a moment.</p>
      <h2>Sound and feel</h2>${sw('sound', 'Sounds')}${sw('vibe', 'Vibration', isIOS ? 'iPhones don\u2019t allow this in web apps' : '')}
      <h2>Played words</h2><p class="hint">Heads Up remembers words you've had so they don't repeat until a deck runs out.</p>
      <div class="btns" style="margin-top:0"><button class="btn warn" data-act="resetall" id="resetall">Forget all played words</button></div>
      <h2>Removed words</h2><p class="hint">${S.removed.length ? plural(S.removed.length, 'word') + ' won\u2019t come up on this phone.' : 'None. You can remove words from the results screen after a round.'}</p>
      ${S.removed.length ? '<div class="btns" style="margin-top:0"><button class="btn" data-act="removed">See removed words</button></div>' : ''}
      <p class="hint" style="margin-top:24px">This version: ${GROUPS.length} groups · ${Object.keys(DECK).length} decks</p></main>`;
  },
  removed() {
    return bar('Removed words') + `<main class="wrap"><p class="hint">${S.removed.length ? 'Tap Put back to bring a word back into the game.' : 'No removed words.'}</p><ul class="words">${S.removed.map(w => `<li><div>${face(w)}</div><button class="link" data-act="putback" data-w="${esc(w)}">Put back</button></li>`).join('')}</ul></main>`;
  },
  tilt() {
    if (param === 'first') return bar('Quick tilt test') + `<main class="wrap"><p class="hint" style="margin-top:4px">First game on this phone. Phones report tilt differently, so this checks which way is down. It takes 10 seconds and only happens once.</p><p class="step" id="t-step">Hold the phone sideways on your forehead, screen facing out.</p><p class="hint" id="t-sub">Starting the motion sensor…</p><div class="meter"><span id="t-dot"></span></div>
      <div class="btns"><button class="btn" data-act="tiltrestart">Start again</button><button class="btn main" data-act="tiltplay">Play</button></div><div class="btns" style="margin-top:8px"><button class="btn" data-act="tiltoff">Skip, use tapping only</button></div></main>`;
    return bar('Test tilt') + `<main class="wrap"><p class="step" id="t-step">Hold the phone sideways on your forehead, screen facing out.</p><p class="hint" id="t-sub">Starting the motion sensor…</p><div class="meter"><span id="t-dot"></span></div>
      <div class="btns"><button class="btn" data-act="tiltrestart">Start again</button><button class="btn main" data-act="back">Done</button></div></main>`;
  },
  words() {
    const d = DECK[param]; if (!d) return V.home();
    const used = new Set(S.used[d.id] || []);
    return bar(d.name) + `<main class="wrap"><p class="hint">${esc(d.icon || '')} ${plural(d.words.length, 'word')}${used.size ? ` · ${used.size} played (crossed out). They come back once the deck runs low.` : ''}</p>
      <ul class="words">${d.words.map(w => `<li class="${used.has(w) ? 'n' : ''}">${esc(w)}</li>`).join('')}</ul></main>`;
  },
  results() {
    const r = lastRound; if (!r) return V.home();
    const pts = r.log.filter(x => x.ok).length, t = S.teams;
    return `<header class="big"><div class="n">${pts}</div><p>${r.team != null ? esc(t.names[r.team]) + ' · ' : ''}correct · ${r.log.filter(x => !x.ok && !x.missed).length} passed</p></header>
      <main class="wrap" style="padding-bottom:40px">${t.n > 1 ? `<div class="board">${Array.from({ length: t.n }, (_, i) => `<div class="${i === t.turn ? 'now' : ''}">${esc(t.names[i])}<b>${t.scores[i]}</b></div>`).join('')}</div>` : ''}
      ${r.reshuffled ? '<p class="note">You\u2019d played nearly every word in these decks, so they\u2019ve been reshuffled and words may repeat.</p>' : ''}
      <h2>${rm ? 'Remove words' : 'This round'}</h2>${rm ? `<p class="hint">Tap the words you never want to see again, then confirm.</p><div class="words">${[...new Set(r.log.map(x => x.w))].map(w => `<button class="rmw" data-act="rmpick" data-w="${esc(w)}" aria-pressed="${rm.has(w)}"><div>${face(w)}</div><span>${rm.has(w) ? 'Remove' : ''}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" data-act="rmcancel">Cancel</button><button class="btn warn" data-act="rmgo" ${rm.size ? '' : 'disabled'}>${rm.size ? 'Remove ' + plural(rm.size, 'word') : 'No words picked'}</button></div></main>` : `<ul class="words">${r.log.length ? r.log.map(x => `<li class="${x.ok ? 'y' : x.missed ? 'm' : 'n'}"><div>${face(x.w)}</div><span>${x.ok ? '✓' : x.missed ? 'Time up' : '✗'}</span></li>`).join('') : '<li>No words played</li>'}</ul>
      <div class="btns"><button class="btn" data-act="home">Menu</button>${t.n > 1 ? '<button class="btn" data-act="endgame">End game</button>' : ''}<button class="btn main" data-act="again">${t.n > 1 ? esc(t.names[t.turn]) + '\u2019s turn' : 'Play again'}</button></div>${r.log.some(x => !S.removed.includes(x.w)) ? '<p style="margin-top:28px;text-align:center"><button class="link" style="min-height:44px" data-act="rmstart">Remove words\u2026</button></p>' : ''}</main>`}`;
  },
  winner() {
    const t = S.teams, order = Array.from({ length: t.n }, (_, i) => i).sort((a, b) => t.scores[b] - t.scores[a]);
    const top = t.scores[order[0]], winners = order.filter(i => t.scores[i] === top);
    const title = winners.length > 1 ? 'It\u2019s a draw!' : esc(t.names[winners[0]]) + ' win!';
    return `<header class="big"><div class="n" style="font-size:clamp(40px,11vw,72px)">${title}</div><p>${top} points</p></header>
      <main class="wrap" style="padding-bottom:40px"><div class="board">${order.map(i => `<div class="${winners.includes(i) ? 'now' : ''}">${esc(t.names[i])}<b>${t.scores[i]}</b></div>`).join('')}</div>
      <div class="btns"><button class="btn" data-act="home">Menu</button><button class="btn main" data-act="newgame">New game</button></div></main>`;
  }
};

function render() {
  delArm = false;
  app.innerHTML = (V[view] || V.home)();
  if (view === 'edit') { const c = () => { const n = parseWords($('#f-words').value).length; $('#f-count').textContent = plural(n, 'word'); }; $('#f-words').addEventListener('input', c); c(); }
  if (view === 'share') makeLink();
  if (view === 'export') (async () => { let link = ''; try { link = baseUrl() + '#lists=' + await pack({ L: S.lists.map(l => ({ n: l.name, f: l.folder || '', i: l.icon || '', w: l.words })) }); } catch (e) {} const t = $('#x-link'); if (t) t.value = link || 'Could not make a link. Use the backup file instead.'; })();
  if (view === 'lists') { const f = $('#f-import'); if (f) f.addEventListener('change', async () => {
    const file = f.files && f.files[0]; if (!file) return;
    let multi = [];
    try { multi = toLists(JSON.parse(await file.text())); } catch (e) {}
    if (!multi.length) return toast('That file doesn\u2019t have any lists in it');
    pending = { multi }; go('import');
  }); }
  if (view === 'tilt') startTiltCheck();
}

let shareLink = '';
async function makeLink() {
  const l = listById(param); if (!l) return;
  try { shareLink = baseUrl() + '#list=' + await pack({ n: l.name, f: l.folder || '', i: l.icon || '', w: l.words }); }
  catch (e) { shareLink = ''; }
  const ta = $('#s-link'); if (ta) ta.value = shareLink || 'Could not make a link. Use "Copy words as text" instead.';
}

/* ---------- clicks ---------- */
app.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'back') return back();
  if (a === 'home') return go('home');
  if (['lists', 'teams', 'settings'].includes(a)) return go(a);
  if (a === 'group') return go('group', +b.dataset.i);
  if (a === 'toggle') {
    const id = b.dataset.id, i = S.sel.indexOf(id);
    i < 0 ? S.sel.push(id) : S.sel.splice(i, 1); save(); return render();
  }
  if (a === 'all') {
    const g = GROUPS[+b.dataset.i], all = g.decks.every(d => S.sel.includes(d.id));
    g.decks.forEach(d => { const i = S.sel.indexOf(d.id); if (all && i >= 0) S.sel.splice(i, 1); if (!all && i < 0) S.sel.push(d.id); });
    save(); return render();
  }
  if (a === 'resetgroup') { GROUPS[+b.dataset.i].decks.forEach(d => parts(d.id).forEach(p => delete S.used[p])); save(); toast('Played words reset'); return render(); }
  if (a === 'edit') return go('edit', b.dataset.id || null);
  if (a === 'savelist') {
    const icon = firstChar($('#f-icon').value) || '📝';
    const name = $('#f-name').value.trim().slice(0, 60), folder = $('#f-folder').value.trim().slice(0, 40), words = parseWords($('#f-words').value);
    if (!name) { toast('Give your list a name'); return $('#f-name').focus(); }
    if (words.length < 3) { toast('Add at least 3 words'); return $('#f-words').focus(); }
    let l = param && listById(param);
    if (l) Object.assign(l, { name, folder, words, icon });
    else { l = { id: newId(), name, folder, words, icon }; S.lists.push(l); S.sel.push('L:' + l.id); }
    S.used['L:' + l.id] = (S.used['L:' + l.id] || []).filter(w => words.includes(w));
    save(); toast('Saved'); return back();
  }
  if (a === 'dellist') {
    if (!delArm) { delArm = true; b.textContent = 'Tap again to delete'; return; }
    S.lists = S.lists.filter(l => l.id !== param); S.sel = S.sel.filter(id => id !== 'L:' + param); delete S.used['L:' + param];
    save(); toast('List deleted'); return back();
  }
  if (a === 'share') return go('share', b.dataset.id);
  if (a === 'pickicon') { $('#f-icon').value = b.dataset.e; app.querySelectorAll('[data-act=pickicon]').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
  if (a === 'words') return go('words', b.dataset.id);

  if (a === 'copylink') { if (shareLink) copy(shareLink); return; }
  if (a === 'copywords') { const l = listById(param); if (l) copy(l.words.join('\n')); return; }
  if (a === 'sharenative') {
    const l = listById(param); if (!l || !shareLink) return;
    try { await navigator.share({ title: 'Heads Up list: ' + l.name, text: `Play my "${l.name}" list in Heads Up:`, url: shareLink }); } catch (e) {}
    return;
  }
  if (a === 'addimport' && pending && pending.multi) {
    const have = new Set(S.lists.map(l => l.name + '|' + l.words.join('|')));
    let n = 0;
    for (const p of pending.multi) {
      if (have.has(p.name + '|' + p.words.join('|'))) continue;
      S.lists.push({ id: newId(), name: p.name, folder: p.folder, icon: p.icon || '📝', words: p.words }); n++;
    }
    pending = null; save(); toast(n ? plural(n, 'list') + ' added' : 'You already have all of these'); return go('lists');
  }
  if (a === 'export') return go('export');
  if (a === 'xcopylink') { const t = $('#x-link'); if (t && t.value.startsWith('http')) copy(t.value); return; }
  if (a === 'xsharelink') { const t = $('#x-link'); if (t && t.value.startsWith('http')) { try { await navigator.share({ title: 'My Heads Up lists', url: t.value }); } catch (e) {} } return; }
  if (a === 'xcopycode') return copy(exportCode());
  if (a === 'xfile') {
    const data = JSON.stringify({ app: 'heads-up', lists: S.lists.map(l => ({ name: l.name, folder: l.folder || '', icon: l.icon || '', words: l.words })) }, null, 1);
    try {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const el = document.createElement('a'); el.href = url; el.download = 'heads-up-lists.json'; document.body.appendChild(el); el.click(); el.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Backup file saved');
    } catch (e) { toast('Could not save a file here. Use the backup link instead.'); }
    return;
  }
  if (a === 'addimport') {
    if (!pending) return go('home');
    const l = { id: newId(), name: pending.name, folder: pending.folder, icon: pending.icon || '📝', words: pending.words };
    S.lists.push(l); S.sel.push('L:' + l.id); pending = null; save(); toast('List added'); return go('lists');
  }
  if (a === 'teamn') {
    const n = +b.dataset.n; readTeamNames(); S.teams.n = n; if (S.teams.turn >= n) S.teams.turn = 0; save(); return render();
  }
  if (a === 'resetscores' || a === 'newgame') { readTeamNames(); S.teams.scores = [0, 0, 0, 0]; S.teams.turn = 0; save(); toast('Scores reset'); return go(a === 'newgame' ? 'home' : 'teams'); }
  if (a === 'endgame') { readTeamNames(); save(); return go('winner'); }
  if (a === 'sens') { S.settings.sens = b.dataset.s; save(); return render(); }
  if (a === 'time') { S.settings.time = +b.dataset.t; save(); return render(); }
  if (a === 'sw') { const k = b.dataset.k; S.settings[k] = !S.settings[k]; save(); return render(); }
  if (a === 'tiltcheck') return go('tilt');
  if (a === 'tiltrestart') return startTiltCheck();
  if (a === 'removed') return go('removed');
  if (a === 'putback') { S.removed = S.removed.filter(w => w !== b.dataset.w); save(); toast('Word put back'); return render(); }
  if (a === 'rmstart') { rm = new Set(); return render(); }
  if (a === 'rmcancel') { rm = null; return render(); }
  if (a === 'rmpick' && rm) { const w = b.dataset.w; rm.has(w) ? rm.delete(w) : rm.add(w); return render(); }
  if (a === 'rmgo' && rm && rm.size) {
    const n = rm.size; S.removed = [...new Set([...S.removed, ...rm])]; rm = null; save();
    toast(plural(n, 'word') + ' removed. Undo in Settings'); return render();
  }
  if (a === 'resetall') {
    if (!delArm) { delArm = true; b.textContent = 'Tap again to forget'; return; }
    S.used = {}; save(); toast('All decks are fresh again'); delArm = false; return render();
  }
  if (a === 'start') return startRound(S.sel);
  if (a === 'playdeck') return startRound([b.dataset.id]);
  if (a === 'again') return startRound(lastRound ? lastRound.ids : S.sel);
  if (a === 'mode') { S.settings.mode = b.dataset.m; save(); return render(); }
  if (a === 'mix') { S.mix = !S.mix; save(); toast(S.mix ? 'Mixing on: tick decks, then tap Play' : 'Mixing off: tap a deck to play'); return render(); }
});
app.addEventListener('input', e => { if (e.target.id && e.target.id.startsWith('team-')) { readTeamNames(); save(); } });
function readTeamNames() {
  for (let i = 0; i < 4; i++) { const el = document.getElementById('team-' + i); if (el) S.teams.names[i] = el.value.trim().slice(0, 24) || 'Team ' + (i + 1); }
}

/* ---------- sound, vibration, screen ---------- */
let actx = null;
function tone(f, d, type = 'square') {
  if (!S.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(.09, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + d);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
  } catch (e) {}
}
const buzz = p => { if (S.settings.vibe) try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
let wake = null;
async function screenOn(landscape = true) {
  try { const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
  if (landscape) { try { await screen.orientation.lock('landscape'); } catch (e) {} }
  try { wake = await navigator.wakeLock.request('screen'); } catch (e) {}
}
function screenOff() {
  try { screen.orientation.unlock(); } catch (e) {}
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  try { wake && wake.release(); } catch (e) {} wake = null;
}
document.addEventListener('visibilitychange', async () => { if (R && document.visibilityState === 'visible' && !wake) { try { wake = await navigator.wakeLock.request('screen'); } catch (e) {} } });

/* ---------- motion ---------- */
let motionOn = false, motionSeen = false, motionHandler = null, smooth = 0;
async function askMotion() {
  if (motionOn) return true;
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      if (await DeviceMotionEvent.requestPermission() !== 'granted') return false;
    }
    addEventListener('devicemotion', e => {
      const g = e.accelerationIncludingGravity; if (!g || g.z == null) return;
      motionSeen = true; smooth = smooth * .55 + g.z * .45;
      motionHandler && motionHandler(smooth);
    });
    motionOn = true; return true;
  } catch (e) { return false; }
}
/* normalised: negative = screen tipped toward the floor ("down") */
const baseSign = () => (isIOS ? -1 : 1);
const norm = raw => raw * baseSign() * (S.settings.swap ? -1 : 1);

let tc = null;
async function startTiltCheck() {
  const step = $('#t-step'), sub = $('#t-sub'), dot = $('#t-dot');
  if (!step) return;
  tc = { stage: 'neutral' };
  step.textContent = 'Hold the phone sideways on your forehead, screen facing out.'; sub.textContent = 'Starting the motion sensor…';
  const ok = await askMotion();
  if (!ok) { sub.textContent = 'Motion access was refused. Tilt won\u2019t work, so use tapping instead.'; return; }
  setTimeout(() => { if (!motionSeen && view === 'tilt') sub.textContent = 'No motion data from this browser. This happens inside some apps and on pages that aren\u2019t https. Tapping still works.'; }, 2500);
  motionHandler = raw => {
    if (view !== 'tilt' || !tc) return;
    const d = $('#t-dot'); if (d) d.style.left = (50 + Math.max(-1, Math.min(1, norm(raw) / 10)) * 45) + '%';
    const s = $('#t-step'), u = $('#t-sub'); if (!s) return;
    if (tc.stage === 'neutral') { u.textContent = 'Keep it upright…'; if (Math.abs(raw) < 3) { tc.stage = 'down'; s.textContent = 'Now nod: tilt the phone DOWN (screen to the floor).'; u.textContent = ''; } }
    else if (tc.stage === 'down' && Math.abs(raw) > 7) {
      S.settings.sign = raw < 0 ? 1 : -1; S.settings.swap = false; save();
      tc.stage = 'back'; s.textContent = 'Got it. Back to upright…'; tone(990, .1);
    }
    else if (tc.stage === 'back' && Math.abs(raw) < 3) { tc.stage = 'up'; s.textContent = 'Now tilt it UP (screen to the ceiling).'; }
    else if (tc.stage === 'up' && norm(raw) > 7) { tc.stage = 'done'; s.textContent = 'Tilt is working!'; u.textContent = param === 'first' ? 'Down = got it, up = pass. Tap Play when you\u2019re ready.' : 'Down = got it, up = pass. Saved for next time.'; tone(1320, .15); buzz(80); }
  };
}

/* ---------- a round ---------- */
let R = null, lastRound = null, tick = null;
function buildPool(ids) {
  const seen = new Set(S.removed.map(keyOf)), all = [], srcs = new Set();
  for (const id of ids) {
    const real = id.startsWith('L:') ? [id] : parts(id);
    for (const p of real) {
      const s = p.startsWith('L:') ? source(p) : DECK[p]; if (!s) continue; srcs.add(p);
      for (const w of s.words) { const k = keyOf(w); if (!seen.has(k)) { seen.add(k); all.push({ w, src: p }); } }
    }
  }
  let fresh = all.filter(x => !(S.used[x.src] || []).includes(x.w)), reshuffled = false;
  if (fresh.length < Math.min(15, all.length)) { srcs.forEach(id => delete S.used[id]); fresh = all; reshuffled = true; save(); }
  return { items: shuffle(fresh), reshuffled, all };
}
const pE = $('#play'), pW = $('#pword'), pC = $('#pcount'), pT = $('#ptime'), pI = $('#pinfo');

async function startRound(ids) {
  ids = (ids || []).filter(source);
  const pool = buildPool(ids);
  if (pool.all.length < 3) return toast(ids.length ? 'Too few words left. Put some back in Settings, Removed words' : S.mix ? 'Tick at least one deck first' : 'Pick a deck first');
  tone(440, .04);
  const artic = isArtic();
  const motionP = S.settings.tilt && !artic ? askMotion() : Promise.resolve(false);
  R = { artic, ids, items: pool.items, i: 0, log: [], phase: 'ready', team: S.teams.n > 1 ? S.teams.turn : null, reshuffled: pool.reshuffled, all: pool.all, armed: false, lock: false };
  pE.classList.remove('hide', 'ok', 'no'); document.body.style.overflow = 'hidden';
  pT.textContent = S.settings.time; pT.classList.remove('hurry'); pW.classList.add('hide'); pC.classList.remove('hide');
  const one = ids.length === 1 ? source(ids[0]) : null, icon = one ? (ids[0].startsWith('L:') ? (listById(ids[0].slice(2)) || {}).icon || '📝' : DECK[ids[0]].icon) : '🎲';
  pE.classList.add('rdy'); pE.classList.toggle('artic', artic);
  $('#ppass').textContent = artic ? 'Pass' : '\u2190 Pass'; $('#phit').textContent = artic ? 'Got it \u2713' : 'Got it \u2192';
  R.readyHTML = `<i class="rdy-ic">${esc(icon)}</i><strong>${esc(one ? one.name : plural(ids.length, 'deck') + ' mixed')}</strong><span>${R.team != null ? esc(S.teams.names[R.team]) + '\u2019s turn · ' : ''}${artic ? 'Describer: hold the phone so only you can see it' : 'Hold the phone on your forehead'}</span><em>Tap anywhere to start</em>`;
  pC.innerHTML = R.readyHTML;
  const tag = (R.team != null ? S.teams.names[R.team] + ' · ' : '') + (artic ? 'Articulate' : 'Tap mode');
  pI.textContent = tag;
  screenOn(!artic);
  motionHandler = raw => {
    if (!R) return;
    if (R.artic) return;
    if (S.settings.tilt) pI.textContent = (R.team != null ? S.teams.names[R.team] + ' · ' : '') + 'Tilt on';
    if (R.phase !== 'play' || !S.settings.tilt) return;
    const n = norm(raw), c = SENS[S.settings.sens] || SENS.med, now = Date.now();
    if (Math.abs(n) < c.back) { R.armed = true; R.tip = null; return; }
    if (!R.armed || R.lock) return;
    const dir = n < -c.go ? 'down' : n > c.go ? 'up' : null;
    if (!dir) { R.tip = null; return; }
    if (!R.tip || R.tip.dir !== dir) R.tip = { dir, at: now };
    if (now - R.tip.at >= c.hold) { R.armed = false; R.tip = null; mark(dir === 'down'); }
  };
  motionP.catch(() => {});
}
function countdown() {
  R.phase = 'count'; pE.classList.remove('rdy'); tone(440, .08);
  let c = 3; pC.innerHTML = '<b>3</b><span>Get ready…</span>';
  R.cd = setInterval(() => {
    c--; if (c > 0) { pC.querySelector('b').textContent = c; tone(440, .08); }
    else { clearInterval(R.cd); tone(880, .15); begin(); }
  }, 1000);
}
pE.addEventListener('click', e => {
  if (!R || e.target.closest('#pend')) return;
  if (R.phase === 'ready') { e.stopPropagation(); e.preventDefault(); countdown(); }
}, true);
function cancelRound() {
  clearInterval(R.cd); pE.classList.remove('rdy'); R = null; motionHandler = null;
  pE.classList.add('hide'); document.body.style.overflow = ''; screenOff();
}
function begin() {
  R.phase = 'play'; R.endAt = Date.now() + S.settings.time * 1000; R.last = S.settings.time;
  pC.classList.add('hide'); pW.classList.remove('hide'); next();
  tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((R.endAt - Date.now()) / 1000));
    if (left !== R.last) {
      R.last = left; pT.textContent = left; pT.classList.toggle('hurry', left <= 5 && left > 0);
      if (left <= 5 && left > 0) { tone(1320, .08); setTimeout(() => tone(1320, .08), 170); buzz(40); }
    }
    if (left <= 0) finish();
  }, 100);
}
function next() {
  if (R.i >= R.items.length) { R.items = shuffle(R.all); R.i = 0; }
  R.cur = R.items[R.i++]; pW.innerHTML = face(R.cur.w); fitWord();
}
/* long words and quotes shrink until they fit the screen */
function fitWord() {
  pW.style.fontSize = '';
  const box = pW.parentElement, cs = getComputedStyle(box);
  const room = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (R && R.artic ? 0 : 44);
  let f = parseFloat(getComputedStyle(pW).fontSize);
  while (f > 20 && pW.offsetHeight > room) { f -= 3; pW.style.fontSize = f + 'px'; }
}
addEventListener('resize', () => { if (R && R.phase === 'play') fitWord(); });
function mark(ok) {
  if (!R || R.phase !== 'play' || R.lock) return;
  const cur = R.cur; R.log.push({ w: cur.w, ok });
  const u = S.used[cur.src] = S.used[cur.src] || []; if (!u.includes(cur.w)) u.push(cur.w);
  R.lock = true; pE.classList.add(ok ? 'ok' : 'no'); pW.style.fontSize = ''; pW.textContent = ok ? 'Correct!' : 'Pass';
  ok ? (tone(990, .12), buzz(60)) : (tone(220, .18, 'sawtooth'), buzz([30, 40, 30]));
  if (R.artic) { R.lock = false; next(); setTimeout(() => pE.classList.remove('ok', 'no'), 200); return; }
  const r = R;
  setTimeout(() => { pE.classList.remove('ok', 'no'); r.lock = false; if (R === r && r.phase === 'play') next(); }, 550);
}
function finish() {
  if (!R) return;
  if (R.phase === 'ready' || R.phase === 'count') return cancelRound();
  clearInterval(tick); clearInterval(R.cd);
  /* the word on screen when time ran out (or End was pressed) still goes on the results */
  if (R.phase === 'play' && R.cur && !R.lock) {
    R.log.push({ w: R.cur.w, ok: false, missed: true });
    const u = S.used[R.cur.src] = S.used[R.cur.src] || []; if (!u.includes(R.cur.w)) u.push(R.cur.w);
  }
  R.phase = 'done'; tone(300, .5, 'sawtooth'); buzz(300);
  const pts = R.log.filter(x => x.ok).length;
  if (R.team != null) { S.teams.scores[R.team] += pts; S.teams.turn = (R.team + 1) % S.teams.n; }
  save(); lastRound = R; R = null; motionHandler = null;
  pE.classList.add('hide'); document.body.style.overflow = ''; screenOff();
  if (view === 'tilt') { try { history.replaceState({ v: 'results' }, ''); } catch (e) {} go('results', null, false); } else go('results');
}
$('#phit').addEventListener('click', () => mark(true));
$('#ppass').addEventListener('click', () => mark(false));
$('#pend').addEventListener('click', e => { e.stopPropagation(); finish(); });
addEventListener('keydown', e => {
  if (!R) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); mark(true); }
  else if (e.key === 'ArrowLeft') mark(false);
  else if (e.key === 'Escape') finish();
});

/* ---------- start up ---------- */
async function boot() {
  const h = location.hash;
  if (h.startsWith('#lists=')) {
    let multi = [];
    try { multi = toLists(await unpackRaw(h.slice(7))); } catch (e) { toast('That backup link looks broken'); }
    try { history.replaceState({ v: 'home' }, '', baseUrl()); } catch (e) {}
    if (multi.length) { pending = { multi }; return go('import', null, true); }
  }
  if (h.startsWith('#list=')) {
    try { pending = await unpack(h.slice(6)); } catch (e) { pending = null; toast('That list link looks broken'); }
    try { history.replaceState({ v: 'home' }, '', baseUrl()); } catch (e) {}
    if (pending && pending.words.length) return go('import', null, true);
  }
  try { history.replaceState({ v: 'home' }, ''); } catch (e) {}
  go('home', null, false);
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {}); }
}
