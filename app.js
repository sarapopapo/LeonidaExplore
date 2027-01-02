/* Leonida Explorer — mapa de GTA VI com IA (Gemini).
   Dados: Open GTA 6 Map e GTADB (CC BY 4.0). Código novo, reconstruído do zero. */
'use strict';
const APP_VER = 51;

/* ================= utilidades ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nrm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }
const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ': ' + r.status); return r.json(); });
const LL = (x, y) => [-y, x];
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };

// atualização automática: se existe versão mais nova, recarrega uma vez
fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => {
  if (v.v > APP_VER && !sessionStorage.getItem('le-up' + v.v)) { sessionStorage.setItem('le-up' + v.v, 1); location.replace(location.pathname + '?v=' + v.v); }
}).catch(() => { });

/* ================= estado salvo no aparelho ================= */
const LS = 'lp-state-v1'; // mesma chave das versões antigas: o progresso continua
const S = Object.assign({ done: {}, mis: {}, per: {}, here: null, saved: [] }, ls.get(LS, {}));
const save = () => ls.set(LS, S);
const KEY = () => (localStorage.getItem('lp-key') || '').trim();

/* ================= dados ================= */
let DB = [], BY = {}, META, KINDS = {}, GUIDE = {}, DIST = [], PACKS, PINS;
const inside = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const districtOf = (x, y) => { for (const d of DIST) if ((d.rings || []).some(r => inside(x, y, r))) return d.name; return null; };
const kname = k => (KINDS[k] || {}).pt || k;

// imagens do mapa e fotos dos pontos vêm em pacotes (vários arquivos webp juntos)
const chunks = {}, urls = {};
function chunk(dir, pre, n) { const k = dir + n; return chunks[k] || (chunks[k] = fetch(`${dir}/${pre}${n}.webp`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(e => { delete chunks[k]; throw e; })); }
async function packURL(kind, key) {
  const ck = kind + key; if (urls[ck]) return urls[ck];
  const e = PACKS[kind][key]; if (!e) return null;
  const buf = await chunk(kind, kind === 'shots' ? 's' : 't', e[0]);
  return urls[ck] = URL.createObjectURL(new Blob([buf.slice(e[1], e[1] + e[2])], { type: 'image/webp' }));
}

/* ================= ícones (pins) ================= */
const PIN_AL = { comics: 'magazine', 'cafe-takeout': 'street-food', 'food-and-drink': 'bar', 'phone-store': 'electronics', parachuting: 'base-jump', 'gang-compound': 'gang-operation', 'vehicle-mod-shop': 'pay-n-spray' };
const PIN_KD = { card: 'collectible-card', magazine: 'magazine', bookswap: 'book-swap', waink: 'waink-curiosity', food: 'bar', transport: 'bus-stop', safehouse: 'safehouse', fence: 'fence', loot: 'yellow-loot-box', watch: 'luxury-watch', easteregg: 'easter-egg', gtadb: 'landmark' };
const PIDX = {}; let USUAL = {}, KPIN = {};
const PIMG = new Image(); let pinReady = false;
const ptype = i => i.replace(/-\d+$/, '');
function initPins() {
  PINS.names.forEach((n, i) => PIDX[n] = i);
  const t = {}; for (const r of DB) { const ty = ptype(r.i); (t[ty] || (t[ty] = {}))[r.k] = (t[ty][r.k] || 0) + 1; }
  for (const ty in t) USUAL[ty] = Object.entries(t[ty]).sort((a, b) => b[1] - a[1])[0][0];
  const kc = {}; for (const r of DB) { const p = pinOf(r); (kc[r.k] || (kc[r.k] = {}))[p] = (kc[r.k][p] || 0) + 1; }
  for (const k in kc) KPIN[k] = +Object.entries(kc[k]).sort((a, b) => b[1] - a[1])[0][0];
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
  const s = w / PINS.w, c = p % PINS.cols, row = Math.floor(p / PINS.cols);
  return `<span class="pin" style="width:${w}px;height:${(PINS.h * s).toFixed(1)}px;background-size:${(PINS.W * s).toFixed(1)}px ${(PINS.H * s).toFixed(1)}px;background-position:-${(c * PINS.w * s).toFixed(1)}px -${(row * PINS.h * s).toFixed(1)}px"></span>`;
}

/* ================= mapa ================= */
let map, renderer, layer, routeL, hereM;
const PZ = 3.5, PMAX = 400;
let pinMode = false;
const PinM = L.CircleMarker.extend({
  _updateBounds() { const p = this._point, w = this.options.pw / 2 + 2, h = this.options.ph + 2; this._pxBounds = new L.Bounds(p.subtract([w, h]), p.add([w, 2])); },
  _containsPoint(p) { return this._pxBounds.contains(p); },
  _updatePath() {
    const c = this._renderer._ctx; if (!c || !pinReady || this._empty()) return;
    const o = this.options, p = this._point, sx = (o.pin % PINS.cols) * PINS.w, sy = Math.floor(o.pin / PINS.cols) * PINS.h;
    c.save(); c.globalAlpha = o.faded ? .45 : 1; c.drawImage(PIMG, sx, sy, PINS.w, PINS.h, Math.round(p.x - o.pw / 2), Math.round(p.y - o.ph), o.pw, o.ph); c.restore();
  }
});
const rad = () => { const z = map.getZoom(); return z < 0 ? 2.5 : z < 1 ? 3 : z < 2 ? 4 : z < 3 ? 5 : 6; };
function marker(r) {
  let m;
  if (pinMode) { const big = !!F.ids, pw = big ? 34 : 28; m = new PinM(LL(r.x, r.y), { renderer, radius: pw / 2, pin: pinOf(r), pw, ph: Math.round(pw * PINS.h / PINS.w), faded: !!S.done[r.i] }); }
  else m = L.circleMarker(LL(r.x, r.y), { renderer, radius: rad(), weight: 1.5, color: '#1b0b2e', fillColor: (KINDS[r.k] || {}).c || '#fff', fillOpacity: S.done[r.i] ? .35 : .95 });
  m.on('click', () => openItem(r.i));
  return m;
}
function initMap() {
  map = L.map('map', { crs: L.CRS.Simple, zoomSnap: .25, minZoom: -2, maxZoom: 7, zoomControl: false, maxBounds: [[-1150, -130], [130, 1150]], maxBoundsViscosity: .6 });
  map.attributionControl.setPrefix(false).addAttribution('Mapa: GTADB · Dados: Open GTA 6 Map + GTADB · CC BY 4.0');
  const TL = L.TileLayer.extend({
    createTile(c, done) {
      const img = document.createElement('img'); img.alt = '';
      packURL('tiles', `${c.z},${c.y},${c.x}`).then(u => { if (u) { img.onload = img.onerror = () => done(null, img); img.src = u; } else done(null, img); }).catch(() => done(null, img));
      return img;
    }
  });
  new TL('', { tileSize: 256, minZoom: -2, maxZoom: 7, minNativeZoom: 0, maxNativeZoom: 5, noWrap: true, bounds: [[-1024, 0], [0, 1024]] }).addTo(map);
  renderer = L.canvas({ padding: .3, tolerance: 8 });
  layer = L.layerGroup().addTo(map); routeL = L.layerGroup().addTo(map);
  const v = ls.get('le-view', null);
  if (v) map.setView(v.c, v.z); else map.fitBounds([[-735, 240], [-340, 625]], { paddingTopLeft: [8, 70], paddingBottomRight: [8, innerHeight * .47] });
  map.on('moveend', () => { const c = map.getCenter(); ls.set('le-view', { c: [c.lat, c.lng], z: map.getZoom() }); });
  map.on('zoomend', () => { const want = wantPins(layer.getLayers().length); if (want !== pinMode) drawAll(); else if (!pinMode) { const r = rad(); layer.eachLayer(m => m.setRadius && m.setRadius(r)); } });
  map.on('click', () => setDock('min'));
  let last = 0; // segurar o dedo (ou botão direito) marca a sua posição
  map.on('contextmenu', e => { if (Date.now() - last < 1200) return; last = Date.now(); S.here = { x: +e.latlng.lng.toFixed(1), y: +(-e.latlng.lat).toFixed(1) }; save(); drawHere(); toast('Posição marcada. A IA sabe onde você está.'); });
}
const wantPins = n => !!(PINS && pinReady) && (!!F.ids || n <= PMAX || map.getZoom() >= PZ);
function drawHere() {
  if (hereM) { hereM.remove(); hereM = null; }
  if (S.here) hereM = L.marker(LL(S.here.x, S.here.y), { icon: L.divIcon({ className: '', html: '<div class="here"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false }).addTo(map);
  $('#hereInfo').textContent = S.here ? 'Posição marcada em ' + (districtOf(S.here.x, S.here.y) || 'Leonida') + '. Segure o dedo em outro lugar para mudar.' : 'Segure o dedo no mapa para marcar onde você está.';
}

/* ================= filtros ================= */
const F = { kinds: new Set(), dist: '', notdone: false, photo: false, text: '', ids: null };
const defaultKinds = () => new Set(Object.keys(KINDS).filter(k => k !== 'gtadb'));
function pass(r) {
  if (F.ids) return F.ids.has(r.i);
  if (!F.kinds.has(r.k)) return false;
  if (F.dist && r.r !== F.dist) return false;
  if (F.notdone && S.done[r.i]) return false;
  if (F.photo && !r.s) return false;
  if (F.text && !F.text.split(' ').every(w => r._h.includes(w))) return false; // todas as palavras, em qualquer ordem
  return true;
}
function drawAll() {
  if (!map) return;
  layer.clearLayers();
  const list = DB.filter(pass);
  pinMode = wantPins(list.length);
  if (pinMode) list.sort((a, b) => a.y - b.y);
  for (const r of list) layer.addLayer(marker(r));
  const def = !F.ids && !F.dist && !F.notdone && !F.photo && !F.text && F.kinds.size === defaultKinds().size;
  $('#fBadge').hidden = def; $('#fBadge').textContent = list.length > 999 ? '999+' : list.length; $('#bFil').classList.toggle('on', !def);
  return list;
}
function fitTo(ids) {
  const pts = ids.map(i => BY[i]).filter(Boolean).map(r => LL(r.x, r.y)); if (!pts.length) return;
  if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), 4.5)); else map.fitBounds(pts, { paddingTopLeft: [30, 80], paddingBottomRight: [30, innerHeight * .5], maxZoom: 5 });
}
function renderKinds() {
  const groups = {}; for (const [k, v] of Object.entries(KINDS)) (groups[v.g || 'Outros'] || (groups[v.g || 'Outros'] = [])).push([k, v]);
  $('#kindsL').innerHTML = Object.entries(groups).map(([g, ks]) => `<details open><summary>${esc(g)}</summary><div>${ks.map(([k, v]) =>
    `<label class="kd"><input type="checkbox" data-k="${esc(k)}" ${F.kinds.has(k) ? 'checked' : ''}>${pinSpan(KPIN[k], 18)}<span>${esc(v.pt)}</span><span class="n">${v.n || 0}</span></label>`).join('')}</div></details>`).join('');
  $('#fDist').innerHTML = '<option value="">Leonida inteira</option>' + [...new Set(DB.map(r => r.r).filter(Boolean))].sort().map(d => `<option ${d === F.dist ? 'selected' : ''}>${esc(d)}</option>`).join('');
  $('#fNot').checked = F.notdone; $('#fPhoto').checked = F.photo;
}
function renderSaved() {
  $('#savedL').innerHTML = S.saved.length ? S.saved.map(s => `<div class="row"><div class="t"><b>${esc(s.name)}</b><small>${s.f.ids ? s.f.ids.length + ' pontos' : (s.f.kinds || []).length + ' categorias'}${s.f.dist ? ' · ' + esc(s.f.dist) : ''}</small></div><button class="btn" data-use="${s.id}">Usar</button><button class="btn" data-del="${s.id}">Apagar</button></div>`).join('') : '<p class="mute">Nenhum filtro salvo.</p>';
}
function clearAIView() { F.ids = null; routeL.clearLayers(); route = []; renderRoute(); drawAll(); }

/* ================= lista e busca ================= */
function rowHTML(r, sub) {
  return `<div class="row" data-open="${esc(r.i)}">${r.s ? `<img class="thumb" data-shot="${esc(r.i)}" alt="">` : pinSpan(pinOf(r), 26)}<div class="t"><b>${esc(r.n)}</b><small>${esc(sub || [r.t || kname(r.k), r.r].filter(Boolean).join(' · '))}</small></div>${S.done[r.i] ? '<span class="chk on">✓</span>' : ''}</div>`;
}
function fillThumbs(box) { box.querySelectorAll('img[data-shot]').forEach(im => packURL('shots', im.dataset.shot).then(u => { if (u) im.src = u; }).catch(() => { })); }
function showList(title, rs) {
  $('#lisInfo').textContent = title;
  $('#lisL').innerHTML = rs.slice(0, 300).map(r => rowHTML(r)).join('') + (rs.length > 300 ? `<p class="mute">E mais ${rs.length - 300}. Use a busca ou os filtros para achar.</p>` : '');
  fillThumbs($('#lisL'));
}
function doSearch() {
  const t = nrm($('#q').value.trim()).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); F.text = t; F.ids = null; $('#qX').hidden = !t;
  const list = drawAll();
  if (t) { showList(list.length + ' resultado(s) para "' + $('#q').value.trim() + '"', list); tab('lis'); if (list.length && list.length <= 60) fitTo(list.map(r => r.i)); }
  else showList('Pontos visíveis no mapa: ' + list.length, list);
}

/* ================= ficha do ponto ================= */
let selId = null, selAt = 0;
const SRCN = { gtadb: 'GTADB.org', safecode: 'gta6safecode.com', 'ogm-place': 'Open GTA 6 Map (lugares)', ogm: 'Open GTA 6 Map' };
function openItem(id) {
  const r = BY[id]; if (!r) return; selId = id; selAt = Date.now();
  const rows = [['Tipo', r.t || kname(r.k)], ['Categoria', kname(r.k)], ['Região', r.r], ['Área', r.a], ['Onde fica', r.w], ['Dica', r.cl], ['Endereço real', r.ra], ['Serviço', r.sv], ['Fonte', SRCN[r.src] || r.src]].filter(x => x[1]);
  const links = [...(r.url || []), r.sfu].filter(u => u && /^https:\/\//.test(u));
  $('#itemBox').innerHTML = `${r.s ? '<img id="itemImg" alt="">' : ''}<h3 style="font-size:19px;margin-top:12px">${esc(r.n)}</h3>
    ${r.c ? `<div class="code">${esc(r.c)}</div>` : ''}
    ${r.d ? `<p>${esc(r.d)}</p>` : ''}
    <div class="kv">${rows.map(([k, v]) => `<b>${esc(k)}</b><span>${esc(v)}</span>`).join('')}</div>
    ${links.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https:\/\/(www\.)?/, '').split('/')[0])}</a>`).join(' · ')}
    <div class="btns"><button class="btn ${S.done[id] ? '' : 'p'}" id="iDone">${S.done[id] ? 'Desmarcar feito' : 'Marcar como feito'}</button><button class="btn" id="iAsk">Perguntar à IA</button><button class="btn" id="iGo">Ver no mapa</button></div>`;
  if (r.s) packURL('shots', id).then(u => { const im = $('#itemImg'); if (u && im) im.src = u; }).catch(() => { });
  $('#iDone').onclick = () => { if (S.done[id]) delete S.done[id]; else S.done[id] = 1; save(); drawAll(); renderProg(); openItem(id); };
  $('#iAsk').onclick = () => { tab('ia'); $('#msg').value = 'Me explica "' + r.n + '": o que é, o que fazer ali e dicas.'; $('#msg').focus(); };
  $('#iGo').onclick = () => { map.setView(LL(r.x, r.y), Math.max(map.getZoom(), 5)); setDock('min'); };
  tab('item');
}

/* ================= rota (passo a passo da IA) ================= */
let route = [];
function renderRoute() {
  routeL.clearLayers();
  route.forEach((s, n) => { const r = BY[s.id]; if (r) routeL.addLayer(L.marker(LL(r.x, r.y), { icon: L.divIcon({ className: '', html: `<div class="num">${n + 1}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).on('click', () => openItem(r.i))); });
  $('#rotInfo').hidden = !!route.length; $('#rotClr').hidden = !route.length;
  $('#rotL').innerHTML = route.map((s, n) => { const r = BY[s.id]; return r ? rowHTML(r, (n + 1) + '. ' + (s.fazer || r.t || '')) : ''; }).join('');
  fillThumbs($('#rotL'));
}

/* ================= guia ================= */
let gOpen = null;
function missIdx() { const L2 = []; (GUIDE.caps || []).forEach(c => c.missoes.forEach((m, j) => L2.push(c.n + ':' + j))); return L2; }
function renderGuide() {
  if (!GUIDE.caps) return;
  const box = $('#v-gui'), top = box.scrollTop;
  const all = missIdx(), nextI = all.findIndex(k => !S.mis[k]), nextKey = all[nextI];
  const nextCap = nextKey ? +nextKey.split(':')[0] : null;
  if (!gOpen) gOpen = new Set(nextCap ? [nextCap] : []);
  $('#guiL').innerHTML = GUIDE.caps.map(c => {
    const feitas = c.missoes.filter((m, j) => S.mis[c.n + ':' + j]).length;
    const per = (GUIDE.perd || []).map((p, i) => [p, i]).filter(([p]) => (p.cap || 0) === c.n || (c.n === 1 && p.cap === 0));
    return `<details data-cap="${c.n}" ${gOpen.has(c.n) ? 'open' : ''}><summary>Capítulo ${c.n}: ${esc(c.nome)} <span class="mute" style="margin-left:auto">${feitas}/${c.missoes.length}</span></summary><div>
      <p class="mute">Ponto sem volta: <b>${esc(c.psv)}</b></p>
      ${c.missoes.map((m, j) => { const k = c.n + ':' + j, on = !!S.mis[k]; return `<div class="row"><button class="chk ${on ? 'on' : ''}" data-mis="${k}" aria-label="Missão feita">${on ? '✓' : ''}</button><div class="t"><b>${esc(m.nome)}${m.nome === c.psv ? ' ⚠️' : ''}</b>${m.nota ? `<small>${esc(m.nota)}</small>` : ''}</div></div>`; }).join('')}
      ${per.length ? `<h3>Perdíveis</h3>` + per.map(([p, i]) => `<div class="row"><button class="chk ${S.per[i] ? 'on' : ''}" data-per="${i}" aria-label="Perdível feito">${S.per[i] ? '✓' : ''}</button><div class="t"><b>${esc(p.nome)}</b><small>${esc(p.como)}${p.div ? ' · Divergência: ' + esc(p.div) : ''}</small></div></div>`).join('') : ''}
    </div></details>`;
  }).join('');
  box.scrollTop = top;
  renderAlert(nextCap);
  $('#guiSrc').innerHTML = 'Fontes: ' + Object.values(GUIDE.fontes_all || {}).map(f => `<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.t)}</a>`).join(' · ');
}
function renderAlert(capN) {
  const c = (GUIDE.caps || []).find(x => x.n === capN);
  if (!c) { $('#alertBox').innerHTML = '<div class="alert">História completa marcada. 🎉</div>'; return; }
  const pend = (GUIDE.perd || []).map((p, i) => [p, i]).filter(([p, i]) => ((p.cap || 0) === c.n || (c.n === 1 && p.cap === 0)) && !S.per[i]);
  $('#alertBox').innerHTML = `<div class="alert"><b>⚠️ Próximo ponto sem volta: ${esc(c.psv)}</b> (Capítulo ${c.n})<br>${pend.length ? 'Antes dele, ainda falta: ' + pend.map(([p]) => esc(p.nome)).join('; ') + '.' : 'Nenhum perdível pendente neste capítulo.'}</div>`;
}
function renderProg() {
  const total = DB.length, feitos = Object.keys(S.done).length, mis = Object.keys(S.mis).length;
  $('#progInfo').textContent = `${feitos} de ${total} pontos marcados como feitos · ${mis} de ${missIdx().length} missões.`;
}

/* ================= painel de baixo ================= */
let dock = 'half';
// o painel muda de altura (e não de posição), assim a caixa de pergunta fica sempre visível
const dockH = s => s === 'full' ? innerHeight - 70 : s === 'half' ? Math.round(innerHeight * .52) : 112;
function setDock(s) { dock = s; $('#sheet').style.height = dockH(s) + 'px'; }
function tab(v) {
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (dock === 'min') setDock('half');
}
(function dragSheet() {
  const sh = $('#sheet'); let y0 = null, t0 = 0, h0 = 0, moved = false;
  const down = e => { y0 = e.clientY; t0 = Date.now(); h0 = sh.offsetHeight; moved = false; sh.classList.add('drag'); };
  const move = e => { if (y0 == null) return; const dy = e.clientY - y0; if (Math.abs(dy) > 6) moved = true; if (moved) sh.style.height = Math.max(112, Math.min(innerHeight - 70, h0 - dy)) + 'px'; };
  const up = e => {
    if (y0 == null) return; sh.classList.remove('drag'); const dy = e.clientY - y0, fast = Date.now() - t0 < 250; y0 = null;
    if (!moved) return;
    if (fast) setDock(dy < 0 ? (dock === 'min' ? 'half' : 'full') : (dock === 'full' ? 'half' : 'min'));
    else { const h = sh.offsetHeight; setDock(['full', 'half', 'min'].sort((a, b) => Math.abs(dockH(a) - h) - Math.abs(dockH(b) - h))[0]); }
  };
  ['#grab', '#nav'].forEach(s => $(s).addEventListener('pointerdown', down));
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('resize', () => setDock(dock));
})();

/* ================= IA (Gemini) =================
   Simples: 1 pedido = 1 chamada. O Gemini recebe a pergunta como você escreveu, com a pesquisa do Google ligada
   (ele pesquisa onde quiser), mais os pontos do mapa ligados à pergunta e o lugar que você marcou ou abriu.
   Se o Google recusar a pesquisa na sua chave grátis, o app repete uma vez sem pesquisa e lembra disso até as 5h. */
const GEM = 'https://generativelanguage.googleapis.com/v1beta/';
const MODEL_DEFAULT = 'gemini-3.5-flash-lite';
const model = () => localStorage.getItem('le-model') || MODEL_DEFAULT;
let LOG = {};
async function gfetch(path, body) {
  const init = { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': KEY() } };
  if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  try { return await fetch(GEM + path, init); }
  catch (e) { throw new Error(navigator.onLine === false ? 'Sem internet no aparelho.' : 'Não consegui falar com o Google. Confira a internet.'); }
}
async function gem(body, t = {}) {
  if (!KEY()) throw Object.assign(new Error('Falta a chave do Gemini (Mais → Chave do Gemini).'), { code: 'nokey' });
  const m = model(); LOG.chamadas = (LOG.chamadas || 0) + 1;
  const r = await gfetch('models/' + m + ':generateContent', body);
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const msg = (j.error && j.error.message) || ('erro ' + r.status);
  if (r.status === 404 && !t.nf) { // nome do modelo aposentado: pega o Flash-Lite mais novo da lista (ler a lista não gasta cota)
    const lr = await gfetch('models?pageSize=200'); const lj = await lr.json().catch(() => ({}));
    const nm = (lj.models || []).map(x => x.name.replace('models/', '')).filter(x => /^gemini-\d[\d.]*-flash-lite$/.test(x)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
    if (nm && nm !== m) { localStorage.setItem('le-model', nm); return gem(body, { ...t, nf: true }); }
  }
  if ((r.status === 503 || r.status === 500) && !t.busy) { await sleep(4000); return gem(body, { ...t, busy: true }); }
  if (r.status === 503 || r.status === 500) throw new Error('O Google está sobrecarregado agora. Pergunte de novo daqui a pouco.');
  if (r.status === 429) throw Object.assign(new Error(/minute/i.test(msg) ? 'Muitas perguntas seguidas. Espere 1 minuto.' : 'Acabou a cota grátis de hoje do Google. Volta às 5h (horário de Brasília).'), { raw: msg });
  if ((r.status === 400 || r.status === 403) && /api.?key|permission/i.test(msg)) throw Object.assign(new Error('O Google recusou a chave. Confira em Mais.'), { code: 'nokey' });
  throw Object.assign(new Error('O Google respondeu ' + r.status + ': ' + msg.slice(0, 200)), { raw: msg });
}
const textOf = j => (((j.candidates || [])[0] || {}).content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
const sourcesOf = j => { const g = ((j.candidates || [])[0] || {}).groundingMetadata || {}, seen = new Set(); return (g.groundingChunks || []).map(c => c.web).filter(w => w && w.uri && !seen.has(w.uri) && seen.add(w.uri)).map(w => ({ titulo: w.title || w.uri, url: w.uri })); };
const gsOff = () => Date.now() < (+localStorage.getItem('le-gs-off') || 0);
function gsOffToday() { const d = new Date(); d.setUTCHours(8, 0, 0, 0); if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1); localStorage.setItem('le-gs-off', +d); }

// pontos do mapa ligados à pergunta (palavra inteira, plural, peso menor para palavras comuns, séries inteiras)
const STOP = new Set('onde fica ficam como qual quais que tem pra para com dos das uma um meu minha mais perto quero todos todas me mostra explica sobre isso esse essa ponto pontos mapa marca marcar marque achar acho encontrar jogo faz faca fazer tutorial passo completo preciso pode dar manda favor the and what where how'.split(' '));
const stem = w => /[oa]es$/.test(w) && w.length > 5 ? w.slice(0, -3) + 'ao' : /eis$/.test(w) && w.length > 5 ? w.slice(0, -3) + 'el' : /ais$/.test(w) && w.length > 5 ? w.slice(0, -3) + 'al' : w.length > 4 && /es$/.test(w) && !/(ses|zes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) ? w.slice(0, -1) : w;
const TERMN = new Map(); let SERIES = null;
function retrieve(q) {
  const T = [...new Set(nrm(q).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(x => x.length > 2 && !STOP.has(x)).map(stem))];
  if (!T.length) return [];
  const RX = {}, rx = t => RX[t] || (RX[t] = new RegExp('(^|[^a-z0-9])' + t));
  for (const t of T) if (!TERMN.has(t)) { let n = 0; const re = rx(t); for (const r of DB) if (re.test(r._h)) n++; TERMN.set(t, n); }
  // peso pela raridade: palavra rara ("portal", "rideout") vale muito, palavra comum ("vice", "city") vale pouco
  const wt = t => Math.log(DB.length / (1 + (TERMN.get(t) || 0)));
  // palavra que é nome de categoria (ex.: "armas", "flamingos") puxa os pontos dessa categoria
  const kboost = {}; for (const t of T) for (const [k, v] of Object.entries(KINDS)) if (rx(t).test(nrm(v.pt + ' ' + (v.en || '')))) kboost[k] = (kboost[k] || 0) + 2;
  const sc = [];
  for (const r of DB) { let s = 0; for (const t of T) { const re = rx(t); if (re.test(r._n)) s += 2 * wt(t); else if (re.test(r._h)) s += wt(t); } if (kboost[r.k]) s += kboost[r.k]; if (s >= 1.5) sc.push([r, s]); }
  sc.sort((a, b) => b[1] - a[1]);
  const top = sc.slice(0, 25), best = top.length ? top[0][1] : 0;
  if (!SERIES) { SERIES = {}; for (const r of DB) { const k = ptype(r.i); if (k !== r.i) (SERIES[k] || (SERIES[k] = [])).push(r); } }
  const out = [], seen = new Set(), add = r => { if (!seen.has(r.i)) { seen.add(r.i); out.push(r); } };
  for (const [r, s] of top) { add(r); const g = SERIES[ptype(r.i)]; if (s >= best * .5 && g && g.length >= 3 && g.length <= 30) g.slice().sort((a, b) => a.i.localeCompare(b.i, undefined, { numeric: true })).forEach(add); }
  // séries inteiras que têm a palavra rara no código (ex.: as 14 paradas "vice-city-portal")
  for (const t of T) if (wt(t) > 5) for (const [k, g] of Object.entries(SERIES)) if (g.length <= 30 && rx(t).test(k.replace(/-/g, ' '))) g.forEach(add);
  return out.slice(0, 50);
}
const brief = r => { const o = { id: r.i, nome: r.n, tipo: r.t || kname(r.k), regiao: r.r }; if (r.a) o.area = r.a; if (r.d) o.desc = r.d.slice(0, 600); if (r.c) o.codigo = r.c; if (r.w) o.onde = r.w; if (S.done[r.i]) o.feito = true; return o; };
function placeCtx(pointId) { // onde você marcou / o ponto que abriu, e o que tem perto
  const c = {}, m = d => Math.round(d * 32) + ' m';
  const near = (x, y) => DB.map(r => [r, Math.hypot(r.x - x, r.y - y)]).sort((a, b) => a[1] - b[1]).slice(0, 30).map(([r, d]) => Object.assign(brief(r), { distancia: m(d) }));
  if (S.here) c.lugar_marcado_pelo_jogador = { regiao: districtOf(S.here.x, S.here.y), o_que_tem_perto: near(S.here.x, S.here.y) };
  if (pointId && BY[pointId]) { const r = BY[pointId]; c.ponto_que_o_jogador_abriu = Object.assign(brief(r), { desc: r.d, dica: r.cl }); c.perto_desse_ponto = near(r.x, r.y).filter(x => x.id !== r.i); }
  return c;
}
// liga um nome citado pela IA a um ponto que existe na base
function matchPlace(name) {
  const w = nrm(name).replace(/[^a-z0-9]+/g, ' ').trim(); if (w.length < 3) return [];
  const qt = w.split(' ').filter(t => t.length > 2);
  let cand = [], bs = 0;
  for (const r of DB) {
    const n = r._n; let s = 0;
    if (n === w) s = 10;
    else if (w.length >= 5 && (n.includes(w) || (n.length >= 5 && w.includes(n)))) s = 8;
    else if (qt.length >= 2) { const nt = n.split(' ').filter(t => t.length > 2), hit = qt.filter(t => nt.includes(t)).length; if (hit >= 2 && hit / Math.min(qt.length, nt.length) >= .66) s = 5 + hit - Math.abs(nt.length - qt.length) * .1; }
    if (s) cand.push([r, s]); if (s > bs) bs = s;
  }
  const best = cand.filter(([r, s]) => bs >= 8 ? s >= 8 : Math.abs(s - bs) < 1e-9).map(c => c[0]);
  if (bs < 6) return [];
  const uniq = []; for (const r of best) if (!uniq.some(u => Math.hypot(u.x - r.x, u.y - r.y) < 6)) uniq.push(r);
  if (bs >= 8 && w.length >= 5 && uniq.length <= 15) return uniq; // mesmo nome em vários lugares (filiais de uma rede)
  return uniq.length === 1 ? uniq : [];
}
function splitAns(t) { // texto livre + bloco ```json no fim com o que marcar
  t = String(t || ''); let js = {}, txt = t; const k = t.lastIndexOf('```json');
  if (k >= 0) { const e = t.indexOf('```', k + 7); try { js = JSON.parse(t.slice(k + 7, e > 0 ? e : undefined)); } catch (er) { js = {}; } txt = (t.slice(0, k) + (e > 0 ? t.slice(e + 3) : '')).trim(); }
  js.resposta = txt; return js;
}
const mdLite = t => esc(t).replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n{3,}/g, '\n\n');
function buildAsk(q, cands, lugar) {
  return `${q}

(Contexto do app Leonida Explorer, um mapa de GTA VI:)
${Object.keys(lugar).length ? 'LUGAR DO JOGADOR NO MAPA: ' + JSON.stringify(lugar) + '\n' : ''}PONTOS DO MAPA DO APP QUE PODEM TER A VER: ${JSON.stringify(cands)}

No fim da resposta, acrescente um bloco \`\`\`json para o app marcar no mapa:
{"mostrar":["ids dos pontos do mapa que respondem à pergunta"],"roteiro":null ou [{"id":"id","fazer":"o que fazer"}] (só se for passo a passo em ordem),"lugares":["nomes de lugares citados que não estão na lista"],"categorias":null ou ["chaves de categorias inteiras para mostrar"],"limpar_mapa":false}
Categorias (chave=nome): ${Object.entries(KINDS).map(([k, v]) => k + '=' + v.pt).join('; ')}`;
}

let busy = false, stMsg = null, pendingImg = null;
const CHAT = ls.get('le-chat', []); let RESTORING = false;
const chatSave = () => { while (CHAT.length > 24) CHAT.shift(); ls.set('le-chat', CHAT); };
function addMsg(cls, text) { const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = text; $('#thread').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; }
function keyHelp() { const d = addMsg('s', ''); d.innerHTML = 'Falta a chave do Gemini. Crie grátis em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> e cole em <b>Mais → Chave do Gemini</b>.'; }

async function ask(q, img, pointId) {
  q = (q || '').trim(); if (busy || (!q && !img)) return; if (!q) q = 'O que é isto na foto e onde fica no mapa?';
  tab('ia'); const um = addMsg('u', q); if (img) { const im = document.createElement('img'); im.className = 'up'; im.src = 'data:image/jpeg;base64,' + img; um.prepend(im); }
  CHAT.push({ t: 'u', q }); chatSave();
  if (!KEY()) { keyHelp(); return; }
  busy = true; $('#send').disabled = true; stMsg = addMsg('s', 'Pesquisando…');
  LOG = { at: new Date().toISOString(), versao: 'gemini v' + APP_VER, pergunta: q, ponto_aberto: pointId ? pointId + ' ' + BY[pointId].n : null, posicao_marcada: S.here ? (districtOf(S.here.x, S.here.y) || 'sim') : null, ia: model(), chamadas: 0, etapas: [] };
  try {
    const cand = retrieve(q), lugar = placeCtx(pointId);
    const parts = [{ text: buildAsk(q, cand.map(brief), lugar) }]; if (img) parts.push({ inline_data: { mime_type: 'image/jpeg', data: img } });
    const body = { contents: [{ role: 'user', parts }] };
    let j = null, searched = false;
    if (!gsOff()) {
      try { j = await gem(Object.assign({ tools: [{ google_search: {} }] }, body)); searched = true; }
      catch (e) {
        if (e.code === 'nokey' || !/ground|search|tool|limit: ?0|not supported|not available|INVALID_ARGUMENT/i.test(String(e.raw || ''))) throw e;
        LOG.etapas.push('Pesquisa do Google recusada pelo Google nesta chave: ' + String(e.raw).slice(0, 160)); gsOffToday();
      }
    } else LOG.etapas.push('Pesquisa do Google: o Google recusou hoje nesta chave; respondendo sem ela.');
    if (!j) { stMsg.textContent = 'Respondendo…'; j = await gem(body); }
    const out = splitAns(textOf(j)); stMsg.remove(); stMsg = null;
    if (!out.resposta) { addMsg('a', 'Não consegui montar a resposta. Tente de novo.'); return; }
    // o app só marca pontos que existem na base
    out.roteiro = (Array.isArray(out.roteiro) ? out.roteiro : []).filter(s => s && BY[s.id]);
    const ids = new Set([...out.roteiro.map(s => s.id), ...(out.mostrar || []).filter(i => BY[i])]);
    out.faltando = [];
    for (const n of out.lugares || []) { const nm = typeof n === 'string' ? n : (n && n.nome) || ''; const m = matchPlace(nm); if (m.length) m.forEach(r => ids.add(r.i)); else if (nm) out.faltando.push(nm); }
    if (!ids.size && Array.isArray(out.categorias)) DB.filter(r => out.categorias.includes(r.k)).forEach(r => ids.add(r.i));
    out.mostrar = [...ids];
    out.fontes = sourcesOf(j);
    if (searched) LOG.etapas.push('Pesquisa do Google: ' + (out.fontes.length ? out.fontes.length + ' fonte(s) — ' + out.fontes.map(f => f.titulo).join(', ') : 'o Gemini respondeu sem precisar pesquisar.'));
    Object.assign(LOG, { resposta: out.resposta.slice(0, 6000), marcados: out.mostrar.map(i => i + ' | ' + BY[i].n), roteiro: out.roteiro.map((s, n) => (n + 1) + '. ' + BY[s.id].n), nao_achados: out.faltando, fontes: out.fontes.map(f => f.url) });
    logPush(LOG);
    show(out, q);
    addMsg('s', LOG.etapas.join('\n') + '\nChamadas à IA: ' + LOG.chamadas);
  } catch (e) {
    if (stMsg) { stMsg.remove(); stMsg = null; }
    LOG.erro = String(e.message || e); logPush(LOG);
    if (e.code === 'nokey') { if (KEY()) addMsg('s', 'O Google recusou a sua chave do Gemini. Crie uma nova em aistudio.google.com/apikey e cole em Mais → Chave do Gemini.'); else keyHelp(); } else addMsg('s', 'Deu erro: ' + (e.message || e));
  } finally { busy = false; $('#send').disabled = false; }
}
function show(out, q) {
  if (!RESTORING) { CHAT.push({ t: 'a', q, out }); chatSave(); }
  routeL.clearLayers(); route = [];
  if (out.limpar_mapa) { clearAIView(); addMsg('a', out.resposta || 'Pronto, limpei o mapa.'); return; }
  const d = addMsg('a', ''); d.innerHTML = mdLite(out.resposta || '');
  const ids = (out.mostrar || []).filter(i => BY[i]);
  if (ids.length) {
    F.ids = new Set(ids); drawAll();
    if (out.roteiro && out.roteiro.length) { route = out.roteiro.filter(s => BY[s.id]); }
    renderRoute();
    if (!RESTORING) fitTo(ids);
    const ch = document.createElement('div'); ch.className = 'chips';
    ch.innerHTML = ids.slice(0, 30).map(i => `<button class="chip" data-open="${esc(i)}">${esc(BY[i].n)}</button>`).join('') + `<button class="chip" data-all="1">Mostrar o mapa todo de novo</button>`;
    d.appendChild(ch);
  } else { if (F.ids) { F.ids = null; drawAll(); } renderRoute(); } // resposta sem marcações: tira as marcações da pergunta anterior
  if ((out.faltando || []).length) { const p = document.createElement('div'); p.className = 'chips mute'; p.textContent = 'Não achei no mapa do app: ' + out.faltando.join(', '); d.appendChild(p); }
  if ((out.fontes || []).length) { const s = document.createElement('div'); s.className = 'srcs'; s.innerHTML = 'Fontes: ' + out.fontes.map(f => /^https:\/\//.test(f.url) ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.titulo)}</a>` : '').join(''); d.appendChild(s); }
}
function chatRestore() { RESTORING = true; try { for (const e of CHAT) { if (e.t === 'u') addMsg('u', e.q); else if (e.out) show(e.out, e.q); } } catch (er) { } RESTORING = false; }

/* ================= histórico da IA (para o Claude conferir) ================= */
const LOGS = ls.get('le-log', []);
let ghT = null;
const b64e = t => btoa(unescape(encodeURIComponent(t))), b64d = t => decodeURIComponent(escape(atob(t.replace(/\n/g, ''))));
function logPush(e) { LOGS.push(JSON.parse(JSON.stringify(e))); while (LOGS.length > 60) LOGS.shift(); ls.set('le-log', LOGS); clearTimeout(ghT); ghT = setTimeout(ghSend, 2500); }
async function ghSend() {
  const tk = (localStorage.getItem('le-gh') || '').trim(); if (!tk) return;
  const H = { Authorization: 'Bearer ' + tk, Accept: 'application/vnd.github+json' }, U = 'https://api.github.com/repos/sarapopapo/LeonidaExplore/contents/gemini.json';
  try {
    let sha, old = [];
    const g = await fetch(U + '?ref=historico&t=' + Date.now(), { headers: H, cache: 'no-store' });
    if (g.ok) { const jj = await g.json(); sha = jj.sha; try { old = JSON.parse(b64d(jj.content || '')); } catch (er) { } }
    else if (g.status === 401 || g.status === 403) throw new Error('o GitHub recusou a chave (' + g.status + ')');
    const seen = new Set(old.map(x => x.at)), all = old.concat(LOGS.filter(x => !seen.has(x.at))).slice(-40);
    const r = await fetch(U, { method: 'PUT', headers: H, body: JSON.stringify({ message: 'Histórico da IA', content: b64e(JSON.stringify(all, null, 1)), branch: 'historico', sha }) });
    if (!r.ok) throw new Error('o GitHub respondeu ' + r.status);
    localStorage.setItem('le-gh-ok', new Date().toLocaleString('pt-BR')); localStorage.removeItem('le-gh-err');
  } catch (er) { localStorage.setItem('le-gh-err', String(er.message || er)); }
  renderSettings();
}

/* ================= Mais: ajustes, progresso, créditos ================= */
function renderSettings() {
  const k = KEY(); $('#kInfo').textContent = k ? `Chave salva neste aparelho (termina em …${k.slice(-4)}). IA: ${model()}, com pesquisa do Google ligada.` : 'Nenhuma chave salva ainda.';
  const gh = localStorage.getItem('le-gh'), ok = localStorage.getItem('le-gh-ok'), er = localStorage.getItem('le-gh-err');
  $('#ghInfo').textContent = !gh ? 'Ainda não ligado: o histórico fica só neste aparelho.' : er ? 'Ligado, mas deu erro no último envio: ' + er : ok ? 'Ligado. Último envio: ' + ok + '.' : 'Ligado. Envia a cada pergunta.';
}

/* ================= eventos ================= */
function wire() {
  $('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tab(b.dataset.v); if (b.dataset.v === 'lis' && !F.text) doSearch(); });
  let qt; $('#q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(doSearch, 350); });
  $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); $('#q').blur(); } });
  $('#qX').onclick = () => { $('#q').value = ''; doSearch(); };
  $('#bFil').onclick = () => { tab('fil'); };
  $('#kindsL').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? F.kinds.add(k) : F.kinds.delete(k); F.ids = null; drawAll(); });
  $('#fAll').onclick = () => { F.kinds = new Set(Object.keys(KINDS)); F.ids = null; renderKinds(); drawAll(); };
  $('#fNone').onclick = () => { F.kinds = new Set(); F.ids = null; renderKinds(); drawAll(); };
  $('#fReset').onclick = () => { F.kinds = defaultKinds(); F.dist = ''; F.notdone = F.photo = false; F.ids = null; renderKinds(); drawAll(); };
  $('#fDist').onchange = e => { F.dist = e.target.value; F.ids = null; drawAll(); };
  $('#fNot').onchange = e => { F.notdone = e.target.checked; drawAll(); };
  $('#fPhoto').onchange = e => { F.photo = e.target.checked; drawAll(); };
  $('#fSave').onclick = () => { const nm = window.prompt('Nome do filtro:'); if (!nm) return; S.saved.push({ id: 'f' + Date.now(), name: nm, f: F.ids ? { ids: [...F.ids] } : { kinds: [...F.kinds], dist: F.dist, notdone: F.notdone, photo: F.photo } }); save(); renderSaved(); };
  $('#savedL').addEventListener('click', e => {
    const d = e.target.closest('[data-del]'), u = e.target.closest('[data-use]');
    if (d) { S.saved = S.saved.filter(s => s.id !== d.dataset.del); save(); renderSaved(); return; }
    if (!u) return; const s = S.saved.find(x => x.id === u.dataset.use); if (!s) return;
    if (s.f.ids) F.ids = new Set(s.f.ids.filter(i => BY[i])); else { F.ids = null; F.kinds = new Set(s.f.kinds); F.dist = s.f.dist || ''; F.notdone = !!s.f.notdone; F.photo = !!s.f.photo; renderKinds(); }
    const list = drawAll(); if (F.ids) fitTo([...F.ids]); toast('Filtro "' + s.name + '": ' + list.length + ' pontos.');
  });
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) { openItem(o.dataset.open); return; }
    if (e.target.closest('[data-all]')) { clearAIView(); toast('Mapa completo de novo.'); }
  });
  $('#rotClr').onclick = () => { route = []; renderRoute(); };
  $('#guiL').addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('details[data-cap]'); if (!d) return; d.open ? gOpen.add(+d.dataset.cap) : gOpen.delete(+d.dataset.cap); }, true);
  $('#guiL').addEventListener('click', e => {
    const m = e.target.closest('[data-mis]'), p = e.target.closest('[data-per]');
    if (m) { const all = missIdx(), i = all.indexOf(m.dataset.mis); if (S.mis[m.dataset.mis]) all.slice(i).forEach(k => delete S.mis[k]); else all.slice(0, i + 1).forEach(k => S.mis[k] = 1); save(); renderGuide(); renderProg(); }
    if (p) { const i = +p.dataset.per; S.per[i] ? delete S.per[i] : S.per[i] = 1; save(); renderGuide(); }
  });
  // conversa
  $('#ask').onsubmit = e => { e.preventDefault(); const q = $('#msg').value; $('#msg').value = ''; const im = pendingImg; pendingImg = null; $('#picPrev').hidden = true; ask(q, im, selId && Date.now() - selAt < 20 * 60 * 1000 ? selId : null); };
  $('#msg').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ask').requestSubmit(); } });
  $('#pic').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const im = new Image(); im.src = URL.createObjectURL(f); await im.decode().catch(() => { });
    const s = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    pendingImg = c.toDataURL('image/jpeg', .82).split(',')[1]; $('#picImg').src = 'data:image/jpeg;base64,' + pendingImg; $('#picPrev').hidden = false; tab('ia'); $('#msg').focus();
  };
  $('#picX').onclick = () => { pendingImg = null; $('#picPrev').hidden = true; };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) { const mb = $('#mic'); mb.hidden = false; let rec = null; mb.onclick = () => { if (rec) { rec.stop(); return; } rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; const base = $('#msg').value ? $('#msg').value + ' ' : ''; rec.onresult = e => { $('#msg').value = base + [...e.results].map(r => r[0].transcript).join(''); }; rec.onend = () => { rec = null; mb.classList.remove('on'); }; mb.classList.add('on'); rec.start(); }; }
  // mais
  $('#kSave').onclick = () => { const v = $('#kIn').value.trim(); if (!v) return toast('Cole a chave primeiro.'); localStorage.setItem('lp-key', v); $('#kIn').value = ''; renderSettings(); toast('Chave salva.'); };
  $('#kDel').onclick = () => { localStorage.removeItem('lp-key'); renderSettings(); toast('Chave apagada.'); };
  $('#ghSave').onclick = () => { const v = $('#ghIn').value.trim(); if (!v) return toast('Cole a chave do GitHub primeiro.'); localStorage.setItem('le-gh', v); $('#ghIn').value = ''; localStorage.removeItem('le-gh-err'); ghSend().then(() => toast(localStorage.getItem('le-gh-err') ? 'Erro: ' + localStorage.getItem('le-gh-err') : 'Histórico ligado e enviado.')); };
  $('#logCopy').onclick = async () => { const t = 'HISTÓRICO DA IA — Leonida Explorer\n' + LOGS.slice(-20).map(x => JSON.stringify(x)).join('\n'); try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (er) { if (er.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); toast('Histórico copiado.'); } catch (er) { toast('Não consegui copiar.'); } };
  $('#hereClr').onclick = () => { S.here = null; save(); drawHere(); };
  $('#bkOut').onclick = () => { $('#bkTxt').value = JSON.stringify({ done: S.done, mis: S.mis, per: S.per, saved: S.saved }); $('#bkTxt').select(); toast('Backup gerado: copie o texto.'); };
  $('#bkIn').onclick = () => { try { const o = JSON.parse($('#bkTxt').value); ['done', 'mis', 'per', 'saved'].forEach(k => { if (o[k]) S[k] = o[k]; }); save(); drawAll(); renderGuide(); renderProg(); renderSaved(); toast('Progresso restaurado.'); } catch (e) { toast('Texto de backup inválido.'); } };
  $('#chatClr').onclick = () => { CHAT.length = 0; chatSave(); $('#thread').innerHTML = ''; clearAIView(); toast('Conversa limpa.'); };
}

/* ================= início ================= */
(async () => {
  const bar = p => { $('#lbar').style.width = p + '%'; };
  try {
    [META, GUIDE, DIST, PACKS, PINS] = await Promise.all([getJSON('data/meta.json'), getJSON('data/guide.json'), getJSON('data/districts.json'), getJSON('data/packs.json'), getJSON('data/pins.json')]);
    bar(30); KINDS = META.kinds;
    DB = await getJSON('data/db.json'); bar(80);
    for (const r of DB) { if (!r.n) r.n = r.t || kname(r.k); r._n = nrm(r.n + ' ' + (r.ne || '')).replace(/[^a-z0-9]+/g, ' ').trim(); r._h = nrm([r.i.replace(/-/g, ' '), r.n, r.ne, r.t, kname(r.k), r.r, r.a, r.c, (r.g || []).join(' '), r.d, r.de, r.w].join(' ')); BY[r.i] = r; }
    initPins(); F.kinds = defaultKinds();
    PIMG.onload = () => { pinReady = true; drawAll(); }; PIMG.src = 'pins.webp';
    initMap(); wire(); renderKinds(); renderSaved(); drawAll(); drawHere(); renderGuide(); renderProg(); renderSettings(); showList('Pontos visíveis no mapa', DB.filter(pass));
    $('#cred').innerHTML = META.meta.sources.map(s => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> — ${esc(s.credit || s.license || '')}</p>`).join('');
    $('#verInfo').textContent = 'Versão ' + APP_VER + ' · base de ' + new Date(META.meta.built).toLocaleDateString('pt-BR') + ' · ' + DB.length + ' pontos';
    chatRestore(); setDock('half'); bar(100);
    setTimeout(() => $('#load').remove(), 400);
    if (!KEY()) keyHelp();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  } catch (e) { $('#lmsg').textContent = 'Não consegui abrir: ' + (e.message || e); console.error(e); }
})();
