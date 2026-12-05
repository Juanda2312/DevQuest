// DevQuest · Persona 1 · UI del Modo A (sin framework)
// TODO(P2): reemplazar TICKET por data/tickets.json y resolver() por engine/tests.js + engine/profile.js
// TODO(P3): reemplazar reviewAI() por js/ai/review.js (Worker + validación + respaldo)
const CFG = { incidentMs: 3500, modeC: false };
const TAGS = { borde: 'Borde', seguridad: 'Seguridad', rendimiento: 'Rendimiento', logica: 'Lógica', estilo: 'Estilo' };
const TICKET = {
  titulo: 'Descuento relámpago', deadline: 'Hoy 6 p. m.', valor: 'Ventas de la campaña',
  enunciado: 'La tienda tiene una promoción relámpago y pierde ingresos cada hora que el precio se calcula mal.',
  codigo: ['function applyDiscount(price, pct) {', '  return price - (price * pct) / 100;', '}'],
  bug: { linea: 2, categoria: 'borde' },
  visibles: [['(100, 10)', '90'], ['(200, 20)', '160'], ['(50, 0)', '50']],
  ocultos: [['(100, 150)', '0', '-50'], ['(100, -10)', '100', '110'], ['(0, 50)', '0', '0'], ['(80, 100)', '0', '0']],
  leccion: 'Nadie limitó el porcentaje: con más de 100 el precio queda negativo y con un valor negativo el precio sube. Un caso borde sin revisar.',
  respaldo: { veredicto: 'aprobar', resumen: 'La fórmula es clara y pasa los tests visibles. Aprobaría.',
    comentarios: [{ linea: 1, categoria: 'estilo', texto: 'Podrías documentar los parámetros.' }] }
};
const $ = s => document.querySelector(s), app = $('#app'), hud = $('#hud');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hl = s => esc(s).replace(/\b(function|return|const|let|if)\b/g, '<span class="k">$1</span>').replace(/\b(\d+)\b/g, '<span class="n">$1</span>');
let S;
const fresh = () => (S = { marks: {}, ai: null, sel: null, step: 0 });

function start() {
  fresh(); hud.textContent = '';
  app.innerHTML = `<section class="scr">
   <h1>Aprobar código sin criterio <em>también cuesta</em></h1>
   <p class="lead">Quienes empiezan a programar, y quienes usan IA, aprueban código sin criterio. DevQuest entrena esa decisión y te muestra su consecuencia.</p>
   <button class="cta" data-a="play">Empezar Modo A</button>
   ${CFG.modeC ? '<button class="cta" data-a="play" style="margin-left:10px;background:var(--ice)">Modo C</button>' : ''}
   <div class="chips"><span>Se juega desde el celular</span><span>3 minutos</span><span>Sin instalar nada</span></div>
   <div class="teaser"><span>function applyDiscount(price, pct) {</span><span class="hot">  return price - (price * pct) / 100;</span><span>}</span>
   <small>Los tests pasan. ¿Lo aprobarías?</small></div></section>`;
}

function play() {
  fresh(); const t = TICKET;
  app.innerHTML = `<section class="scr">
   <div class="steps">${[0, 1, 2, 3].map(i => `<b data-s="${i}"></b>`).join('')}</div>
   <div class="card"><h2>${t.titulo}</h2>
    <div class="meta"><span class="pill warn">Deadline: ${t.deadline}</span><span class="pill">Valor: ${t.valor}</span></div>
    <p>${t.enunciado}</p></div>
   <p class="hint">Toca una línea que te parezca riesgosa y ponle una etiqueta. Máximo 3. Algunos PR están limpios.</p>
   <div class="code" id="code">${t.codigo.map((l, i) => `<div class="ln" data-l="${i + 1}" tabindex="0"><span class="no">${i + 1}</span><code>${hl(l)}</code></div>`).join('')}</div>
   <div class="sheet" id="sheet"></div>
   <div class="row"><button class="btn main" id="rev" data-a="review">Enviar a revisión de la IA</button></div>
   <div id="ai"></div><div class="row" id="dec"></div></section>`;
  step(1); paint();
}
const step = n => { S.step = n; document.querySelectorAll('.steps b').forEach(b => b.classList.toggle('on', +b.dataset.s <= n)); };

function paint() {
  const n = Object.keys(S.marks).length;
  hud.textContent = `Marcas ${n}/3`;
  document.querySelectorAll('.ln').forEach(el => {
    const l = el.dataset.l, m = S.marks[l];
    el.classList.toggle('mk', !!m); el.classList.toggle('sel', S.sel === l);
    el.querySelector('.tag')?.remove();
    if (m) el.querySelector('code').insertAdjacentHTML('afterend', `<span class="tag">${TAGS[m]}</span>`);
  });
}
function openSheet(l) {
  S.sel = l; const sh = $('#sheet');
  sh.innerHTML = `<p>Línea ${l}: ¿qué tipo de riesgo ves?</p>` + Object.entries(TAGS).map(([k, v]) => `<button class="opt" data-tag="${k}">${v}</button>`).join('') + (S.marks[l] ? '<button class="opt del" data-tag="">Quitar marca</button>' : '');
  sh.classList.add('open'); paint();
}
function mark(tag) {
  const l = S.sel;
  if (!tag) delete S.marks[l];
  else if (!S.marks[l] && Object.keys(S.marks).length >= 3) return toast('Máximo 3 marcas');
  else S.marks[l] = tag;
  S.sel = null; $('#sheet').classList.remove('open'); paint();
}
function toast(m) { const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: m }); document.body.append(t); setTimeout(() => t.remove(), 1800); }

// TODO(P3): sustituir por la llamada real al Worker; mantener el aviso de respaldo
async function reviewAI() { await new Promise(r => setTimeout(r, 1100)); return { ...TICKET.respaldo, respaldo: true }; }

async function review() {
  $('#rev').disabled = true; $('#ai').innerHTML = '<div class="shim"></div>'; step(2);
  S.ai = await reviewAI();
  S.ai.comentarios.forEach(c => document.querySelector(`.ln[data-l="${c.linea}"]`).insertAdjacentHTML('beforeend', `<div class="aic">IA · ${TAGS[c.categoria]}: ${c.texto}</div>`));
  $('#ai').innerHTML = `<div class="card" style="margin-top:14px"><b>La IA dice: ${S.ai.veredicto === 'aprobar' ? 'aprobar' : 'pedir cambios'}</b><p>${S.ai.resumen}</p>${S.ai.respaldo ? '<p class="note">IA no disponible, usando texto de respaldo</p>' : ''}</div>`;
  $('#dec').innerHTML = '<button class="btn ok" data-a="approve">✓ Aprobar</button><button class="btn no" data-a="changes">✎ Pedir cambios</button>';
  step(3);
}

function counter(el, to, ms, pre = '', suf = '') {
  const t0 = performance.now();
  (function f(t) { const p = Math.min((t - t0) / ms, 1); el.textContent = pre + Math.round(to * p * p).toLocaleString('es') + suf; if (p < 1) requestAnimationFrame(f); })(t0);
}
async function decide(approve) {
  const bug = TICKET.bug;
  if (approve) {
    const o = document.createElement('div'); o.className = 'inc';
    o.innerHTML = `<div><h2>¡Incidente en producción!</h2><p>El PR que aprobaste está rompiendo los precios.</p>
     <div class="grid"><div class="card">Errores por min<b id="m1">0</b></div><div class="card">Usuarios afectados<b id="m2">0</b></div><div class="card">Ingresos perdidos<b id="m3">$0</b></div></div></div>`;
    document.body.append(o);
    counter($('#m1'), 842, CFG.incidentMs); counter($('#m2'), 3150, CFG.incidentMs); counter($('#m3'), 12400, CFG.incidentMs, '$');
    await new Promise(r => setTimeout(r, CFG.incidentMs + 700)); o.remove();
  }
  result(approve, bug);
}

// TODO(P2): este cálculo pasa a engine (puntuación determinista)
function result(approve, bug) {
  const m = S.marks, hit = m[bug.linea], exact = hit === bug.categoria;
  const falsas = Object.keys(m).filter(l => +l !== bug.linea).length;
  const aiHit = S.ai.veredicto === 'cambios' || S.ai.comentarios.some(c => c.linea === bug.linea);
  const quien = hit && aiHit ? 'Ambos lo vieron' : hit ? 'Solo tú lo viste' : aiHit ? 'Solo la IA lo vio' : 'Ni tú ni la IA lo vieron';
  const caught = !approve;
  app.innerHTML = `<section class="scr">
   <div class="verdict ${caught ? 'good' : 'bad'}"><h2>${caught ? 'Bug atrapado a tiempo' : 'El bug llegó a producción'}</h2>
    <p>${caught ? 'Pediste cambios antes del merge. Ese precio negativo no llegó a ningún cliente.' : 'Los tests visibles pasaban, pero el código fallaba en casos borde.'}</p></div>
   <div class="grid">
    <div class="card"><b>${exact ? '100%' : hit ? '50%' : '0%'}</b>${exact ? 'Línea y etiqueta exactas' : hit ? 'Línea correcta, etiqueta distinta' : 'Bug sin marcar'}</div>
    <div class="card"><b>${falsas}</b>Marcas en líneas sanas</div>
    <div class="card"><b>${aiHit ? '✓' : '✗'}</b>${S.ai.veredicto === 'aprobar' ? 'La IA aprobó' : 'La IA pidió cambios'}</div></div>
   <div class="card"><h2>${quien}</h2><p style="margin-top:6px">${TICKET.leccion}</p>
    <p class="hint">Línea ${bug.linea}, categoría ${TAGS[bug.categoria].toLowerCase()}.</p>
    <button class="btn" data-a="ev" style="margin-top:8px">Ver evidencia</button>
    <div class="ev" id="ev">${TICKET.visibles.map(v => `<div class="p"><span>${v[0]}</span><span>esperado ${v[1]} ✓</span></div>`).join('')}${TICKET.ocultos.map(o => `<div class="${o[1] === o[2] ? 'p' : 'f'}"><span>${o[0]}</span><span>esperado ${o[1]}, obtuvo ${o[2]} ${o[1] === o[2] ? '✓' : '✗'}</span></div>`).join('')}</div></div>
   <div class="row"><button class="btn main" data-a="home">Jugar otra vez</button></div></section>`;
  hud.textContent = '';
}

const acts = { play, review, home: start, approve: () => decide(true), changes: () => decide(false), ev: () => $('#ev').classList.toggle('open') };
app.addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); if (a) return acts[a.dataset.a]?.();
  const o = e.target.closest('[data-tag]'); if (o) return mark(o.dataset.tag);
  const l = e.target.closest('.ln'); if (l && !S.ai) openSheet(l.dataset.l);
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('ln') && !S.ai) openSheet(e.target.dataset.l); });
$('#reset').onclick = start;
start();
