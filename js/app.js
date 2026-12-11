import { START_CASH, GO_SALARY, LEVELS, GROUPS, BOARD, INFRA_RENT, ROLES, PLAYER_COLORS, PLAYER_NAMES } from './data.js';
import { AGENT_CARDS, DIRECTIVE_CARDS } from './cards.js';
import { CODEX, ERAS, QUIZ } from './codex.js';

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString() + 'K';
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const SAVE_KEY = 'aol-save-v1';
const BUYABLE = new Set(['prop', 'infra', 'util']);
const LENGTHS = [
  { id: 'quick', label: 'QUICK', rounds: 8, desc: '8 rounds (~25 min). Highest Enterprise Value wins.' },
  { id: 'standard', label: 'STANDARD', rounds: 14, desc: '14 rounds (~45 min). Highest Enterprise Value wins.' },
  { id: 'marathon', label: 'MARATHON', rounds: 24, desc: '24 rounds. Enough time to build a fully governed empire.' },
  { id: 'classic', label: 'CLASSIC', rounds: 0, desc: 'No round limit. Last company standing wins, like the original.' },
];

let S = null; // game state
let busy = false;
let cpuTimer = null;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };
const settings = { sound: store.get('aol-sound') !== 'off' };

/* ---------- Sound (tiny WebAudio arcade bleeps) ---------- */
let actx = null;
function sfx(kind) {
  if (!settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const seq = { step: [[660, .03]], roll: [[220, .05], [330, .05], [440, .05]], buy: [[523, .07], [659, .07], [784, .12]], good: [[659, .07], [880, .12]],
      bad: [[300, .1], [200, .18]], click: [[880, .025]], win: [[523, .1], [659, .1], [784, .1], [1046, .3]], jail: [[400, .12], [300, .12], [200, .25]] }[kind] || [[440, .05]];
    let t = actx.currentTime;
    for (const [f, d] of seq) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d); t += d * .9;
    }
  } catch (e) { /* audio unavailable */ }
}

/* ---------- Modal + toast ---------- */
function modal({ kicker = '', title = '', body = '', g = '', buttons = [{ label: 'CONTINUE', value: true, cls: 'btn-primary' }], wide = false, dismissable = false }) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head" style="--g:${g}">${g ? '<div class="gbar"></div>' : ''}<div class="kicker">${kicker}</div><h2>${title}</h2></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot"></div></div>`;
    const foot = bg.querySelector('.modal-foot');
    const done = (v) => { bg.remove(); resolve(v); };
    buttons.forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.innerHTML = b.label; el.disabled = !!b.disabled;
      el.onclick = () => { sfx('click'); done(b.value); };
      foot.appendChild(el);
    });
    bg.querySelectorAll('[data-choice]').forEach((el) => { el.onclick = () => { if (el.disabled) return; sfx('click'); done(el.dataset.choice); }; });
    if (dismissable) bg.addEventListener('click', (e) => { if (e.target === bg) done(null); });
    root.appendChild(bg);
    const first = foot.querySelector('.btn-primary') || bg.querySelector('[data-choice]');
    if (first) setTimeout(() => first.focus(), 30);
  });
}
function toast(msg, kicker = '') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = (kicker ? `<span class="k">${kicker}</span>` : '') + msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), 3700);
}
function floatText(text, color, anchor) {
  const r = (anchor || $('#board')).getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float'; el.textContent = text; el.style.color = color;
  el.style.left = (r.left + r.width / 2 - 30) + 'px'; el.style.top = (r.top + r.height / 2) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
}
const lessonBox = (txt) => txt ? `<div class="lesson"><span class="k">FIELD NOTE</span>${txt}</div>` : '';
const fxLabel = (c) => {
  const parts = [];
  if (c.cash) parts.push(`<span class="${c.cash > 0 ? 'fx-pos' : 'fx-neg'}">${c.cash > 0 ? '+' : ''}${money(c.cash)}</span>`);
  if (c.vel) parts.push(`<span class="${c.vel > 0 ? 'fx-pos' : 'fx-neg'}">${c.vel > 0 ? '+' : ''}${c.vel} Velocity</span>`);
  if (c.risk) parts.push(`<span class="${c.risk < 0 ? 'fx-pos' : 'fx-neg'}">${c.risk > 0 ? '+' : ''}${c.risk} Exposure</span>`);
  return parts.join(' &middot; ') || 'No immediate effect';
};

/* ---------- Theme / screens ---------- */
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  store.set('aol-theme', t);
  $('#theme-ico').innerHTML = t === 'dark' ? '&#9728;' : '&#9790;';
  $('#theme-lbl').textContent = t === 'dark' ? 'Light' : 'Dark';
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}

/* ---------- Codex ---------- */
function unlock(id) {
  if (!id || !S || S.codex.includes(id)) return;
  const entry = CODEX.find((c) => c.id === id);
  if (!entry) return;
  S.codex.push(id);
  $('#codex-count').textContent = S.codex.length;
  toast(`<b>${esc(entry.title)}</b>`, 'CODEX UNLOCKED');
}
function openCodex() {
  const have = S ? S.codex : [];
  const body = `<p class="dim">Every card, incident, and upgrade unlocks a page of the AI Operating Layer playbook. ${have.length}/${CODEX.length} unlocked.</p>
    <div class="codex-grid">${CODEX.map((c) => `<div class="codex-item ${have.includes(c.id) ? '' : 'locked'}"><h4>${esc(c.title)}</h4><p>${esc(c.body)}</p></div>`).join('')}</div>`;
  return modal({ kicker: 'THE LAYER CODEX', title: 'AI Operating Layer Playbook', body, wide: true, dismissable: true, buttons: [{ label: 'CLOSE', value: true, cls: 'btn-primary' }] });
}
function openRules() {
  const body = `
  <p><b>You run AI for a company.</b> Roll, move, and fund initiatives across eight districts: Shadow AI, the Tech Stack, Platform Engineering, Agents, Models, Security, AI Governance, and the Operating Model. Rivals who land on your initiatives pay you licensing fees.</p>
  <p><b>Governance upgrades are the houses.</b> Each initiative can be upgraded five times, one per requirement of the AI Operating Layer: <b>Contain</b> the data, <b>Scope</b> the access, <b>Govern</b> the models, <b>Audit</b> everything, and <b>Control</b> the spend. Each level raises the fee rivals pay and lowers your Exposure. You can add one level per initiative per turn (governance is a loop, not a one-off), and governed fees are halved until you own the whole district.</p>
  <p><b>Incidents hit what you didn't govern.</b> Agent Event incidents charge you for every initiative missing the matching requirement. A spreadsheet paste costs you for each initiative without Contain; a runaway agent costs you for each one without Control the spend.</p>
  <p><b>Decisions matter.</b> Board Directives and Agent Events force CTO-level tradeoffs between Budget, Velocity, and Exposure.</p>
  <p><b>Eras.</b> The game moves through the AI maturity curve: Prompting &amp; Assistants, Internal Tooling, then Autonomous at Scale. The risk changes shape, and so do the incidents.</p>
  <p><b>Winning.</b> Enterprise Value = Budget + assets + Velocity x 15 &minus; Exposure x 10, plus bonuses from the final Board Meeting quiz. In Classic mode, the last solvent company wins.</p>
  <p><b>Roles</b>: ${ROLES.map((r) => `<b>${r.name}</b> (${r.desc})`).join(' &middot; ')}</p>
  <p class="dim small">Tips: click any square for details. Upgrade your initiatives from the Govern button or by clicking a square you own. Doubles roll again; three doubles sends you to Incident Review.</p>`;
  return modal({ kicker: 'HOW TO PLAY', title: 'Build the layer. Win the market.', body, wide: true, dismissable: true, buttons: [{ label: 'GOT IT', value: true, cls: 'btn-primary' }] });
}

/* ---------- Setup ---------- */
const setup = {
  count: 4, length: 'standard',
  seats: PLAYER_NAMES.map((n, i) => ({ name: n, role: ROLES[i].id, cpu: i > 0, color: PLAYER_COLORS[i] })),
};
function renderSetup() {
  $('#count-seg').innerHTML = [2, 3, 4, 5, 6].map((n) => `<button data-n="${n}" class="${n === setup.count ? 'on' : ''}">${n}</button>`).join('');
  $('#count-seg').querySelectorAll('button').forEach((b) => (b.onclick = () => { setup.count = +b.dataset.n; sfx('click'); renderSetup(); }));
  $('#length-seg').innerHTML = LENGTHS.map((l) => `<button data-l="${l.id}" class="${l.id === setup.length ? 'on' : ''}">${l.label}</button>`).join('');
  $('#length-seg').querySelectorAll('button').forEach((b) => (b.onclick = () => { setup.length = b.dataset.l; sfx('click'); renderSetup(); }));
  $('#length-desc').textContent = LENGTHS.find((l) => l.id === setup.length).desc;
  const rows = $('#player-rows');
  rows.innerHTML = setup.seats.slice(0, setup.count).map((s, i) => {
    const role = ROLES.find((r) => r.id === s.role);
    return `<div class="prow" data-i="${i}">
      <div class="prow-head"><span class="token big" style="--c:${s.color}">${i + 1}</span>
        <input aria-label="Player ${i + 1} name" maxlength="14" value="${esc(s.name)}" data-f="name" />
      </div>
      <select data-f="role" aria-label="Role">${ROLES.map((r) => `<option value="${r.id}" ${r.id === s.role ? 'selected' : ''}>${r.name}: ${r.perk}</option>`).join('')}</select>
      <div class="perk">${esc(role.desc)}</div>
      <div class="seg"><button data-cpu="0" class="${!s.cpu ? 'on' : ''}">HUMAN</button><button data-cpu="1" class="${s.cpu ? 'on' : ''}">CPU</button></div>
    </div>`;
  }).join('');
  rows.querySelectorAll('.prow').forEach((row) => {
    const s = setup.seats[+row.dataset.i];
    row.querySelector('[data-f=name]').oninput = (e) => (s.name = e.target.value);
    row.querySelector('[data-f=role]').onchange = (e) => { s.role = e.target.value; renderSetup(); };
    row.querySelectorAll('[data-cpu]').forEach((b) => (b.onclick = () => { s.cpu = b.dataset.cpu === '1'; sfx('click'); renderSetup(); }));
  });
}

function newGame() {
  const len = LENGTHS.find((l) => l.id === setup.length);
  const players = setup.seats.slice(0, setup.count).map((s, i) => ({
    id: i, name: (s.name || PLAYER_NAMES[i]).trim().slice(0, 14) || PLAYER_NAMES[i], role: s.role, cpu: s.cpu, color: s.color,
    cash: START_CASH, pos: 0, vel: 0, riskMod: 0, jail: 0, jailFree: 0, out: false, dbl: 0, quiz: 0,
  }));
  const props = {};
  BOARD.forEach((sq, i) => { if (BUYABLE.has(sq.type)) props[i] = { owner: null, level: 0 }; });
  S = {
    v: 1, players, props, cur: 0, round: 1, maxRounds: len.rounds, lengthId: len.id, pot: 0, phase: 'roll', lastRoll: [1, 1],
    decks: { agent: shuffle(AGENT_CARDS.map((_, i) => i)), directive: shuffle(DIRECTIVE_CARDS.map((_, i) => i)) },
    log: [], codex: [], msg: 'Welcome to the AI era. Roll to begin.', era: 1,
  };
  startGameScreen();
  log(`<b>New game</b>: ${players.length} players, ${len.label.toLowerCase()} mode.`);
  unlock('shift');
  save();
  kick();
}

function startGameScreen() {
  showScreen('screen-game');
  buildBoard();
  $('#codex-count').textContent = S.codex.length;
  $('#log').innerHTML = S.log.map((l) => `<li>${l}</li>`).join('');
  render();
}

/* ---------- Board ---------- */
function gridPos(i) {
  if (i <= 10) return { r: 11, c: 11 - i, side: i === 0 || i === 10 ? 'corner' : 'b' };
  if (i <= 20) return { r: 11 - (i - 10), c: 1, side: i === 20 ? 'corner' : 'l' };
  if (i <= 30) return { r: 1, c: 1 + (i - 20), side: i === 30 ? 'corner' : 't' };
  return { r: 1 + (i - 30), c: 11, side: 'r' };
}
const ICONS = { go: '&#9654;', directive: '&#9636;', agent: '&#9889;', tax: '$', jail: '&#9888;', parking: '&#9733;', gotojail: '&#9940;', util: '&#8644;' };
const INFRA_ICONS = { 5: '&#9729;', 15: '&#9638;', 25: '&#9707;', 35: '&#9635;' };
function sqColor(sq) { return sq.group ? GROUPS[sq.group].color : sq.type === 'infra' ? GROUPS.infra.color : sq.type === 'util' ? GROUPS.util.color : ''; }

function buildBoard() {
  const b = $('#board');
  b.innerHTML = '';
  BOARD.forEach((sq, i) => {
    const { r, c, side } = gridPos(i);
    const el = document.createElement('div');
    el.className = `sq side-${side} ${side === 'corner' ? 'corner' : ''}`;
    el.id = 'sq-' + i;
    el.style.gridRow = r; el.style.gridColumn = c;
    const g = sqColor(sq);
    let inner = '';
    if (sq.type === 'prop') inner = `<div class="strip" style="--g:${g}"></div><div class="nm">${esc(sq.name)}</div><div class="pr">${money(sq.price)}</div><div class="pips"></div>`;
    else if (sq.type === 'infra') inner = `<div class="ic">${INFRA_ICONS[i]}</div><div class="nm">${esc(sq.name)}</div><div class="pr">${money(sq.price)}</div>`;
    else if (sq.type === 'util') inner = `<div class="ic">${i === 12 ? '&#9672;' : '&#9673;'}</div><div class="nm">${esc(sq.name)}</div><div class="pr">${money(sq.price)}</div>`;
    else inner = `<div class="ic">${ICONS[sq.type] || ''}</div><div class="nm">${esc(sq.name)}</div>${sq.type === 'tax' ? `<div class="pr">${money(sq.amount)}</div>` : ''}`;
    el.innerHTML = inner + '<div class="toks"></div>';
    el.title = sq.name;
    el.onclick = () => openSquare(i);
    b.appendChild(el);
  });
  const center = document.createElement('div');
  center.className = 'center'; center.id = 'center';
  center.innerHTML = `<div class="era" id="c-era"></div>
    <div class="c-title"><b>AI</b> OPERATING LAYER</div>
    <div class="c-sub" id="c-round"></div>
    <div class="dice"><div class="die" id="die1"></div><div class="die" id="die2"></div></div>
    <div class="c-msg" id="c-msg"></div>
    <div class="mini-stack" aria-label="Your stack"><div>APPLICATION</div><div class="ai"><i class="fill" id="c-fill"></i><span id="c-cov">AI OPERATING LAYER</span></div><div>DATA</div><div>COMPUTE</div></div>`;
  b.appendChild(center);
  drawDie($('#die1'), S.lastRoll[0]); drawDie($('#die2'), S.lastRoll[1]);
  build3D();
}
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function drawDie(el, n) { el.innerHTML = Array.from({ length: 9 }, (_, k) => `<i class="${PIPS[n].includes(k) ? 'on' : ''}"></i>`).join(''); }

function eraOf(round) {
  if (S.maxRounds) { const f = (round - 1) / S.maxRounds; return f < 1 / 3 ? 1 : f < 2 / 3 ? 2 : 3; }
  return round <= 5 ? 1 : round <= 12 ? 2 : 3;
}
function ownedIdx(p, type) { return Object.keys(S.props).map(Number).filter((i) => S.props[i].owner === p.id && (!type || BOARD[i].type === type)); }
function exposure(p) {
  let e = 0;
  for (const i of ownedIdx(p)) e += BOARD[i].type === 'prop' ? 5 - S.props[i].level : 1;
  return Math.max(0, e + p.riskMod);
}
function coverage(p) {
  const ids = ownedIdx(p, 'prop');
  if (!ids.length) return 0;
  return Math.round((ids.reduce((a, i) => a + S.props[i].level, 0) / (ids.length * 5)) * 100);
}
function assets(p) { return ownedIdx(p).reduce((a, i) => a + BOARD[i].price + (BOARD[i].type === 'prop' ? S.props[i].level * GROUPS[BOARD[i].group].house : 0), 0); }
function enterpriseValue(p) { return p.cash + assets(p) + p.vel * 15 - exposure(p) * 10 + p.quiz; }
const cur = () => S.players[S.cur];
const alive = () => S.players.filter((p) => !p.out);

/* ---------- Render ---------- */
function render() {
  if (!S) return;
  S.era = eraOf(S.round);
  BOARD.forEach((sq, i) => {
    const el = document.getElementById('sq-' + i);
    if (!el) return;
    const st = S.props[i];
    const owner = st && st.owner !== null ? S.players[st.owner] : null;
    el.classList.toggle('owned', !!owner);
    el.style.setProperty('--owner', owner ? owner.color : 'transparent');
    el.classList.toggle('governed', !!owner && st.level === 5);
    const pips = el.querySelector('.pips');
    if (pips) pips.innerHTML = owner ? LEVELS.map((_, k) => `<i class="${k < st.level ? 'on' : ''}"></i>`).join('') : '';
    el.querySelector('.toks').innerHTML = S.players.filter((p) => !p.out && p.pos === i)
      .map((p) => `<span class="token ${p.id === S.cur && S.phase !== 'over' ? 'active' : ''}" style="--c:${p.color}" title="${esc(p.name)}">${p.id + 1}</span>`).join('');
  });
  const era = ERAS[S.era - 1];
  $('#c-era').textContent = `ERA ${era.n}: ${era.name.toUpperCase()}`;
  $('#c-era').title = era.tag;
  $('#c-round').textContent = S.maxRounds ? `ROUND ${Math.min(S.round, S.maxRounds)} / ${S.maxRounds}` : `ROUND ${S.round} \u00b7 CLASSIC`;
  $('#c-msg').innerHTML = S.msg;
  const p = cur();
  const cov = coverage(p);
  $('#c-fill').style.width = cov + '%';
  $('#c-cov').textContent = `${p.name.toUpperCase()}'S LAYER: ${cov}% GOVERNED`;
  renderTurnPanel();
  renderPlayers();
  render3D();
}

function renderPlayers() {
  const maxExp = 40;
  $('#players-panel').innerHTML = '<h3 class="mono small">LEADERBOARD &middot; ENTERPRISE VALUE</h3>' +
    S.players.slice().sort((a, b) => (a.out - b.out) || enterpriseValue(b) - enterpriseValue(a)).map((p) => {
      const role = ROLES.find((r) => r.id === p.role);
      const exp = exposure(p);
      const chips = ownedIdx(p).map((i) => `<span class="chip" style="--g:${sqColor(BOARD[i])}" title="${esc(BOARD[i].name)}${BOARD[i].type === 'prop' ? ' (L' + S.props[i].level + ')' : ''}" data-i="${i}" ${BOARD[i].type === 'prop' && S.props[i].level ? `data-l="${S.props[i].level}"` : ''}></span>`).join('');
      return `<div class="pcard ${p.id === S.cur ? 'cur' : ''} ${p.out ? 'out' : ''}">
        <span class="token ${p.out ? 'out' : ''}" style="--c:${p.color}">${p.id + 1}</span>
        <div><div class="pn">${esc(p.name)}${p.cpu ? ' <span class="dim small mono">CPU</span>' : ''}${p.jail ? ' <span class="small">&#9888;</span>' : ''}${p.jailFree ? ' <span class="small" title="Audit Trail pass">&#9636;</span>' : ''}</div><div class="pr2">${role.name.toUpperCase()} &middot; EV ${money(enterpriseValue(p))}</div></div>
        <div class="cash">${p.out ? 'OUT' : money(p.cash)}</div>
        <div class="stats">
          <div class="stat">VELOCITY<b>${p.vel}</b><div class="meter"><i style="width:${Math.min(100, p.vel * 2.5)}%;--c:var(--sky)"></i></div></div>
          <div class="stat">EXPOSURE<b>${exp}</b><div class="meter"><i style="width:${Math.min(100, (exp / maxExp) * 100)}%;--c:var(--ember)"></i></div></div>
          <div class="stat">GOVERNED<b>${coverage(p)}%</b><div class="meter"><i style="width:${coverage(p)}%;--c:var(--purple)"></i></div></div>
        </div>
        <div class="chips">${chips}</div></div>`;
    }).join('');
  $('#players-panel').querySelectorAll('.chip').forEach((c) => (c.onclick = () => openSquare(+c.dataset.i)));
}

function humanTurn() { return S && S.phase !== 'over' && !cur().cpu && !busy; }

function renderTurnPanel() {
  const p = cur();
  const role = ROLES.find((r) => r.id === p.role);
  const tp = $('#turn-panel');
  let actions = '';
  if (S.phase === 'over') {
    actions = `<button class="btn btn-primary" id="a-results">SEE RESULTS</button><button class="btn" id="a-new">NEW GAME</button>`;
  } else if (p.cpu) {
    actions = `<button class="btn btn-primary" disabled>CPU IS THINKING&hellip;</button>`;
  } else if (S.phase === 'roll' && p.jail) {
    actions = `<button class="btn btn-primary" id="a-roll">ROLL FOR DOUBLES</button>
      <button class="btn" id="a-bail" ${p.cash < 50 ? 'disabled' : ''}>PAY $50K</button>
      <button class="btn" id="a-card" ${p.jailFree ? '' : 'disabled'}>USE AUDIT PASS</button>`;
  } else if (S.phase === 'roll') {
    actions = `<button class="btn btn-primary" id="a-roll">${p.dbl ? 'DOUBLES! ROLL AGAIN' : 'ROLL DICE'} &#9858;</button><button class="btn" id="a-govern">GOVERN &#9650;</button><button class="btn" id="a-codex">CODEX</button>`;
  } else if (S.phase === 'post') {
    actions = `<button class="btn btn-primary" id="a-end">END TURN &#9654;</button><button class="btn" id="a-govern">GOVERN &#9650;</button><button class="btn" id="a-codex">CODEX</button>`;
  } else {
    actions = `<button class="btn btn-primary" disabled>&hellip;</button>`;
  }
  const hint = p.cpu ? '' : S.phase === 'post' ? 'Upgrade initiatives with GOVERN before ending your turn. Each level is one requirement of the layer.' :
    p.jail ? 'You are in Incident Review. Roll doubles, pay for the postmortem, or show your audit trail.' : 'Tip: click any square to see its details and fees.';
  tp.innerHTML = `<div class="turn-head"><span class="token big active" style="--c:${p.color}">${p.id + 1}</span>
    <div><div class="who">${esc(p.name)}</div><div class="role">${role.name.toUpperCase()} &middot; ${role.perk.toUpperCase()}</div></div></div>
    <div class="turn-actions">${actions}</div><div class="hint">${hint}</div>`;
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('a-roll', () => humanTurn() && doRoll());
  on('a-end', () => humanTurn() && endTurn());
  on('a-govern', () => humanTurn() && openGovern());
  on('a-codex', openCodex);
  on('a-bail', () => humanTurn() && payBail(p));
  on('a-card', () => humanTurn() && useJailCard(p));
  on('a-results', showResults);
  on('a-new', () => { showScreen('screen-setup'); renderSetup(); });
}

function log(html) {
  S.log.unshift(html);
  S.log = S.log.slice(0, 120);
  const li = document.createElement('li');
  li.innerHTML = html;
  const ol = $('#log');
  if (ol) { ol.prepend(li); while (ol.children.length > 120) ol.lastChild.remove(); }
}
function say(html) { S.msg = html; const el = $('#c-msg'); if (el) el.innerHTML = html; }
function save() { if (S && S.phase !== 'over') { store.set(SAVE_KEY, JSON.stringify(S)); } }
function clearSave() { store.del(SAVE_KEY); }
function loadSave() { try { const s = JSON.parse(store.get(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }

/* ---------- Turn flow ---------- */
function kick() {
  render();
  if (!S || S.phase === 'over' || busy) return;
  if (cur().cpu) { clearTimeout(cpuTimer); cpuTimer = setTimeout(cpuStep, 650); }
}
const stepDelay = () => (cur().cpu ? 70 : 110);

async function doRoll() {
  if (busy || !S || S.phase !== 'roll') return;
  busy = true; S.phase = 'busy'; render();
  const p = cur();
  try {
    if (p.jail && ownsAuditTrailGoverned(p)) {
      p.jail = 0; log(`<b>${esc(p.name)}</b> walked out of Incident Review: the audit trail answered every question.`);
      toast('Your governed Audit Trail answered the postmortem in seconds.', 'RELEASED'); unlock('req-audit');
    }
    const d1 = 1 + Math.floor(Math.random() * 6), d2 = 1 + Math.floor(Math.random() * 6);
    S.lastRoll = [d1, d2];
    sfx('roll');
    const e1 = $('#die1'), e2 = $('#die2');
    e1.classList.remove('roll'); e2.classList.remove('roll'); void e1.offsetWidth;
    e1.classList.add('roll'); e2.classList.add('roll');
    for (let k = 0; k < 6; k++) { drawDie(e1, 1 + Math.floor(Math.random() * 6)); drawDie(e2, 1 + Math.floor(Math.random() * 6)); await sleep(60); }
    drawDie(e1, d1); drawDie(e2, d2);
    setDice3D(d1, d2, true); if (view.mode === "3d") await sleep(550);
    const total = d1 + d2, doubles = d1 === d2;
    log(`<b>${esc(p.name)}</b> rolled ${d1} + ${d2}${doubles ? ' (doubles)' : ''}.`);
    let again = false;
    if (p.jail) {
      if (doubles) { p.jail = 0; say(`${esc(p.name)} rolled doubles and cleared Incident Review.`); await moveBy(p, total); await landOn(p, total); }
      else if (p.jail >= 3) { say(`${esc(p.name)} paid for the postmortem after three turns.`); await charge(p, 50, 'pot'); p.jail = 0; if (!p.out) { await moveBy(p, total); await landOn(p, total); } }
      else { p.jail++; say(`${esc(p.name)} is still in Incident Review.`); }
    } else if (doubles && p.dbl >= 2) {
      say(`Three doubles in a row. ${esc(p.name)} moved too fast and broke something.`); p.dbl = 0; await sendToJail(p);
    } else {
      if (doubles) p.dbl++; else p.dbl = 0;
      await moveBy(p, total);
      await landOn(p, total);
      again = doubles && !p.jail && !p.out;
    }
    if (p.out) { busy = false; S.phase = 'post'; return endTurn(); }
    S.phase = again ? 'roll' : 'post';
  } catch (err) { console.error(err); S.phase = 'post'; }
  busy = false; save(); kick();
}

async function moveBy(p, steps) {
  for (let k = 0; k < steps; k++) {
    p.pos = (p.pos + 1) % 40;
    if (p.pos === 0) passGo(p);
    sfx('step'); render(); hop3D(p);
    await sleep(stepDelay());
  }
  const el = document.getElementById('sq-' + p.pos);
  if (el) { el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl'); }
}
function passGo(p) {
  let amt = GO_SALARY + (p.role === 'cto' ? 50 : 0);
  const governed = ownedIdx(p, 'prop').filter((i) => S.props[i].level === 5).length;
  const lanes = ownedIdx(p, 'prop').filter((i) => S.props[i].level >= 3).length;
  amt += governed * 25;
  p.cash += amt; p.vel += lanes;
  log(`<b>${esc(p.name)}</b> started a new fiscal quarter: +${money(amt)}${governed ? ` (incl. ${money(governed * 25)} return on fully governed initiatives)` : ''}${lanes ? `, +${lanes} Velocity from governed lanes` : ''}.`);
  floatText('+' + money(amt), '#3fbf7f', document.getElementById('sq-0'));
  if (governed) unlock('req-spend');
}
function ownsAuditTrailGoverned(p) { return S.props[31].owner === p.id && S.props[31].level >= 4; }

async function sendToJail(p) {
  p.pos = 10; p.jail = 1; p.dbl = 0; sfx('jail'); render();
  log(`<b>${esc(p.name)}</b> went to Incident Review.`);
  if (!p.cpu) await modal({ kicker: 'INCIDENT REVIEW', title: 'Postmortem in progress', g: 'var(--ember)', body: `<p>You are in Incident Review. Next turn: roll doubles, pay $50K for the postmortem, or use an Audit Trail pass. After three turns you pay automatically.</p>${lessonBox('Own the Audit Trail at Audit level or higher and you walk out automatically. With a record, showing what happened takes seconds.')}` });
  else toast(`${esc(p.name)} went to Incident Review.`, 'INCIDENT');
}
async function payBail(p) { if (p.cash < 50) return; busy = true; await charge(p, 50, 'pot'); p.jail = 0; log(`<b>${esc(p.name)}</b> paid $50K to close the postmortem.`); busy = false; save(); kick(); }
function useJailCard(p) { if (!p.jailFree) return; p.jailFree--; p.jail = 0; log(`<b>${esc(p.name)}</b> showed the audit trail and left Incident Review.`); unlock('req-audit'); save(); kick(); }

async function charge(p, amt, to) {
  amt = Math.round(amt);
  if (amt <= 0 || p.out) return;
  p.cash -= amt;
  if (to === 'pot') S.pot += amt; else if (to && typeof to === 'object') to.cash += amt;
  floatText('-' + money(amt), 'var(--warn)', document.getElementById('sq-' + p.pos));
  render();
  if (p.cash < 0) await raiseFunds(p);
}
function gain(p, amt) { amt = Math.round(amt); p.cash += amt; if (amt) floatText((amt > 0 ? '+' : '') + money(amt), amt > 0 ? '#3fbf7f' : 'var(--warn)', document.getElementById('sq-' + p.pos)); }

async function raiseFunds(p) {
  const sold = [];
  const props = ownedIdx(p).sort((a, b) => (S.props[b].level - S.props[a].level) || BOARD[a].price - BOARD[b].price);
  for (const i of props) {
    while (p.cash < 0 && BOARD[i].type === 'prop' && S.props[i].level > 0) { S.props[i].level--; p.cash += GROUPS[BOARD[i].group].house / 2; sold.push(`a governance level on ${BOARD[i].name}`); }
  }
  for (const i of props) {
    if (p.cash >= 0) break;
    p.cash += BOARD[i].price / 2; S.props[i].owner = null; S.props[i].level = 0; sold.push(BOARD[i].name);
  }
  if (sold.length) log(`<b>${esc(p.name)}</b> liquidated ${sold.length} asset(s) to cover costs.`);
  if (p.cash < 0) {
    p.out = true;
    for (const i of ownedIdx(p)) { S.props[i].owner = null; S.props[i].level = 0; }
    sfx('bad');
    log(`<b>${esc(p.name)}</b> is out of budget. Company acquired.`);
    if (!p.cpu) await modal({ kicker: 'GAME OVER FOR YOU', title: `${esc(p.name)} ran out of budget`, g: 'var(--ember)', body: `<p>Your company was acquired. Ungoverned AI is cheap on day one and expensive every day after.</p>${lessonBox('The cost of building the AI Operating Layer deliberately is a fraction of the cost of building it under pressure, or not at all.')}` });
    else toast(`${esc(p.name)} ran out of budget.`, 'ELIMINATED');
  } else if (sold.length && !p.cpu) {
    toast(`Sold ${sold.length} asset(s) to stay solvent.`, 'LIQUIDATION');
  }
  render();
}

function rentFor(i, dice) {
  const sq = BOARD[i], st = S.props[i], owner = S.players[st.owner];
  if (sq.type === 'infra') return INFRA_RENT[ownedIdx(owner, 'infra').length];
  if (sq.type === 'util') return dice * (ownedIdx(owner, 'util').length === 2 ? 10 : 4);
  let r = sq.rent[st.level];
  const groupIdx = BOARD.map((b, k) => (b.group === sq.group ? k : -1)).filter((k) => k >= 0);
  const full = groupIdx.every((k) => S.props[k].owner === owner.id);
  if (st.level === 0 && full) r *= 2;
  if (st.level > 0 && !full) r = Math.round(r / 2);
  if (owner.role === 'ai' && (sq.group === 'agents' || sq.group === 'models')) r = Math.round(r * 1.25);
  return r;
}

function endTurn() {
  if (busy || !S || S.phase === 'over') return;
  const p = cur();
  p.dbl = 0;
  if (alive().length <= 1) return endGame();
  let n = S.cur;
  do { n = (n + 1) % S.players.length; } while (S.players[n].out);
  if (n <= S.cur) S.round++;
  S.cur = n; S.upgraded = {};
  if (S.maxRounds && S.round > S.maxRounds) return endGame();
  const newEra = eraOf(S.round);
  if (newEra !== S.era) {
    S.era = newEra; const e = ERAS[newEra - 1];
    log(`<b>ERA ${e.n}: ${e.name}</b>. ${e.tag}.`); unlock('maturity');
    toast(`${e.name}: ${e.risk}.`, `ERA ${e.n} BEGINS`); sfx('good');
  }
  S.phase = 'roll';
  const np = cur();
  say(`${esc(np.name)}'s turn${np.jail ? ' (in Incident Review)' : ''}.`);
  save(); kick();
}

/* ---------- Landing ---------- */
const GROUP_CODEX = { shadow: 'fm-nochoice', stack: 'layers', platform: 'ownership', agents: 'maturity', models: 'req-govern', security: 'req-contain', gov: 'req-audit', layer: 'rhythm' };
function rentTable(i) {
  const sq = BOARD[i], st = S.props[i];
  if (sq.type === 'infra') return `<table class="rent-table">${[1, 2, 3, 4].map((n) => `<tr><td>Own ${n} infrastructure site${n > 1 ? 's' : ''}</td><td>${money(INFRA_RENT[n])}</td></tr>`).join('')}</table>`;
  if (sq.type === 'util') return `<table class="rent-table"><tr><td>Own 1 control plane service</td><td>dice x $4K</td></tr><tr><td>Own both</td><td>dice x $10K</td></tr></table>`;
  const rows = [['Ungoverned (double with full district)', sq.rent[0]]].concat(LEVELS.map((l, k) => [`L${k + 1} &middot; ${l.name}`, sq.rent[k + 1]]));
  return `<table class="rent-table">${rows.map((r, k) => `<tr class="${st && st.owner !== null && st.level === k ? 'cur' : ''}"><td>${r[0]}</td><td>${money(r[1])}</td></tr>`).join('')}</table>
    <p class="dim small mono" style="margin-top:8px">Governance upgrade: ${money(GROUPS[sq.group].house)} per level, one level per turn. Governed fees are halved until you own the whole district.</p>`;
}

async function landOn(p, dice) {
  const i = p.pos, sq = BOARD[i];
  say(`${esc(p.name)} landed on <b>${esc(sq.name)}</b>.`);
  render();
  if (BUYABLE.has(sq.type)) {
    const st = S.props[i];
    if (st.owner === null) return offerBuy(p, i);
    if (st.owner === p.id) { say(`${esc(p.name)} checks in on their own <b>${esc(sq.name)}</b>.`); return; }
    const owner = S.players[st.owner];
    const r = rentFor(i, dice);
    log(`<b>${esc(p.name)}</b> paid ${money(r)} to <b>${esc(owner.name)}</b> for ${esc(sq.name)}.`);
    say(`${esc(p.name)} pays ${money(r)} licensing to ${esc(owner.name)}.`);
    sfx('bad');
    if (!p.cpu) await modal({ kicker: 'LICENSING FEE', title: `Pay ${money(r)} to ${esc(owner.name)}`, g: sqColor(sq), body: `<p>${esc(owner.name)} built <b>${esc(sq.name)}</b>${sq.type === 'prop' ? ` to governance level ${st.level}/5` : ''}. You license their playbook.</p>${sq.type === 'prop' && st.level >= 3 ? lessonBox('Governed initiatives earn more. The fast path and the safe path become the same one.') : ''}`, buttons: [{ label: `PAY ${money(r)}`, value: true, cls: 'btn-primary' }] });
    await charge(p, r, owner);
    return;
  }
  switch (sq.type) {
    case 'directive': return drawCard(p, 'directive');
    case 'agent': return drawCard(p, 'agent');
    case 'tax': {
      let amt = sq.amount;
      const gov = ownedIdx(p, 'prop').some((k) => BOARD[k].group === 'gov');
      if (gov) amt /= 2; if (p.role === 'finops') amt /= 2;
      log(`<b>${esc(p.name)}</b> paid ${money(amt)}: ${esc(sq.name)}.`);
      sfx('bad');
      if (!p.cpu) await modal({ kicker: 'SURPRISE BILL', title: sq.name, g: 'var(--ember)', body: `<p>${esc(sq.blurb)}</p><p><b>You pay ${money(amt)}</b>${amt < sq.amount ? ' (discounted by your spend controls)' : ''}. Fines go into the Hackathon pot.</p>${lessonBox(i === 4 ? 'No one chose, so no one can answer. Discover what is running outside the layer, then onboard it.' : 'Agents that run past done spend on every step. Budgets with hard stops turn this into a line item.')}` , buttons: [{ label: `PAY ${money(amt)}`, value: true, cls: 'btn-primary' }] });
      unlock(i === 4 ? 'fm-nochoice' : 'req-spend');
      return charge(p, amt, 'pot');
    }
    case 'parking': {
      const pot = S.pot; S.pot = 0;
      if (pot) { gain(p, pot); sfx('good'); log(`<b>${esc(p.name)}</b> won the Hackathon pot: ${money(pot)}.`); }
      if (!p.cpu) await modal({ kicker: 'HACKATHON', title: pot ? `You won ${money(pot)}!` : 'Hackathon!', g: 'var(--sky)', body: `<p>${pot ? 'Your team shipped a governed agent demo and took the pot of Shadow AI fines.' : 'Great demos, no prize pot yet. Fines from surprise bills fill it up.'}</p>${lessonBox('Freedom builders want. Control enterprises require. Tinkering is safe when the environment is.')}` });
      return;
    }
    case 'gotojail': {
      if (!p.cpu) await modal({ kicker: 'DATA LEAK', title: 'Data escaped the box', g: 'var(--ember)', body: `<p>Data walked out to a tool nobody vetted. Go directly to Incident Review. Do not pass New Fiscal Quarter.</p>${lessonBox('Data goes where it shouldn\'t, and no alarm goes off because nothing looked like an attack.')}` });
      unlock('fm-data');
      return sendToJail(p);
    }
    default: return;
  }
}

async function offerBuy(p, i) {
  const sq = BOARD[i], grp = GROUPS[sq.group || (sq.type === 'infra' ? 'infra' : 'util')];
  const velGain = grp.vel + (p.role === 'vpe' ? 1 : 0);
  let buy;
  if (p.cpu) {
    const reserve = ['agents', 'gov', 'security', 'layer'].includes(sq.group) ? 100 : 160;
    buy = p.cash - sq.price >= reserve;
  } else {
    sfx('click');
    buy = await modal({ kicker: `${grp.name.toUpperCase()} &middot; FOR SALE`, title: esc(sq.name), g: sqColor(sq),
      body: `<p>${esc(sq.blurb)}</p>${rentTable(i)}
        <p class="small mono" style="margin-top:10px">Acquire: <span class="fx-pos">+${velGain} Velocity</span> &middot; <span class="fx-neg">+${sq.type === 'prop' ? 5 : 1} Exposure</span> until governed${sq.type === 'prop' ? '' : ''}</p>`,
      buttons: [{ label: 'PASS', value: false, cls: 'btn-ghost' }, { label: `FUND IT ${money(sq.price)}`, value: true, cls: 'btn-primary', disabled: p.cash < sq.price }] });
  }
  if (!buy || p.cash < sq.price) { log(`<b>${esc(p.name)}</b> passed on ${esc(sq.name)}.`); return; }
  p.cash -= sq.price; S.props[i].owner = p.id; p.vel += velGain;
  sfx('buy'); floatText('-' + money(sq.price), 'var(--warn)', document.getElementById('sq-' + i));
  log(`<b>${esc(p.name)}</b> funded <b>${esc(sq.name)}</b> for ${money(sq.price)}.`);
  say(`${esc(p.name)} funded <b>${esc(sq.name)}</b>.`);
  unlock(GROUP_CODEX[sq.group] || (sq.type === 'infra' ? 'safe' : 'coder'));
  if (sq.group === 'agents' || sq.group === 'shadow') unlock('everyone');
  render();
}

/* ---------- Cards ---------- */
function draw(deckName) {
  const deck = S.decks[deckName];
  const src = deckName === 'agent' ? AGENT_CARDS : DIRECTIVE_CARDS;
  let idx = deck.shift();
  // Era weighting: incidents from another era go to the bottom once.
  if (src[idx].kind === 'incident' && src[idx].era !== S.era && Math.random() < 0.6) { deck.push(idx); idx = deck.shift(); }
  deck.push(idx);
  return src[idx];
}
const REQ_LEVEL = { contain: 1, scope: 2, govern: 3, audit: 4, spend: 5 };
function meetsReq(p, key) {
  if (key === 'auditAny') return ownedIdx(p, 'prop').some((i) => S.props[i].level >= 4);
  if (key === 'airgap') return S.props[25].owner === p.id || S.props[23].owner === p.id;
  return true;
}
function applyFx(p, c) {
  if (c.cash) gain(p, c.cash);
  if (c.vel) p.vel = Math.max(0, p.vel + c.vel);
  if (c.risk) p.riskMod += c.risk;
  render();
}

async function drawCard(p, deckName) {
  const card = draw(deckName);
  const kicker = deckName === 'agent' ? '&#9889; AGENT EVENT' : '&#9636; BOARD DIRECTIVE';
  const g = deckName === 'agent' ? 'var(--ember)' : 'var(--purple)';
  sfx(card.kind === 'incident' ? 'bad' : 'click');
  log(`<b>${esc(p.name)}</b> drew <i>${esc(card.title)}</i>.`);
  if (card.kind === 'incident') return resolveIncident(p, card, kicker, g);
  if (card.kind === 'choice') return resolveChoice(p, card, kicker, g);
  return resolveEvent(p, card, kicker, g);
}

async function resolveIncident(p, card, kicker, g) {
  const need = REQ_LEVEL[card.mode];
  const lvl = LEVELS[need - 1];
  const exposed = ownedIdx(p, 'prop').filter((i) => S.props[i].level < need);
  let loss = exposed.length * card.per + Math.max(0, p.riskMod) * 10;
  if (p.role === 'ciso') loss = Math.round(loss / 2);
  unlock(card.codex); unlock('req-' + card.mode);
  const list = exposed.length ? `<p class="small">Initiatives missing <b>${lvl.name}</b>: ${exposed.map((i) => esc(BOARD[i].name)).join(', ')} (${money(card.per)} each).</p>` : `<p class="small fx-pos">None of your initiatives were missing <b>${lvl.name}</b>.</p>`;
  const riskLine = p.riskMod > 0 ? `<p class="small">Accumulated decision risk adds ${money(p.riskMod * 10)}.</p>` : '';
  if (!p.cpu) {
    await modal({ kicker: kicker + ' &middot; INCIDENT', title: esc(card.title), g, body: `<p>${esc(card.text)}</p>${list}${riskLine}<p><b>${loss ? 'Total damage: ' + money(loss) : 'No damage. Your layer held.'}</b>${p.role === 'ciso' && loss ? ' (halved by Blast Radius)' : ''}</p>${lessonBox(card.lesson)}`,
      buttons: [{ label: loss ? `ABSORB ${money(loss)}` : 'THE LAYER HELD', value: true, cls: 'btn-primary' }] });
  } else {
    toast(`${esc(p.name)}: ${esc(card.title)} ${loss ? '&minus;' + money(loss) : '(layer held)'}`, 'INCIDENT'); await sleep(700);
  }
  if (loss) { log(`<b>${esc(p.name)}</b> lost ${money(loss)} to <i>${esc(card.title)}</i>.`); await charge(p, loss, 'pot'); }
  else { sfx('good'); log(`<b>${esc(p.name)}</b>'s layer held against <i>${esc(card.title)}</i>.`); }
}

async function resolveChoice(p, card, kicker, g) {
  unlock(card.codex);
  const opts = card.choices.map((c, k) => ({ ...c, k, ok: !c.requires || meetsReq(p, c.requires) }));
  let pick;
  if (p.cpu) {
    const ok = opts.filter((o) => o.ok && (!o.cash || o.cash > 0 || p.cash + o.cash > 80));
    const best = ok.find((o) => o.best);
    pick = best && Math.random() < 0.75 ? best : ok[Math.floor(Math.random() * ok.length)] || opts[opts.length - 1];
    toast(`${esc(p.name)} chose: ${esc(pick.label)}`, esc(card.title)); await sleep(900);
  } else {
    const body = `<p>${esc(card.text)}</p><div class="choice-list">${opts.map((o) => `<button class="choice" data-choice="${o.k}" ${o.ok ? '' : 'disabled'}><b>${esc(o.label)}</b><span class="fx">${fxLabel(o)}${o.ok ? '' : ' &middot; requirement not met'}</span></button>`).join('')}</div>`;
    const k = await modal({ kicker: kicker + ' &middot; YOUR CALL', title: esc(card.title), g, body, buttons: [] });
    pick = opts[+k];
  }
  applyFx(p, pick);
  log(`<b>${esc(p.name)}</b> chose "${esc(pick.label)}" (${fxLabel(pick).replace(/<[^>]+>/g, '')}).`);
  sfx(pick.best ? 'good' : 'click');
  if (!p.cpu) await modal({ kicker: pick.best ? 'STRONG CALL' : 'TRADEOFF', title: esc(pick.label), g, body: `<p class="mono small">${fxLabel(pick)}</p>${lessonBox(pick.lesson)}${!pick.best ? `<p class="dim small" style="margin-top:10px">The layer-first answer was: <b>${esc((opts.find((o) => o.best) || {}).label || '')}</b></p>` : ''}` });
  if (p.cash < 0) await raiseFunds(p);
}

async function resolveEvent(p, card, kicker, g) {
  unlock(card.codex);
  let detail = '';
  const special = card.special;
  if (special === 'perLevel') { const n = ownedIdx(p, 'prop').filter((i) => S.props[i].level >= card.level).length; detail = `You have ${n} qualifying initiative(s): <b>+${money(n * card.amount)}</b>.`; }
  if (special === 'auditSwing') { const ids = ownedIdx(p, 'prop'); const good = ids.filter((i) => S.props[i].level >= 4).length; const net = (good - (ids.length - good)) * card.amount; detail = `${good} at Audit level, ${ids.length - good} below: <b>${net >= 0 ? '+' : ''}${money(net)}</b>.`; }
  if (special === 'collectEach') detail = `<b>+${money(card.amount * (alive().length - 1))}</b> total.`;
  if (!p.cpu) await modal({ kicker, title: esc(card.title), g, body: `<p>${esc(card.text)}</p>${detail ? `<p>${detail}</p>` : ''}${card.cash || card.vel || card.risk ? `<p class="mono small">${fxLabel(card)}</p>` : ''}${lessonBox(card.lesson)}` });
  else { toast(`${esc(p.name)}: ${esc(card.title)}`, kicker.replace(/&#\d+;\s*/, '')); await sleep(700); }
  applyFx(p, card);
  if (special === 'perLevel') gain(p, ownedIdx(p, 'prop').filter((i) => S.props[i].level >= card.level).length * card.amount);
  if (special === 'auditSwing') {
    const ids = ownedIdx(p, 'prop'); const good = ids.filter((i) => S.props[i].level >= 4).length;
    gain(p, good * card.amount); await charge(p, (ids.length - good) * card.amount, 'pot');
  }
  if (special === 'collectEach') { for (const o of alive()) if (o.id !== p.id) await charge(o, card.amount, p); }
  if (special === 'jailfree') p.jailFree++;
  if (special === 'gotojail') return sendToJail(p);
  if (special === 'advance') { const steps = (card.to - p.pos + 40) % 40; await moveBy(p, steps); return landOn(p, S.lastRoll[0] + S.lastRoll[1]); }
  if (p.cash < 0) await raiseFunds(p);
}

/* ---------- Governance upgrades ---------- */
const upCost = (p, i) => Math.round(GROUPS[BOARD[i].group].house * (p.role === 'pe' ? 0.75 : 1));
function canUpgrade(p, i) { return BOARD[i].type === 'prop' && S.props[i].owner === p.id && S.props[i].level < 5 && !(S.upgraded || {})[i]; }
function upgrade(p, i) {
  if (!canUpgrade(p, i)) return false;
  const cost = upCost(p, i);
  if (p.cash < cost) return false;
  p.cash -= cost; S.props[i].level++; p.vel += 1; S.upgraded = S.upgraded || {}; S.upgraded[i] = true;
  const lvl = LEVELS[S.props[i].level - 1];
  log(`<b>${esc(p.name)}</b> added <b>${lvl.name}</b> to ${esc(BOARD[i].name)} (${money(cost)}).`);
  unlock('req-' + lvl.key);
  if (S.props[i].level === 5) { unlock('together'); unlock('coder'); toast(`${esc(BOARD[i].name)} is fully governed. It now pays a return every quarter.`, 'FULLY GOVERNED'); }
  if (ownedIdx(p, 'prop').filter((k) => S.props[k].level >= 3).length >= 3) unlock('env-not-tool');
  sfx('buy'); floatText(lvl.short + ' +1', 'var(--accent)', document.getElementById('sq-' + i));
  return true;
}
function downgrade(p, i) {
  if (S.props[i].owner !== p.id || !S.props[i].level) return;
  S.props[i].level--; gain(p, upCost(p, i) / 2);
  log(`<b>${esc(p.name)}</b> removed a governance level from ${esc(BOARD[i].name)}.`);
}

async function openGovern() {
  const p = cur();
  while (true) {
    const ids = ownedIdx(p, 'prop');
    const rows = ids.length ? ids.map((i) => {
      const st = S.props[i], c = upCost(p, i), next = LEVELS[st.level];
      return `<button class="choice" data-choice="${i}" ${canUpgrade(p, i) && p.cash >= c ? '' : 'disabled'} style="border-left:6px solid ${sqColor(BOARD[i])}">
        <b>${esc(BOARD[i].name)} <span class="dim mono small">L${st.level}/5</span></b>
        <span class="fx">${(S.upgraded || {})[i] && next ? `Governed this turn. Next level next turn: the operating rhythm. ` : ''}${next ? `Next: ${next.name} &middot; ${money(c)} &middot; fee ${money(BOARD[i].rent[st.level])} &rarr; ${money(BOARD[i].rent[st.level + 1])}` : 'Fully governed. Pays a return every quarter.'}</span></button>`;
    }).join('') : '<p class="dim">You do not own any initiatives yet. Land on one and fund it.</p>';
    const pick = await modal({ kicker: `GOVERN &middot; BUDGET ${money(p.cash)}`, title: 'Add the next requirement', wide: true, dismissable: true,
      body: `<p class="small dim">Upgrades go in order: ${LEVELS.map((l) => `<b>${l.short}</b> ${l.name}`).join(' &rarr; ')}. Each raises fees, adds +1 Velocity, and cuts 1 Exposure. One level per initiative per turn. Governed fees are halved until you own the whole district.</p><div class="choice-list">${rows}</div>`,
      buttons: [{ label: 'DONE', value: null, cls: 'btn-primary' }] });
    if (pick === null || pick === undefined || pick === true) break;
    upgrade(p, +pick); render(); save();
  }
}

async function openSquare(i) {
  if (!S) return;
  const sq = BOARD[i], st = S.props[i];
  const owner = st && st.owner !== null ? S.players[st.owner] : null;
  const p = cur();
  const mine = owner && owner.id === p.id && humanTurn() && (S.phase === 'roll' || S.phase === 'post');
  let body = `<p>${esc(sq.blurb || (sq.type === 'directive' ? 'Draw a Board Directive: executive asks and board pressure. Most are decisions.' : sq.type === 'agent' ? 'Draw an Agent Event: what your AI did this week. Incidents hit initiatives missing the matching requirement.' : ''))}</p>`;
  if (BUYABLE.has(sq.type)) body += `<p class="small mono">${owner ? `Owned by <b style="color:${owner.color}">${esc(owner.name)}</b>${sq.type === 'prop' ? ` &middot; level ${st.level}/5` : ''}` : `Unowned &middot; ${money(sq.price)}`}</p>${rentTable(i)}`;
  if (sq.type === 'prop' && owner) body += `<p class="small">${LEVELS.map((l, k) => `<span class="${k < st.level ? 'fx-pos' : 'dim'}">${k < st.level ? '&#9632;' : '&#9633;'} ${l.name}</span>`).join('<br>')}</p>`;
  const buttons = [{ label: 'CLOSE', value: null, cls: mine ? 'btn-ghost' : 'btn-primary' }];
  if (mine && sq.type === 'prop' && st.level > 0) buttons.unshift({ label: `SELL LEVEL +${money(upCost(p, i) / 2)}`, value: 'down', cls: 'btn-ghost' });
  if (mine && canUpgrade(p, i)) buttons.push({ label: `ADD ${LEVELS[st.level].short}: ${money(upCost(p, i))}`, value: 'up', cls: 'btn-primary', disabled: p.cash < upCost(p, i) });
  const grp = sq.group ? GROUPS[sq.group].name : sq.type === 'infra' ? 'Infrastructure' : sq.type === 'util' ? 'Control Plane' : 'Board Space';
  const v = await modal({ kicker: grp.toUpperCase(), title: esc(sq.name), g: sqColor(sq), body, buttons, dismissable: true });
  if (v === 'up') { upgrade(p, i); render(); save(); return openSquare(i); }
  if (v === 'down') { downgrade(p, i); render(); save(); return openSquare(i); }
}

/* ---------- CPU ---------- */
async function cpuStep() {
  if (!S || S.phase === 'over' || busy || !cur().cpu) return;
  const p = cur();
  if (S.phase === 'roll') {
    if (p.jail && !ownsAuditTrailGoverned(p)) {
      if (p.jailFree) useJailCard(p);
      else if (p.cash > 350) await payBail(p);
    }
    if (S.phase === 'roll' && !busy) return doRoll();
  }
  if (S.phase === 'post') {
    // Govern: upgrade cheapest-to-govern, lowest-level initiatives while keeping a reserve.
    let guard = 0;
    while (guard++ < 12) {
      const ids = ownedIdx(p, 'prop').filter((i) => canUpgrade(p, i) && p.cash - upCost(p, i) >= 260);
      if (!ids.length) break;
      ids.sort((a, b) => S.props[a].level - S.props[b].level || BOARD[b].price - BOARD[a].price);
      upgrade(p, ids[0]);
    }
    busy = true; render(); await sleep(450); busy = false;
    endTurn();
  }
}

/* ---------- End game ---------- */
async function endGame() {
  if (S.phase === 'over') return;
  S.phase = 'over'; busy = true; clearSave(); render();
  sfx('win');
  log('<b>Game over.</b> The board meeting begins.');
  const humans = alive().filter((p) => !p.cpu);
  const go = await modal({ kicker: 'FINAL ROUND', title: 'The Board Meeting', g: 'var(--accent)',
    body: `<p>The board wants to know if you understand the AI Operating Layer you just built. ${humans.length ? 'Each human player answers two questions.' : 'CPU executives answer for themselves.'} Every correct answer adds <b>$100K</b> to your Enterprise Value.</p>`,
    buttons: [{ label: 'SKIP TO RESULTS', value: false, cls: 'btn-ghost' }, { label: 'ENTER THE BOARDROOM', value: true, cls: 'btn-primary' }] });
  const pool = shuffle(QUIZ.map((_, k) => k));
  for (const p of alive()) {
    for (let n = 0; n < 2; n++) {
      const q = QUIZ[pool.length ? pool.shift() : Math.floor(Math.random() * QUIZ.length)];
      unlock(q.codex);
      if (p.cpu || !go) { if (Math.random() < 0.65) p.quiz += 100; continue; }
      const order = shuffle(q.a.map((_, k) => k));
      const ans = await modal({ kicker: `BOARD MEETING &middot; ${esc(p.name.toUpperCase())} &middot; Q${n + 1}/2`, title: esc(q.q), g: p.color,
        body: `<div>${order.map((k) => `<button class="btn quiz-opt" data-choice="${k}">${esc(q.a[k])}</button>`).join('')}</div>`, buttons: [] });
      const right = +ans === q.c;
      if (right) { p.quiz += 100; sfx('good'); } else sfx('bad');
      const entry = CODEX.find((c) => c.id === q.codex);
      await modal({ kicker: right ? 'CORRECT &middot; +$100K' : 'NOT QUITE', title: esc(q.a[q.c]), g: right ? '#3fbf7f' : 'var(--ember)', body: lessonBox(entry ? esc(entry.body) : '') });
    }
  }
  busy = false;
  render();
  showResults();
}

function showResults() {
  const ranked = S.players.slice().sort((a, b) => (a.out - b.out) || enterpriseValue(b) - enterpriseValue(a));
  const win = ranked[0];
  const rows = ranked.map((p, k) => `<tr class="${k === 0 ? 'win' : ''}"><td><span class="token" style="--c:${p.color}">${p.id + 1}</span> ${esc(p.name)}${p.out ? ' <span class="dim small">(out)</span>' : ''}</td>
    <td>${money(p.cash)}</td><td>${money(assets(p))}</td><td>${p.vel}</td><td>${exposure(p)}</td><td>${coverage(p)}%</td><td>${money(p.quiz)}</td><td><b>${money(enterpriseValue(p))}</b></td></tr>`).join('');
  const body = `<p>${esc(win.name)} built the most valuable, best-governed AI company. ${coverage(win) >= 60 ? 'Their layer was mostly governed: speed and safety from the same place.' : 'Even the winner left a lot of AI running in the gap.'}</p>
    <div style="overflow:auto"><table class="score-table"><tr><th>Player</th><th>Budget</th><th>Assets</th><th>Vel</th><th>Exp</th><th>Gov</th><th>Quiz</th><th>EV</th></tr>${rows}</table></div>
    <p class="dim small mono" style="margin-top:8px">EV = Budget + Assets + Velocity x 15 &minus; Exposure x 10 + Quiz</p>
    <h3 style="margin:18px 0 8px">What you just learned</h3>
    <div class="codex-grid">
      <div class="codex-item"><h4>AI needs a layer of its own</h4><p>It touches application, data, and compute and belongs to none. Most companies run it in the gap. The AI Operating Layer is where AI runs on your infrastructure, under your policies, visible to your teams.</p></div>
      <div class="codex-item"><h4>Three failure modes, one root</h4><p>Data goes where it shouldn't. Tools reach further than intended. No one chose, so no one can answer. The root: nobody deliberately chose the environment where AI runs.</p></div>
      <div class="codex-item"><h4>Five requirements, one environment</h4><p>Contain the data. Scope the access. Govern the models. Audit everything. Control the spend. Enforced together where AI executes, not assembled from point tools.</p></div>
      <div class="codex-item"><h4>Govern the environment, not the tool</h4><p>Let people use the tools they want. The tool gives you speed; the environment gives you safety. Owned by the platform team, run on a Discover, Onboard, Govern, Review loop.</p></div>
      <div class="codex-item"><h4>Where Coder fits</h4><p>Coder provides the secure infrastructure that enables the AI Operating Layer: self-hosted Coder Workspaces, templates that define what workspaces and agents can reach, AI Gateway for governed model access, audit, and budgets, Coder Agents, and Agent Relay.</p></div>
    </div>
    <p style="margin-top:14px">Codex unlocked: <b>${S.codex.length}/${CODEX.length}</b>. Read the full whitepaper: <a href="https://coder.com/ai-operating-layer" target="_blank" rel="noopener">coder.com/ai-operating-layer</a></p>`;
  modal({ kicker: 'GAME OVER &middot; FINAL STANDINGS', title: `&#9733; ${esc(win.name)} wins!`, g: win.color, wide: true, body,
    buttons: [{ label: 'OPEN CODEX', value: 'codex', cls: 'btn-ghost' }, { label: 'PLAY AGAIN', value: 'again', cls: 'btn-primary' }] })
    .then((v) => { if (v === 'codex') openCodex().then(showResults); if (v === 'again') { showScreen('screen-setup'); renderSetup(); } });
}

/* ---------- 3D view (CSS 3D, no WebGL needed) ---------- */
const GRID_U = 12.1;
const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const view = { mode: store.get('aol-view') || (reduceMotion ? '2d' : '3d'), tilt: 56, spin: 0 };
let rollCount = 0;
const lineCenter = (n) => (n === 1 ? 0.775 : n === 11 ? GRID_U - 0.775 : 1.55 + (n - 2) + 0.5);
function sqCenterPct(i) { const { r, c } = gridPos(i); return { x: (lineCenter(c) / GRID_U) * 100, y: (lineCenter(r) / GRID_U) * 100 }; }
function cuboid(cls, w, d, h, color, extra = '') {
  const el = document.createElement('div');
  el.className = 'cub ' + cls;
  el.style.cssText = `--w:${w};--d:${d};--h:${h};--c:${color};${extra}`;
  el.innerHTML = '<i class="fb"></i><i class="fl"></i><i class="fr"></i><i class="ff"></i><i class="ft"></i>';
  return el;
}
function sizeUnit() {
  const b = $('#board'), b3 = $('#board3d');
  if (b && b3 && b.clientWidth) b3.style.setProperty('--u', (b.clientWidth - 8) / GRID_U + 'px');
}
function applyCam() {
  const b = $('#board3d'); if (!b) return;
  b.style.setProperty('--tilt', view.tilt + 'deg'); b.style.setProperty('--spin', view.spin + 'deg');
}
function applyView() {
  document.body.classList.toggle('is3d', view.mode === '3d');
  const lbl = $('#view-lbl'); if (lbl) lbl.textContent = view.mode === '3d' ? '2D' : '3D';
  applyCam(); sizeUnit();
  if (S) render3D();
}
const DIE_ROT = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
function setDice3D(a, b, animate) {
  if (animate) rollCount++;
  [a, b].forEach((n, k) => {
    const cube = document.querySelector(`#d3-${k} .cube`); if (!cube) return;
    const [x, y] = DIE_ROT[n];
    cube.style.transform = `rotateX(${x + rollCount * 720 * (k ? 1 : -1)}deg) rotateY(${y + rollCount * 360}deg)`;
  });
}
function build3D() {
  const pieces = $('#pieces'), base = $('#base');
  if (!pieces || !base) return;
  pieces.innerHTML = '';
  base.innerHTML = '<div class="glow"></div>';
  base.appendChild(cuboid('plinth', GRID_U + 0.15, GRID_U + 0.15, 0.6, 'var(--line2)', '--z:calc(var(--u) * -0.6)'));
  [0, 1].forEach((k) => {
    const d = document.createElement('div');
    d.className = 'die3d'; d.id = 'd3-' + k;
    d.style.left = (50 + (k ? 5.2 : -5.2)) + '%'; d.style.top = '47%';
    d.innerHTML = `<div class="cube">${[1, 2, 3, 4, 5, 6].map((n) => `<div class="face f${n}">${Array.from({ length: 9 }, (_, j) => `<i class="${PIPS[n].includes(j) ? 'on' : ''}"></i>`).join('')}</div>`).join('')}</div>`;
    pieces.appendChild(d);
  });
  setDice3D(S.lastRoll[0], S.lastRoll[1], false);
  sizeUnit();
  render3D();
}
function render3D() {
  if (view.mode !== '3d' || !S) return;
  const pieces = $('#pieces'); if (!pieces) return;
  const u = 100 / GRID_U;
  // Governance towers: height grows one slab per requirement.
  Object.keys(S.props).forEach((key) => {
    const i = +key, st = S.props[i];
    let el = document.getElementById('tw-' + i);
    if (st.owner === null) { if (el) el.remove(); return; }
    const owner = S.players[st.owner];
    const sig = owner.id + ':' + st.level;
    if (el && el.dataset.sig === sig) return;
    if (el) el.remove();
    const isProp = BOARD[i].type === 'prop';
    const { side } = gridPos(i);
    const c = sqCenterPct(i);
    let x = c.x, y = c.y;
    if (side === 'b') y -= 0.27 * u; if (side === 't') y += 0.27 * u; if (side === 'l') x += 0.45 * u; if (side === 'r') x -= 0.45 * u;
    el = cuboid('tower' + (isProp && st.level === 5 ? ' gov' : ''), isProp ? 0.46 : 0.55, isProp ? 0.46 : 0.55, isProp ? 0.08 + st.level * 0.17 : 0.1, owner.color);
    el.id = 'tw-' + i; el.dataset.sig = sig; el.style.left = x + '%'; el.style.top = y + '%';
    pieces.appendChild(el);
  });
  // Player pieces.
  const count = {};
  S.players.forEach((p) => {
    let el = document.getElementById('tk-' + p.id), sh = document.getElementById('sh-' + p.id);
    if (p.out) { if (el) el.remove(); if (sh) sh.remove(); return; }
    if (!el) {
      sh = document.createElement('div'); sh.className = 'shadow-dot'; sh.id = 'sh-' + p.id; pieces.appendChild(sh);
      el = cuboid('tok', 0.36, 0.36, 0.72, p.color); el.id = 'tk-' + p.id; el.querySelector('.ft').textContent = p.id + 1; pieces.appendChild(el);
    }
    const n = count[p.pos] = (count[p.pos] || 0) + 1;
    const k = n - 1, { side } = gridPos(p.pos), c = sqCenterPct(p.pos);
    let dx, dy;
    if (side === 'l' || side === 'r') { dx = (Math.floor(k / 3) * 0.36 + 0.15) * (side === 'l' ? -1 : 1); dy = ((k % 3) - 1) * 0.3; }
    else if (side === 'b' || side === 't') { dx = ((k % 3) - 1) * 0.3; dy = (Math.floor(k / 3) * 0.34 + 0.12) * (side === 'b' ? 1 : -1); }
    else { dx = ((k % 3) - 1) * 0.36; dy = (Math.floor(k / 3) - 0.5) * 0.4; }
    el.style.left = sh.style.left = (c.x + dx * u) + '%';
    el.style.top = sh.style.top = (c.y + dy * u) + '%';
    el.classList.toggle('cur', p.id === S.cur && S.phase !== 'over');
  });
}
function hop3D(p) {
  const tk = document.getElementById('tk-' + p.id); if (!tk) return;
  tk.classList.remove('hop'); void tk.offsetWidth; tk.classList.add('hop');
  clearTimeout(tk._hop); tk._hop = setTimeout(() => tk.classList.remove('hop'), 240);
}
function initCamera() {
  const wrap = $('#board-wrap'); let drag = null, moved = false;
  wrap.addEventListener('pointerdown', (e) => {
    if (view.mode !== '3d' || e.button !== 0 || e.target.closest('.cam')) return;
    drag = { x: e.clientX, y: e.clientY, spin: view.spin, tilt: view.tilt }; moved = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    if (!moved) { moved = true; wrap.classList.add('dragging'); }
    view.spin = drag.spin - dx * 0.35;
    view.tilt = Math.max(0, Math.min(70, drag.tilt - dy * 0.25));
    applyCam();
  });
  const end = () => { if (!drag) return; drag = null; wrap.classList.remove('dragging'); setTimeout(() => (moved = false), 0); };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  wrap.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => {
    const a = b.dataset.cam;
    if (a === 'left') view.spin += 90; if (a === 'right') view.spin -= 90;
    if (a === 'tiltup') view.tilt = Math.min(70, view.tilt + 10); if (a === 'tiltdown') view.tilt = Math.max(0, view.tilt - 10);
    if (a === 'reset') { view.spin = Math.round(view.spin / 360) * 360; view.tilt = 56; }
    applyCam(); sfx('click');
  }));
  if (window.ResizeObserver) new ResizeObserver(sizeUnit).observe($('#board'));
  window.addEventListener('resize', sizeUnit);
}

/* ---------- Init ---------- */
function init() {
  setTheme(document.documentElement.getAttribute('data-theme') || 'dark');
  $('#sound-ico').innerHTML = settings.sound ? '&#9673;' : '&#9675;';
  $('#btn-theme').onclick = () => { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); sfx('click'); };
  $('#btn-sound').onclick = () => { settings.sound = !settings.sound; store.set('aol-sound', settings.sound ? 'on' : 'off'); $('#sound-ico').innerHTML = settings.sound ? '&#9673;' : '&#9675;'; sfx('click'); };
  $('#btn-view').onclick = () => { view.mode = view.mode === '3d' ? '2d' : '3d'; store.set('aol-view', view.mode); applyView(); sfx('click'); };
  initCamera(); applyView();
  $('#btn-codex').onclick = openCodex;
  $('#btn-rules').onclick = openRules;
  $('#btn-howto').onclick = openRules;
  $('#btn-menu').onclick = () => { if (S && S.phase !== 'over') save(); refreshResume(); showScreen('screen-title'); };
  $('#btn-start').onclick = () => { sfx('win'); showScreen('screen-setup'); renderSetup(); };
  $('#btn-setup-back').onclick = () => showScreen('screen-title');
  $('#btn-begin').onclick = () => { sfx('buy'); newGame(); };
  $('#btn-resume').onclick = () => {
    const s = loadSave(); if (!s) return;
    S = s; busy = false;
    if (S.phase !== 'roll' && S.phase !== 'post') S.phase = 'post';
    startGameScreen(); kick();
  };
  refreshResume();
  document.addEventListener('keydown', (e) => {
    if (!S || !$('#screen-game').classList.contains('active') || $('#modal-root').children.length) return;
    if ((e.key === ' ' || e.key === 'Enter') && humanTurn()) {
      e.preventDefault();
      if (S.phase === 'roll' && !cur().jail) doRoll(); else if (S.phase === 'post') endTurn();
    }
  });
}
function refreshResume() { $('#btn-resume').hidden = !loadSave(); }
init();
