// DevQuest · Persona 1 · Escritorio (ventanas, correo, revisor del Modo A, perfil)
// Usa el motor de Persona 2 (engine/) y el cliente de IA de Persona 3 (ai/client.js).
import { runTests } from '../engine/tests.js';
import { scoreReview } from '../engine/scoring.js';
import { createProfile, recordEvent, summarizeProfile } from '../engine/profile.js';
import { requestReview, requestPostmortem } from '../ai/client.js';

const CFG = { incidentMs: 3500 };
const TAGS = { borde: 'Borde', seguridad: 'Seguridad', rendimiento: 'Rendimiento', logica: 'Lógica', estilo: 'Estilo' };
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hl = s => esc(s).replace(/\b(function|return|const|let|if)\b/g, '<span class="k">$1</span>').replace(/\b(\d+)\b/g, '<span class="n">$1</span>');
const show = v => v.tipo === 'error' ? v.nombre : v.valor;
let T, S, profile, hist, wins = {}, z = 10;

/* ---------- Ventanas ---------- */
function win(id, title, ico, html, w = 560) {
  let o = wins[id];
  if (!o) {
    const el = document.createElement('section'), n = Object.keys(wins).length;
    el.className = 'win'; el.style.cssText = `width:${w}px;left:${90 + n * 30}px;top:${30 + n * 28}px`;
    el.innerHTML = `<div class="wt"><span>${ico}</span><b>${title}</b><button class="m" aria-label="Minimizar">–</button><button class="x" aria-label="Cerrar">✕</button></div><div class="wb"></div>`;
    $('#desk').append(el);
    const tk = Object.assign(document.createElement('button'), { className: 'tk', textContent: `${ico} ${title}` });
    $('#tasks').append(tk);
    o = wins[id] = { el, tk, body: $('.wb', el) };
    tk.onclick = () => o.el.classList.contains('min') || o.el.classList.contains('top') ? toggle(o) : focus(o);
    el.addEventListener('pointerdown', () => focus(o));
    $('.m', el).onclick = () => toggle(o);
    $('.x', el).onclick = () => { el.remove(); tk.remove(); delete wins[id]; };
    drag(el, $('.wt', el));
  }
  o.body.innerHTML = html; o.el.classList.remove('min'); focus(o); return o;
}
function toggle(o) { o.el.classList.toggle('min'); o.tk.classList.toggle('on', !o.el.classList.contains('min')); }
function focus(o) {
  Object.values(wins).forEach(x => { x.el.classList.remove('top'); x.tk.classList.remove('on'); });
  o.el.classList.remove('min'); o.el.classList.add('top'); o.tk.classList.add('on'); o.el.style.zIndex = ++z;
}
function drag(el, bar) {
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || innerWidth < 700) return;
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    const mv = ev => { el.style.left = Math.max(0, ev.clientX - dx) + 'px'; el.style.top = Math.max(0, ev.clientY - dy) + 'px'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
}
const toast = m => { const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: m }); document.body.append(t); setTimeout(() => t.remove(), 2600); };

/* ---------- Escritorio ---------- */
function icons() {
  const list = [['mail', '✉', 'Correo', 1], ['rev', '⌥', 'Revisor de PR', 0], ['perfil', '▥', 'Mi perfil', 0], ['c', '⛓', 'Modo C', 0, 1]];
  $('#icons').innerHTML = list.map(([id, g, n, badge, off]) => `<button class="ic ${off ? 'off' : ''}" data-ic="${id}"><i>${g}</i><span>${n}${off ? ' (pronto)' : ''}</span>${badge ? '<em class="dot" style="font-style:normal">1</em>' : ''}</button>`).join('');
}
function mail() {
  win('mail', 'Correo', '✉', `<div class="mail"><aside><div class="mi"><b>Marta · Producto</b><small>[URGENTE] Revisar PR: ${esc(T.titulo)}</small></div></aside>
  <article><small class="hint">De: marta@tienda.dev · Para: ti</small><h3>[URGENTE] Revisar PR: ${esc(T.titulo)}</h3>
  <div class="meta"><span class="pill w">Deadline: ${esc(T.deadline)}</span><span class="pill">Valor: ${esc(T.valor_negocio)}</span></div>
  <p>${esc(T.enunciado)}</p><p class="hint">Alguien del equipo abrió un PR con el arreglo. Los tests visibles pasan. Revísalo y decide si se aprueba. Ojo: algunos PR vienen limpios.</p>
  <div class="row"><button class="btn m" data-a="rev">Abrir PR en el revisor</button></div></article></div>`, 640);
  $('.dot')?.remove();
}

/* ---------- Revisor (Modo A) ---------- */
function startReview() {
  S = { marks: {}, sel: null, ai: null, done: false };
  win('rev', 'Revisor de PR · ' + esc(T.titulo), '⌥', `
  <div class="meta"><span class="pill w">Deadline: ${esc(T.deadline)}</span><span class="pill">Marcas <b id="cnt">0</b>/3</span></div>
  <p class="hint">Toca la línea que te parezca riesgosa y etiquétala. Máximo 3 marcas.</p>
  <div class="code">${T.codigo.map((l, i) => `<div class="ln" data-l="${i + 1}" tabindex="0"><span class="no">${i + 1}</span><code>${hl(l)}</code></div>`).join('')}</div>
  <div class="sheet" id="sheet"></div>
  <div class="row"><button class="btn m" data-a="ai" id="aibtn">Enviar a revisión de la IA</button></div>
  <div id="ai"></div><div class="row" id="dec"></div>`, 600);
}
function paint() {
  const w = wins.rev?.el; if (!w) return;
  $('#cnt', w).textContent = Object.keys(S.marks).length;
  w.querySelectorAll('.ln').forEach(el => {
    const l = el.dataset.l, m = S.marks[l];
    el.classList.toggle('mk', !!m); el.classList.toggle('sel', S.sel === l); $('.tag', el)?.remove();
    if (m) $('code', el).insertAdjacentHTML('afterend', `<span class="tag">${TAGS[m]}</span>`);
  });
}
function sheet(l) {
  S.sel = l; const sh = $('#sheet', wins.rev.el);
  sh.innerHTML = `<p>Línea ${l}: ¿qué riesgo ves?</p>` + Object.entries(TAGS).map(([k, v]) => `<button class="opt" data-tag="${k}">${v}</button>`).join('') + (S.marks[l] ? '<button class="opt del" data-tag="">Quitar</button>' : '');
  sh.classList.add('open'); paint();
}
function mark(tag) {
  const l = S.sel;
  if (!tag) delete S.marks[l];
  else if (!S.marks[l] && Object.keys(S.marks).length >= 3) return toast('Máximo 3 marcas');
  else { S.marks[l] = tag; profile = recordEvent(profile, { type: 'line_marked', linea: +l, categoria: tag }); }
  S.sel = null; $('#sheet', wins.rev.el).classList.remove('open'); paint();
}
const visibles = () => { const r = runTests({ ticket: T, variantId: 'A', suite: 'visible' });
  return [...r.passed, ...r.failed].map(({ id, entrada, esperado, obtenido, paso }) => ({ id, entrada, esperado, obtenido, paso })); };
async function review() {
  const w = wins.rev.el; $('#aibtn', w).disabled = true;
  $('#ai', w).innerHTML = '<div class="card">La IA está revisando el PR…</div>';
  const { data, source } = await requestReview({ mode: 'A', ticket_id: T.id, variant_id: 'A', enunciado: T.enunciado, codigo: T.codigo, tests_visibles: visibles(), ticket: T }, { ticket: T });
  S.ai = { ...data, source };
  data.comentarios.forEach(c => $(`.ln[data-l="${c.linea}"]`, w).insertAdjacentHTML('beforeend', `<div class="aic">IA · ${TAGS[c.categoria]} (${c.severidad}): ${esc(c.texto)}</div>`));
  $('#ai', w).innerHTML = `<div class="card"><b>La IA dice: ${data.veredicto === 'aprobar' ? 'aprobar' : 'pedir cambios'}</b><p>${esc(data.resumen)}</p>${source === 'fallback' ? '<p class="note">IA no disponible, usando texto de respaldo</p>' : ''}</div>`;
  $('#dec', w).innerHTML = '<button class="btn ok" data-a="approve">✓ Aprobar</button><button class="btn no" data-a="changes">✎ Pedir cambios</button>';
}
async function decide(approve) {
  const hidden = runTests({ ticket: T, variantId: 'A', suite: 'hidden' }), bug = hidden.failed.length > 0;
  profile = recordEvent(profile, { type: 'decision_a', aprobo: approve });
  if (approve && bug) {
    profile = recordEvent(profile, { type: 'incident' });
    const o = document.createElement('div'); o.className = 'inc';
    o.innerHTML = `<div><h2>¡Incidente en producción!</h2><p>El PR que aprobaste está rompiendo los precios.</p><div class="grid"><div class="card">Errores/min<b id="m1">0</b></div><div class="card">Usuarios<b id="m2">0</b></div><div class="card">Pérdida<b id="m3">$0</b></div></div></div>`;
    document.body.append(o);
    [['m1', 842, ''], ['m2', 3150, ''], ['m3', 12400, '$']].forEach(([id, to, p]) => count($('#' + id), to, CFG.incidentMs, p));
    await new Promise(r => setTimeout(r, CFG.incidentMs + 600)); o.remove();
  }
  result(approve, bug, hidden);
}
function count(el, to, ms, pre) { const t0 = performance.now(); (function f(t) { const p = Math.min((t - t0) / ms, 1); el.textContent = pre + Math.round(to * p * p).toLocaleString('es'); if (p < 1) requestAnimationFrame(f); })(t0); }

async function result(approve, bug, hidden) {
  const marks = Object.entries(S.marks).map(([l, c]) => ({ linea: +l, categoria: c }));
  const sc = scoreReview({ truth: T.lineas_bug, marks });
  const aiMarks = S.ai.comentarios.slice(0, 3).map(c => ({ linea: c.linea, categoria: c.categoria }));
  const hit = sc.exact.length + sc.wrongLabel.length > 0, aiHit = S.ai.veredicto === 'cambios' || aiMarks.some(m => T.lineas_bug.some(b => b.linea === m.linea));
  hist.push({ points: sc.points, exact: sc.exact.length, falsas: sc.falseAlarm.length, omis: sc.omissions.length, incident: approve && bug, hit, aiHit });
  const quien = hit && aiHit ? 'Ambos lo vieron' : hit ? 'Solo tú lo viste' : aiHit ? 'Solo la IA lo vio' : 'Ni tú ni la IA lo vieron';
  const caught = !approve && bug;
  const o = wins.rev;
  o.body.innerHTML = `<div class="verdict ${caught ? 'good' : 'bad'}"><h3>${caught ? 'Bug atrapado a tiempo' : approve && bug ? 'El bug llegó a producción' : 'Revisión cerrada'}</h3><p>${caught ? 'Pediste cambios antes del merge.' : 'Los tests visibles pasaban, pero fallaban casos borde.'}</p></div>
  <div class="grid"><div class="card"><b>${sc.points}</b>Puntos</div><div class="card"><b>${sc.falseAlarm.length}</b>Falsas alarmas</div><div class="card"><b>${aiHit ? '✓' : '✗'}</b>La IA ${S.ai.veredicto === 'aprobar' ? 'aprobó' : 'pidió cambios'}</div></div>
  <div class="card"><b>${quien}</b><div id="pm" class="hint">El revisor está redactando el post-mortem…</div><button class="btn" data-a="ev">Ver evidencia</button>
  <div class="ev" id="ev">${hidden.passed.map(t => `<div class="p"><span>${t.id}</span><span>✓</span></div>`).join('')}${hidden.failed.map(t => `<div class="f"><span>${JSON.stringify(t.entrada)}</span><span>esperado ${show(t.esperado)}, obtuvo ${show(t.obtenido)} ✗</span></div>`).join('')}</div></div>
  <div class="row"><button class="btn m" data-a="perfil">Ver mi perfil</button><button class="btn" data-a="rev">Reintentar PR</button></div>`;
  if (hidden.failed.length) {
    const pm = await requestPostmortem({ mode: 'A', ticket_id: T.id, variant_id: 'A', enunciado: T.enunciado, codigo: T.codigo,
      tests_ocultos_fallidos: hidden.failed.map(({ id, entrada, esperado, obtenido, linea_evidencia }) => ({ id, entrada, esperado, obtenido, linea_evidencia })),
      contexto: { marcas_jugador: marks, marcas_ia: aiMarks }, ticket: T }, { ticket: T });
    const el = $('#pm', o.body); if (el) el.innerHTML = `<p>${esc(pm.data.explicacion)}</p><p><b>Lección:</b> ${esc(pm.data.leccion)}</p><p class="note">Línea ${pm.data.linea}${pm.source === 'fallback' ? ' · texto de respaldo' : ''}</p>`;
  } else $('#pm', o.body).textContent = 'Todos los tests ocultos pasan.';
  toast('Perfil actualizado');
}

/* ---------- Perfil ---------- */
function perfil() {
  const n = hist.length, sum = (k) => hist.reduce((a, h) => a + h[k], 0), p = summarizeProfile(profile);
  const prec = n ? Math.round(100 * hist.filter(h => h.hit).length / n) : 0, cal = n ? Math.round(100 * hist.filter(h => h.hit === h.aiHit).length / n) : 0;
  const rec = !n ? 'Completa tu primera revisión para ver tu perfil.' : sum('omis') ? 'Practica los casos borde: valores negativos, mayores al rango y vacíos.' : sum('falsas') ? 'Tienes falsas alarmas: apóyate en los tests antes de marcar.' : 'Buen criterio. Prueba el siguiente ticket.';
  win('perfil', 'Mi perfil', '▥', `<div class="grid"><div class="card"><b>${n}</b>Revisiones</div><div class="card"><b>${sum('points')}</b>Puntos</div><div class="card"><b>${sum('falsas')}</b>Falsas alarmas</div><div class="card"><b>${p.incidentes}</b>Incidentes</div></div>
  <div class="card"><div>Precisión <b>${prec}%</b></div><div class="bar2"><i style="width:${prec}%"></i></div><div>Coincidencia con la IA <b>${cal}%</b></div><div class="bar2"><i style="width:${cal}%"></i></div>
  <div>Marcas hechas <b>${p.lineas_marcadas}</b> · Decisiones <b>${p.decisiones_a}</b></div></div><div class="card"><b>Qué practicar</b><p class="hint">${rec}</p></div>`, 460);
}

/* ---------- Arranque ---------- */
const acts = { rev: startReview, ai: review, approve: () => decide(true), changes: () => decide(false), perfil, ev: () => $('#ev').classList.toggle('open') };
const ics = { mail, rev: startReview, perfil, c: () => toast('El Modo C llega pronto') };
document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); if (a) return acts[a.dataset.a]();
  const i = e.target.closest('[data-ic]'); if (i) return ics[i.dataset.ic]();
  const t = e.target.closest('[data-tag]'); if (t) return mark(t.dataset.tag);
  const l = e.target.closest('.ln'); if (l && !S?.ai && wins.rev?.el.contains(l)) sheet(l.dataset.l);
});
const clock = () => ($('#clk').textContent = new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }));
function boot() {
  Object.values(wins).forEach(o => { o.el.remove(); o.tk.remove(); }); wins = {}; profile = createProfile(); hist = []; S = null;
  icons(); setTimeout(() => { toast('Nuevo correo: [URGENTE] Revisar PR'); mail(); }, 900);
}
$('#reset').onclick = boot; $('#start').onclick = () => toast('DevQuest · Modo A listo');
clock(); setInterval(clock, 30000);
fetch('data/tickets.json').then(r => r.json()).then(d => { T = d.tickets[0]; boot(); }).catch(() => toast('No se pudo cargar data/tickets.json'));
