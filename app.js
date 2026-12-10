/* Parliament Questions Repository: static, client-side. Data in data/ (see code/P6_build_repository_data.py). */
(() => {
const $ = id => document.getElementById(id);
const PAGE = 50, CH = 200;
const S = { meta: null, loaded: {}, rows: [], schemeName: {}, ministryName: {}, state: {}, shown: [], page: 0, qcache: {} };

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}
const fmtDate = d => { const s = String(d); const m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return +s.slice(6) + ' ' + m[+s.slice(4,6)-1] + ' ' + s.slice(0,4); };
const fmt = n => n.toLocaleString('en-IN');

async function getJSON(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const buf = await r.arrayBuffer(); const u = new Uint8Array(buf);
  if (u[0] === 0x1f && u[1] === 0x8b) {
    const ds = new DecompressionStream('gzip');
    const txt = await new Response(new Blob([buf]).stream().pipeThrough(ds)).text();
    return JSON.parse(txt);
  }
  return JSON.parse(new TextDecoder().decode(buf));
}

/* ---------- loading ---------- */
async function loadMinistry(slug) {
  if (S.loaded[slug]) return;
  const rows = await getJSON(`data/idx/${slug}.json.gz`);
  const out = rows.map((r, p) => {
    // r: house, lok, sess, type, date, subject, asker, party, tags, qno, preview
    const o = { h: r[0], lok: r[1], sess: r[2], type: r[3], date: r[4], subject: r[5], asker: r[6], party: r[7], tags: r[8], qno: r[9], prev: r[10], kw: r[11] || '', m: slug, p };
    o.s = (o.subject + ' ' + o.asker + ' ' + o.party + ' ' + o.prev + ' ' + o.kw + ' ' + o.tags.map(t => S.schemeName[t]).join(' ') + ' ' + S.ministryName[slug]).toLowerCase();
    return o;
  });
  S.loaded[slug] = out;
}
async function ensureLoaded(slugs) {
  const todo = slugs.filter(s => !S.loaded[s]); let done = 0;
  if (!todo.length) return;
  const st = $('status');
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async s => { await loadMinistry(s); done++; st.textContent = `Loading data… ${done} of ${todo.length} ministries`; }));
  }
}

/* ---------- state and url ---------- */
const FIELDS = ['q', 'ministry', 'scheme', 'lok', 'year', 'type', 'party', 'sort'];
function readControls() { const s = {}; for (const f of FIELDS) s[f] = $(f).value; return s; }
function writeHash() {
  const s = readControls(), p = new URLSearchParams();
  for (const f of FIELDS) if (s[f] && !(f === 'sort' && s[f] === 'new')) p.set(f, s[f]);
  history.replaceState(null, '', p.toString() ? '#' + p.toString() : location.pathname);
}
function applyHash() { const p = new URLSearchParams(location.hash.slice(1)); for (const f of FIELDS) if (p.has(f)) $(f).value = p.get(f); }

/* ---------- controls ---------- */
function fillMinistries() {
  const sel = $('ministry'); sel.replaceChildren(el('option', { value: '', text: `All ministries (${fmt(S.meta.total)})` }));
  for (const m of S.meta.ministries) sel.append(el('option', { value: m.slug, text: `${m.name} (${fmt(m.count)})` }));
}
function fillSchemes() {
  const sel = $('scheme'), cur = sel.value, ms = $('ministry').value;
  sel.replaceChildren(el('option', { value: '', text: 'All schemes and topics' }));
  let list;
  if (ms) list = S.meta.ministries.find(m => m.slug === ms).schemes.map(([id, c]) => [id, c]);
  else list = S.meta.schemes.filter(s => s.count >= 5).map(s => [s.id, s.count]);
  list.sort((a, b) => b[1] - a[1]);
  for (const [id, c] of list) sel.append(el('option', { value: String(id), text: `${S.schemeName[id]} (${fmt(c)})` }));
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}
function fillYears() {
  const sel = $('year'), cur = sel.value; sel.replaceChildren(el('option', { value: '', text: 'All' }));
  const ys = new Set(); for (const m of S.meta.ministries) for (const y of Object.keys(m.years)) ys.add(+y);
  [...ys].sort((a, b) => b - a).forEach(y => sel.append(el('option', { value: String(y), text: String(y) })));
  sel.value = cur;
}
function fillParties() {
  const sel = $('party'), cur = sel.value, c = {};
  for (const slug in S.loaded) for (const r of S.loaded[slug]) if (r.party) c[r.party] = (c[r.party] || 0) + 1;
  sel.replaceChildren(el('option', { value: '', text: 'All' }));
  Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([p, n]) => sel.append(el('option', { value: p, text: `${p} (${fmt(n)})` })));
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}

/* ---------- filtering ---------- */
async function run(resetPage = true) {
  const s = readControls();
  const slugs = s.ministry ? [s.ministry] : S.meta.ministries.map(m => m.slug);
  const needAll = !s.ministry && (s.q || s.scheme || s.party || s.lok || s.year || s.type);
  if (!s.ministry && !needAll) {   // landing: show latest questions without loading everything
    await ensureLoaded(S.meta.ministries.slice(0, 3).map(m => m.slug));
  } else await ensureLoaded(slugs);
  fillParties();
  const toks = s.q.toLowerCase().split(/\s+/).filter(Boolean);
  const pool = (s.ministry || needAll) ? slugs.flatMap(x => S.loaded[x] || []) : Object.values(S.loaded).flat();
  const sch = s.scheme === '' ? null : +s.scheme;
  const out = pool.filter(r =>
    (!s.lok || r.lok === +s.lok) && (!s.year || String(r.date).startsWith(s.year)) && (!s.type || r.type === +s.type) &&
    (!s.party || r.party === s.party) && (sch === null || r.tags.includes(sch)) && toks.every(t => r.s.includes(t)));
  out.sort((a, b) => s.sort === 'old' ? a.date - b.date || a.qno - b.qno : b.date - a.date || a.qno - b.qno);
  S.shown = out; if (resetPage) S.page = 0;
  const partial = !s.ministry && !needAll;
  const wantOpen = new URLSearchParams(location.hash.slice(1)).get('open');
  render(partial); writeHash();
  if (wantOpen && resetPage) { const b = document.querySelector('#results .card > button'); if (b) b.click(); }
}

/* ---------- rendering ---------- */
function barChart(data, w, h, cls) {
  const max = Math.max(...data.map(d => d[1]), 1), n = data.length, bw = w / n;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('role', 'img');
  data.forEach(([lab, v], i) => {
    const bh = Math.max(1, (h - 26) * v / max), x = i * bw; const rw = Math.min(40, Math.max(1, bw - 3));
    const r = document.createElementNS(svg.namespaceURI, 'rect'); r.setAttribute('x', x + 1); r.setAttribute('y', h - 14 - bh); r.setAttribute('width', rw); r.setAttribute('height', bh); r.setAttribute('class', 'bar ' + (cls || ''));
    const t = document.createElementNS(svg.namespaceURI, 'title'); t.textContent = `${lab}: ${fmt(v)}`; r.append(t); svg.append(r);
    if (n <= 14 || i % 2 === 0) { const l = document.createElementNS(svg.namespaceURI, 'text'); l.setAttribute('x', x + bw / 2); l.setAttribute('y', h - 3); l.setAttribute('text-anchor', 'middle'); l.setAttribute('class', 'lbl'); l.textContent = String(lab).slice(2); svg.append(l); }
    if (n <= 14) { const l = document.createElementNS(svg.namespaceURI, 'text'); l.setAttribute('x', x + bw / 2); l.setAttribute('y', h - 16 - bh); l.setAttribute('text-anchor', 'middle'); l.setAttribute('class', 'val'); l.textContent = v; svg.append(l); }
  });
  return svg;
}
function hbars(data, w) {
  const rowH = 17, h = data.length * rowH + 2, max = Math.max(...data.map(d => d[1]), 1);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('role', 'img');
  data.forEach(([lab, v], i) => {
    const y = i * rowH, bw = (w - 150) * v / max;
    const t = document.createElementNS(svg.namespaceURI, 'text'); t.setAttribute('x', 0); t.setAttribute('y', y + 12); t.setAttribute('class', 'lbl'); t.textContent = lab.slice(0, 18); svg.append(t);
    const r = document.createElementNS(svg.namespaceURI, 'rect'); r.setAttribute('x', 100); r.setAttribute('y', y + 3); r.setAttribute('width', Math.max(1, bw)); r.setAttribute('height', 11); r.setAttribute('class', 'bar alt'); svg.append(r);
    const n = document.createElementNS(svg.namespaceURI, 'text'); n.setAttribute('x', 104 + bw); n.setAttribute('y', y + 12); n.setAttribute('class', 'val'); n.textContent = v; svg.append(n);
  });
  return svg;
}
function renderSummary(rows) {
  const box = $('summary'); if (!rows.length) { box.hidden = true; return; } box.hidden = false;
  const yc = {}, pc = {}, ac = {};
  for (const r of rows) { const y = String(r.date).slice(0, 4); yc[y] = (yc[y] || 0) + 1; if (r.party) pc[r.party] = (pc[r.party] || 0) + 1; const a = r.asker.split(', ')[0]; if (a) ac[a] = (ac[a] || 0) + 1; }
  $('chart-year').replaceChildren(barChart(Object.entries(yc).sort(), 420, 130));
  $('chart-party').replaceChildren(hbars(Object.entries(pc).sort((a, b) => b[1] - a[1]).slice(0, 7), 260));
  const al = $('askers'); al.replaceChildren(...Object.entries(ac).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([a, n]) => el('li', {}, `${a} (${n})`)));
}
function card(r) {
  const open = { v: false }, body = el('div', { class: 'detail', hidden: '' });
  const head = el('button', { type: 'button', 'aria-expanded': 'false' },
    el('h3', { text: r.subject }),
    el('div', { class: 'sub', text: `${S.ministryName[r.m]} · ${r.type ? 'Unstarred' : 'Starred'} Q.${r.qno} · ${fmtDate(r.date)} · Lok Sabha ${r.lok}, session ${r.sess} · ${r.asker || 'asker not listed'}${r.party ? ' (' + r.party + ')' : ''}` }),
    r.prev ? el('div', { class: 'prev', text: r.prev + (r.prev.length >= 120 ? '…' : '') }) : null);
  const chips = el('div', { class: 'chips' }, r.tags.map(t => el('span', { class: 'chip scheme', title: 'Filter by this scheme', onclick: e => { e.stopPropagation(); setScheme(t); } }, S.schemeName[t])));
  const wrap = el('article', { class: 'card' }, head);
  if (r.tags.length) head.append(chips);
  wrap.append(body);
  head.addEventListener('click', async () => {
    open.v = !open.v; head.setAttribute('aria-expanded', open.v); body.hidden = !open.v;
    if (open.v && !body.dataset.done) { body.dataset.done = 1; body.replaceChildren(el('p', { class: 'note', text: 'Loading…' })); try { await fillDetail(r, body); } catch (e) { body.replaceChildren(el('p', { class: 'note', text: 'Could not load this question. ' + e.message })); body.dataset.done = ''; } }
  });
  return wrap;
}
async function fillDetail(r, body) {
  const k = Math.floor(r.p / CH), key = `${r.m}-${k}`;
  if (!S.qcache[key]) S.qcache[key] = await getJSON(`data/q/${key}.json.gz`);
  const [q, by, a, pdf, orig] = S.qcache[key][r.p - k * CH];
  const kids = [el('h4', { text: 'Question' })];
  if (q) q.split('\n').forEach(l => kids.push(el('p', { text: l })));
  else kids.push(el('p', { class: 'note', text: 'Question text is not available in the dataset (garbled font or annexure only). Open the official PDF.' }));
  kids.push(el('h4', { text: 'Answer' + (by ? ' · ' + by : '') }));
  if (a) { const box = el('div', { class: 'ans' }); a.split('\n').forEach(l => box.append(el('p', { class: l.startsWith('[') ? 'note' : '', text: l }))); kids.push(box); }
  else kids.push(el('p', { class: 'note', text: 'Answer text is not available in the dataset. Open the official PDF.' }));
  const meta = [];
  if (orig && orig.toUpperCase() !== S.ministryName[r.m].toUpperCase()) meta.push(`Ministry label in the record: ${orig}.`);
  kids.push(el('p', { class: 'sub' }, meta.join(' ') + ' ', pdf ? el('a', { href: pdf, target: '_blank', rel: 'noopener' }, 'Official PDF (sansad.in)') : ''));
  body.replaceChildren(...kids);
}
function render(partial) {
  const rows = S.shown, st = $('status');
  const total = S.meta.total;
  if (partial) st.replaceChildren(el('span', {}, 'Showing the most recent questions from the three largest ministries. Pick a ministry or search to explore all ', el('b', { text: fmt(total) }), '.'));
  else st.replaceChildren(el('b', { text: fmt(rows.length) }), ` question${rows.length === 1 ? '' : 's'} found`);
  renderSummary(partial ? [] : rows);
  const box = $('results'), start = S.page * PAGE;
  box.replaceChildren(...(rows.length ? rows.slice(start, start + PAGE).map(card) : [el('div', { class: 'empty', text: 'No questions match these filters.' })]));
  const pages = Math.ceil(rows.length / PAGE), pg = $('pager'); pg.replaceChildren();
  if (pages > 1) {
    const add = (label, p) => pg.append(el('button', { type: 'button', 'aria-current': String(p === S.page), onclick: () => { S.page = p; render(partial); window.scrollTo({ top: $('results').offsetTop - 140 }); } }, label));
    const near = new Set([0, pages - 1]); for (let i = S.page - 2; i <= S.page + 2; i++) if (i >= 0 && i < pages) near.add(i);
    let last = -1; [...near].sort((a, b) => a - b).forEach(p => { if (p - last > 1) pg.append(el('span', { text: '…' })); add(String(p + 1), p); last = p; });
  }
}
function setScheme(id) { $('scheme').value = String(id); if (![...$('scheme').options].some(o => o.value === String(id))) { const o = el('option', { value: String(id), text: S.schemeName[id] }); $('scheme').append(o); $('scheme').value = String(id); } run(); }

/* ---------- init ---------- */
async function init() {
  S.meta = await getJSON('data/meta.json');
  for (const s of S.meta.schemes) S.schemeName[s.id] = s.name;
  for (const m of S.meta.ministries) S.ministryName[m.slug] = m.name;
  fillMinistries(); fillYears(); applyHash(); fillSchemes(); applyHash();
  let timer; $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  for (const f of FIELDS.filter(f => f !== 'q')) $(f).addEventListener('change', () => { if (f === 'ministry') { fillSchemes(); $('scheme').value = ''; } run(); });
  $('reset').addEventListener('click', () => { for (const f of FIELDS) $(f).value = f === 'sort' ? 'new' : ''; fillSchemes(); run(); });
  $('copylink').addEventListener('click', async e => { writeHash(); try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy link', 1500); } catch (_) {} });
  await run();
}
init().catch(e => { $('status').textContent = 'Could not load the data: ' + e.message; });
})();
