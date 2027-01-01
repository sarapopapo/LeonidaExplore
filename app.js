/* Leonida Explorer — versão B (GitHub): mapa, guia e IA Gemini 2.5 Flash com pesquisa no Google */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nrm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const APP_VER = 40;
fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => { if (v.v > APP_VER && !sessionStorage.getItem('lp-up' + v.v)) { sessionStorage.setItem('lp-up' + v.v, 1); location.replace(location.pathname + '?v=' + v.v); } }).catch(() => { });
const GEM = 'https://generativelanguage.googleapis.com/v1beta/';
const cfg = { get k() { return localStorage.getItem('lp-key') || ''; } };
const OGM = 'https://gta6.fbritoferreira.com/';
const GTADB_URL = 'https://raw.githubusercontent.com/rolux/gtadb.org/main/map/data/6/landmarks.json';

let TAGS = null, DB = [], BY = {}, META, KINDS, PACKS, GUIDE, DIST = [], DISTN = [], BASEINFO = {};
const S = { done: {}, saved: [], routes: [], here: null, mis: {}, per: {} };
const F = { kinds: new Set(), dist: '', notdone: false, photo: false, ult: false, ids: null, label: '' };
let map, layer, hl, routeL, hereM, renderer, route = [], history = [], hlIds = new Set();

/* ---------- armazenamento ---------- */
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('leonida-pocket', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  return {
    async get(k) { try { const d = await open(); return await new Promise(r => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(undefined); }); } catch (e) { return undefined; } },
    async set(k, v) { try { const d = await open(); await new Promise(r => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = r; t.onerror = r; }); } catch (e) { } }
  };
})();
const LS = 'lp-state-v1';
try { Object.assign(S, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { }
S.mis = S.mis || {}; S.per = S.per || {};
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { } };

/* ---------- carregar ---------- */
async function getJSON(u, onp) {
  const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status);
  if (!onp || !r.body) return r.json();
  const rd = r.body.getReader(); let got = 0, parts = [];
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onp(got); }
  return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
}
const chunkCache = {}, urlCache = {};
function chunk(folder, p, n) { const k = folder + n; return chunkCache[k] || (chunkCache[k] = fetch(`${folder}/${p}${n}.webp`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })); }
async function packURL(kind, key) {
  const ck = kind + key; if (urlCache[ck]) return urlCache[ck];
  const e = PACKS[kind][key]; if (!e) return null;
  const buf = await chunk(kind, kind === 'shots' ? 's' : 't', e[0]);
  return urlCache[ck] = URL.createObjectURL(new Blob([buf.slice(e[1], e[1] + e[2])], { type: 'image/webp' }));
}
function setImg(img, r) {
  const fb = () => packURL('shots', r.i).then(u => { if (u) img.src = u; else img.remove(); }).catch(() => img.remove());
  if (typeof r.s === 'string') { img.onerror = () => { img.onerror = null; fb(); }; img.src = OGM + r.s; } else fb();
}

/* ---------- unir as bases (mesma lógica do script que testamos) ---------- */
const TAGMAP = { '#guns': 'Loja de armas', '#bar': 'Bar', '#food': 'Restaurante', '#fastfood': 'Fast food', '#convenience': 'Loja de conveniência', '#gas': 'Posto de gasolina', '#hair': 'Barbearia/salão', '#bank': 'Banco', '#electronics': 'Eletrônicos', '#modshop': 'Oficina de tunagem', '#liquor': 'Loja de bebidas', '#garage': 'Garagem', '#shoes': 'Sapatos', '#pawn': 'Loja de penhores', '#paynspray': "Pay 'n' Spray", '#tattoos': 'Tatuagem', '#gym': 'Academia', '#jewels': 'Joalheria', '#police': 'Polícia', '#safehouse': 'Esconderijo', '#carwash': 'Lava-rápido', '#loans': 'Empréstimos', '#airport': 'Aeroporto', '#train': 'Trem', '#metro': 'Metrô', '#stripclub': 'Clube de strip', '#nightclub': 'Boate', '#golf': 'Golfe', '#tennis': 'Tênis', '#racetrack': 'Pista de corrida', '#souvenirs': 'Lembranças', '#thrift': 'Brechó', '#formal': 'Roupa social', '#casual': 'Roupa casual', '#streetfood': 'Comida de rua', 'hotel': 'Hotel', 'residential': 'Residencial', 'retail': 'Comércio', 'enterable': 'Com interior', 'landmark': 'Ponto turístico', 'government': 'Governo', 'industrial': 'Industrial', 'leisure': 'Lazer', 'natural': 'Natureza', 'transportation': 'Transporte', 'restaurant': 'Restaurante', 'marina': 'Marina', 'demolished': 'Demolido', 'closed': 'Fechado', 'construction': 'Em obras', 'unconfirmed': 'Não confirmado' };
const key = s => nrm(s).replace(/[^a-z0-9]/g, '');
function inside(x, y, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi) c = !c; } return c; }
const districtOf = (x, y) => { for (const d of DIST) if (d.rings.some(r => inside(x, y, r))) return d.name; return undefined; };
function merge(L, P, CAT, T, G, SAFES) {
  const kinds = {}, recs = [];
  for (const k of CAT.kinds) kinds[k.key] = { pt: T.kinds[k.key] || k.name, en: k.name, g: T.groups[k.group] || k.group, c: k.colour };
  const add = r => { for (const k in r) if (r[k] === undefined || r[k] === null || r[k] === '' || (Array.isArray(r[k]) && !r[k].length)) delete r[k]; recs.push(r); return r; };
  for (const o of L) {
    const dpt = (T.items[o.id] || {}).d, npt = T.names[o.name] || o.name;
    add({ i: o.id, k: o.kind, x: o.x, y: o.y, n: npt, ne: npt !== o.name ? o.name : undefined, t: T.types[o.type] || o.type, d: dpt || o.description, de: dpt && dpt !== o.description ? o.description : undefined, s: o.screenshot || undefined, a: o.area, u: o.edition === 'ultimate' ? 1 : undefined, src: 'ogm', url: (o.source_urls || []).filter(u => /^https:\/\//.test(u)) });
  }
  for (const p of P) {
    if (!kinds[p.kind]) kinds[p.kind] = { pt: T.kinds[p.kind] || (p.kind[0].toUpperCase() + p.kind.slice(1)), en: p.kind, g: 'Locais', c: '#9aa5b1' };
    add({ i: p.id, k: p.kind, x: p.x, y: p.y, n: T.names[p.name] || p.name, a: p.area, ra: p.real_life, sv: p.service, src: 'ogm-place' });
  }
  const grid = new Map(); recs.forEach((r, i) => { const g = Math.floor(r.x) + ',' + Math.floor(r.y); (grid.get(g) || grid.set(g, []).get(g)).push(i); });
  const near = (x, y, rad) => { const out = []; for (let gx = Math.floor(x - rad) - 1; gx <= x + rad + 1; gx++)for (let gy = Math.floor(y - rad) - 1; gy <= y + rad + 1; gy++)for (const i of grid.get(gx + ',' + gy) || []) if (Math.hypot(recs[i].x - x, recs[i].y - y) <= rad) out.push(i); return out; };
  const [cx, cy] = [META.fitcx, META.fitcy];
  for (const [k, v] of Object.entries(G)) {
    if (!v[1]) continue;
    const x = cx[0] * v[1][0] + cx[1] * v[1][1] + cx[2], y = cy[0] * v[1][0] + cy[1] * v[1][1] + cy[2];
    const tags = (v[6] || []).filter(t => !t.startsWith('//') && !/^l\d$/.test(t) && !t.startsWith('@'));
    const parts = String(v[0] || '').split(','), nm = parts[0].trim(), area = parts.slice(1).map(s => s.trim()).join(', ') || undefined;
    const g = tags.map(t => TAGMAP[t] || t.replace(/^#/, ''));
    const hit = nm && nm !== '?' ? near(x, y, 1.2).find(i => key(recs[i].ne || recs[i].n) === key(nm)) : undefined;
    if (hit !== undefined) { const r = recs[hit]; r.gt = k; if (g.length) r.g = g; if (v[3] && !r.ra) r.ra = v[3]; }
    else add({ i: 'gtadb-' + k, k: 'gtadb', x: +x.toFixed(1), y: +y.toFixed(1), n: nm && nm !== '?' ? nm : 'Prédio sem nome' + (area ? ' — ' + area : ''), a: area, ra: v[3], g, gt: k, src: 'gtadb', unc: (tags.includes('unconfirmed') || String(v[0]).includes('?')) ? 1 : undefined });
  }
  kinds.gtadb = { pt: 'Lugares do GTADB', en: 'GTADB places', g: 'Locais', c: '#8d99ae' };
  for (const s of SAFES) {
    const info = { c: s.code + (s.alt && s.alt.length ? ' (alt.: ' + s.alt.join(', ') + ')' : ''), w: s.where, cl: s.clue, st: s.status, sfu: s.url };
    const cand = near(s.x, s.y, 3).filter(i => recs[i].k === 'safe').sort((a, b) => Math.hypot(recs[a].x - s.x, recs[a].y - s.y) - Math.hypot(recs[b].x - s.x, recs[b].y - s.y));
    if (cand.length) Object.assign(recs[cand[0]], info);
    else add({ i: 'safecode-' + s.slug, k: 'safe', x: s.x, y: s.y, n: 'Cofre — ' + s.name, t: 'Cofre com código', a: s.region, src: 'safecode', apx: 1, ...info });
  }
  for (const r of recs) { r.r = districtOf(r.x, r.y); if (!r.r) delete r.r; r.x = +(+r.x).toFixed(1); r.y = +(+r.y).toFixed(1); }
  return { recs, kinds };
}
function fixNames() { for (const r of DB) if (!r.n || r.n === '?') r.n = (r.t || (KINDS[r.k] || {}).pt || 'Ponto') + (r.a ? ' — ' + r.a : ''); }
function countKinds() { const c = {}; for (const r of DB) c[r.k] = (c[r.k] || 0) + 1; for (const k in KINDS) KINDS[k].n = c[k] || 0; for (const k of Object.keys(KINDS)) if (!KINDS[k].n) delete KINDS[k]; }

async function loadBase(force) {
  const cached = await idb.get('base');
  const fresh = cached && Date.now() - cached.at < 20 * 3600e3;
  if (cached && fresh && !force) return cached;
  $('#lmsg').textContent = 'Baixando a versão mais nova da base de Leonida…';
  try {
    const [L, P, CAT, T, G, SAFES] = await Promise.all([
      getJSON(OGM + 'data/locations.json', n => { $('#lbar').style.width = Math.min(95, n / 36000) + '%'; }),
      getJSON(OGM + 'data/places.json'), getJSON(OGM + 'data/categories.json'), getJSON(OGM + 'data/l10n-pt-BR.json'),
      getJSON(GTADB_URL), getJSON('data/safes.json')]);
    try { const D2 = await getJSON(OGM + 'data/districts.json'); if (Array.isArray(D2) && D2.length) DIST = D2.map(d => ({ name: d.name, rings: d.rings })); } catch (e) { }
    const m = merge(L, P, CAT, T, G, SAFES);
    if (m.recs.length < 10000) throw new Error('base veio incompleta');
    const base = { at: Date.now(), recs: m.recs, kinds: m.kinds, live: true, dist: DIST };
    await idb.set('base', base); return base;
  } catch (e) {
    console.warn('atualização falhou', e);
    if (cached) return Object.assign(cached, { stale: true });
    $('#lmsg').textContent = 'Sem internet para atualizar; usando a base guardada no app…';
    const recs = await getJSON('data/db.json', n => { $('#lbar').style.width = Math.min(95, n / 38400) + '%'; });
    return { at: Date.parse(META.meta.built), recs, kinds: META.kinds, live: false, snapshot: true };
  }
}

/* ---------- mapa ---------- */
const LL = (x, y) => L.latLng(-y, x);
const col = k => (KINDS[k] || {}).c || '#ccc';
const rad = () => { const z = map.getZoom(); return z <= 0 ? 2.5 : z <= 2 ? 3.5 : 4.5; };
function initMap() {
  map = L.map('map', { crs: L.CRS.Simple, zoomSnap: .25, minZoom: -2, maxZoom: 7, zoomControl: false, maxBounds: [[-1150, -130], [130, 1150]], maxBoundsViscosity: .6 });
  map.attributionControl.setPrefix(false).addAttribution('Mapa: GTADB (gtadb.org) · Dados: Open GTA 6 Map + GTADB · CC BY 4.0');
  const TL = L.TileLayer.extend({ createTile(c, done) { const img = document.createElement('img'); img.alt = ''; packURL('tiles', `${c.z},${c.y},${c.x}`).then(u => { if (u) { img.onload = () => done(null, img); img.onerror = () => done(null, img); img.src = u; } else done(null, img); }).catch(() => done(null, img)); return img; } });
  new TL('', { tileSize: 256, minZoom: -2, maxZoom: 7, minNativeZoom: 0, maxNativeZoom: 5, noWrap: true, bounds: [[-1024, 0], [0, 1024]] }).addTo(map);
  renderer = L.canvas({ padding: .3, tolerance: 8 });
  layer = L.layerGroup().addTo(map); hl = L.layerGroup().addTo(map); routeL = L.layerGroup().addTo(map);
  if (innerWidth >= 900) L.control.zoom({ position: 'bottomleft' }).addTo(map);
  map.on('click', () => { if (innerWidth < 900 && dState !== 'min') setDock('min'); });
  const mob = innerWidth < 900;
  map.fitBounds([[-735, 240], [-340, 625]], { paddingTopLeft: [8, 70], paddingBottomRight: [mob ? 8 : 450, mob ? innerHeight * .47 : 8] });
  map.on('zoomend', () => { const want = !!(PINS && pinReady) && (!!F.ids || map.getZoom() >= PZ || layer.getLayers().length <= PMAX); if (want !== pinMode) { drawAll(); return; } if (!pinMode) { const r = rad(); layer.eachLayer(m => m.setRadius(r)); } });
  let lastHere = 0;
  map.on('contextmenu', e => { if (Date.now() - lastHere < 1500) return; lastHere = Date.now(); S.here = { x: +e.latlng.lng.toFixed(1), y: +(-e.latlng.lat).toFixed(1) }; save(); setHere(); toast('Você está aqui. Pergunte à IA "o que tem perto de mim".'); });
}

/* ---------- ícones (pins do Open GTA 6 Map, CC BY 4.0; ícones Lucide, ISC) ---------- */
const PIN_AL = { comics: 'magazine', 'cafe-takeout': 'street-food', 'food-and-drink': 'bar', 'phone-store': 'electronics', parachuting: 'base-jump', 'gang-compound': 'gang-operation', 'vehicle-mod-shop': 'pay-n-spray' };
const PIN_KD = { card: 'collectible-card', magazine: 'magazine', bookswap: 'book-swap', waink: 'waink-curiosity', food: 'bar', transport: 'bus-stop', safehouse: 'safehouse', fence: 'fence', loot: 'yellow-loot-box', watch: 'luxury-watch', easteregg: 'easter-egg', gtadb: 'landmark' };
let PINS = null, PIDX = {}, USUAL = {}, KPIN = {};
const PIMG = new Image(); let pinReady = false;
const PZ = 3.5, PMAX = 400;
const ptype = i => i.replace(/-\d+$/, '');

/* ---------- histórico da IA: pergunta, resposta e o que foi marcado (não faz nenhuma chamada à IA) ---------- */
const LOGK = 'le-log', VER_TAG = 'gemini v' + APP_VER;
function readLog() { try { return JSON.parse(localStorage.getItem(LOGK) || '[]'); } catch (e) { return []; } }
function logAI(q, pointId, out, extra) {
  const nm = i => BY[i] ? BY[i].n : '?';
  const e = Object.assign({ at: new Date().toISOString(), versao: VER_TAG, pergunta: q, ponto_selecionado: pointId ? pointId + ' ' + nm(pointId) : null,
    titulo: out && out.titulo || null, resposta: out && out.resposta ? String(out.resposta).slice(0, 6000) : null,
    marcados: out ? (out.mostrar || []).filter(i => BY[i]).map(i => i + ' | ' + nm(i) + ' | ' + kname(BY[i].k) + ' | ' + (BY[i].src || '')) : [],
    roteiro: out && Array.isArray(out.roteiro) ? out.roteiro.filter(x => BY[x.id]).map((x, n) => (n + 1) + '. ' + x.id + ' | ' + nm(x.id)) : [],
    filtro: out && out.filtro_mapa || null, lugares_pedidos: out && out.lugares || [], nao_achados: out && out.faltando ? out.faltando.map(f => f.nome) : [],
    fontes: out && out.fontes ? out.fontes.map(f => f.url || f) : [] }, extra || {});
  const L = readLog(); L.push(e); while (L.length > 60) L.shift();
  try { localStorage.setItem(LOGK, JSON.stringify(L)); } catch (er) { }
  logSink(e);
}
/* envia o histórico para o GitHub (branch "historico", arquivo gemini.json) para o Claude ler sozinho */
const GH_REPO = 'sarapopapo/LeonidaExplore', GH_FILE = 'gemini.json', GH_BRANCH = 'historico';
let ghT = null;
const b64e = t => btoa(unescape(encodeURIComponent(t))), b64d = t => decodeURIComponent(escape(atob(t.replace(/\n/g, ''))));
function logSink() { clearTimeout(ghT); ghT = setTimeout(ghPush, 2500); }
async function ghPush() {
  const tk = (localStorage.getItem('le-gh') || '').trim(); if (!tk) return;
  const H = { Authorization: 'Bearer ' + tk, Accept: 'application/vnd.github+json' }, U = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_FILE;
  try {
    let sha = null, old = [];
    const g = await fetch(U + '?ref=' + GH_BRANCH + '&t=' + Date.now(), { headers: H, cache: 'no-store' });
    if (g.ok) { const j = await g.json(); sha = j.sha; try { old = JSON.parse(b64d(j.content || '')); } catch (e) { } }
    else if (g.status === 401 || g.status === 403) throw new Error('o GitHub recusou a chave (' + g.status + ')');
    const seen = new Set(old.map(e => e.at)), all = old.concat(readLog().filter(e => !seen.has(e.at))).slice(-40);
    const r = await fetch(U, { method: 'PUT', headers: H, body: JSON.stringify({ message: 'Histórico da IA ' + new Date().toISOString(), content: b64e(JSON.stringify(all, null, 1)), branch: GH_BRANCH, sha: sha || undefined }) });
    if (!r.ok) throw new Error('o GitHub respondeu ' + r.status);
    localStorage.setItem('le-gh-ok', new Date().toLocaleString('pt-BR')); localStorage.removeItem('le-gh-err');
  } catch (e) { localStorage.setItem('le-gh-err', String(e.message || e)); }
  if (typeof renderSettings === 'function') renderSettings();
}
function logText() {
  return 'HISTÓRICO DA IA — Leonida Explorer (versão Gemini)\n' + readLog().slice(-20).map(e => JSON.stringify(e)).join('\n');
}
function initPins() {
  PINS.names.forEach((n, i) => PIDX[n] = i);
  const t = {}; for (const r of DB) { const ty = ptype(r.i); (t[ty] || (t[ty] = {}))[r.k] = (t[ty][r.k] || 0) + 1; }
  USUAL = {}; for (const ty in t) USUAL[ty] = Object.entries(t[ty]).sort((a, b) => b[1] - a[1])[0][0];
  const kc = {}; for (const r of DB) { r._p = undefined; const p = pinOf(r); (kc[r.k] || (kc[r.k] = {}))[p] = (kc[r.k][p] || 0) + 1; }
  KPIN = {}; for (const k in kc) KPIN[k] = +Object.entries(kc[k]).sort((a, b) => b[1] - a[1])[0][0];
}
function pinOf(r) {
  if (r._p !== undefined) return r._p;
  const ty = ptype(r.i), w = PIN_AL[ty] || (ty.startsWith('card-') ? 'collectible-card' : ty);
  let p = (!USUAL[ty] || USUAL[ty] === r.k) && w in PIDX ? PIDX[w] : undefined;
  if (p === undefined && PIN_KD[r.k] in PIDX) p = PIDX[PIN_KD[r.k]];
  if (p === undefined) p = PIDX['k-' + r.k];
  if (p === undefined) p = PIDX['k-other'];
  return (r._p = p);
}
function pinSpan(p, w = 22) {
  if (!PINS || p === undefined) return '';
  const s = w / PINS.w, c = p % PINS.cols, rw = Math.floor(p / PINS.cols);
  return `<span class="pin" style="width:${w}px;height:${(PINS.h * s).toFixed(1)}px;background-size:${(PINS.W * s).toFixed(1)}px ${(PINS.H * s).toFixed(1)}px;background-position:-${(c * PINS.w * s).toFixed(1)}px -${(rw * PINS.h * s).toFixed(1)}px"></span>`;
}
const PinM = L.CircleMarker.extend({
  _updateBounds() { const p = this._point, w = this.options.pw / 2 + 2, h = this.options.ph + 2; this._pxBounds = new L.Bounds(p.subtract([w, h]), p.add([w, 2])); },
  _containsPoint(p) { return this._pxBounds.contains(p); },
  _updatePath() {
    const c = this._renderer._ctx; if (!c || !pinReady || this._empty()) return;
    const o = this.options, p = this._point, sx = (o.pin % PINS.cols) * PINS.w, sy = Math.floor(o.pin / PINS.cols) * PINS.h;
    c.save(); c.globalAlpha = o.faded ? .5 : 1;
    c.drawImage(PIMG, sx, sy, PINS.w, PINS.h, Math.round(p.x - o.pw / 2), Math.round(p.y - o.ph), o.pw, o.ph);
    c.restore();
  }
});
let pinMode = false;
function setHere() { if (hereM) { hereM.remove(); hereM = null; } if (S.here) hereM = L.marker(LL(S.here.x, S.here.y), { icon: L.divIcon({ className: '', html: '<div class="here"></div>', iconSize: [22, 22] }), interactive: false }).addTo(map); }
function pass(r) {
  if (F.ids) return F.ids.has(r.i);
  if (!F.kinds.has(r.k)) return false;
  if (F.dist && r.r !== F.dist) return false;
  if (F.notdone && S.done[r.i]) return false;
  if (F.photo && !r.s) return false;
  if (F.ult && !r.u) return false;
  return true;
}
function marker(r, big) {
  if ((pinMode || big) && pinReady) {
    const pw = big ? 38 : 28, m = new PinM(LL(r.x, r.y), { renderer, radius: pw / 2, pin: pinOf(r), pw, ph: Math.round(pw * PINS.h / PINS.w), faded: !!S.done[r.i] && !big });
    m.on('click', () => openItem(r.i)); return m;
  }
  const m = L.circleMarker(LL(r.x, r.y), { renderer, radius: big ? 8 : rad(), weight: big ? 2.5 : 1, color: big ? '#fff' : '#0b0f1a', fillColor: S.done[r.i] ? '#6b7280' : col(r.k), fillOpacity: S.done[r.i] ? .55 : .95 });
  m.on('click', () => openItem(r.i)); return m;
}
function drawAll() {
  if (!map) return; layer.clearLayers();
  const list = DB.filter(pass), n = list.length;
  pinMode = !!(PINS && pinReady) && (!!F.ids || n <= PMAX || map.getZoom() >= PZ);
  if (pinMode) list.sort((a, b) => a.y - b.y);
  for (const r of list) layer.addLayer(marker(r, false));
  $('#filN').textContent = F.ids ? F.ids.size : n;
  $('#bFil').classList.toggle('on', !!(F.ids || F.dist || F.notdone || F.photo || F.ult));
}
function highlight(ids, fit = true) {
  hl.clearLayers(); const pts = [];
  const few = ids.length <= 30;
  for (const i of ids) { const r = BY[i]; if (!r) continue; hl.addLayer(marker(r, few)); pts.push(LL(r.x, r.y)); }
  if (fit && pts.length) { if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), 4)); else map.fitBounds(L.latLngBounds(pts).pad(.25), { paddingBottomRight: [innerWidth < 900 ? 0 : 440, innerWidth < 900 ? innerHeight * .45 : 0], maxZoom: 5 }); }
}

/* ---------- painel ---------- */
/* painel de baixo: abas, subabas e arrastar */
const PARENT = { item: 'res', fil: null, aju: 'mais' }; let lastMain = 'chat', curView = 'chat';
const dock = $('#dock');
const H = { min: () => 84, half: () => Math.round(innerHeight * .46), full: () => Math.round(innerHeight - 70) };
let dState = 'half';
function setDock(st) { dState = st; dock.classList.toggle('min', st === 'min'); dock.style.setProperty('--h', H[st]() + 'px'); }
function tab(v) {
  if (!(v in PARENT)) lastMain = v; curView = v;
  const nv = v in PARENT ? PARENT[v] : v;
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === nv));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  dock.classList.toggle('chat', v === 'chat');
  if (dState === 'min') setDock('half');
  $('#pane').scrollTop = 0;
}
$('#nav').addEventListener('click', e => { if (dragMoved) return; const b = e.target.closest('button'); if (b) tab(b.dataset.v); });
document.addEventListener('click', e => { const b = e.target.closest('[data-back]'); if (b) tab(lastMain); const sb = e.target.closest('[data-sub]'); if (sb) tab(sb.dataset.sub); });
$('#bFil').onclick = () => tab('fil');
let dragY = null, dragH = 0, dragMoved = false;
for (const el of [$('#grab'), $('#nav')]) {
  el.addEventListener('pointerdown', e => { if (innerWidth >= 900) return; dragY = e.clientY; dragH = dock.getBoundingClientRect().height; dragMoved = false; });
}
addEventListener('pointermove', e => { if (dragY === null) return; const dy = e.clientY - dragY; if (Math.abs(dy) > 8) { dragMoved = true; dock.classList.add('drag'); dock.style.setProperty('--h', Math.max(84, Math.min(H.full(), dragH - dy)) + 'px'); } });
addEventListener('pointerup', e => {
  if (dragY === null) return; const dy = e.clientY - dragY; dragY = null; dock.classList.remove('drag');
  if (!dragMoved) { if (e.target.closest('#grab')) setDock(dState === 'min' ? 'half' : dState === 'half' ? 'full' : 'min'); return; }
  const h = dragH - dy; const opts = ['min', 'half', 'full']; let best = 'half', bd = 1e9;
  for (const o of opts) { const d = Math.abs(H[o]() - h); if (d < bd) { bd = d; best = o; } }
  if (dy > 60 && best === dState) best = dState === 'full' ? 'half' : 'min'; if (dy < -60 && best === dState) best = dState === 'min' ? 'half' : 'full';
  setDock(best); setTimeout(() => { dragMoved = false; }, 50);
});
addEventListener('resize', () => setDock(dState));
setDock('half'); dock.classList.add('chat');
function addMsg(cls, text) { const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = text; $('#thread').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; }
const note = t => addMsg('s', t);
let toastT; function toast(t) { let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); } el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }
const kname = k => (KINDS[k] || {}).pt || k;
function rowHTML(r, sub) {
  return `<div class="row" data-id="${esc(r.i)}">${r.s ? `<img class="thumb" data-shot="${esc(r.i)}" alt="">` : (pinSpan(pinOf(r)) || `<span class="dot" style="background:${esc(col(r.k))}"></span>`)}<div class="t"><b>${esc(r.n)}</b><small>${esc(sub || (kname(r.k) + (r.r ? ' · ' + r.r : r.a ? ' · ' + r.a : '') + (r.c ? ' · código ' + r.c : '')))}</small></div><button class="chk${S.done[r.i] ? ' on' : ''}" data-done="${esc(r.i)}" aria-label="Marcar como feito">${S.done[r.i] ? '✓' : ''}</button></div>`;
}
function hydrate(el) { el.querySelectorAll('img[data-shot]').forEach(img => { const r = BY[img.dataset.shot]; if (r) setImg(img, r); }); }
document.addEventListener('click', e => {
  const d = e.target.closest('[data-done]'); if (d) { toggleDone(d.dataset.done); return; }
  const c = e.target.closest('[data-open]'); if (c) { openItem(c.dataset.open); return; }
  const r = e.target.closest('.row[data-id]'); if (r && !e.target.closest('button,a')) openItem(r.dataset.id);
});
function toggleDone(id) {
  if (S.done[id]) delete S.done[id]; else S.done[id] = Date.now(); save();
  $$(`[data-done="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle('on', !!S.done[id]); b.textContent = b.classList.contains('btn') ? (S.done[id] ? 'Feito ✓' : 'Marcar como feito') : (S.done[id] ? '✓' : ''); });
  drawAll(); if (hlIds.size) highlight([...hlIds], false); renderProg();
}
function showResults(title, ids, opts = {}) {
  ids = ids.filter(i => BY[i]); hlIds = new Set(ids); highlight(ids, opts.fit !== false);
  $('#resT').textContent = title + ` (${ids.length})`;
  $('#resB').innerHTML = ids.length ? `<button class="btn s" id="rOnly">Mostrar só estes no mapa</button><button class="btn s" id="rSave">Salvar como filtro</button><button class="btn s" id="rClr">Limpar destaque</button>` : '';
  $('#resL').innerHTML = ids.slice(0, 300).map(i => rowHTML(BY[i])).join('') + (ids.length > 300 ? `<p class="mute">Mostrando 300 de ${ids.length}; todos estão no mapa.</p>` : '') || '<p class="mute">Nada encontrado na base.</p>';
  hydrate($('#resL'));
  if (ids.length) {
    $('#rOnly').onclick = () => { F.ids = new Set(ids); F.label = title; drawAll(); note('Mapa mostrando só: ' + title + '. Para voltar, toque em "Todos" nos filtros.'); };
    $('#rSave').onclick = () => saveFilter(title, { ids });
    $('#rClr').onclick = () => { hl.clearLayers(); hlIds = new Set(); };
  }
  if (!opts.stay) tab('res');
}

/* ---------- ficha ---------- */
function openItem(id) {
  const r = BY[id]; if (!r) return; tab('item'); highlight([id]); hlIds = new Set([id]);
  const src = { gtadb: 'GTADB.org', safecode: 'gta6safecode.com', 'ogm-place': 'Open GTA 6 Map (lugares)', ogm: 'Open GTA 6 Map' }[r.src] || r.src;
  const rows = [['Tipo', r.t || kname(r.k)], ['Categoria', kname(r.k)], ['Distrito', r.r], ['Área', r.a], ['Endereço real', r.ra], ['Serviço', r.sv], ['Onde fica', r.w], ['Dica', r.cl], ['Situação', r.st === 'verified' ? 'código verificado' : r.st], ['Edição', r.u ? 'Só Ultimate Edition (você tem)' : ''], ['Posição', r.apx ? 'aproximada' : ''], ['Fonte', src + (r.gt && r.src !== 'gtadb' ? ' + GTADB' : '')]].filter(x => x[1]);
  const links = [...(r.url || []), r.sfu].filter(u => u && /^https:\/\//.test(u));
  $('#itemB').innerHTML = `${r.s ? '<img id="iImg" alt="Foto do local">' : ''}
  <h2 style="margin-top:10px">${esc(r.n)}</h2>${r.ne ? `<p class="mute">${esc(r.ne)}</p>` : ''}
  ${r.c ? `<p class="code">${esc(r.c)}</p>` : ''}${r.d ? `<p>${esc(r.d)}</p>` : ''}
  ${r.de ? `<details><summary class="mute">Texto original (inglês)</summary><p class="mute">${esc(r.de)}</p></details>` : ''}
  ${r.unc ? '<p class="mute">O GTADB marca este lugar como não confirmado.</p>' : ''}
  <dl class="kv">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
  ${r.g ? `<div>${r.g.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
  ${links.length ? `<div class="src">${links.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`).join('')}</div>` : ''}
  <div class="btns"><button class="btn p" data-done="${esc(r.i)}">${S.done[r.i] ? 'Feito ✓' : 'Marcar como feito'}</button><button class="btn" id="iNear">O que tem perto</button><button class="btn" id="iAsk">Perguntar à IA</button></div>`;
  if (r.s) setImg($('#iImg'), r);
  $('#iNear').onclick = () => showResults('Perto de ' + r.n, nearby(r.x, r.y, 8, null, 40).map(x => x.id));
  $('#iAsk').onclick = () => ask(`Me explica "${r.n}": o que é, o que dá para fazer ali e dicas úteis.`, false, null, r.i);
}

/* ---------- busca manual ---------- */
function textSearch(q, lim = 2000) {
  const w = nrm(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const out = [];
  for (const r of DB) {
    const h = r._h || (r._h = nrm([r.n, r.ne, r.t, kname(r.k), (KINDS[r.k] || {}).en, r.r, r.a, r.c, (r.g || []).join(' '), r.d, r.de, r.w].join(' ')));
    if (w.every(x => h.includes(x))) { const nm = nrm(r.n + ' ' + (r.ne || '')); out.push([r, w.every(x => nm.includes(x)) ? 0 : 1]); }
  }
  out.sort((a, b) => a[1] - b[1]); return out.slice(0, lim).map(x => x[0]);
}
let qT;
$('#q').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { const q = $('#q').value.trim(); if (q.length >= 2) showResults('Busca: ' + q, textSearch(q).map(r => r.i)); }, 350); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const q = $('#q').value.trim(); if (q) showResults('Busca: ' + q, textSearch(q).map(r => r.i)); $('#q').blur(); } });

/* ---------- filtros ---------- */
function renderKinds() {
  const cnt = {}; for (const id in S.done) { const r = BY[id]; if (r) cnt[r.k] = (cnt[r.k] || 0) + 1; }
  const groups = [...new Set(Object.values(KINDS).map(v => v.g))];
  $('#kinds').innerHTML = groups.map(g => {
    const ks = Object.entries(KINDS).filter(([, v]) => v.g === g).sort((a, b) => a[1].pt.localeCompare(b[1].pt));
    return `<details class="grp" open><summary>${esc(g)}</summary>${ks.map(([k, v]) => `<label class="kd"><input type="checkbox" data-k="${esc(k)}" ${F.kinds.has(k) ? 'checked' : ''}>${pinSpan(KPIN[k], 18) || `<span class="dot" style="background:${esc(v.c)}"></span>`}<span class="t">${esc(v.pt)}</span><span class="mute">${cnt[k] || 0}/${v.n}</span></label>`).join('')}</details>`;
  }).join('');
}
$('#kinds').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? F.kinds.add(k) : F.kinds.delete(k); F.ids = null; drawAll(); });
$('#fAll').onclick = () => { F.kinds = new Set(Object.keys(KINDS)); F.ids = null; renderKinds(); drawAll(); };
$('#fNone').onclick = () => { F.kinds = new Set(); F.ids = null; renderKinds(); drawAll(); };
$('#fDist').onchange = e => { F.dist = e.target.value; F.ids = null; drawAll(); };
for (const [id, k] of [['#fNot', 'notdone'], ['#fPho', 'photo'], ['#fUlt', 'ult']]) $(id).onchange = e => { F[k] = e.target.checked; F.ids = null; drawAll(); };
function saveFilter(name, f) {
  const box = document.createElement('div'); box.className = 'm s'; box.innerHTML = `Nome do filtro:<input class="in" value="${esc(name)}" style="margin:6px 0"><button class="btn s p">Salvar</button>`;
  tab('chat'); $('#thread').appendChild(box); box.querySelector('input').focus();
  box.querySelector('button').onclick = () => {
    const nm = box.querySelector('input').value.trim() || name;
    S.saved.push({ id: 'f' + Date.now(), name: nm, f: f.ids ? { ids: [...f.ids] } : { kinds: [...F.kinds], dist: F.dist, notdone: F.notdone, photo: F.photo, ult: F.ult } });
    save(); renderSaved(); box.textContent = 'Filtro "' + nm + '" salvo em Filtros → Meus filtros.';
  };
}
$('#fSave').onclick = () => saveFilter(F.ids ? F.label : 'Meu filtro', F.ids ? { ids: F.ids } : {});
function renderSaved() {
  $('#savedL').innerHTML = S.saved.length ? S.saved.map(s => `<div class="row"><div class="t"><b>${esc(s.name)}</b><small>${s.f.ids ? s.f.ids.length + ' pontos' : (s.f.kinds || []).length + ' categorias' + (s.f.dist ? ' · ' + esc(s.f.dist) : '')}</small></div><button class="btn s" data-use="${esc(s.id)}">Usar</button><button class="btn s" data-del="${esc(s.id)}">Apagar</button></div>`).join('') : 'Nenhum ainda.';
}
$('#savedL').addEventListener('click', e => {
  const u = e.target.closest('[data-use]'), d = e.target.closest('[data-del]');
  if (d) { S.saved = S.saved.filter(s => s.id !== d.dataset.del); save(); renderSaved(); return; }
  if (!u) return; const s = S.saved.find(x => x.id === u.dataset.use); if (!s) return;
  if (s.f.ids) { F.ids = new Set(s.f.ids); F.label = s.name; drawAll(); showResults(s.name, s.f.ids, { stay: true }); }
  else { F.ids = null; F.kinds = new Set(s.f.kinds); F.dist = s.f.dist || ''; F.notdone = !!s.f.notdone; F.photo = !!s.f.photo; F.ult = !!s.f.ult; syncFilterUI(); }
});
function syncFilterUI() { $('#fDist').value = F.dist; $('#fNot').checked = F.notdone; $('#fPho').checked = F.photo; $('#fUlt').checked = F.ult; renderKinds(); drawAll(); }
function applyFilter(f) {
  if (!f) return; const ks = (f.categorias || []).filter(k => KINDS[k]);
  if (ks.length) F.kinds = new Set(ks);
  F.dist = DISTN.includes(f.distrito) ? f.distrito : ''; F.notdone = !!f.nao_feitos; F.ult = !!f.ultimate; F.photo = !!f.com_foto; F.ids = null; syncFilterUI();
}

/* ---------- roteiro ---------- */
function ytLink(s) { if (!s || !s.video || !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(s.video)) return ''; let u = s.video; const t = String(s.minuto || '').match(/^(\d+):(\d{2})(?::(\d{2}))?$/); if (t) { const sec = t[3] ? (+t[1]) * 3600 + (+t[2]) * 60 + (+t[3]) : (+t[1]) * 60 + (+t[2]); u += (u.includes('?') ? '&' : '?') + 't=' + sec; } return `<a href="${esc(u)}" target="_blank" rel="noopener" class="vid">▶ ver no vídeo${s.minuto ? ' (' + esc(s.minuto) + ')' : ''}</a>`; }
function renderRoute(title) {
  routeL.clearLayers();
  if (!route.length) { $('#rotL').innerHTML = '<p class="mute">Sem roteiro ativo. Peça um à IA, por exemplo: "monta um roteiro pros cofres de Port Gellhorn".</p><h3>Roteiros salvos</h3><div id="rtSaved"></div>'; renderRouteSaved(); return; }
  const pts = route.map(s => BY[s.id]).filter(Boolean).map(r => LL(r.x, r.y));
  if (pts.length > 1) routeL.addLayer(L.polyline(pts, { color: '#ff2e88', weight: 3, dashArray: '6 6' }));
  route.forEach((s, n) => { const r = BY[s.id]; if (r) routeL.addLayer(L.marker(LL(r.x, r.y), { icon: L.divIcon({ className: '', html: `<div class="num">${n + 1}</div>`, iconSize: [28, 28] }) }).on('click', () => openItem(r.i))); });
  if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(.25), { maxZoom: 5 });
  $('#rotL').innerHTML = `<p class="mute">${esc(title || '')}</p>` + route.map((s, n) => { const r = BY[s.id]; if (!r) return ''; return `<div class="row" data-id="${esc(r.i)}"><span class="numL">${n + 1}</span>${r.s ? `<img class="thumb" data-shot="${esc(r.i)}" alt="">` : ''}<div class="t"><b>${esc(r.n)}</b><small>${esc(s.fazer || '')}</small>${ytLink(s)}</div><button class="chk${S.done[r.i] ? ' on' : ''}" data-done="${esc(r.i)}" aria-label="Feito">${S.done[r.i] ? '✓' : ''}</button></div>`; }).join('') +
    `<div class="btns"><button class="btn s" id="rtOpt">Reordenar pelo caminho mais curto</button><button class="btn s p" id="rtSave">Salvar roteiro</button><button class="btn s" id="rtClr">Limpar</button></div><h3>Roteiros salvos</h3><div id="rtSaved"></div>`;
  hydrate($('#rotL'));
  $('#rtOpt').onclick = () => { const rs = route.filter(s => BY[s.id]); let cur = S.here || BY[rs[0].id]; const out = [], left = [...rs]; while (left.length) { let bi = 0, bd = 1e9; left.forEach((s, i) => { const r = BY[s.id], d = Math.hypot(r.x - cur.x, r.y - cur.y); if (d < bd) { bd = d; bi = i; } }); const s = left.splice(bi, 1)[0]; out.push(s); cur = BY[s.id]; } route = out; renderRoute(title + ' (reordenado pela distância)'); };
  $('#rtSave').onclick = () => { S.routes.push({ id: 'r' + Date.now(), name: title || 'Roteiro', steps: route }); save(); renderRouteSaved(); toast('Roteiro salvo.'); };
  $('#rtClr').onclick = () => { route = []; renderRoute(); };
  renderRouteSaved();
}
function renderRouteSaved() {
  const el = $('#rtSaved'); if (!el) return;
  el.innerHTML = S.routes.map(r => `<div class="row"><div class="t"><b>${esc(r.name)}</b><small>${r.steps.length} paradas</small></div><button class="btn s" data-rt="${esc(r.id)}">Abrir</button><button class="btn s" data-rtd="${esc(r.id)}">Apagar</button></div>`).join('') || '<p class="mute">Nenhum.</p>';
  el.onclick = e => { const o = e.target.closest('[data-rt]'), d = e.target.closest('[data-rtd]'); if (o) { const r = S.routes.find(x => x.id === o.dataset.rt); route = r.steps; renderRoute(r.name); } if (d) { S.routes = S.routes.filter(x => x.id !== d.dataset.rtd); save(); renderRouteSaved(); } };
}

/* ---------- ferramentas da IA ---------- */
function brief(r) { const o = { id: r.i, nome: r.n, tipo: r.t || kname(r.k), categoria: r.k }; if (r.r) o.distrito = r.r; if (r.a) o.area = r.a; if (r.d) o.desc = r.d.slice(0, 420); if (r.c) o.codigo = r.c; if (r.w) o.onde = r.w.slice(0, 180); if (r.g) o.etiquetas = r.g.slice(0, 6); if (r.u) o.ultimate = true; if (S.done[r.i]) o.feito = true; if (r.unc) o.nao_confirmado = true; return o; }
function nearby(x, y, raio, cats, lim) { const out = []; for (const r of DB) { if (cats && cats.length && !cats.includes(r.k)) continue; const d = Math.hypot(r.x - x, r.y - y); if (d <= raio) out.push([r, d]); } out.sort((a, b) => a[1] - b[1]); return out.slice(0, lim || 50).map(([r, d]) => Object.assign(brief(r), { distancia: +d.toFixed(1) })); }
function guideSearch(t) {
  const w = nrm(t).split(/\s+/).filter(x => x.length > 2);
  const SA = GUIDE.fontes_all || {};
  const caps = (GUIDE.caps || []).map(c => ({ capitulo: c.n, nome: c.nome, ponto_sem_volta: c.psv, missoes: c.missoes.map((m, i) => m.nome + (m.nota ? ' — ' + m.nota : '') + (S.mis[c.n + ':' + i] ? ' [feita]' : '')) }));
  const per = (GUIDE.perd || []).map((p, i) => ({ capitulo: p.cap === 0 ? 'Prólogo' : p.cap, nome: p.nome, como: p.como, divergencia: p.div, feito: !!S.per[i], fontes: p.fontes.map(f => SA[f]).filter(Boolean) }));
  const scP = o => { const h = nrm(JSON.stringify(o)); return w.filter(x => h.includes(x)).length; };
  const perHit = per.map(p => [p, scP(p)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  const sc = o => { const h = nrm(JSON.stringify(o)); return w.filter(x => h.includes(x)).length; };
  const it = GUIDE.I.map(i => [i, sc(i)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  return { aviso: 'Guia curado com fontes: missões de todos os capítulos, perdíveis e detalhes extras do Capítulo 1.', progresso_do_jogador: progressInfo(), capitulos: caps, perdiveis_relacionados: perHit.length ? perHit : per, fontes_gerais: Object.values(SA), detalhes_capitulo1: it.map(i => ({ nome: i.n, missao: i.mis, local: i.loc, quando: i.quando, passos: i.passos, se_perder: i.se, recompensa: i.rew, divergencia: i.div, confianca: i.conf, fontes: (i.fontes || []).map(f => GUIDE.S[f]).filter(Boolean) })) };
}
function progressInfo() {
  for (const c of GUIDE.caps || []) { const i = c.missoes.findIndex((m, j) => !S.mis[c.n + ':' + j]); if (i >= 0) return `Capítulo ${c.n} (${c.nome}); próxima missão: ${c.missoes[i].nome}`; }
  return Object.keys(S.mis).length ? 'história concluída' : 'não informado';
}
/* ---------- IA: Claude (assinatura do jogador) com pesquisa na web ---------- */
/* ---------- Gemini: modelo fixo, uma chamada por pergunta, sem ferramentas ----------
   Padrão: gemini-3.5-flash-lite — o modelo que o próprio Google indica e que é gratuito no plano grátis.
   Se o Google aposentar esse nome (erro 404), o app troca sozinho pelo Flash-Lite mais novo da lista (ler a lista não gasta cota). */
const MODEL_DEFAULT = 'gemini-3.5-flash-lite';
['lp-model', 'lp-models', 'lp-check'].forEach(k => localStorage.removeItem(k)); // limpa escolhas das versões antigas
const curModel = () => localStorage.getItem('le-model') || MODEL_DEFAULT;
async function gfetch(path, body) {
  const init = { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': cfg.k.trim() } };
  if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  try { return await fetch(GEM + path, init); }
  catch (e) { throw new Error(navigator.onLine === false ? 'Sem internet no aparelho.' : 'Não consegui falar com o Google. Confira a internet e tente de novo.'); }
}
async function newestLite() {
  const r = await gfetch('models?pageSize=200'); const j = await r.json().catch(() => ({}));
  const ms = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', '')).filter(m => /^gemini-\d[\d.]*-flash-lite$/.test(m));
  return ms.sort((x, y) => y.localeCompare(x, undefined, { numeric: true }))[0] || null;
}
async function gem(body, t = {}) {
  if (!cfg.k) throw Object.assign(new Error('Falta a chave do Gemini.'), { code: 'nokey' });
  const model = curModel(); if (typeof LOGX === 'object') { LOGX.chamadas = (LOGX.chamadas || 0) + 1; LOGX.ia = 'gemini ' + model; }
  const r = await gfetch('models/' + model + ':generateContent', body);
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const msg = (j.error && j.error.message) || ('erro ' + r.status);
  if (r.status === 404 && !t.nf) { const nm = await newestLite(); if (nm && nm !== model) { localStorage.setItem('le-model', nm); return gem(body, { ...t, nf: true }); } }
  if ((r.status === 503 || r.status === 500) && !t.busy) { status('O Google está ocupado, tentando de novo…'); await sleep(4000); return gem(body, { ...t, busy: true }); }
  if (r.status === 503 || r.status === 500) throw new Error('O Google está sobrecarregado agora. Pergunte de novo daqui a pouco.');
  if (r.status === 429) throw Object.assign(new Error(/per ?minute|PerMinute/i.test(msg) ? 'Muitas perguntas seguidas. Espere 1 minuto e pergunte de novo.' : 'Acabou a cota grátis de hoje do Google. Ela volta às 5h (horário de Brasília).'), { raw: msg });
  if ((r.status === 400 || r.status === 403) && /api key|api_key|permission/i.test(msg)) throw Object.assign(new Error('O Google recusou a chave. Confira em Mais → Ajustes.'), { code: 'nokey' });
  throw new Error('O Google respondeu ' + r.status + ': ' + msg.slice(0, 200));
}
const textOf = j => ((j.candidates || [])[0]?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
const sourcesOf = j => { const g = ((j.candidates || [])[0] || {}).groundingMetadata || {}; const seen = new Set(); return (g.groundingChunks || []).map(c => c.web).filter(w => w && w.uri && !seen.has(w.uri) && seen.add(w.uri)).map(w => ({ url: w.uri, title: w.title || w.uri })); };
function initAI() { renderSettings(); if (!cfg.k) keyHelp(); }
function keyHelp() {
  const d = addMsg('s', ''); d.innerHTML = `<b>Falta a chave do Gemini.</b><br>1. Abra <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> e entre com sua conta Google.<br>2. Toque em "Create API key" e copie a chave.<br>3. Aqui no app, vá em <b>Ajustes</b>, cole a chave e toque em <b>Salvar</b>.`;
  const b = document.createElement('button'); b.className = 'btn s p'; b.style.marginTop = '8px'; b.textContent = 'Abrir Ajustes'; b.onclick = () => tab('aju'); d.appendChild(b);
}
// resposta da IA = texto livre + bloco ```json com as ações do mapa no final
function splitAns(t) {
  t = String(t || ''); let js = null, txt = t;
  const k = t.lastIndexOf('```json');
  if (k >= 0) { const e = t.indexOf('```', k + 7); const blk = t.slice(k + 7, e > 0 ? e : undefined); js = parse(blk); txt = (t.slice(0, k) + (e > 0 ? t.slice(e + 3) : '')).trim(); }
  else if (/^\s*\{/.test(t)) { js = parse(t); txt = ''; }
  else { const b = t.lastIndexOf('\n{'); if (b > 0) { const j2 = parse(t.slice(b)); if (j2) { js = j2; txt = t.slice(0, b).trim(); } } }
  if (!js && !txt) return null;
  js = js || {}; if (txt && (!js.resposta || txt.length > String(js.resposta).length)) js.resposta = txt;
  return js;
}
function mdLite(t) {
  return esc(String(t || '')).replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n{3,}/g, '\n\n');
}
function parse(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; } }
let stMsg = null; const status = t => { if (stMsg) stMsg.textContent = t; };
/* liga cada lugar citado pela pesquisa a um ponto que já existe na base */
const KIND_HINT = { oficina: ['shop', 'gtadb'], mecanica: ['shop', 'gtadb'], tunagem: ['shop', 'gtadb'], roupa: ['clothing', 'shop', 'store', 'gtadb'], loja: ['shop', 'store', 'clothing', 'gtadb'], arma: ['shop', 'gtadb'], cofre: ['safe'], flamingo: ['flamingo'], easter: ['easteregg'], segredo: ['easteregg'], bar: ['gtadb', 'food'], restaurante: ['food', 'gtadb'] };
const SRC_RANK = { ogm: 0, safecode: 1, 'ogm-place': 2, gtadb: 3 };
function matchPlace(l) {
  const names = [l.nome, l.nome_en].filter(Boolean).map(n => nrm(n).replace(/[^a-z0-9]+/g, ' ').trim()).filter(n => n.length > 2);
  if (!names.length) return { ok: false, cands: [] };
  const tw = nrm((l.tipo || '') + ' ' + (l.categoria || '')); const hint = new Set(Object.entries(KIND_HINT).filter(([k]) => tw.includes(k)).flatMap(([, v]) => v)); if (l.categoria && KINDS[l.categoria]) hint.add(l.categoria);
  const bairro = nrm(l.bairro || '');
  const scored = [];
  for (const r of DB) {
    const rn = nrm((r.n || '') + ' | ' + (r.ne || '')).replace(/[^a-z0-9|]+/g, ' ').replace(/ *\| */g, '|').trim();
    let s = 0;
    for (const n of names) {
      if (rn.split('|').some(x => x.trim() === n)) s = Math.max(s, 10);
      else if (rn.includes(n)) s = Math.max(s, 7);
      else { const t = n.split(' ').filter(x => x.length > 2 || /^\d+$/.test(x)); const words = rn.split(/[ |]/); const hit = t.filter(x => /^\d+$/.test(x) ? words.includes(x) : rn.includes(x)).length; if (t.length && hit / t.length >= .6) s = Math.max(s, 3 + 4 * hit / t.length - (t.some(x => /^\d+$/.test(x) && !words.includes(x)) ? 3 : 0)); }
    }
    if (!s) continue;
    if (hint.size && hint.has(r.k)) s += 1.5;
    if (bairro && nrm((r.r || '') + ' ' + (r.a || '')).includes(bairro)) s += 1.5;
    scored.push([r, s]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  const best = scored[0];
  if (best && best[1] >= 7) {
    // empate: o mesmo lugar vindo de duas bases (pontos colados) vira um só; filiais diferentes aparecem todas
    const tied = scored.filter(x => x[1] === best[1]).map(x => x[0]).sort((a, b) => (SRC_RANK[a.src] ?? 9) - (SRC_RANK[b.src] ?? 9));
    const uniq = []; for (const r of tied) if (!uniq.some(u => Math.hypot(u.x - r.x, u.y - r.y) < 6)) uniq.push(r);
    if (uniq.length === 1 || bairro) return { ok: true, r: uniq[0], rs: [uniq[0]] };
    // várias filiais só quando todas têm exatamente o nome pedido (ex.: uma rede de lojas)
    const want = nrm(l.nome || ''); if (uniq.length <= 8 && uniq.every(r => nrm(r.n) === want || nrm(r.ne || '') === want)) return { ok: true, r: uniq[0], rs: uniq };
  }
  return { ok: false, cands: scored.slice(0, 3).map(x => x[0]) };
}
/* ===== IA em UMA chamada: o app recupera os dados localmente e manda tudo junto
   (padrão "recupera e depois gera"). A busca do Google vai ligada na mesma chamada. ===== */
let busy = false, selId = null;
/* busca local: singular/plural, sinônimos de jogador e peso menor para palavras que aparecem em tudo */
const SYN = { 'maquina do tempo': ['vice city portal', 'portal'], 'viagem no tempo': ['vice city portal', 'portal'], 'voltar no tempo': ['vice city portal', 'portal'], 'portal do tempo': ['vice city portal', 'portal'], 'tommy vercetti': ['vice city portal', 'portal'], blindad: ['carro forte', 'carros fortes', 'armored', 'stockade', 'transporte de valores', 'money truck', 'swat', 'brigade', 'apc', 'tanque', 'tank'], 'carro forte': ['armored', 'stockade', 'money truck'], 'carro-forte': ['armored', 'stockade', 'money truck'], forte: [], oficina: ['mod shop', 'customs', 'pay n spray'], tunag: ['mod shop', 'customs'], mecanic: ['mod shop', 'customs'], cofre: ['safe', 'cofre'], arma: ['ammu', 'weapon', 'gun'], municao: ['ammu', 'ammo'], roupa: ['clothing', 'roupa'], helicoptero: ['helicopter', 'heli'], aviao: ['plane', 'airplane', 'jet'], barco: ['boat', 'marina'], moto: ['motorcycle', 'bike'], tesouro: ['treasure'], alien: ['alien', 'ufo', 'et '], extraterrestre: ['alien', 'ufo'], ovni: ['ufo', 'alien'], disco: ['ufo'], fantasma: ['ghost'], segredo: ['easter egg', 'secret'], esconderijo: ['safehouse', 'hideout'], casa: ['safehouse', 'house'], posto: ['gas station', 'posto'], hospital: ['hospital'], policia: ['police'], banco: ['bank'], assalto: ['robbery', 'heist', 'assalto'] };
const stem = w => w.length > 4 && /es$/.test(w) && !/(ses|zes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) ? w.slice(0, -1) : w;
let TERMN = new Map(), SERIES = null;
function retrieve(q) {
  const STOP = new Set(['onde', 'fica', 'ficam', 'como', 'qual', 'quais', 'que', 'tem', 'pra', 'para', 'com', 'dos', 'das', 'uma', 'um', 'meu', 'minha', 'mais', 'perto', 'quero', 'todos', 'todas', 'me', 'mostra', 'explica', 'sobre', 'isso', 'esse', 'essa', 'ponto', 'pontos', 'mapa', 'marca', 'marcar', 'marque', 'achar', 'acho', 'encontrar', 'jogo', 'the', 'and', 'what', 'where', 'faz', 'faca', 'fazer', 'tutorial', 'passo', 'completo', 'preciso', 'pode', 'dar', 'manda', 'explique', 'favor']);
  const qn = nrm(q).replace(/[^a-z0-9 -]/g, ' ');
  const words = qn.replace(/-/g, ' ').split(/\s+/).filter(x => x.length > 2 && !STOP.has(x)).map(stem);
  const terms = new Set(words), orig = new Set(words);
  for (const [k, v] of Object.entries(SYN)) if (qn.includes(k) || words.some(w => w.startsWith(k))) v.forEach(t => terms.add(t));
  const T = [...terms].filter(Boolean);
  if (!T.length) return [];
  const hay = r => r._h || (r._h = nrm([r.i.replace(/-/g, ' '), r.n, r.ne, r.t, kname(r.k), (KINDS[r.k] || {}).en, r.r, r.a, r.c, (r.g || []).join(' '), r.d, r.de, r.w].join(' ')));
  // palavra inteira (ou começo de palavra): "russo" não pega "Zorrusso"
  const RXC = {}, RX = t => RXC[t] || (RXC[t] = new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  for (const t of T) if (!TERMN.has(t)) { let n = 0; const re = RX(t); for (const r of DB) if (re.test(hay(r))) n++; TERMN.set(t, n); }
  const wt = t => { const n = TERMN.get(t) || 0; return (n > 400 ? .2 : n > 120 ? .6 : 1) * (orig.has(t) ? 1 : .6); };
  const sc = new Map();
  for (const r of DB) {
    const nm = nrm(r.n + ' ' + (r.ne || '')), h = hay(r);
    const tg = r.g && r.g.length ? nrm(r.g.join(' ')) : '';
    let s = 0; for (const x of T) { const re = RX(x); if (re.test(nm)) s += 3 * wt(x); else if (re.test(h)) s += wt(x); if (tg && re.test(tg)) s += 2; }
    if (s >= .9) sc.set(r, s);
  }
  const top = [...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([r]) => r);
  // séries inteiras: se um ponto faz parte de uma série curta (ex.: as 14 paradas do portal de Vice City), manda a série toda, em ordem
  if (!SERIES) { SERIES = {}; for (const r of DB) { const k = ptype(r.i); if (k !== r.i) (SERIES[k] || (SERIES[k] = [])).push(r); } }
  const out = [], seen = new Set(), add = r => { if (!seen.has(r.i)) { seen.add(r.i); out.push(r); } };
  for (const r of top) { add(r); const k = ptype(r.i), g = SERIES[k]; if (g && g.length >= 3 && g.length <= 30 && top.indexOf(r) < 15) g.slice().sort((a, b) => a.i.localeCompare(b.i, undefined, { numeric: true })).forEach(add); }
  return out.slice(0, 45);
}
function applyMapFilter(f) {
  if (!f) return [];
  let rs = DB;
  const cats = (f.categorias || []).filter(k => KINDS[k]);
  if (cats.length) rs = rs.filter(r => cats.includes(r.k));
  if (f.distrito) rs = rs.filter(r => r.r === f.distrito);
  if (f.etiqueta) rs = rs.filter(r => (r.g || []).some(t => nrm(t).includes(nrm(f.etiqueta))));
  if (f.texto) { const ids = new Set(textSearch(f.texto, 5000).map(r => r.i)); rs = rs.filter(r => ids.has(r.i)); }
  if (f.ultimate) rs = rs.filter(r => r.u);
  if (f.nao_feitos) rs = rs.filter(r => !S.done[r.i]);
  if (f.com_codigo) rs = rs.filter(r => r.c);
  if (f.perto_de) { const c = f.perto_de === 'aqui' ? S.here : BY[f.perto_de]; if (c) rs = rs.filter(r => Math.hypot(r.x - c.x, r.y - c.y) <= (f.raio || 12)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)); }
  if (!cats.length && !f.distrito && !f.etiqueta && !f.texto && !f.perto_de && !f.ultimate && !f.com_codigo) return [];
  return rs.slice(0, Math.min(f.limite || 400, 400)).map(r => r.i);
}
function nnOrder(ids) { const rs = ids.map(i => BY[i]).filter(Boolean); if (!rs.length) return []; let cur = S.here || rs[0]; const out = [], left = [...rs]; while (left.length) { let bi = 0, bd = 1e9; left.forEach((r, i) => { const d = Math.hypot(r.x - cur.x, r.y - cur.y); if (d < bd) { bd = d; bi = i; } }); cur = left.splice(bi, 1)[0]; out.push(cur.i); } return out; }
function buildPrompt(q, pointId, ext) {
  const cand = retrieve(q); const ctx = {};
  if (pointId && BY[pointId]) { const r = BY[pointId]; ctx.ponto_selecionado = Object.assign(brief(r), { desc: r.d, desc_en: r.de, dica: r.cl, endereco_real: r.ra }); ctx.perto_do_ponto = nearby(r.x, r.y, 6, null, 15).filter(x => x.id !== r.i); }
  if (S.here && /perto|aqui|proxim|redor|onde estou/i.test(nrm(q))) ctx.perto_do_jogador = nearby(S.here.x, S.here.y, 8, null, 20);
  if (cand.length) ctx.pontos_relacionados = cand.map(brief);
  const g = guideSearch(q); ctx.guia = { progresso: g.progresso_do_jogador, perdiveis_relacionados: g.perdiveis_relacionados.slice(0, 8), pontos_sem_volta: (GUIDE.caps || []).map(c => 'Cap. ' + c.n + ': ' + c.psv) };
  if (/miss|cap[ií]tulo|ordem|hist[oó]ria/i.test(q)) ctx.guia.missoes = g.capitulos;
  const fase = ext && ext.web ? 'web' : ext && ext.wiki && !ext.pre ? 'wiki' : ext && ext.video ? 'video' : 'app';
  const pesq = ext && ext.web ? `PESQUISA: leia estas páginas de guias com a ferramenta de URL e use o que elas dizem:\n${ext.web.join('\n')}` : ext && ext.wiki ? `PESQUISA (o app buscou agora na wiki do GTA; a wiki cobre todos os GTAs, use só o que for de GTA VI):\n${ext.wiki.map(w => '### ' + w.titulo + ' (' + w.url + ')\n' + w.texto).join('\n\n')}`
    : ext && ext.video ? `PESQUISA: vídeo do YouTube anexado ("${ext.video.titulo}", de ${ext.video.canal}). Assista e use o que ele mostra.` : 'PESQUISA: nada encontrado ainda.';
  const extra = fase === 'app' ? ',"busca_en":"2 a 6 palavras em inglês para o app pesquisar mais na wiki e no YouTube","precisa_pesquisar":true ou false' : ',"nao_achou":true se a pesquisa não responde o pedido';
  return `Você é o assistente do app Leonida Explorer, um mapa interativo de GTA VI (lançado em 19/11/2026). Converse com o jogador em português do Brasil, de forma natural e completa, como um bom guia explicaria, sem limite de tamanho. Entenda o pedido do jeito que ele falou. Se for tutorial, passo a passo ou "como faço", explique tudo: onde ir, o que fazer, com quem falar, códigos, dicas e recompensas.
Você não tem busca própria nem conhece GTA VI de memória: use a PESQUISA abaixo e os PONTOS DO MAPA do app. O que não estiver nelas, diga que não encontrou em vez de inventar.
${pesq}
PONTOS DO MAPA E GUIA DO APP: ${JSON.stringify(ctx)}
No final do texto, coloque um bloco \`\`\`json com as ações no mapa:
{"titulo":"curto","mostrar":["ids dos PONTOS DO MAPA que respondem ao pedido, só o que foi pedido"],"roteiro":null ou [{"id":"id","fazer":"o que fazer"}] (só para passo a passo, na ordem, cada id confirmado pela descrição do ponto),"lugares":[{"nome":"nome no jogo","nome_en":"em inglês","bairro":"bairro"}] (lugares do pedido que não estão nos PONTOS DO MAPA),"filtro_mapa":null ou {"categorias":["chaves"],"distrito":null,"texto":null,"perto_de":null,"raio":12,"nao_feitos":false} (para uma categoria inteira),"limpar_mapa":false${extra}}
Use só ids dos PONTOS DO MAPA. Categorias (chave=nome): ${Object.entries(KINDS).map(([k, v]) => k + '=' + v.pt).join('; ')}. Distritos: ${DISTN.join(', ')}.
PEDIDO: ${q}`;
}
/* ---------- pesquisa na internet: o Gemini lê páginas de busca e depois os guias que escolher (ferramenta de URL) ---------- */
async function webFind(q, terms) {
  const qs = encodeURIComponent('GTA 6 ' + terms);
  const serp = ['https://www.bing.com/search?q=' + qs, 'https://html.duckduckgo.com/html/?q=' + qs];
  const j = await gem({ contents: [{ role: 'user', parts: [{ text: 'Estas são páginas de resultado de busca:\n' + serp.join('\n') + '\nLeia as duas e escolha até 3 links de guias de GTA VI (o jogo saiu em 19/11/2026; ignore GTA V, rumores e páginas de antes do lançamento) que respondem a este pedido de um jogador: "' + q + '". Prefira GTABase, PowerPyx, VGC, IGN, GameRant, Shacknews, games.gg, wikis. Responda SOMENTE com JSON {"urls":["https://..."]}' }] }], tools: [{ url_context: {} }], generationConfig: { temperature: 0 } });
  const urls = ((parse(textOf(j)) || {}).urls || []).filter(u => /^https:\/\//.test(u) && !/bing\.com|duckduckgo\.com|google\.com\/search/.test(u)).slice(0, 3);
  LOGX.etapas.push('internet: busca "' + terms + '" -> ' + (urls.join(' , ') || 'nada'));
  return urls;
}
/* ---------- busca comum: wiki do GTA (grátis, sem chave) ---------- */
const TUTO_RX = /tutorial|passo a passo|como (eu )?(faco|libero|desbloqueio|comeco|inicio|completo|termino|consigo|pego|acho|encontro)|missao secreta|missoes secretas|easter egg|segredo/;
// termos da wiki sem gastar IA: nomes em inglês dos pontos que o app já achou (ex.: "President Russo's Bunkers")
function wikiTerms(cands) {
  const c = {}; for (const r of cands.slice(0, 8)) { const n = (r.ne || r.n || '').replace(/\(.*?\)/g, '').trim(); const base = n.includes(':') ? n.split(':')[0].trim() : n; if (base) c[base] = (c[base] || 0) + (n.includes(':') ? 2 : 1); }
  const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return best ? best[0] : '';
}
const WIKI = 'https://gta.fandom.com/';
const cleanWiki = t => t.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\[\[(File|Image|Arquivo|Category):[^\]]*\]\]/gi, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\{[^{}]*\}\}/g, '')
  .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
async function wikiSearch(terms) {
  let rs; try { rs = await fetch(WIKI + 'api.php?action=query&list=search&format=json&origin=*&srlimit=6&srsearch=' + encodeURIComponent(terms + ' GTA VI')); } catch (e) { throw new Error('sem resposta do site (bloqueio ou internet)'); }
  if (!rs.ok) throw new Error('o site respondeu ' + rs.status);
  const sj = await rs.json();
  const titles = ((sj.query || {}).search || []).map(x => x.title).filter(t => !/:/.test(t)).slice(0, 4);
  const pages = await Promise.all(titles.map(async t => {
    try {
      const pj = await (await fetch(WIKI + 'api.php?action=parse&format=json&origin=*&redirects=1&prop=wikitext&page=' + encodeURIComponent(t))).json();
      const raw = ((pj.parse || {}).wikitext || {})['*'] || ''; const txt = cleanWiki(raw);
      if (!/GTA ?VI\b|Grand Theft Auto VI|Leonida/i.test(raw)) return null;
      return { titulo: t, url: WIKI + 'wiki/' + encodeURIComponent(t.replace(/ /g, '_')), texto: txt.slice(0, 4500) };
    } catch (e) { return null; }
  }));
  return pages.filter(Boolean).slice(0, 3);
}
/* ---------- YouTube: só se a wiki não resolver; usa a mesma chave do Gemini ---------- */
async function ytSearch(terms) {
  const r = await fetch('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=3&videoDuration=medium&publishedAfter=2026-11-19T00:00:00Z&q=' + encodeURIComponent(terms + ' GTA 6') + '&key=' + encodeURIComponent(cfg.k.trim()));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const m = JSON.stringify(j.error || {}); throw Object.assign(new Error(m), { code: /accessNotConfigured|SERVICE_DISABLED|has not been used|disabled/i.test(m) ? 'ytoff' : /BLOCKED|blocked|not allowed|restricted/i.test(m) ? 'ytblocked' : /quota/i.test(m) ? 'ytquota' : 'yt' }); }
  const it = (j.items || [])[0]; if (!it) return null;
  return { id: it.id.videoId, url: 'https://www.youtube.com/watch?v=' + it.id.videoId, titulo: it.snippet.title, canal: it.snippet.channelTitle };
}
const YT_HELP = { ytoff: 'Para eu poder assistir tutoriais do YouTube, falta ligar a API do YouTube no seu projeto do Google (uma vez só): abra <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">este link</a>, confira no topo se o projeto é o mesmo da sua chave do Gemini e toque em <b>Ativar</b>. É grátis.', ytblocked: 'A sua chave do Gemini está limitada só ao Gemini, então não consigo buscar no YouTube com ela.', ytquota: 'A cota grátis do YouTube de hoje acabou (volta às 5h).' };

/* ---------- tutoriais verificados (data/tags.json): passos, ids e códigos conferidos em guias; respondem sem gastar IA ---------- */
const TUTQ = /tutorial|passo a passo|como (eu )?(faco|libero|desbloqueio|comeco|inicio|completo|termino|consigo|pego|acho|encontro|abro)|missao secreta|missoes secretas|easter egg|segredo|missao do|missao da/;
/* ---------- TUTORIAL: pesquisa o tutorial → lista os lugares de cada passo → confere cada lugar no mapa do app → marca → escreve o tutorial ---------- */
function buildTutPrompt(q, src) {
  const cand = retrieve(q).map(brief);
  const fonte = src.web ? `PESQUISA: leia estas páginas de guias com a ferramenta de URL; o tutorial está nelas:\n${src.web.join('\n')}` : src.wiki ? `PESQUISA (tutorial achado agora na wiki do GTA; a wiki cobre todos os GTAs, use só o que for de GTA VI):\n${src.wiki.map(w => '### ' + w.titulo + ' (' + w.url + ')\n' + w.texto).join('\n\n')}`
    : src.video ? `PESQUISA: tutorial em vídeo do YouTube anexado ("${src.video.titulo}", de ${src.video.canal}). Assista e use o que ele mostra.`
    : `Pesquise o tutorial na internet como no Google, em guias publicados depois de 19/11/2026 (ignore rumores e GTA V).`;
  return `Você é o assistente do app Leonida Explorer, um mapa interativo de GTA VI. O jogador pediu um tutorial. Escreva o tutorial completo em português do Brasil, natural e detalhado, sem limite de tamanho e SEM RESUMIR: todos os passos, um por um, com onde ir, o que fazer, qual botão ou alavanca (símbolo, cor, letra), horários, avisos (alarme, o que reinicia a sequência), códigos, dicas e recompensas. Junte o que a pesquisa diz com as descrições dos PONTOS DO MAPA, que muitas vezes têm esses detalhes. Use só a pesquisa (GTA VI saiu em 19/11/2026 e você não o conhece de memória); o que não estiver nela, diga que não encontrou.
${fonte}
PONTOS DO MAPA DO APP: ${JSON.stringify(cand)}
No final do texto, coloque um bloco \`\`\`json com os lugares de cada passo, na ordem, para o app marcar no mapa:
{"titulo":"nome da missão","passos":[{"n":1,"lugar":"nome do lugar como no tutorial","lugar_en":"em inglês","bairro":"bairro","tipo":"tipo de lugar","id":"id do PONTO DO MAPA que é esse lugar (confirme pela descrição) ou vazio","fazer":"o que fazer neste passo"}],"nao_achou":false}
Inclua em "passos" TODOS os passos, inclusive cada parada de uma série (ex.: cada subestação), com o id do ponto do mapa correspondente.
PEDIDO: ${q}`;
}
// liga os passos do tutorial aos pontos do mapa, na ordem do tutorial
function tutLink(out) {
  const steps = [], miss = [];
  for (const ps of out.passos || []) {
    let r = ps.id && BY[ps.id] ? BY[ps.id] : null;
    if (!r && (ps.lugar || ps.lugar_en)) { const m = matchPlace({ nome: ps.lugar || ps.lugar_en, nome_en: ps.lugar_en, bairro: ps.bairro, tipo: ps.tipo }); if (m.ok) r = m.r; }
    if (r) { if (!steps.some(x => x.id === r.i)) steps.push({ id: r.i, fazer: ps.fazer || '' }); }
    else if (ps.lugar) miss.push({ nome: (ps.n ? 'Passo ' + ps.n + ': ' : '') + ps.lugar, cands: [] });
  }
  out.roteiro = steps; out.mostrar = steps.map(x => x.id); out.faltando = miss; out.lugares = []; out.tutorial = true;
  return out;
}
let LOGX = {};
async function ask(q, force, img, pointId) {
  q = q.trim(); if (busy || (!q && !img)) return; if (!q) q = 'O que é isto e onde fica?';
  const prevQ = [...CHAT].reverse().find(e => e.t === 'u' && e.q !== q); tab('chat'); const um = addMsg('u', q); CHAT.push({ t: 'u', q }); chatSave();
  // pergunta de continuação ("pesquisa de novo", "tá incompleto", "e o resto?"): junta com o pedido anterior para não perder o assunto
  const FOLLOW = /de novo|novamente|outra vez|incomplet|continu|mais detalh|complet|faltou|falta |resto|isso|esse |essa |disso|desse|dessa|pesquis|errad|corrig|melhor/.test(nrm(q)) || q.trim().split(/\s+/).length <= 5;
  if (FOLLOW && prevQ && !img) q = prevQ.q + ' — ' + q; if (img) { const im = document.createElement('img'); im.src = 'data:image/jpeg;base64,' + img; im.className = 'upimg'; um.prepend(im); }
  if (!cfg.k) { keyHelp(); return; }
  const ck = 'qb38:' + (pointId || '') + nrm(q).replace(/\s+/g, ' ');
  if (false) { /* sem respostas guardadas: pedir de novo sempre pesquisa de novo */ const c = await idb.get(ck); if (c && Date.now() - c.at < 7 * 864e5) { show(c.out, q, c.at); return; } }
  busy = true; $('#send').disabled = true; stMsg = addMsg('s', 'Procurando no mapa e no guia…');
  try {
    let out = null, r = { text: '', sources: [] }, ytNote = '', pre = [], wikiNote = '';
    if (!img && TUTQ.test(nrm(q))) {
      LOGX = { ia: 'gemini ' + curModel(), chamadas: 0, etapas: ['tutorial'] };
      let terms = wikiTerms(retrieve(q));
      if (!terms) {
        status('Preparando a busca do tutorial…');
        const jt = await gem({ contents: [{ role: 'user', parts: [{ text: 'Pedido de um jogador de GTA VI: "' + q + '". Responda SOMENTE com JSON {"busca_en":"2 a 6 palavras em inglês com o nome da missão, segredo ou atividade, para buscar na wiki e no YouTube"}' }] }], generationConfig: { temperature: 0 } });
        terms = ((parse(textOf(jt)) || {}).busca_en || '').trim();
      }
      LOGX.etapas.push('termos: ' + terms);
      let src = null;
      if (terms) {
        status('Pesquisando o tutorial na internet…');
        try { const urls = await webFind(q, terms); if (urls.length) src = { web: urls }; } catch (e) { LOGX.etapas.push('internet: erro ' + String(e.raw || e.message || e).slice(0, 160)); }
      }
      if (terms && !src) {
        status('Pesquisando o tutorial na wiki do GTA…');
        const wiki = await wikiSearch(terms).catch(() => []);
        LOGX.etapas.push('wiki: ' + (wiki.map(w => w.titulo).join(', ') || 'nada'));
        if (wiki.length) src = { wiki };
        else {
          status('A wiki não tinha. Procurando o tutorial no YouTube…');
          try { const v = await ytSearch(terms); LOGX.etapas.push('youtube: ' + (v ? v.url + ' ' + v.titulo : 'nada')); if (v) src = { video: v }; }
          catch (e) { ytNote = YT_HELP[e.code] || ''; LOGX.etapas.push('youtube: erro ' + (e.code || '')); }
        }
      }
      if (!src) out = { titulo: 'Tutorial', resposta: 'Não achei esse tutorial na internet, na wiki do GTA' + (ytNote ? '' : ' nem no YouTube') + '. Não vou marcar nada no mapa para não chutar.', mostrar: [], tutorial: true, faltando: [] };
      else {
        status(src.video ? 'Assistindo: ' + src.video.titulo : 'Lendo o tutorial e conferindo cada lugar no mapa…');
        const parts = [{ text: buildTutPrompt(q, src) }]; if (src.video) parts.unshift({ file_data: { file_uri: src.video.url } });
        const jt = await gem(Object.assign({ contents: [{ role: 'user', parts }], generationConfig: src.video ? { temperature: 0.4, mediaResolution: 'MEDIA_RESOLUTION_LOW' } : { temperature: 0.4 } }, src.web ? { tools: [{ url_context: {} }] } : {}));
        out = splitAns(textOf(jt));
        if (out && out.nao_achou) out = { titulo: 'Tutorial', resposta: 'A fonte que achei não tinha esse tutorial. Não vou marcar nada no mapa para não chutar.', mostrar: [], tutorial: true, faltando: [] };
        else if (out) tutLink(out);
        r.sources = src.web ? src.web.map(u => ({ title: u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], url: u })) : src.wiki ? src.wiki.map(w => ({ title: 'Wiki do GTA: ' + w.titulo, url: w.url })) : [{ title: 'YouTube: ' + src.video.titulo + ' (' + src.video.canal + ')', url: src.video.url }];
      }
    }
    if (!out) {
    LOGX = { ia: 'gemini ' + curModel(), chamadas: 0, etapas: ['mapa'], candidatos: retrieve(q).map(r => r.i) };
    pre = [];
    if (!img) {
      const terms = wikiTerms(retrieve(q));
      if (terms) {
        status('Pesquisando na wiki do GTA…');
        try { pre = await wikiSearch(terms); wikiNote = pre.length ? 'Pesquisei na wiki do GTA: ' + pre.map(w => w.titulo).join(', ') + '.' : 'Pesquisei na wiki do GTA ("' + terms + '") e não achei página de GTA VI sobre isso.'; }
        catch (e) { wikiNote = 'Não consegui acessar a wiki do GTA: ' + String(e.message || e).slice(0, 120); }
        LOGX.etapas.push('wiki antes: "' + terms + '" -> ' + (pre.map(w => w.titulo).join(', ') || 'nada') + (pre.length ? '' : ' | ' + wikiNote));
      }
    }
    let prompt = buildPrompt(q, pointId, pre.length ? { wiki: pre, pre: true } : null) + (img ? '\nO jogador mandou uma imagem (foto da TV ou print): descreva só o que dá para ver e, se for um lugar, inclua em "lugares".' : '');
    const conv = history.filter(h => h.role === 'user').slice(-3).map(h => 'Jogador: ' + h.text).join('\n');
    if (conv) prompt = 'CONVERSA ANTERIOR:\n' + conv + '\n\n' + prompt;
    const parts = [{ text: prompt }]; if (img) parts.push({ inline_data: { mime_type: 'image/jpeg', data: img } });
    const j = await gem({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.4 } });
    r = { text: textOf(j), sources: [] };
    out = splitAns(r.text || '');
    if (pre.length) r.sources = pre.map(w => ({ title: 'Wiki do GTA: ' + w.titulo, url: w.url }));
    // pesquisa: 1º wiki do GTA; YouTube só se a wiki não resolver
    if (out && !img && (out.precisa_pesquisar || !pre.length) && (out.busca_en || '').trim()) {
      let done = false;
      status('Pesquisando na internet…');
      try {
        const urls = await webFind(q, out.busca_en);
        if (urls.length) {
          status('Lendo ' + urls.length + ' página(s) de guias…');
          const jw = await gem({ contents: [{ role: 'user', parts: [{ text: buildPrompt(q, pointId, { web: urls }) }] }], tools: [{ url_context: {} }], generationConfig: { temperature: 0.4 } });
          const ow = splitAns(textOf(jw));
          if (ow && !ow.nao_achou) { out = ow; r.sources = urls.map(u => ({ title: u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], url: u })); done = true; wikiNote = 'Pesquisei na internet: ' + urls.map(u => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]).join(', ') + '.'; }
        }
      } catch (e) { LOGX.etapas.push('internet: erro ' + String(e.raw || e.message || e).slice(0, 160)); }
      if (!done) {
      status('Procurando na wiki do GTA…');
      const seen = new Set(pre.map(w => w.titulo));
      let wiki = []; try { wiki = (await wikiSearch(out.busca_en)).filter(w => !seen.has(w.titulo)); if (pre.length && !wiki.length) { } else wikiNote = wiki.length ? 'Pesquisei na wiki do GTA: ' + wiki.map(w => w.titulo).join(', ') + '.' : 'Pesquisei na wiki do GTA ("' + out.busca_en + '") e não achei página de GTA VI sobre isso.'; } catch (e) { wikiNote = 'Não consegui acessar a wiki do GTA: ' + String(e.message || e).slice(0, 120); }
      LOGX.etapas.push('wiki: "' + out.busca_en + '" -> ' + (wiki.map(w => w.titulo).join(', ') || 'nada'));
      if (wiki.length) {
        status('Lendo ' + wiki.length + ' página(s) da wiki…');
        try {
          const jw = await gem({ contents: [{ role: 'user', parts: [{ text: buildPrompt(q, pointId, { wiki }) }] }], generationConfig: { temperature: 0.3 } });
          const ow = splitAns(textOf(jw));
          if (ow && !ow.nao_achou) { out = ow; r.sources = wiki.map(w => ({ title: 'Wiki do GTA: ' + w.titulo, url: w.url })); done = true; }
        } catch (e) { ytNote = 'Não consegui ler a wiki agora: ' + esc(String(e.message || e).slice(0, 160)); done = true; }
      }
      }
      if (!done) {
        status('A wiki não tinha. Procurando tutorial no YouTube…');
        try {
          const v = await ytSearch(out.busca_en);
          LOGX.etapas.push('youtube: ' + (v ? v.url + ' ' + v.titulo : 'nada'));
          if (v) {
            status('Assistindo: ' + v.titulo);
            const jv = await gem({ contents: [{ role: 'user', parts: [{ file_data: { file_uri: v.url } }, { text: buildPrompt(q, pointId, { video: v }) }] }], generationConfig: { temperature: 0.3, mediaResolution: 'MEDIA_RESOLUTION_LOW' } });
            const ov = splitAns(textOf(jv));
            if (ov && !ov.nao_achou) { out = ov; r.sources = [{ title: 'YouTube: ' + v.titulo + ' (' + v.canal + ')', url: v.url }]; done = true; }
          }
        } catch (e) { ytNote = YT_HELP[e.code] || (e.code === 'yt' ? '' : 'Não consegui assistir o vídeo agora: ' + esc(String(e.message || e).slice(0, 160))); }
      }
    }
    }
    stMsg.remove(); stMsg = null;
    if (!out) { addMsg('a', r.text || 'Não consegui montar a resposta. Tente de novo.'); return; }
    // liga os lugares citados aos pontos que já existem no mapa
    const found = [], missing = [], steps = [];
    for (const l of out.lugares || []) {
      const m = matchPlace(l);
      if (m.ok) { for (const r of m.rs || [m.r]) { found.push(r.i); steps.push({ id: r.i, fazer: l.fazer || '' }); } }
      else missing.push({ nome: l.nome, cands: (m.cands || []).map(c => c.i) });
    }
    const fids = applyMapFilter(out.filtro_mapa);
    // prioridade: ids que a IA escolheu nos dados do app > nomes achados no mapa > filtro de categoria
    const picked = (out.mostrar || []).filter(i => BY[i]);
    out.mostrar = picked.length ? [...new Set(picked)] : found.length ? [...new Set(found)] : fids;
    if (Array.isArray(out.roteiro)) { out.roteiro = out.roteiro.filter(s => BY[s.id]); const txt = s => (BY[s.id].n || '') + ' ' + (BY[s.id].d || '') + ' ' + (BY[s.id].de || ''); const pn = s => { const t = txt(s), m = t.match(/\b(?:Passo|Step) (\d+)/i); return m ? +m[1] : /\b(iniciar|inicia|começa|start)\b/i.test(t) ? 1 : /recompensa|reward/i.test(t) ? 98 : null; }; if (!out.tutorial && out.roteiro.filter(s => pn(s) !== null).length >= 2) out.roteiro = out.roteiro.map((s, i) => [s, pn(s) ?? 50 + i, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]); }
    else if (out.roteiro && out.roteiro.usar_filtro) out.roteiro = nnOrder(fids).map(id => ({ id, fazer: out.roteiro.fazer || '' }));
    out.faltando = out.tutorial ? (out.faltando || []) : picked.length ? [] : missing; // se a IA já escolheu os pontos, não lista nomes soltos
    out.fontes = (r.sources || []).filter(s => /^https?:\/\//.test(s.url)).map(s => ({ titulo: s.title || s.url, url: s.url }));
    for (const id of out.mostrar || []) for (const u of (BY[id] && BY[id].fx) || []) if (!out.fontes.some(f => f.url === u)) out.fontes.push({ titulo: u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], url: u });
    out.soFiltro = true;
    logAI(q, pointId, out, LOGX);
    history.push({ role: 'user', text: q }, { role: 'model', text: out.resposta || '' });
    if (!img) await idb.set(ck, { at: Date.now(), out }); show(out, q);
    // mostra sempre, embaixo da resposta, o caminho da pesquisa (o que achou e o que falhou)
    { const et = (LOGX.etapas || []).filter(x => x !== 'mapa' && x !== 'tutorial'); const lines = et.map(x => x.replace(/^wiki antes:/, 'Wiki do GTA:').replace(/^wiki:/, 'Wiki do GTA:').replace(/^internet:/, 'Internet:').replace(/^youtube:/, 'YouTube:').replace(/^termos:/, 'Busquei por:')); if (wikiNote && !lines.some(l => l.includes('Não consegui'))) lines.push(wikiNote); addMsg('s', 'Pesquisa feita: ' + (lines.length ? '\n• ' + lines.join('\n• ') : 'só no mapa do app (nada foi pesquisado fora).') + '\nChamadas à IA: ' + (LOGX.chamadas || 0)); }
    if (ytNote) { const d = addMsg('s', ''); d.innerHTML = ytNote; }
  } catch (e) {
    logAI(q, pointId, null, Object.assign(LOGX, { erro: String((e && e.message) || e).slice(0, 300) }));
    if (stMsg) { stMsg.remove(); stMsg = null; }
    if (e && e.code === 'nokey') { addMsg('s', e.message); keyHelp(); }
    else addMsg('s', 'Deu erro: ' + ((e && e.message) || e));
  } finally { busy = false; $('#send').disabled = false; }
}
let routeAI = false;
function clearMap() { F.ids = null; hl.clearLayers(); hlIds = new Set(); if (routeAI) { route = []; routeAI = false; renderRoute(); } drawAll(); }
/* conversa e mapa continuam iguais se o Android fechar o app em segundo plano */
const CHATK = 'le-chat'; let CHAT = []; try { CHAT = JSON.parse(localStorage.getItem(CHATK) || '[]'); } catch (e) { CHAT = []; }
let RESTORING = false;
function chatSave() { while (CHAT.length > 24) CHAT.shift(); try { localStorage.setItem(CHATK, JSON.stringify(CHAT)); } catch (e) { CHAT.splice(0, 6); try { localStorage.setItem(CHATK, JSON.stringify(CHAT)); } catch (e2) { } } }
function chatRestore() {
  if (!CHAT.length) return; RESTORING = true;
  try { for (const e of CHAT) { if (e.t === 'u') { addMsg('u', e.q); history.push({ role: 'user', text: e.q }); } else if (e.out) { show(e.out, e.q); history.push({ role: 'model', text: e.out.resposta || '' }); } } } catch (er) { }
  RESTORING = false;
}
function show(out, q, cachedAt) {
  if (!RESTORING) { try { CHAT.push({ t: 'a', q, out: JSON.parse(JSON.stringify(out)) }); chatSave(); } catch (e) { } }
  const valid = a => (a || []).filter(i => BY[i]);
  if (routeAI) { route = []; routeAI = false; renderRoute(); }
  if (out.limpar_mapa || /^(limpa|tira|remove|apaga|desmarca)\b.*(marca|mapa|ponto|filtro)/.test(nrm(q || ''))) { clearMap(); addMsg('a', out.resposta || 'Pronto, limpei o mapa.'); return; }
  const showIds = valid(out.mostrar), rt = (out.roteiro || []).filter(s => BY[s.id]);
  const d = addMsg('a', ''); d.innerHTML = mdLite(out.resposta || '');
  if (showIds.length) { const c = document.createElement('div'); c.className = 'chips'; c.innerHTML = showIds.slice(0, 12).map(i => `<button class="chip" data-open="${esc(i)}">${esc(BY[i].n)}</button>`).join('') + (showIds.length > 12 ? `<button class="chip" data-all="1">+${showIds.length - 12} no mapa</button>` : ''); d.appendChild(c); c.addEventListener('click', e => { if (e.target.closest('[data-all]')) showResults(out.titulo || 'Resultado da IA', showIds); }); }
  const src = (out.fontes || []).map(f => typeof f === 'string' ? { url: f, titulo: f } : f).filter(f => f && /^https?:\/\//.test(f.url || ''));
  if (src.length) { const s = document.createElement('div'); s.className = 'src'; s.innerHTML = '<span class="mute">Fontes:</span>' + src.slice(0, 8).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.titulo || x.url)}</a>`).join(''); d.appendChild(s); }
  const bt = document.createElement('div'); bt.className = 'btns';
  if (out.faltando && out.faltando.length) { const f = document.createElement('div'); f.className = 'src'; f.innerHTML = '<span class="mute">Não achei no mapa:</span>' + out.faltando.map(m => `<div>${esc(m.nome)}${m.cands.length ? ' — talvez: ' + m.cands.filter(i => BY[i]).map(i => `<button class="chip" data-open="${esc(i)}">${esc(BY[i].n)}</button>`).join(' ') : ''}</div>`).join(''); d.appendChild(f); }
  if (showIds.length) { F.ids = new Set(showIds); F.label = out.titulo || 'Resultado da IA'; drawAll(); showResults(out.titulo || 'Resultado da IA', showIds, { stay: true }); const b0 = document.createElement('button'); b0.className = 'btn s'; b0.textContent = 'Mostrar o mapa todo de novo'; b0.onclick = () => { clearMap(); toast('Mapa completo de novo.'); }; bt.appendChild(b0); const b = document.createElement('button'); b.className = 'btn s'; b.textContent = 'Ver lista (' + showIds.length + ')'; b.onclick = () => tab('res'); bt.appendChild(b); const b2 = document.createElement('button'); b2.className = 'btn s'; b2.textContent = 'Salvar como filtro'; b2.onclick = () => saveFilter(out.titulo || 'Filtro da IA', { ids: new Set(showIds) }); bt.appendChild(b2); }
  if (rt.length) { route = rt; routeAI = true; renderRoute(out.titulo || 'Roteiro da IA'); const b = document.createElement('button'); b.className = 'btn s p'; b.textContent = 'Abrir roteiro (' + rt.length + ' paradas)'; b.onclick = () => tab('rot'); bt.appendChild(b); }
  if (cachedAt) { const b = document.createElement('button'); b.className = 'btn s'; b.textContent = 'Resposta guardada de ' + new Date(cachedAt).toLocaleDateString('pt-BR') + ' — perguntar de novo'; b.onclick = () => ask(q, true); bt.appendChild(b); }
  if (bt.children.length) d.appendChild(bt);
  const dropped = (out.mostrar || []).length - showIds.length; if (dropped > 0) note(dropped + ' ponto(s) citados pela IA não existem na base e foram ignorados.');
}
let pendingImg = null;
$('#ask').onsubmit = e => { e.preventDefault(); const q = $('#msg').value; $('#msg').value = ''; const im = pendingImg; pendingImg = null; $('#picPrev').hidden = true; ask(q, false, im); };
$('#bPic').onclick = () => $('#pic').click();
$('#pic').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    pendingImg = c.toDataURL('image/jpeg', .85).split(',')[1];
    $('#picPrev').hidden = false; $('#picImg').src = 'data:image/jpeg;base64,' + pendingImg; tab('chat'); $('#msg').placeholder = 'Pergunte sobre a foto (ou só toque em Enviar)'; $('#msg').focus();
  } catch (err) { note('Não consegui abrir essa imagem.'); }
};
$('#picX').onclick = () => { pendingImg = null; $('#picPrev').hidden = true; $('#msg').placeholder = 'Pergunte à IA…'; };
$('#msg').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ask').requestSubmit(); } });
const SUG = ['O que eu não posso perder antes do próximo ponto sem volta?', 'Onde ficam os cofres com código em Port Gellhorn?', 'Monta um roteiro pros flamingos de Vice City que eu ainda não peguei', 'O que tem perto de mim?', 'Qual a loja de armas mais perto do Vice Regal Hotel?', 'Como ganho dinheiro rápido no começo do jogo?'];
$('#sug').innerHTML = SUG.map(s => `<button class="chip" data-sug>${esc(s)}</button>`).join('');
$('#sug').onclick = e => { const b = e.target.closest('[data-sug]'); if (b) ask(b.textContent); };

/* ---------- voz (reconhecimento de fala do Chrome) ---------- */
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  const m = $('#mic'); m.hidden = false; let rec = null;
  m.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; const base = $('#msg').value ? $('#msg').value + ' ' : '';
    rec.onresult = e => { $('#msg').value = base + [...e.results].map(r => r[0].transcript).join(''); };
    rec.onend = () => { rec = null; m.classList.remove('on'); };
    rec.onerror = () => { };
    m.classList.add('on'); rec.start();
  };
})();

/* ---------- guia de todos os capítulos ---------- */
const ALERTS = [['Tourist Trap', [0, 1]], ['Checking Out', [2]], ['The Cartel Heist', [3]], ['Ocean Beach', [3]], ['VCIA Takedown', [4]], ['Sunset', [4]], ['Protective Custody', [5]]];
function nextMission() { for (const c of GUIDE.caps) { const i = c.missoes.findIndex((m, j) => !S.mis[c.n + ':' + j]); if (i >= 0) return { c, i, m: c.missoes[i] }; } return null; }
function pendingPer(caps) { return (GUIDE.perd || []).map((p, i) => [p, i]).filter(([p, i]) => caps.includes(p.cap) && !S.per[i]); }
function alertInfo() {
  const nx = nextMission(); if (!nx || !Object.keys(S.mis).length) return null;
  const a = ALERTS.find(x => x[0] === nx.m.nome); if (!a) return null;
  return { missao: nx.m.nome, cap: nx.c.n, falta: pendingPer(a[1]) };
}
function renderAlert(toChat) {
  const al = alertInfo(); const el = $('#guiAlert');
  if (!al) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<b>⚠ Atenção: a próxima missão, ${esc(al.missao)}, é um PONTO SEM VOLTA.</b><p>${al.falta.length ? 'Ainda faltam ' + al.falta.length + ' perdíveis antes dela:' : 'Você marcou todos os perdíveis antes dela. Faça um save manual em outro espaço antes de começar.'}</p>${al.falta.length ? '<ul>' + al.falta.map(([p]) => `<li>${esc(p.nome)}</li>`).join('') + '</ul><p>Faça também um save manual em outro espaço antes de começar.</p>' : ''}`;
  if (toChat) note('⚠ Próxima missão: ' + al.missao + ' — PONTO SEM VOLTA.' + (al.falta.length ? ' Faltam ' + al.falta.length + ' perdíveis (veja a aba Guia).' : ' Faça um save manual antes.'));
}
/* capítulos abertos e posição da rolagem ficam como estavam ao marcar algo */
let gOpen = null;
const scrollBox = el => { for (let e = el; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e; } return null; };
$('#guiL').addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('details[data-cap]'); if (!d) return; if (!gOpen) gOpen = new Set(); if (d.open) gOpen.add(+d.dataset.cap); else gOpen.delete(+d.dataset.cap); }, true);
function renderGuide() {
  if (!GUIDE.caps) return; const sb = scrollBox($('#guiL')), sTop = sb ? sb.scrollTop : 0; const SA = GUIDE.fontes_all || {}; const nx = nextMission();
  $('#guiProg').textContent = nx ? `Você está no Capítulo ${nx.c.n} (${nx.c.nome}). Próxima missão: ${nx.m.nome}.` : (Object.keys(S.mis).length ? 'História concluída!' : 'Marque as missões que já fez para o app saber onde você está e avisar antes dos pontos sem volta.');
  $('#guiL').innerHTML = GUIDE.caps.map(c => {
    const feitas = c.missoes.filter((m, j) => S.mis[c.n + ':' + j]).length;
    const pers = (GUIDE.perd || []).map((p, i) => [p, i]).filter(([p]) => p.cap === c.n || (c.n === 1 && p.cap === 0));
    return `<details class="grp" data-cap="${c.n}" ${(gOpen ? gOpen.has(c.n) : nx && nx.c.n === c.n) ? 'open' : ''}><summary>Capítulo ${c.n} — ${esc(c.nome)} (${feitas}/${c.missoes.length})</summary>
    <p class="psv"><b>Ponto sem volta:</b> ${esc(c.psv)}</p>
    <h3>Perdíveis antes do ponto sem volta</h3>
    ${pers.map(([p, i]) => `<div class="row"><div class="t"><b>${esc(p.nome)}</b><small>${esc(p.como)}</small>${p.div ? `<small class="divg">Divergência: ${esc(p.div)}</small>` : ''}<small>${p.fontes.map(f => SA[f]).filter(Boolean).map(s => `<a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a>`).join(' · ')}</small><button class="lnk" data-askp="${i}">Como faço? Ver no mapa →</button></div><button class="chk${S.per[i] ? ' on' : ''}" data-per="${i}" aria-label="Feito">${S.per[i] ? '✓' : ''}</button></div>`).join('')}
    <h3>Missões</h3>
    ${c.missoes.map((m, j) => `<div class="row"><span class="numL">${j + 1}</span><div class="t"><b>${esc(m.nome)}</b>${m.nota ? `<small>${esc(m.nota)}</small>` : ''}<button class="lnk" data-askm="${c.n}:${j}">Detonado →</button></div><button class="chk${S.mis[c.n + ':' + j] ? ' on' : ''}" data-mis="${c.n}:${j}" aria-label="Feita">${S.mis[c.n + ':' + j] ? '✓' : ''}</button></div>`).join('')}
    </details>`;
  }).join('');
  if (sb) sb.scrollTop = sTop;
  renderAlert(false);
}
$('#guiL').addEventListener('click', e => {
  const m = e.target.closest('[data-mis]'), p = e.target.closest('[data-per]'), ap = e.target.closest('[data-askp]'), am = e.target.closest('[data-askm]');
  if (m) { const k = m.dataset.mis; const on = !S.mis[k]; if (on) { const [cn, j] = k.split(':').map(Number); for (const c of GUIDE.caps) c.missoes.forEach((x, jj) => { if (c.n < cn || (c.n === cn && jj <= j)) S.mis[c.n + ':' + jj] = S.mis[c.n + ':' + jj] || Date.now(); }); } else delete S.mis[k]; save(); renderGuide(); renderAlert(true); }
  if (p) { const i = p.dataset.per; if (S.per[i]) delete S.per[i]; else S.per[i] = Date.now(); save(); renderGuide(); }
  if (ap) { const x = GUIDE.perd[+ap.dataset.askp]; ask(`Como faço "${x.nome}" (${x.cap === 0 ? 'Prólogo' : 'Capítulo ' + x.cap})? Explique o passo a passo e marque no mapa onde é, se der.`); }
  if (am) { const [cn, j] = am.dataset.askm.split(':').map(Number); const c = GUIDE.caps.find(x => x.n === cn); ask(`Me dá o detonado da missão "${c.missoes[j].nome}" (Capítulo ${cn}): como começar, objetivos, dicas, o que não perder, e marque no mapa os lugares, se der.`); }
});

/* ---------- ajustes ---------- */
function renderSettings() {
  const gh = localStorage.getItem('le-gh'), gok = localStorage.getItem('le-gh-ok'), ger = localStorage.getItem('le-gh-err');
  $('#ghInfo').textContent = !gh ? 'Ainda não ligado: o histórico fica só neste aparelho.' : ger ? 'Ligado, mas deu erro no último envio: ' + ger : gok ? 'Ligado. Último envio ao Claude: ' + gok + '.' : 'Ligado. Envia a cada pergunta.';
  $('#kInfo').textContent = cfg.k ? 'Chave salva neste aparelho (termina em …' + cfg.k.slice(-4) + ').' : 'Nenhuma chave salva ainda.';
  const mi = $('#mInfo'); if (mi) mi.textContent = 'IA: ' + curModel() + ' (gratuito). Uma chamada por pergunta. Sem pesquisa na internet, porque o plano grátis do Google não libera.';
  $('#bInfo').textContent = BASEINFO.text || '';
}
$('#ghSave').onclick = () => { const v = $('#ghIn').value.trim(); if (!v) { toast('Cole a chave do GitHub primeiro.'); return; } localStorage.setItem('le-gh', v); $('#ghIn').value = ''; localStorage.removeItem('le-gh-err'); renderSettings(); ghPush().then(() => toast(localStorage.getItem('le-gh-err') ? 'Erro: ' + localStorage.getItem('le-gh-err') : 'Histórico ligado e enviado.')); };
$('#bLog').onclick = async () => {
  const t = logText(); if (!readLog().length) { toast('Ainda não tem perguntas no histórico.'); return; }
  try { if (navigator.share) { await navigator.share({ title: 'Histórico da IA', text: t }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(t); toast('Histórico copiado. Cole na conversa com o Claude.'); } catch (e) { toast('Não consegui copiar.'); }
};
$('#kSave').onclick = () => {
  const v = $('#kIn').value.trim(); if (!v) { $('#kMsg').textContent = 'Cole a chave na caixa primeiro.'; return; }
  localStorage.setItem('lp-key', v); $('#kIn').value = ''; renderSettings(); $('#kMsg').textContent = '✓ Chave salva. Pode ir para a aba IA e perguntar.';
};
$('#kDel').onclick = () => { localStorage.removeItem('lp-key'); renderSettings(); $('#kMsg').textContent = 'Chave apagada deste aparelho.'; };
$('#bUpd').onclick = async () => { $('#bInfo').textContent = 'Atualizando…'; const b = await loadBase(true); useBase(b); drawAll(); renderKinds(); renderProg(); };
$('#bClrQA').onclick = async () => { try { indexedDB.deleteDatabase('leonida-pocket'); } catch (e) { } toast('Respostas guardadas apagadas.'); };
function renderProg() {
  const tot = {}, dn = {}; for (const r of DB) { if (r.k === 'gtadb') continue; const g = (KINDS[r.k] || {}).g; tot[g] = (tot[g] || 0) + 1; if (S.done[r.i]) dn[g] = (dn[g] || 0) + 1; }
  $('#prog').innerHTML = Object.keys(tot).map(g => { const p = Math.round(100 * (dn[g] || 0) / tot[g]); return `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between"><span>${esc(g)}</span><span>${dn[g] || 0}/${tot[g]}</span></div><div class="bar"><i style="width:${p}%"></i></div></div>`; }).join('');
}
$('#hereClr').onclick = () => { S.here = null; save(); setHere(); };
$('#bkC').onclick = async () => { const t = JSON.stringify(S); try { await navigator.clipboard.writeText(t); toast('Backup copiado.'); } catch (e) { $('#bkT').style.display = 'block'; $('#bkT').value = t; $('#bkT').select(); } };
$('#bkI').onclick = () => { const t = $('#bkT'); if (t.style.display !== 'block' || !t.value.trim()) { t.style.display = 'block'; t.value = ''; t.focus(); return; } try { const d = JSON.parse(t.value); Object.assign(S.done, d.done || {}); Object.assign(S.mis, d.mis || {}); Object.assign(S.per, d.per || {}); for (const k of ['saved', 'routes']) for (const x of d[k] || []) if (!S[k].some(y => y.id === x.id)) S[k].push(x); save(); drawAll(); renderSaved(); renderProg(); t.style.display = 'none'; note('Backup importado.'); } catch (e) { note('Esse texto não é um backup válido.'); } };

/* ---------- início ---------- */
/* informações extras pesquisadas (ex.: quais carros são à prova de balas), coladas nos pontos do mapa */
function applyTags() {
  if (!TAGS) return;
  for (const t of TAGS.itens || []) for (const id of t.ids) { const r = BY[id]; if (!r) continue; r.g = [...new Set([...t.tags, ...(r.g || [])])]; if (t.nota && !(r.d || '').includes(t.nota)) r.d = (r.d ? r.d + ' ' : '') + t.nota; if (t.fontes) r.fx = t.fontes; r._h = null; }
}
function useBase(b) {
  DB = b.recs; TERMN = new Map(); SERIES = null; BY = {}; for (const r of DB) BY[r.i] = r; KINDS = b.kinds; if (b.dist) DIST = b.dist; DISTN = DIST.map(d => d.name);
  fixNames(); countKinds(); applyTags(); if (PINS) initPins();
  const when = new Date(b.at).toLocaleString('pt-BR');
  BASEINFO.text = (b.bundled ? 'Base do mapa de ' + new Date(b.at).toLocaleDateString('pt-BR') + ' (nesta versão ela é atualizada quando eu republico o app).' : b.snapshot ? 'Base guardada no app (de ' + new Date(b.at).toLocaleDateString('pt-BR') + '), porque não deu para baixar a nova.' : b.stale ? 'Base de ' + when + ' (não deu para atualizar agora).' : 'Base atualizada em ' + when + '.') + ' ' + DB.length.toLocaleString('pt-BR') + ' pontos.';
  if (!F.kinds.size) F.kinds = new Set(Object.keys(KINDS).filter(k => k !== 'gtadb'));
  $('#fDist').innerHTML = '<option value="">Leonida inteira</option>' + DISTN.map(d => `<option>${esc(d)}</option>`).join('');
  renderSettings();
}
const T0 = Date.now();
(async () => {
  try {
    if (location.protocol === 'file:') { $('#lmsg').innerHTML = 'Abra o app pelo arquivo <b>ABRIR</b> da pasta, não pelo index.html.'; return; }
    [META, PACKS, GUIDE, PINS] = await Promise.all([getJSON('data/meta.json'), getJSON('data/packs.json'), getJSON('data/guide.json'), getJSON('data/pins.json'), getJSON('data/tags.json').then(t => TAGS = t).catch(() => null)]);
    PIMG.onload = () => { pinReady = true; drawAll(); if (hlIds.size) highlight([...hlIds], false); }; PIMG.src = 'pins.webp';
    DIST = await getJSON('data/districts.json');
    const b = await loadBase(false); useBase(b);
    $('#cred').innerHTML = META.meta.sources.map(s => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> — ${esc(s.credit)}</p>`).join('');
    initMap(); drawAll(); renderKinds(); renderSaved(); renderProg(); setHere(); renderRoute(); renderGuide();
    const lw = Date.now() - T0; setTimeout(() => $('#load').remove(), Math.max(0, 1200 - lw));
    renderAlert(true); initAI(); chatRestore();
    try { const v = JSON.parse(localStorage.getItem('le-view') || 'null'); if (v) map.setView(v.c, v.z, { animate: false }); } catch (e) { }
    map.on('moveend', () => { try { const c = map.getCenter(); localStorage.setItem('le-view', JSON.stringify({ c: [c.lat, c.lng], z: map.getZoom() })); } catch (e) { } });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  } catch (e) { $('#lmsg').textContent = 'Não consegui abrir: ' + (e.message || e); console.error(e); }
})();
}
