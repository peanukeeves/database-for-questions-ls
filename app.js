/* Parliament Questions Repository: static, client-side. Data in data/ (see code/P6_build_repository_data.py). */
(() => {
const $ = id => document.getElementById(id);
const PAGE = 50, CH = 200;
const S = { meta: null, loaded: {}, schemeName: {}, ministryName: {}, shown: [], page: 0, qcache: {}, ref: '', toks: [] };
const FIELDS = ['q', 'ministry', 'scheme', 'lok', 'year', 'type', 'party', 'sort'];
const LABEL = { ministry: 'Ministry', scheme: 'Scheme', lok: 'Lok Sabha', year: 'Year', type: 'Type', party: 'Party' };

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDate = d => { const s = String(d); return +s.slice(6) + ' ' + MON[+s.slice(4, 6) - 1] + ' ' + s.slice(0, 4); };
const fmt = n => n.toLocaleString('en-IN');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hl(text, toks) {   // text with search words highlighted, built with DOM nodes (no innerHTML)
  if (!toks.length) return [text];
  const rx = new RegExp('(' + toks.map(esc).join('|') + ')', 'ig'), out = []; let last = 0, m;
  while ((m = rx.exec(text))) { if (m.index > last) out.push(text.slice(last, m.index)); out.push(el('mark', { text: m[0] })); last = m.index + m[0].length; if (m[0] === '') rx.lastIndex++; }
  if (last < text.length) out.push(text.slice(last)); return out;
}

async function getJSON(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const buf = await r.arrayBuffer(), u = new Uint8Array(buf);
  if (u[0] === 0x1f && u[1] === 0x8b) {
    const txt = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return JSON.parse(txt);
  }
  return JSON.parse(new TextDecoder().decode(buf));
}

/* ---------- loading ---------- */
async function loadMinistry(slug) {
  if (S.loaded[slug]) return;
  const rows = await getJSON(`data/idx/${slug}.json.gz`);
  S.loaded[slug] = rows.map((r, p) => {
    const o = { h: r[0], lok: r[1], sess: r[2], type: r[3], date: r[4], subject: r[5], asker: r[6], party: r[7], tags: r[8], qno: r[9], prev: r[10], kw: r[11] || '', m: slug, p };
    o.s = (o.subject + ' ' + o.asker + ' ' + o.party + ' ' + o.prev + ' ' + o.kw + ' ' + o.tags.map(t => S.schemeName[t]).join(' ') + ' ' + S.ministryName[slug]).toLowerCase();
    return o;
  });
}
async function ensureLoaded(slugs) {
  const todo = slugs.filter(s => !S.loaded[s]); let done = 0;
  if (!todo.length) return;
  const st = $('status');
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async s => { await loadMinistry(s); done++; st.textContent = `Searching all ministries… loading ${done} of ${todo.length}`; }));
  }
}

/* ---------- state and url ---------- */
const readControls = () => Object.fromEntries(FIELDS.map(f => [f, $(f).value]));
function writeHash() {
  const s = readControls(), p = new URLSearchParams();
  for (const f of FIELDS) if (s[f] && !(f === 'sort' && s[f] === 'new')) p.set(f, s[f]);
  if (S.ref) p.set('ref', S.ref);
  history.replaceState(null, '', p.toString() ? '#' + p.toString() : location.pathname + location.search);
}
function applyHash() { const p = new URLSearchParams(location.hash.slice(1)); for (const f of FIELDS) if (p.has(f)) $(f).value = p.get(f); S.ref = p.get('ref') || ''; }
const hasFilter = s => FIELDS.some(f => f !== 'sort' && s[f]) || S.ref;

/* ---------- controls ---------- */
function fillMinistries() {
  const sel = $('ministry'); sel.replaceChildren(el('option', { value: '', text: `All ministries (${fmt(S.meta.total)})` }));
  for (const m of S.meta.ministries) sel.append(el('option', { value: m.slug, text: `${m.name} (${fmt(m.count)})` }));
}
function fillSchemes() {
  const sel = $('scheme'), cur = sel.value, ms = $('ministry').value;
  sel.replaceChildren(el('option', { value: '', text: ms ? 'All schemes and topics in this ministry' : 'All schemes and topics' }));
  const list = ms ? S.meta.ministries.find(m => m.slug === ms).schemes.map(([id, c]) => [id, c]) : S.meta.schemes.filter(s => s.count >= 5).map(s => [s.id, s.count]);
  list.sort((a, b) => b[1] - a[1]);
  for (const [id, c] of list) sel.append(el('option', { value: String(id), text: `${S.schemeName[id]} (${fmt(c)})` }));
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}
function fillYears() {
  const sel = $('year'), cur = sel.value; sel.replaceChildren(el('option', { value: '', text: 'All' }));
  const ys = new Set(); for (const m of S.meta.ministries) for (const y of Object.keys(m.years)) ys.add(+y);
  [...ys].sort((a, b) => b - a).forEach(y => sel.append(el('option', { value: String(y), text: String(y) }))); sel.value = cur;
}
function fillParties() {
  const sel = $('party'), cur = sel.value, c = {};
  for (const slug in S.loaded) for (const r of S.loaded[slug]) if (r.party) c[r.party] = (c[r.party] || 0) + 1;
  sel.replaceChildren(el('option', { value: '', text: 'All' }));
  Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([p, n]) => sel.append(el('option', { value: p, text: `${p} (${fmt(n)})` })));
  if (cur && ![...sel.options].some(o => o.value === cur)) sel.append(el('option', { value: cur, text: cur }));
  sel.value = cur;
}
function renderActive(s) {
  const box = $('active'), items = [];
  const nameOf = { ministry: v => S.ministryName[v], scheme: v => S.schemeName[v], type: v => v === '0' ? 'Starred' : 'Unstarred', lok: v => v + 'th', year: v => v, party: v => v };
  for (const f of ['ministry', 'scheme', 'lok', 'year', 'type', 'party']) if (s[f]) items.push(el('button', { type: 'button', title: 'Remove this filter', onclick: () => { $(f).value = ''; if (f === 'ministry') fillSchemes(); S.ref = ''; run(); } }, `${LABEL[f]}: ${nameOf[f](s[f])}`));
  if (s.q) items.push(el('button', { type: 'button', title: 'Clear search', onclick: () => { $('q').value = ''; S.ref = ''; run(); } }, `Search: ${s.q}`));
  if (S.ref) items.push(el('button', { type: 'button', title: 'Show all questions again', onclick: () => { S.ref = ''; run(); } }, 'Single question'));
  box.replaceChildren(...items);
  const n = items.length - (s.q ? 1 : 0) - (S.ref ? 1 : 0); $('fcount').textContent = n ? `(${n} active)` : '';
}

/* ---------- landing ---------- */
const SECTORS = [
  ['Economy, finance and industry', '#b88a2a', ['finance', 'commerce-and-industry', 'micro-small-and-medium-enterprises', 'corporate-affairs', 'textiles', 'chemicals-and-fertilizers', 'steel', 'mines', 'coal', 'heavy-industries', 'consumer-affairs-food-and-public-distribution', 'planning', 'statistics-and-programme-implementation']],
  ['Agriculture and rural India', '#2e7d4f', ['agriculture-and-farmers-welfare', 'rural-development', 'fisheries-animal-husbandry-and-dairying', 'food-processing-industries', 'panchayati-raj', 'cooperation', 'development-of-north-eastern-region']],
  ['Health, welfare and social justice', '#8c2f39', ['health-and-family-welfare', 'ayush', 'women-and-child-development', 'social-justice-and-empowerment', 'tribal-affairs', 'minority-affairs', 'labour-and-employment']],
  ['Education, skills, culture and sport', '#2b5f8a', ['education', 'skill-development-and-entrepreneurship', 'culture', 'tourism', 'youth-affairs-and-sports', 'information-and-broadcasting']],
  ['Infrastructure, energy and water', '#1f7a7a', ['railways', 'road-transport-and-highways', 'civil-aviation', 'ports-shipping-and-waterways', 'housing-and-urban-affairs', 'jal-shakti', 'power', 'new-and-renewable-energy', 'petroleum-and-natural-gas', 'communications', 'communications-and-information-technology', 'electronics-and-information-technology']],
  ['Security, law, science and governance', '#4a5568', ['home-affairs', 'defence', 'external-affairs', 'law-and-justice', 'personnel-public-grievances-and-pensions', 'environment-forest-and-climate-change', 'science-and-technology', 'earth-sciences', 'atomic-energy', 'space', 'parliamentary-affairs', 'overseas-indian-affairs', 'prime-minister']],
];
function hemicycle() {   // decorative 543-seat chamber: concentric arcs of dots
  const svg = svgEl('svg', { viewBox: '0 0 400 215', role: 'presentation' }), rows = 11, r0 = 66, r1 = 190, total = 543;
  const radii = Array.from({ length: rows }, (_, i) => r0 + (r1 - r0) * i / (rows - 1)), sumR = radii.reduce((x, y) => x + y, 0);
  let left = total; radii.forEach((r, i) => {
    const n = i === rows - 1 ? left : Math.round(total * r / sumR); left -= n;
    for (let j = 0; j < n; j++) { const th = Math.PI - j * Math.PI / (n - 1), g = ((i * 31 + j * 17) % 9 === 0);
      svg.append(svgEl('circle', { cx: (200 + r * Math.cos(th)).toFixed(1), cy: (206 - r * Math.sin(th)).toFixed(1), r: 2.7, class: 'seat' + (g ? ' g' : '') })); }
  });
  $('hemi').replaceChildren(svg);
}

function renderLanding() {
  const M = S.meta, yrs = M.ministries.flatMap(m => [m.first, m.last]);
  $('stats').replaceChildren(
    ...[[fmt(M.total), 'questions and answers'], [String(M.ministries.length), 'ministries'], [`${String(Math.min(...yrs)).slice(0, 4)}–${String(Math.max(...yrs)).slice(0, 4)}`, 'Lok Sabha, 16th to 18th'], [String(M.schemes.filter(s => s.count >= 5).length), 'schemes and topics tagged']]
      .map(([b, t]) => el('div', { class: 'stat' }, el('b', { text: b }), el('span', { text: t }))));
  const ex = ['PMAY Maharashtra', 'farmer suicides', 'unemployment', 'metro Pune', 'Ayushman Bharat Kerala', 'monsoon flood relief', 'rural roads Bihar', 'women safety'];
  $('examples').replaceChildren(...ex.map(t => el('button', { type: 'button', onclick: () => { $('q').value = t; S.ref = ''; run(); } }, t)));
  const pop = [...M.schemes].sort((a, b) => b.count - a.count).filter(s => s.count >= 100).slice(0, 36);
  $('popular').replaceChildren(...pop.map(s => el('button', { type: 'button', onclick: () => { $('scheme').value = String(s.id); S.ref = ''; run(); } }, s.name, el('small', { text: fmt(s.count) }))));
  const mx = Math.max(...M.ministries.map(m => m.count)), bySlug = Object.fromEntries(M.ministries.map(m => [m.slug, m]));
  const used = new Set(SECTORS.flatMap(s => s[2])), rest = M.ministries.filter(m => !used.has(m.slug)).map(m => m.slug);
  const groups = SECTORS.map(([n, c, sl]) => [n, c, sl.concat(n.startsWith('Security') ? rest : [])]);
  $('sectors').replaceChildren(...groups.map(([name, accent, slugs]) => {
    const ms = slugs.map(s => bySlug[s]).filter(Boolean).sort((x, y) => y.count - x.count);
    const sec = el('section', { class: 'sector' }, el('h3', { text: name }), el('div', { class: 'tiles' }, ms.map(m => el('button', { type: 'button', class: 'tile', onclick: () => { $('ministry').value = m.slug; fillSchemes(); S.ref = ''; run(); window.scrollTo({ top: 0 }); } },
      el('b', { text: m.name }), el('span', { text: `${fmt(m.count)} questions · ${String(m.first).slice(0, 4)}–${String(m.last).slice(0, 4)}` }), el('i', { style: `--w:${Math.max(3, Math.round(100 * m.count / mx))}%` })))));
    sec.style.setProperty('--accent', accent); return sec;
  }));
}

/* ---------- filtering ---------- */
let runId = 0;
async function run(resetPage = true) {
  const id = ++runId, s = readControls();
  renderActive(s);
  const landing = !hasFilter(s);
  $('landing').hidden = !landing;
  if (landing) { $('summary').hidden = true; $('results').replaceChildren(); $('pager').replaceChildren(); $('status').replaceChildren(el('span', {}, 'Pick a ministry, a scheme, or type a search to begin.')); S.shown = []; writeHash(); return; }
  const sch = s.scheme === '' ? null : +s.scheme;
  const slugs = s.ministry ? [s.ministry] : S.meta.ministries.filter(m => sch === null || (m.tagids || []).includes(sch)).map(m => m.slug);
  S.toks = s.q.toLowerCase().split(/\s+/).filter(Boolean);
  let ref = null; if (S.ref) { const [l, ss, t, n] = S.ref.split('-').map(Number); ref = { l, ss, t, n }; }
  const compute = () => slugs.flatMap(x => S.loaded[x] || []).filter(r =>
    (!ref || (r.lok === ref.l && r.sess === ref.ss && r.type === ref.t && r.qno === ref.n)) &&
    (!s.lok || r.lok === +s.lok) && (!s.year || String(r.date).startsWith(s.year)) && (!s.type || r.type === +s.type) &&
    (!s.party || r.party === s.party) && (sch === null || r.tags.includes(sch)) && S.toks.every(t => r.s.includes(t)));
  const sortRows = out => out.sort((a, b) => s.sort === 'old' ? a.date - b.date || a.qno - b.qno : b.date - a.date || a.qno - b.qno);
  const todo = slugs.filter(x => !S.loaded[x]);
  if (todo.length > 6) {   // many ministries to fetch: show results as they arrive
    let done = 0; const st = $('status');
    for (let i = 0; i < todo.length; i += 6) {
      await Promise.all(todo.slice(i, i + 6).map(async x => { await loadMinistry(x); done++; }));
      if (id !== runId) return;
      S.shown = sortRows(compute()); if (resetPage) S.page = 0; render(); st.replaceChildren(el('b', { text: fmt(S.shown.length) }), ` found so far · searched ${done} of ${todo.length} ministries…`);
    }
  } else await ensureLoaded(slugs);
  if (id !== runId) return;
  fillParties();
  const out = compute();
  sortRows(out);
  const wantOpen = new URLSearchParams(location.hash.slice(1)).get('open');
  S.shown = out; if (resetPage) S.page = 0;
  render(); writeHash();
  if (ref && out.length === 1) { const b = document.querySelector('#results .card > button'); if (b) b.click(); }
  else if (wantOpen) { const b = document.querySelector('#results .card > button'); if (b) b.click(); }
}

/* ---------- rendering ---------- */
const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, text) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text != null) n.textContent = text; return n; }
function barChart(data, w, h) {
  const max = Math.max(...data.map(d => d[1]), 1), n = data.length, bw = w / n, svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'Questions by year' });
  data.forEach(([lab, v], i) => {
    const bh = Math.max(1, (h - 26) * v / max), x = i * bw, rw = Math.min(40, Math.max(1, bw - 3));
    const r = svgEl('rect', { x: x + (bw - rw) / 2, y: h - 14 - bh, width: rw, height: bh, class: 'bar' }); r.append(svgEl('title', {}, `${lab}: ${fmt(v)}`)); svg.append(r);
    if (n <= 14 || i % 2 === 0) svg.append(svgEl('text', { x: x + bw / 2, y: h - 3, 'text-anchor': 'middle', class: 'lbl' }, String(lab).slice(2)));
    if (n <= 14) svg.append(svgEl('text', { x: x + bw / 2, y: h - 16 - bh, 'text-anchor': 'middle', class: 'val' }, v));
  });
  return svg;
}
function hbars(data, w) {
  const rowH = 17, h = Math.max(1, data.length) * rowH + 2, max = Math.max(...data.map(d => d[1]), 1), svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': 'Questions by party' });
  data.forEach(([lab, v], i) => {
    const y = i * rowH, bw = (w - 150) * v / max;
    svg.append(svgEl('text', { x: 0, y: y + 12, class: 'lbl' }, lab.slice(0, 18)), svgEl('rect', { x: 100, y: y + 3, width: Math.max(1, bw), height: 11, class: 'bar alt' }), svgEl('text', { x: 104 + bw, y: y + 12, class: 'val' }, v));
  });
  return svg;
}
function renderSummary(rows) {
  const box = $('summary'); if (rows.length < 2) { box.hidden = true; return; } box.hidden = false;
  const yc = {}, pc = {}, ac = {};
  for (const r of rows) { const y = String(r.date).slice(0, 4); yc[y] = (yc[y] || 0) + 1; if (r.party) pc[r.party] = (pc[r.party] || 0) + 1; const a = r.asker.split(', ')[0]; if (a) ac[a] = (ac[a] || 0) + 1; }
  $('chart-year').replaceChildren(barChart(Object.entries(yc).sort(), 420, 130));
  $('chart-party').replaceChildren(hbars(Object.entries(pc).sort((a, b) => b[1] - a[1]).slice(0, 7), 260));
  $('askers').replaceChildren(...Object.entries(ac).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([a, n]) => el('li', {}, `${a} (${n})`)));
}
const refOf = r => `${r.lok}-${r.sess}-${r.type}-${r.qno}`;
function card(r) {
  const body = el('div', { class: 'detail', hidden: '' }), toks = S.toks;
  const head = el('button', { type: 'button', 'aria-expanded': 'false' },
    el('div', { class: 'badges' }, el('span', { class: 'badge' + (r.type ? '' : ' starred'), text: r.type ? 'Unstarred' : 'Starred' }), el('span', { class: 'badge ls', text: `Lok Sabha ${r.lok}` }), el('span', { class: 'badge ls', text: `Q.${r.qno}` })),
    el('h3', {}, hl(r.subject, toks)),
    el('div', { class: 'sub' }, `${S.ministryName[r.m]} · ${fmtDate(r.date)} · session ${r.sess} · `, hl(r.asker || 'asker not listed', toks), r.party ? ` (${r.party})` : ''),
    r.prev ? el('div', { class: 'prev' }, hl(r.prev + (r.prev.length >= 120 ? '…' : ''), toks)) : null,
    r.tags.length ? el('div', { class: 'chips' }, r.tags.map(t => el('span', { class: 'chip scheme', role: 'link', tabindex: '0', title: 'Show all questions on this scheme', onclick: e => { e.stopPropagation(); $('scheme').value = String(t); if (![...$('scheme').options].some(o => o.value === String(t))) $('scheme').append(el('option', { value: String(t), text: S.schemeName[t] })); $('scheme').value = String(t); S.ref = ''; run(); window.scrollTo({ top: 0 }); } }, S.schemeName[t]))) : null);
  const wrap = el('article', { class: 'card' }, head, body);
  head.addEventListener('click', async () => {
    const open = head.getAttribute('aria-expanded') !== 'true'; head.setAttribute('aria-expanded', open); body.hidden = !open;
    if (open && !body.dataset.done) { body.dataset.done = 1; body.replaceChildren(el('p', { class: 'note', text: 'Loading…' })); try { await fillDetail(r, body); } catch (e) { body.replaceChildren(el('p', { class: 'note', text: 'Could not load this question. Check your connection and try again.' })); body.dataset.done = ''; } }
  });
  return wrap;
}
async function fillDetail(r, body) {
  const k = Math.floor(r.p / CH), key = `${r.m}-${k}`;
  if (!S.qcache[key]) S.qcache[key] = await getJSON(`data/q/${key}.json.gz`);
  const [q, by, a, pdf, orig] = S.qcache[key][r.p - k * CH];
  const kids = [el('h4', { text: 'Question' })];
  if (q) q.split('\n').forEach(l => kids.push(el('p', {}, hl(l, S.toks))));
  else kids.push(el('p', { class: 'note', text: 'Question text is not available in the dataset (garbled font or annexure only). Open the official PDF.' }));
  kids.push(el('h4', { text: 'Answer' + (by ? ' · ' + by : '') }));
  if (a) { const box = el('div', { class: 'ans' }); a.split('\n').forEach(l => box.append(el('p', { class: l.startsWith('[') ? 'note' : '' }, l.startsWith('[') ? l : hl(l, S.toks)))); kids.push(box); }
  else kids.push(el('p', { class: 'note', text: 'Answer text is not available in the dataset. Open the official PDF.' }));
  const note = (orig && orig.toUpperCase() !== S.ministryName[r.m].toUpperCase()) ? `Ministry label in the record: ${orig}.` : '';
  const copy = el('button', { type: 'button', class: 'ghost' }, 'Copy link to this question');
  copy.addEventListener('click', async () => { const p = new URLSearchParams({ ministry: r.m, ref: refOf(r) }); try { await navigator.clipboard.writeText(location.origin + location.pathname + '#' + p); copy.textContent = 'Link copied'; setTimeout(() => copy.textContent = 'Copy link to this question', 1600); } catch (_) { copy.textContent = 'Copy failed'; } });
  kids.push(el('div', { class: 'tools' }, pdf ? el('a', { href: pdf, target: '_blank', rel: 'noopener' }, 'Official PDF on sansad.in') : null, copy, note ? el('span', { class: 'sub', text: note }) : null));
  body.replaceChildren(...kids);
}
function render() {
  const rows = S.shown, st = $('status');
  st.replaceChildren(el('b', { text: fmt(rows.length) }), ` question${rows.length === 1 ? '' : 's'} found`, rows.length > PAGE ? ` · showing ${S.page * PAGE + 1}–${Math.min(rows.length, (S.page + 1) * PAGE)}` : '');
  renderSummary(rows);
  const box = $('results'), start = S.page * PAGE;
  box.replaceChildren(...(rows.length ? rows.slice(start, start + PAGE).map(card) : [el('div', { class: 'empty' }, 'No questions match these filters.', el('br'), 'Try fewer words, a different spelling, or remove a filter.', el('br'), el('button', { type: 'button', class: 'ghost', onclick: resetAll }, 'Clear everything'))]));
  const pages = Math.ceil(rows.length / PAGE), pg = $('pager'); pg.replaceChildren();
  if (pages > 1) {
    const add = (label, p, aria) => pg.append(el('button', { type: 'button', 'aria-label': aria || ('Page ' + label), 'aria-current': String(p === S.page), onclick: () => { S.page = p; render(); $('results').scrollIntoView(); } }, label));
    if (S.page > 0) add('‹ Prev', S.page - 1, 'Previous page');
    const near = new Set([0, pages - 1]); for (let i = S.page - 2; i <= S.page + 2; i++) if (i >= 0 && i < pages) near.add(i);
    let last = -1; [...near].sort((a, b) => a - b).forEach(p => { if (p - last > 1) pg.append(el('span', { text: '…' })); add(String(p + 1), p); last = p; });
    if (S.page < pages - 1) add('Next ›', S.page + 1, 'Next page');
  }
}
function downloadCSV() {
  if (!S.shown.length) return;
  const q = v => '"' + String(v).replace(/"/g, '""') + '"', base = location.origin + location.pathname;
  const lines = [['Ministry', 'Lok Sabha', 'Session', 'Type', 'Question no', 'Date', 'Subject', 'Asker(s)', 'Party', 'Schemes and topics', 'Link'].map(q).join(',')];
  for (const r of S.shown) lines.push([S.ministryName[r.m], r.lok, r.sess, r.type ? 'Unstarred' : 'Starred', r.qno, `${String(r.date).slice(0, 4)}-${String(r.date).slice(4, 6)}-${String(r.date).slice(6)}`, r.subject, r.asker, r.party, r.tags.map(t => S.schemeName[t]).join('; '), `${base}#${new URLSearchParams({ ministry: r.m, ref: refOf(r) })}`].map(q).join(','));
  const a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })), download: 'parliament-questions.csv' }); document.body.append(a); a.click(); a.remove();
}
function resetAll() { for (const f of FIELDS) $(f).value = f === 'sort' ? 'new' : ''; S.ref = ''; fillSchemes(); run(); window.scrollTo({ top: 0 }); }

/* ---------- init ---------- */
async function init() {
  S.meta = await getJSON('data/meta.json');
  for (const s of S.meta.schemes) S.schemeName[s.id] = s.name;
  for (const m of S.meta.ministries) S.ministryName[m.slug] = m.name;
  fillMinistries(); fillYears(); fillParties(); applyHash(); fillSchemes(); applyHash(); renderLanding();
  const mq = window.matchMedia('(max-width: 760px)'), fl = $('filters');
  const sync = () => { fl.open = !mq.matches; }; sync(); mq.addEventListener('change', sync);
  hemicycle(); $('searchform').addEventListener('submit', e => { e.preventDefault(); S.ref = ''; run(); });
  let timer; $('q').addEventListener('input', () => { clearTimeout(timer); S.ref = ''; timer = setTimeout(run, 250); });
  for (const f of FIELDS.filter(f => f !== 'q')) $(f).addEventListener('change', () => { S.ref = ''; if (f === 'ministry') { fillSchemes(); $('scheme').value = ''; } run(); });
  $('reset').addEventListener('click', resetAll); $('csv').addEventListener('click', downloadCSV);
  $('copylink').addEventListener('click', async e => { writeHash(); try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy link', 1500); } catch (_) {} });
  const top = $('totop'); window.addEventListener('scroll', () => { top.hidden = window.scrollY < 700 || $('landing').hidden === false; }, { passive: true });
  top.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); $('q').focus({ preventScroll: true }); });
  await run();
}
init().catch(e => { $('status').textContent = 'Could not load the data: ' + e.message; });
})();
