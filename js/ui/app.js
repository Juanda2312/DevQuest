// DevQuest · Escritorio (ventanas, correo, CazaBugs, Deploy y perfil)
// Usa el motor (engine/) y el cliente de IA (ai/client.js).
import { runTests } from '../engine/tests.js';
import { assignVariantLabels } from '../engine/variants.js';
import { scoreReview } from '../engine/scoring.js';
import { createProfile, recordEvent, summarizeCareer, summarizeDailyReview, summarizeProfile } from '../engine/profile.js';
import { calculateSprint, findOptimalAssignment, sprintDay } from '../engine/sprint.js';
import { requestReview, requestPostmortem, requestAssignmentSuggestion, requestSprintRetrospective } from '../ai/client.js';

const CFG = { incidentMs: 3500, deployIncidentMs: 10000, nextMailMs: 2200 };
const TAGS = { borde: 'Borde', seguridad: 'Seguridad', rendimiento: 'Rendimiento', logica: 'Lógica', estilo: 'Estilo' };
const MAX_MARKS = 3;
const GAME_MODES = [
  { id: 'mail', label: 'Modo A · CazaBugs' },
  { id: 'deploy', label: 'Modo C · Deploy' },
  { id: 'sprint', label: 'Modo B · Sprint' }
];
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hl = s => esc(s).replace(/\b(function|return|const|let|if|throw|new|for|of)\b/g, '<span class="k">$1</span>').replace(/\b(\d+)\b/g, '<span class="n">$1</span>');
const fmt = v => v.tipo === 'error' ? 'error ' + v.nombre : v.tipo === 'array' ? JSON.stringify(v.valor) : String(v.valor);
const call = (t, e) => `${t.funcion}(${e.map(a => JSON.stringify(a)).join(', ')})`;

let TICKETS = [], T, S, D, profile, hist, sprintHist, inbox, queue, deployQueue = [], user = 'Dev', timer, deployTimer, deployTimerResolve, sprintTimer, chatTimer, wins = {}, z = 10, mailSel = 0, shiftStartedAt = null, chatMessages = [];
let SPRINT_SCENARIO = null, B = null;
let windowMode = 'full';

/* ---------- Ventanas ---------- */
function win(id, title, ico, html, w = 560, quiet = false) {
  let o = wins[id];
  if (o && quiet) { o.body.innerHTML = html; return o; }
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
  $('.wt b', o.el).innerHTML = title; o.tk.textContent = `${ico} ${title.replace(/&amp;|&lt;/g, '')}`;
  o.body.innerHTML = html; o.el.classList.remove('min'); focus(o); return o;
}
function toggle(o) { o.el.classList.toggle('min'); o.tk.classList.toggle('on', !o.el.classList.contains('min')); }
function focus(o) {
  Object.values(wins).forEach(x => { x.el.classList.remove('top'); x.tk.classList.remove('on'); });
  o.el.classList.remove('min'); o.el.classList.add('top'); o.tk.classList.add('on'); o.el.style.zIndex = ++z;
}
function drag(el, bar) {
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || innerWidth < 700 || windowMode === 'full') return;
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    const mv = ev => { el.style.left = Math.max(0, ev.clientX - dx) + 'px'; el.style.top = Math.max(0, ev.clientY - dy) + 'px'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
}
const toast = m => { const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: m }); document.body.append(t); setTimeout(() => t.remove(), 2800); };
function chatMessage(person, team, message) {
  chatMessages.push({ person, team, message });
  const chat = $('#chat');
  if (!chat) return;
  chat.innerHTML = `<div class="chat-title"><b>Equipo · ${chatMessages.length}</b><span>● en línea</span><button class="chat-toggle" type="button" aria-label="Contraer chat">−</button></div>
    ${chatMessages.map(item => `<article class="chat-message"><b>${esc(item.person)} <small>${esc(item.team)}</small></b><p>${esc(item.message)}</p></article>`).join('')}`;
  chat.classList.add('open'); chat.classList.remove('collapsed');
  const toggle = $('.chat-toggle', chat);
  const setCollapsed = collapsed => {
    chat.classList.toggle('collapsed', collapsed);
    toggle.textContent = collapsed ? '+' : '−';
    toggle.setAttribute('aria-label', collapsed ? 'Expandir chat' : 'Contraer chat');
  };
  toggle.onclick = () => {
    setCollapsed(!chat.classList.contains('collapsed'));
    clearTimeout(chatTimer);
  };
  chat.scrollTop = chat.scrollHeight;
  clearTimeout(chatTimer);
  chatTimer = setTimeout(() => setCollapsed(true), 6000);
}
function announcePromotion(previousRole) {
  const career = summarizeCareer(profile);
  if (career.role === previousRole) return;
  const message = `¡Promoción! Desbloqueaste el rol ${career.role}.`;
  chatMessage('Marta', 'Producto', `¡Felicitaciones! ${message}`);
  toast(message);
}
function finishDeployDelay() {
  clearTimeout(deployTimer);
  deployTimer = null;
  const resolve = deployTimerResolve;
  deployTimerResolve = null;
  resolve?.();
}
function modeButtons(exclude = null) {
  return GAME_MODES.filter(mode => mode.id !== exclude)
    .map(mode => `<button class="btn mode-shortcut" data-ic="${mode.id}">${mode.label}</button>`).join('');
}
function modeNextSteps(current) {
  return `<div class="mode-next"><p><b>¿Qué sigue?</b> Tu perfil conserva el progreso de todos los modos; puedes continuar con cualquiera.</p>
    <div class="mode-shortcuts">${modeButtons(current)}</div></div>`;
}

/* ---------- Centro del escritorio ---------- */
function hero() {
  const total = TICKETS.length, done = hist.length;
  const unread = inbox.filter(m => m.status === 'nuevo' && m.kind !== 'review').length;
  const p = summarizeProfile(profile || createProfile());
  const career = summarizeCareer(profile || createProfile());
  const remaining = Math.max(0, total - done);
  const msg = unread ? `Tienes ${unread} correo nuevo con un PR por revisar.`
    : done || p.merges_deploy || p.sprints ? 'Tu turno está en marcha. Elige una misión y revisa tus resultados.'
    : 'Tu turno está listo. Elige por dónde empezar.';
  $('#hero').innerHTML = `<p class="eyebrow">ESCRITORIO DE MISIÓN</p><h2>Turno de <span>${esc(user)}</span></h2>
  <p>${msg}</p>
  <div class="job-line"><b>${esc(career.role)} · TiendaDev</b><span id="shiftClock">${gameTime()}</span></div>
  <div class="career-trust"><div><span>Confianza del equipo</span><b>${career.confidence}/100</b></div><div class="bar2"><i style="width:${career.confidence}%"></i></div>
    <small>${career.nextRole ? `Siguiente ascenso: ${career.nextRole} · ${career.nextThreshold} de confianza` : 'Todos los roles alcanzados.'}</small></div>
  <div class="queue-count"><span>Cola de trabajo</span><b>${remaining} PR</b></div>
  <div class="turn-modes">
    <article class="turn-mode"><div class="turn-mode-head"><span class="turn-mode-icon" aria-hidden="true">✉</span><span>CAZABUGS</span></div>
      <b>${done}/${total}</b><small>PR revisados · ${hist.reduce((sum, item) => sum + item.found, 0)} bugs detectados</small>
      <button class="btn m" data-ic="mail">Abrir CazaBugs <span aria-hidden="true">→</span></button></article>
    <article class="turn-mode"><div class="turn-mode-head"><span class="turn-mode-icon" aria-hidden="true">↥</span><span>DEPLOY</span></div>
      <b>${p.merges_deploy ? `${p.merges_correctos}/${p.merges_deploy}` : '—'}</b><small>Merges correctos · ${p.correcciones_a_tiempo}/${p.correcciones} correcciones a tiempo</small>
      <button class="btn m" data-ic="deploy">Abrir Deploy <span aria-hidden="true">→</span></button></article>
    <article class="turn-mode"><div class="turn-mode-head"><span class="turn-mode-icon" aria-hidden="true">▦</span><span>LIDERAZGO DE SPRINT</span></div>
      <b>${p.sprints}</b><small>Sprints completos · ${p.puntos_sprint} puntos · ${p.sprints_optimos} óptimos</small>
      <button class="btn m" data-ic="sprint">Abrir Sprint <span aria-hidden="true">→</span></button></article>
  </div>
  <div class="turn-footer"><div class="pips" aria-label="${done} de ${total} PR revisados">${TICKETS.map((_, i) => `<i class="pip ${i < done ? 'd' : i === done && done < total ? 'n' : ''}"></i>`).join('')}</div>
    <span>${p.incidentes} incidentes en la sesión</span><button class="btn" data-a="perfil">Ver perfil completo</button></div>`;
}

/* ---------- Escritorio ---------- */
function icons() {
  const list = [['mail', '✉', 'Modo A · CazaBugs'], ['perfil', '▥', 'Mi perfil'], ['deploy', '↥', 'Modo C · Deploy'], ['sprint', '▦', 'Modo B · Sprint']];
  const unread = inbox.filter(m => m.status === 'nuevo').length;
  $('#icons').innerHTML = list.map(([id, g, n]) => `<button class="ic" data-ic="${id}"><i>${g}</i><span>${n}</span>${id === 'mail' && unread ? `<em class="dot" style="font-style:normal">${unread}</em>` : ''}</button>`).join('');
}
const refresh = () => { icons(); hero(); if (wins.mail) mail(true); if (wins.perfil) perfil(true); };
function setWindowMode(mode) {
  windowMode = mode;
  $('#desk').classList.toggle('floating', mode === 'floating');
  const toggle = $('#layoutToggle');
  toggle.textContent = mode === 'full' ? '▣ Pantalla completa' : '▢ Ventanas flotantes';
  toggle.setAttribute('aria-pressed', String(mode === 'floating'));
  toggle.setAttribute('aria-label', `Diseño de ventanas: ${mode === 'full' ? 'pantalla completa' : 'ventanas flotantes'}`);
  toggle.title = `Diseño: ${mode === 'full' ? 'pantalla completa' : 'ventanas flotantes'}`;
}

/* ---------- Liderazgo de Sprint (Modo B) ---------- */
function sprintAssignments() {
  return SPRINT_SCENARIO.tareas
    .filter(task => B.asignaciones[task.id])
    .map(task => ({ tarea_id: task.id, desarrollador_id: B.asignaciones[task.id] }));
}
function sprintAssignmentInput() {
  const scenario = SPRINT_SCENARIO;
  return {
    mode: 'B',
    scenario_id: scenario.id,
    dias_sprint: scenario.duracion_dias,
    ritmo_base: scenario.ritmo_base,
    umbral_bug: scenario.umbral_bug,
    desarrolladores: scenario.desarrolladores.map(({ id, rol, nivel, carga, dependencia_ia, habilidades }) =>
      ({ id, rol, nivel, carga, dependencia_ia, habilidades })),
    tareas: scenario.tareas.map(({ id, titulo, descripcion, requisitos, horas, prioridad, deadline_dias, dificultad }) =>
      ({ id, titulo, descripcion, requisitos, horas, prioridad, deadline_dias, dificultad }))
  };
}
function sprintPlanningHtml() {
  const scenario = SPRINT_SCENARIO;
  const assignedCount = sprintAssignments().length;
  const suggestion = B.sugerencia;
  const assignedByOthers = taskId => new Set(Object.entries(B.asignaciones)
    .filter(([id]) => id !== taskId).map(([, developerId]) => developerId));
  return `<p class="eyebrow">MODO B · LIDERAZGO DE SPRINT</p>
    <h2>${esc(scenario.titulo)}</h2><p>${esc(scenario.objetivo)}</p>
    <div class="meta"><span class="pill">Duración: ${scenario.duracion_dias} días</span><span class="pill">Equipo: ${scenario.desarrolladores.length} personas</span><span class="pill w">Una persona por tarea</span></div>
    <div class="card"><b>Briefing</b><p class="hint">La campaña y la revisión semanal compiten por capacidad. Asigna cada tarea según habilidades, carga, plazo y riesgo; la recomendación de IA es solo una hipótesis que puedes cambiar.</p></div>
    <h3>Equipo</h3><div class="sprint-people">${scenario.desarrolladores.map(dev =>
      `<div class="card"><b>${esc(dev.nombre)}</b><span class="sprint-role">${esc(dev.rol)}</span>
      <div class="sprint-facts"><span>Nivel ${dev.nivel}/5</span><span>Carga ${Math.round(dev.carga * 100)}%</span><span>Dependencia IA: ${esc(dev.dependencia_ia)}</span></div>
      <small>Habilidades: ${Object.entries(dev.habilidades).map(([skill, level]) => `${esc(skill)} ${level}/5`).join(' · ')}</small></div>`
    ).join('')}</div>
    <h3>Tareas del sprint</h3><div class="sprint-tasks">${scenario.tareas.map(task =>
      `<article class="card sprint-task"><div><b>${esc(task.titulo)}</b><span class="pill ${task.prioridad === 'Crítica' || task.prioridad === 'Urgente' ? 'w' : ''}">${esc(task.prioridad)}</span></div>
      <p class="hint">${esc(task.descripcion)}</p><small>Requisitos: ${Object.entries(task.requisitos).map(([skill, level]) => `${esc(skill)} ${level}/5`).join(' · ')} · ${task.horas} h · plazo ${task.deadline_dias} días · dificultad ${task.dificultad}/5</small>
      <label class="sprint-select-label" for="sprint-${esc(task.id)}">Responsable</label>
      <select class="sprint-select" id="sprint-${esc(task.id)}" data-sprint-task="${esc(task.id)}">
      <option value="">Elegir persona…</option>${scenario.desarrolladores.map(dev =>
        `<option value="${esc(dev.id)}" ${B.asignaciones[task.id] === dev.id ? 'selected' : ''} ${assignedByOthers(task.id).has(dev.id) ? 'disabled' : ''}>${esc(dev.nombre)}</option>`
      ).join('')}</select></article>`
    ).join('')}</div>
    ${suggestion ? `<div class="card"><b>${B.sugerencia_source === 'worker' ? 'Sugerencia de IA' : 'Sugerencia de respaldo'}</b>
      <p>${esc(suggestion.justificacion)}</p>${B.sugerencia_source === 'fallback' ? '<p class="note">La IA no está disponible; esta sugerencia fija también debe verificarse.</p>' : ''}
      <div class="row"><button class="btn m" data-a="sprintApply">Aplicar sugerencia</button><button class="btn" data-a="sprintIgnore">Ignorar y continuar</button></div></div>`
      : `<div class="row"><button class="btn" data-a="sprintSuggest" ${B.cargando ? 'disabled' : ''}>${B.cargando ? 'Consultando…' : 'Pedir sugerencia a la IA'}</button></div>`}
    <div class="card"><b>Cómo se calcula</b><p class="hint">Capacidad efectiva = 1 − 0.5 × carga. Días = horas ÷ ajuste de habilidades ÷ capacidad ÷ ritmo base. El motor marca riesgo de bug si el nivel está bajo la dificultad o si una tarea difícil se asigna a alguien con dependencia alta de IA. Puntos por tarea: +3 si termina a tiempo, +1 si termina tarde, +0 si no termina; +1 sin bug o −2 con bug; se resta el estrés estimado. El motor calcula las seis combinaciones posibles para mostrar la mejor puntuación de referencia.</p></div>
    ${modeNextSteps('sprint')}
    <div class="row"><button class="btn m" data-a="sprintRun" ${assignedCount !== scenario.tareas.length ? 'disabled' : ''}>Simular sprint (${assignedCount}/${scenario.tareas.length})</button></div>`;
}
function sprintSimulationHtml() {
  const scenario = SPRINT_SCENARIO;
  const dayData = B.dia ? sprintDay(scenario, B.resultado, B.dia) : [];
  return `<p class="eyebrow">SIMULACIÓN DETERMINISTA</p><h2>Día ${B.dia} de ${scenario.duracion_dias}</h2>
    <p>La línea de tiempo avanza con la duración calculada para cada asignación. No se ejecuta código externo.</p>
    <div class="sprint-timeline">${Array.from({ length: scenario.duracion_dias }, (_, index) =>
      `<span class="${index < B.dia ? 'done' : ''}">${index + 1}</span>`
    ).join('')}</div>
    ${B.resultado.tareas.map(taskResult => {
      const task = scenario.tareas.find(({ id }) => id === taskResult.tarea_id);
      const developer = scenario.desarrolladores.find(({ id }) => id === taskResult.desarrollador_id);
      const current = dayData.find(({ tarea_id }) => tarea_id === taskResult.tarea_id);
      return `<div class="card"><div class="sprint-task-title"><b>${esc(task.titulo)}</b><span>${esc(developer.nombre)}</span></div>
        <div class="bar2"><i style="width:${current.progreso}%"></i></div><small>${current.completada ? 'Completada' : 'En curso'} · ${taskResult.dias_estimados} días estimados · ${current.progreso}%</small></div>`;
    }).join('')}
    <p class="hint">La simulación conserva el mismo resultado aunque se vuelva a ejecutar.</p>`;
}
function sprintResultsHtml() {
  const scenario = SPRINT_SCENARIO, totals = B.resultado.totales, optimalScore = B.optimo.resultado.totales.puntos;
  const perfect = totals.puntos === optimalScore;
  const failed = totals.bugs || totals.no_terminadas;
  const heading = failed ? 'El sprint revela un riesgo' : perfect ? 'Planificación óptima en este escenario' : 'Sprint completado';
  return `<div class="verdict ${failed ? 'bad' : 'good'}"><h3>${heading}</h3>
    <p>${totals.bugs ? `${totals.bugs} bug(s) simulados: revisa las señales antes de dar el trabajo por terminado.` : 'El motor no detectó bugs en las asignaciones.'}
    ${totals.retrasadas ? ` ${totals.retrasadas} tarea(s) llegaron después del plazo.` : ''}</p></div>
    <div class="grid"><div class="card"><b>${totals.puntos}</b>Puntos</div><div class="card"><b>${totals.a_tiempo}/${scenario.tareas.length}</b>A tiempo</div><div class="card"><b>${totals.bugs}</b>Bugs simulados</div><div class="card"><b>${totals.estres}%</b>Estrés promedio</div></div>
    <div class="card"><b>Comparación con el óptimo del motor</b><p>Tu puntuación: ${totals.puntos} · mejor combinación encontrada: ${optimalScore}.</p>
    <p class="hint">La mejor combinación es una referencia del escenario, no una orden: las prioridades reales del equipo pueden cambiar la decisión.</p></div>
    <h3>Resolución por tarea</h3>${B.resultado.tareas.map(result => {
      const task = scenario.tareas.find(({ id }) => id === result.tarea_id);
      const developer = scenario.desarrolladores.find(({ id }) => id === result.desarrollador_id);
      const state = !result.completada ? 'No terminó' : result.a_tiempo ? 'A tiempo' : 'Retrasada';
      return `<div class="card"><div class="sprint-task-title"><b>${esc(task.titulo)}</b><span>${esc(developer.nombre)} · ${state}</span></div>
        <small>${result.dias_estimados} días estimados · ${result.bug ? 'riesgo de bug' : 'sin bug calculado'} · estrés ${Math.round(result.estres * 100)}%</small></div>`;
    }).join('')}
    <div class="card"><b>Retrospectiva</b><div id="sprint-retro">${B.retro
      ? `<p>${esc(B.retro.data.explicacion)}</p>${B.retro.data.factores_citados.map(id => {
        const factor = B.resultado.factores.find(item => item.id === id);
        return factor ? `<p class="hint">• ${esc(factor.descripcion)}</p>` : '';
      }).join('')}${B.retro.source === 'fallback' ? '<p class="note">Retrospectiva fija: el Worker no entregó una respuesta válida.</p>' : ''}`
      : '<p class="hint">Preparando retrospectiva…</p>'}</div></div>
    <div class="row"><button class="btn" data-a="sprintEvidence">Ver evidencia</button><button class="btn" data-a="sprintPlan">Revisar asignaciones</button></div>
    <div class="sprint-evidence" id="sprint-evidence">${B.resultado.tareas.map(result => {
      const task = scenario.tareas.find(({ id }) => id === result.tarea_id);
      const developer = scenario.desarrolladores.find(({ id }) => id === result.desarrollador_id);
      const ratios = Object.entries(task.requisitos).map(([skill, required]) =>
        `${skill}: ${developer.habilidades[skill] || 0}/${required}`
      ).join(' · ');
      return `<div class="card"><b>${esc(task.titulo)} · evidencia del motor</b><p>Habilidades: ${esc(ratios)}. Carga: ${Math.round(developer.carga * 100)}%. Nivel: ${developer.nivel}/5 frente a dificultad ${task.dificultad}/5.</p>
      <p class="hint">${result.factores.length ? result.factores.map(factor => esc(factor.descripcion)).join(' ') : 'No se registraron factores de riesgo para esta tarea.'}</p></div>`;
    }).join('')}</div>
    ${modeNextSteps('sprint')}
    <div class="row"><button class="btn m" data-a="perfil">Ver mi perfil</button><button class="btn" data-a="sprintRestart">Nuevo sprint</button></div>`;
}
function renderSprint(create = false) {
  if (!B || (!create && !wins.sprint)) return;
  const html = B.phase === 'simulation' ? sprintSimulationHtml()
    : B.phase === 'results' ? sprintResultsHtml() : sprintPlanningHtml();
  win('sprint', 'Liderazgo de Sprint', '▦', html, 760, !create);
}
function openSprint() {
  if (!SPRINT_SCENARIO) return toast('No se pudo cargar el escenario de sprint.');
  if (!B) B = { phase: 'planning', asignaciones: {}, sugerencia: null, sugerencia_source: null, cargando: false };
  renderSprint(true);
}
async function askSprintSuggestion() {
  if (!B || B.cargando || B.sugerencia) return;
  const current = B;
  current.cargando = true; renderSprint();
  const response = await requestAssignmentSuggestion(sprintAssignmentInput(), { scenario: SPRINT_SCENARIO });
  if (B !== current) return;
  current.cargando = false; current.sugerencia = response.data; current.sugerencia_source = response.source;
  renderSprint();
}
function applySprintSuggestion() {
  if (!B?.sugerencia) return;
  B.asignaciones = Object.fromEntries(B.sugerencia.asignaciones.map(({ tarea_id, desarrollador_id }) => [tarea_id, desarrollador_id]));
  renderSprint();
  toast('Sugerencia aplicada; todavía puedes cambiar cada asignación.');
}
function setSprintAssignment(taskId, developerId) {
  if (!B || B.phase !== 'planning') return;
  if (developerId && Object.entries(B.asignaciones).some(([id, assigned]) => id !== taskId && assigned === developerId)) {
    toast('Cada persona puede recibir una sola tarea en este sprint.');
    renderSprint();
    return;
  }
  if (developerId) B.asignaciones[taskId] = developerId;
  else delete B.asignaciones[taskId];
  renderSprint();
}
function startSprintSimulation() {
  if (!B || B.phase !== 'planning') return;
  try {
    const assignments = sprintAssignments();
    B.resultado = calculateSprint(SPRINT_SCENARIO, assignments);
    B.optimo = findOptimalAssignment(SPRINT_SCENARIO);
    B.dia = 0;
    B.phase = 'simulation';
    advanceSprintDay();
  } catch (error) {
    toast(error.message);
  }
}
function advanceSprintDay() {
  if (!B || B.phase !== 'simulation') return;
  if (B.dia >= SPRINT_SCENARIO.duracion_dias) return finishSprint();
  B.dia += 1;
  renderSprint();
  sprintTimer = setTimeout(advanceSprintDay, 420);
}
function assignmentsMatch(left, right) {
  const normalized = assignments => assignments.map(({ tarea_id, desarrollador_id }) => `${tarea_id}:${desarrollador_id}`).sort().join('|');
  return normalized(left) === normalized(right);
}
async function finishSprint() {
  const current = B, totals = current.resultado.totales;
  const followed = current.sugerencia_source === 'worker' && assignmentsMatch(sprintAssignments(), current.sugerencia.asignaciones);
  const reference = calculateSprint(SPRINT_SCENARIO, SPRINT_SCENARIO.sugerencia_respaldo.asignaciones);
  const helped = followed && totals.puntos > reference.totales.puntos;
  profile = recordEvent(profile, {
    type: 'sprint_decision',
    asignaciones: SPRINT_SCENARIO.tareas.length,
    optimo: totals.puntos === current.optimo.resultado.totales.puntos,
    siguio_ia: followed,
    ia_ayudo: helped,
    puntos: totals.puntos
  });
  sprintHist.push({
    titulo: SPRINT_SCENARIO.titulo,
    puntos: totals.puntos,
    optimo: totals.puntos === current.optimo.resultado.totales.puntos,
    bugs: totals.bugs,
    a_tiempo: totals.a_tiempo,
    estres: totals.estres
  });
  hero();
  if (wins.perfil) perfil(true);
  current.phase = 'results';
  renderSprint();
  const request = {
    mode: 'B',
    scenario_id: SPRINT_SCENARIO.id,
    resultado: {
      puntos: totals.puntos,
      optimo_puntos: current.optimo.resultado.totales.puntos,
      asignaciones: current.resultado.tareas.map(({ factores, ...task }) => task)
    },
    factores: current.resultado.factores
  };
  const retrospective = await requestSprintRetrospective(request, { scenario: SPRINT_SCENARIO });
  if (B !== current) return;
  current.retro = retrospective;
  renderSprint();
}
function showSprintPlan() {
  if (!B) return;
  B.phase = 'planning';
  renderSprint();
}
function restartSprint() {
  B = { phase: 'planning', asignaciones: {}, sugerencia: null, sugerencia_source: null, cargando: false };
  renderSprint();
}

/* ---------- Correo: los PR llegan al azar ---------- */
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function makeQueue() {
  const q = shuffle(TICKETS);
  if (new URLSearchParams(location.search).has('demo')) q.sort((a, b) => (a.id === 'descuento' ? -1 : b.id === 'descuento' ? 1 : 0));
  return q;
}
function deliver(first) {
  const t = queue.shift(); if (!t) return;
  inbox.push({ t, status: 'nuevo' }); mailSel = inbox.length - 1;
  toast(`Nuevo correo: [URGENTE] Revisar PR · ${t.titulo}`);
  if (first) chatMessage('Marta', 'Producto', '¿Ya viste el PR? Cada hora perdemos ventas.');
  refresh(); if (first) mail();
}
const chip = s => s === 'aprobado' ? '<span class="chip a">✓ Aprobado</span>' : s === 'cambios' ? '<span class="chip c">✎ Cambios pedidos</span>' : s === 'leido' ? '<span class="chip a">Leído</span>' : '<span class="chip n">Nuevo</span>';
function patron() {
  const n = hist.reduce((a, h) => a + h.omisBorde, 0);
  return n ? `<span class="pill w">Patrón: llevas ${n} bug${n > 1 ? 's' : ''} de borde sin marcar</span>` : '';
}
function mail(keep, markRead = false) {
  if (keep && !wins.mail) return;
  const it = inbox[mailSel], t = it?.t;
  if (markRead && it?.kind === 'review' && it.status === 'nuevo') {
    it.status = 'leido';
    icons();
  }
  const list = inbox.map((m, i) => `<div class="mi ${i === mailSel ? 'on' : ''}" data-mail="${i}"><b>${m.kind === 'review' ? 'Cierre de jornada · evaluación' : `[URGENTE] ${esc(m.t.titulo)}`}</b><small>${m.kind === 'review' ? 'Javier · Engineering Manager' : 'Marta · Producto'}</small>${chip(m.status)}</div>`).join('') || '<p class="hint">Sin correos todavía…</p>';
  const body = it?.kind === 'review' ? `<article><small class="hint">De: javier@tienda.dev · Para: ${esc(user)}</small><h3>Evaluación de tu jornada</h3>
  <div class="meta"><span class="pill">TiendaDev · CazaBugs</span><span class="pill w">Confianza: ${it.confidence}/100</span></div>
  <p>${esc(it.message)}</p><p class="hint">Revisa la evidencia de cada PR y decide qué practicar en tu próximo turno.</p>
  <div class="row"><button class="btn m" data-a="perfil">Abrir mi perfil</button></div>${modeNextSteps('mail')}</article>`
    : !t ? `<article><p class="hint">Tu bandeja está vacía. Pronto llegará un PR.</p>${modeNextSteps('mail')}</article>` : `<article><small class="hint">De: marta@tienda.dev · Para: ${esc(user)}</small><h3>[URGENTE] Revisar PR: ${esc(t.titulo)}</h3>
  <div class="meta"><span class="pill w">Deadline: ${esc(t.deadline)}</span><span class="pill">Valor: ${esc(t.valor_negocio)}</span>${it.status === 'nuevo' ? patron() : ''}</div>
  <p>${esc(t.enunciado)}</p>
  ${it.status === 'nuevo' ? `<p class="hint">Alguien del equipo abrió un PR con el arreglo. Los tests visibles pasan. Revísalo y decide si se aprueba. Ojo: algunos PR vienen limpios.</p><div class="row"><button class="btn m" data-a="open" data-i="${mailSel}">Abrir PR en el revisor</button></div>`
    : `<p class="hint">${it.status === 'aprobado' ? '✓ Aprobaste este PR.' : '✎ Pediste cambios en este PR.'} Ya está cerrado.</p>${hist.length === TICKETS.length ? '<div class="row"><button class="btn m" data-a="perfil">Ver mi perfil</button></div>' : ''}`}
    ${modeNextSteps('mail')}</article>`;
  win('mail', 'Correo', '✉', `<div class="mail"><aside>${list}</aside>${body}</div>`, 660, !!keep);
}
function deliverDailyReview() {
  if (hist.length !== TICKETS.length || inbox.some(item => item.kind === 'review')) return;
  const { message } = summarizeDailyReview(hist);
  const career = summarizeCareer(profile);
  inbox.push({ kind: 'review', status: 'nuevo', message, confidence: career.confidence });
  if (!wins.mail) mailSel = inbox.length - 1;
  toast('Llegó tu evaluación de cierre de jornada.');
  refresh();
}

/* ---------- CazaBugs ---------- */
function gameTime() {
  const now = Date.now();
  const start = shiftStartedAt?.getTime();
  const current = start === undefined ? new Date(now) : new Date(start + (now - start) * 60);
  return current.toLocaleString('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
function renderPRDiff(lines, interactive = false) {
  return `<div class="code">${lines.map((line, index) => `<div class="ln diff-add" ${interactive ? `data-l="${index + 1}" tabindex="0"` : ''}><span class="diff-sign">+</span><span class="no">${index + 1}</span><code>${hl(line)}</code></div>`).join('')}</div>`;
}
const stepBar = ph => { const o = ['caza', 'ia', 'ajuste', 'decision'], n = ['1 · Caza', '2 · Opinión IA', '3 · Ajuste', '4 · Decisión'], i = o.indexOf(ph);
  return `<div class="steps">${n.map((x, k) => `<span class="${k === i ? 'on' : k < i ? 'ok' : ''}">${k < i ? '✓ ' : ''}${x}</span>`).join('')}</div>`; };
const visibles = () => { const r = runTests({ ticket: T, variantId: 'A', suite: 'visible' });
  return [...r.passed, ...r.failed].map(({ id, entrada, esperado, obtenido, paso }) => ({ id, entrada, esperado, obtenido, paso })); };

function startReview(i) {
  T = inbox[i].t; S = { i, phase: 'caza', marks: {}, m0: {}, sel: null, ai: null, adopted: [] };
  const vis = visibles(), ok = vis.filter(v => v.paso).length;
  const ticketIndex = Math.max(0, TICKETS.indexOf(T));
  const author = ['sofia', 'diego', 'lucia', 'marcos'][ticketIndex % 4];
  const pullNumber = 482 + ticketIndex;
  win('rev', 'Revisor de PR · ' + esc(T.titulo), '⌥', `<div class="github-pr">
  <div class="github-pr-title"><span class="pr-open">↗ abierto</span><h2>#${pullNumber} Corrige ${esc(T.titulo.toLocaleLowerCase('es'))}</h2></div>
  <p>abierto por <b>@${author}</b> · hace 12 min · <span class="pill">${esc(T.funcion)}()</span></p>
  <div class="ci-check">✓ ${ok}/${vis.length} tests pasan <small>CI · checks completados</small></div></div>
  <div id="steps">${stepBar('caza')}</div>
  <div class="meta"><span class="pill w">Deadline: ${esc(T.deadline)}</span><span class="pill">Marcas <b id="cnt">0</b>/${MAX_MARKS}</span></div>
  <p class="hint" id="help">Toca la línea que te parezca riesgosa y etiquétala. Máximo ${MAX_MARKS} marcas. Si el PR te parece limpio, no marques nada.</p>
  ${renderPRDiff(T.codigo, true)}
  <div class="card tests"><h4><span>Tests visibles</span><span style="color:${ok === vis.length ? 'var(--ok)' : 'var(--bad)'}">${ok}/${vis.length} pasan</span></h4>
  ${vis.map(v => `<div class="t" style="color:${v.paso ? '#9be8c4' : '#ffb3c0'}"><span>${esc(call(T, v.entrada))} → ${esc(fmt(v.esperado))}</span><span>${v.paso ? '✓' : '✗'}</span></div>`).join('')}
  <p class="hint">Que pasen no significa que el código esté bien: hay tests que no ves.</p></div>
  <div class="sheet" id="sheet"></div>
  <div class="row" id="aiRow"><button class="btn m" data-a="ai" id="aibtn">Enviar a revisión de la IA</button></div>
  <div id="ai"></div><div class="row" id="dec"></div>`, 620);
}
function setPhase(ph) { S.phase = ph; const w = wins.rev?.el; if (w) $('#steps', w).innerHTML = stepBar(ph); }
const editable = () => S && (S.phase === 'caza' || S.phase === 'ajuste');
function paint() {
  const w = wins.rev?.el; if (!w) return;
  $('#cnt', w).textContent = Object.keys(S.marks).length;
  const aiBy = {}; (S.ai?.comentarios || []).forEach(c => (aiBy[c.linea] ||= c));
  w.querySelectorAll('.ln').forEach(el => {
    const l = el.dataset.l, m = S.marks[l];
    el.classList.toggle('mk', !!m); el.classList.toggle('sel', S.sel === l); el.querySelectorAll('.tag').forEach(x => x.remove());
    if (m) $('code', el).insertAdjacentHTML('afterend', `<span class="tag">Tú · ${TAGS[m]}</span>`);
    if (aiBy[l]) el.insertAdjacentHTML('beforeend', `<span class="tag ia">IA · ${TAGS[aiBy[l].categoria]}</span>`);
  });
  if (S.phase === 'ajuste') renderAdj();
}
function sheet(l) {
  S.sel = l; const sh = $('#sheet', wins.rev.el);
  sh.innerHTML = `<p>Línea ${l}: ¿qué riesgo ves?</p>` + Object.entries(TAGS).map(([k, v]) => `<button class="opt" data-tag="${k}">${v}</button>`).join('') + (S.marks[l] ? '<button class="opt del" data-tag="">Quitar</button>' : '');
  sh.classList.add('open'); paint();
}
function mark(tag) {
  const l = S.sel; if (!l) return;
  if (!tag) delete S.marks[l];
  else if (!S.marks[l] && Object.keys(S.marks).length >= MAX_MARKS) return toast(`Máximo ${MAX_MARKS} marcas`);
  else { S.marks[l] = tag; profile = recordEvent(profile, { type: 'line_marked', linea: +l, categoria: tag }); }
  S.sel = null; $('#sheet', wins.rev.el).classList.remove('open'); paint();
}

async function review() {
  const session = S, ticket = T, reviewWindow = wins.rev;
  const w = reviewWindow.el;
  $('#aibtn', w).disabled = true; setPhase('ia');
  $('#sheet', w).classList.remove('open'); S.sel = null;
  $('#ai', w).innerHTML = '<div class="card">La IA está revisando el PR…</div>';
  const visibleTests = visibles();
  const { data, source } = await requestReview({
    mode: 'A',
    ticket_id: ticket.id,
    variant_id: 'A',
    enunciado: ticket.enunciado,
    codigo: ticket.codigo,
    tests_visibles: visibleTests,
    ticket
  }, { ticket });
  if (S !== session || wins.rev !== reviewWindow || !w.isConnected) return;
  session.ai = { ...data, source }; session.m0 = { ...session.marks };
  $('#aiRow', w).remove(); setPhase('ajuste');
  $('#help', w).textContent = 'Compara tu revisión con la de la IA. Puedes ajustar tus marcas una sola vez y luego confirmas.';
  paint(); $('.adj', wins.rev.el)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function renderAdj() {
  const w = wins.rev.el, d = S.ai;
  const mine = Object.entries(S.marks), ai = d.comentarios;
  $('#ai', w).innerHTML = `<div class="card"><b>La IA dice: ${d.veredicto === 'aprobar' ? 'aprobar' : 'pedir cambios'}</b><p>${esc(d.resumen)}</p>${d.source === 'fallback' ? '<p class="note">IA no disponible, usando texto de respaldo</p>' : ''}</div>
  <div class="adj"><div class="card"><h4>Tus marcas</h4>${mine.length ? mine.map(([l, c]) => `<div class="it"><span>Línea ${l} · ${TAGS[c]}</span><button class="opt del" data-a="drop" data-l="${l}">Quitar</button></div>`).join('') : '<p class="empty">No marcaste nada. Toca una línea del código para marcarla.</p>'}</div>
  <div class="card"><h4>Marcas de la IA</h4>${ai.length ? ai.map(c => { const has = S.marks[c.linea] === c.categoria; return `<div class="it"><span>Línea ${c.linea} · ${TAGS[c.categoria]} (${c.severidad})</span>${has ? '<span class="chip a">en tus marcas</span>' : `<button class="opt" data-a="adopt" data-l="${c.linea}" data-c="${c.categoria}">Adoptar</button>`}<small>${esc(c.texto)}</small></div>`; }).join('') : '<p class="empty">La IA no marcó ninguna línea.</p>'}</div></div>
  <div class="row"><button class="btn m" data-a="lock">Confirmar marcas y decidir</button></div>`;
}
function adopt(l, c) {
  if (!editable() || S.phase !== 'ajuste') return;
  if (!S.marks[l] && Object.keys(S.marks).length >= MAX_MARKS) return toast(`Máximo ${MAX_MARKS} marcas: quita una primero`);
  S.marks[l] = c; paint();
}
function lock() {
  const w = wins.rev.el, truth = T.lineas_bug.map(b => b.linea);
  S.adopted = S.ai.comentarios.filter(c => S.marks[c.linea] === c.categoria && S.m0[c.linea] !== c.categoria)
    .map(c => ({ linea: c.linea, categoria: c.categoria, helped: truth.includes(c.linea) }));
  S.adopted.forEach(a => { profile = recordEvent(profile, { type: 'ai_mark_adopted', ...a }); });
  setPhase('decision'); S.sel = null; $('#sheet', w).classList.remove('open');
  $('#help', w).textContent = 'Marcas confirmadas. Ahora decide: ¿se aprueba este PR?';
  $('#ai', w).querySelector('.adj')?.remove(); $('#ai', w).querySelector('.row')?.remove();
  $('#dec', w).innerHTML = '<button class="btn ok" data-a="approve">✓ Aprobar</button><button class="btn no" data-a="changes">✎ Pedir cambios</button>';
  paint();
}

async function decide(approve) {
  const hidden = runTests({ ticket: T, variantId: 'A', suite: 'hidden' }), bug = hidden.failed.length > 0;
  const previousRole = summarizeCareer(profile).role;
  profile = recordEvent(profile, { type: 'decision_a', ticket_id: T.id, aprobo: approve, decision_correcta: approve ? !bug : bug });
  announcePromotion(previousRole);
  if (approve && bug) {
    profile = recordEvent(profile, { type: 'incident', ticket_id: T.id });
    const o = document.createElement('div'); o.className = 'inc';
    o.innerHTML = `<div><h2>¡Incidente en producción!</h2><p>El PR que aprobaste rompió <b>${esc(T.titulo)}</b>. Impacto: ${esc(T.valor_negocio)}.</p><div class="grid"><div class="card">Errores/min<b id="m1">0</b></div><div class="card">Usuarios<b id="m2">0</b></div><div class="card">Pérdida<b id="m3">$0</b></div></div></div>`;
    document.body.append(o);
    [['m1', 842, ''], ['m2', 3150, ''], ['m3', 12400, '$']].forEach(([id, to, p]) => count($('#' + id), to, CFG.incidentMs, p));
    await new Promise(r => setTimeout(r, CFG.incidentMs + 600)); o.remove();
    chatMessage('Luis', 'QA', T.id === 'descuento'
      ? 'Me llegaron reportes de precios negativos 😬'
      : `Me llegaron reportes del incidente en ${T.titulo}.`);
  }
  await result(approve, bug, hidden);
}
function count(el, to, ms, pre) { const t0 = performance.now(); (function f(t) { const p = Math.min((t - t0) / ms, 1); el.textContent = pre + Math.round(to * p * p).toLocaleString('es'); if (p < 1) requestAnimationFrame(f); })(t0); }

async function result(approve, bug, hidden) {
  const marks = Object.entries(S.marks).map(([l, c]) => ({ linea: +l, categoria: c }));
  const sc = scoreReview({ truth: T.lineas_bug, marks });
  const aiApprove = S.ai.veredicto === 'aprobar';
  const correct = approve ? !bug : bug, aiCorrect = aiApprove === !bug, followed = aiApprove === approve;
  const found = sc.exact.length + sc.wrongLabel.length;
  const falsas = sc.falseAlarm.length + (!bug && !approve ? 1 : 0);
  hist.push({ id: T.id, titulo: T.titulo, points: sc.points, falsas, bug, approve, correct, aiCorrect, followed, found, total: T.lineas_bug.length,
    omisBorde: sc.omissions.filter(x => x.categoria === 'borde').length, adopted: S.adopted.length, adoptedHelped: S.adopted.filter(a => a.helped).length, incident: approve && bug });
  inbox[S.i].status = approve ? 'aprobado' : 'cambios';
  const quien = correct && aiCorrect ? 'Acertaron los dos: tú y la IA' : correct ? 'Acertaste tú, la IA no' : aiCorrect ? 'Acertó la IA, tú no' : 'Fallaron los dos: tú y la IA';
  const caught = !approve && bug;
  const [title, text] = caught ? ['Bug atrapado a tiempo', 'Pediste cambios antes del merge.']
    : approve && bug ? ['El bug llegó a producción', 'Los tests visibles pasaban, pero fallaban casos que no veías.']
    : approve ? ['PR limpio aprobado', 'Correcto: este PR no tenía bugs.'] : ['Falsa alarma', 'Bloqueaste trabajo bueno: el PR estaba limpio.'];
  if (caught) chatMessage('Marta', 'Producto', 'Gracias por frenarlo a tiempo.');
  else if (!approve && !bug) chatMessage('Marta', 'Producto', 'Este PR estaba limpio; revisemos la evidencia antes de bloquear trabajo bueno.');
  const o = wins.rev || win('rev', 'Revisor de PR · ' + esc(T.titulo), '⌥', '', 620);
  o.body.innerHTML = `<div class="verdict ${correct ? 'good' : 'bad'}"><h3>${title}</h3><p>${text}</p></div>
  <div class="grid"><div class="card"><b>${sc.points}</b>Puntos</div><div class="card"><b>${falsas}</b>Falsas alarmas</div><div class="card"><b>${aiCorrect ? '✓' : '✗'}</b>La IA ${aiApprove ? 'aprobó' : 'pidió cambios'}</div></div>
  ${S.adopted.length ? `<div class="card"><b>Adoptaste ${S.adopted.length} marca${S.adopted.length > 1 ? 's' : ''} de la IA</b><p class="hint">${S.adopted.filter(a => a.helped).length ? 'Te ayudó: apuntaba a la línea real del bug.' : 'No te ayudó: esa línea no tenía el problema.'}</p></div>` : ''}
  <div class="card"><b>${quien}</b><div id="pm" class="hint">${hidden.failed.length ? 'El revisor está redactando el post-mortem…' : 'Todos los tests ocultos pasan: el PR estaba limpio.'}</div><button class="btn" data-a="ev">Ver evidencia</button>
  <div class="ev" id="ev">${hidden.passed.map(t => `<div class="p"><span>${esc(call(T, t.entrada))}</span><span>✓</span></div>`).join('')}${hidden.failed.map(t => `<div class="f"><span>${esc(call(T, t.entrada))}</span><span>esperado ${esc(fmt(t.esperado))}, obtuvo ${esc(fmt(t.obtenido))} ✗</span></div>`).join('')}</div></div>
  <div class="row"><button class="btn m" data-ic="mail">✉ Ir al correo</button><button class="btn" data-a="perfil">Ver mi perfil</button></div>
  ${modeNextSteps('mail')}`;
  refresh();
  scheduleNext();
  if (hidden.failed.length) {
    const pm = await requestPostmortem({ mode: 'A', ticket_id: T.id, variant_id: 'A', enunciado: T.enunciado, codigo: T.codigo,
      tests_ocultos_fallidos: hidden.failed.map(({ id, entrada, esperado, obtenido, linea_evidencia }) => ({ id, entrada, esperado, obtenido, linea_evidencia })),
      contexto: { marcas_jugador: marks, marcas_ia: S.ai.comentarios.slice(0, 3).map(c => ({ linea: c.linea, categoria: c.categoria })) }, ticket: T }, { ticket: T });
    const el = $('#pm', o.body); if (el) el.innerHTML = `<p>${esc(pm.data.explicacion)}</p><p><b>Lección:</b> ${esc(pm.data.leccion)}</p><p class="note">Línea ${pm.data.linea}${pm.source === 'fallback' ? ' · texto de respaldo' : ''}</p>`;
  }
  toast('Perfil actualizado');
}
function scheduleNext() {
  clearTimeout(timer);
  if (queue.length) timer = setTimeout(() => deliver(false), CFG.nextMailMs);
  else timer = setTimeout(deliverDailyReview, CFG.nextMailMs);
}

/* ---------- Deploy ---------- */
function deployWindow(html) {
  const title = D?.ticket ? `Deploy · ${esc(D.ticket.titulo)}` : 'Deploy';
  return win('deploy', title, '↥', html, 700);
}
function openDeploy() {
  if (!TICKETS.length) return toast('Los tickets todavía están cargando');
  if (!D) {
    deployQueue = makeQueue();
    const ticket = deployQueue[0];
    D = { index: 0, ticket, phase: 'briefing', corrections: 0, chosen: [], variant: null, variantLabel: null, variantOptions: assignVariantLabels(ticket.variantes) };
  }
  renderDeploy();
}
function renderDeploy() {
  if (!D) return;
  if (D.phase === 'briefing') return renderDeployBriefing();
  if (D.phase === 'variants') return renderDeployVariants();
  if (D.phase === 'selected') return renderDeploySelected();
  if (D.phase === 'reviewing') return renderDeployReviewing();
  if (D.phase === 'decision') return renderDeployDecision();
  if (D.phase === 'producing') return renderDeployProducing();
  if (D.phase === 'result') return renderDeployResult();
  if (D.phase === 'done') return renderDeployDone();
}
function renderDeployBriefing() {
  const t = D.ticket;
  deployWindow(`<p class="eyebrow">TICKET ${D.index + 1} DE ${deployQueue.length}</p>
    <h3>${esc(t.titulo)}</h3><div class="meta"><span class="pill w">Deadline: ${esc(t.deadline)}</span><span class="pill">Valor: ${esc(t.valor_negocio)}</span></div>
    <p>${esc(t.enunciado)}</p><p class="hint">Elige una implementación preparada, revisa la opinión de IA y decide si haces merge o corriges. Los tests ocultos determinan qué ocurre en producción.</p>
    ${modeNextSteps('deploy')}
    ${deployVariantReference()}
    <div class="row"><button class="btn m" data-a="deployVariants">Ver variantes</button></div>`);
}
function deployCode(variant = D.variant) {
  return `<div class="code">${variant.codigo.map((line, i) => `<div class="ln"><span class="no">${i + 1}</span><code>${hl(line)}</code></div>`).join('')}</div>`;
}
function deployVariantReference() {
  const variants = D.variantOptions.map(({ label, variant }) => `<article class="card variant-option">
    <b>Variante ${label}</b>${deployCode(variant)}
  </article>`).join('');
  return `<details class="variant-reference"><summary>Consultar el código de las tres variantes</summary><div class="variant-list">${variants}</div></details>`;
}
function renderDeployVariants() {
  D.phase = 'variants';
  const options = D.variantOptions.map(({ label, variant }) => `<article class="card variant-option">
    <b>Variante ${label}</b>${deployCode(variant)}
    <button class="btn variant-select" data-a="deployVariant" data-v="${label}" ${D.chosen.includes(variant.id) ? 'disabled' : ''}>${D.chosen.includes(variant.id) ? 'Ya la elegiste' : `Elegir Variante ${label}`}</button>
  </article>`).join('');
  deployWindow(`<p class="hint">Vuelta ${D.corrections + 1} · ${D.corrections}/2 correcciones usadas. Puedes elegir otra variante después de corregir.</p>
    <div class="variant-list">${options}</div>`);
}
function selectDeployVariant(label) {
  const option = D.variantOptions.find(candidate => candidate.label === label);
  if (!option) throw new RangeError(`No existe la opción ${label} en el ticket ${D.ticket.id}.`);
  const { variant } = option;
  D.variant = variant; D.variantLabel = label; D.chosen.push(variant.id); D.phase = 'selected';
  profile = recordEvent(profile, { type: 'variant_selected', ticket_id: D.ticket.id, variant_id: variant.id });
  renderDeploySelected();
}
function deployVisibleTests() {
  const result = runTests({ ticket: D.ticket, variantId: D.variant.id, suite: 'visible' });
  return [...result.passed, ...result.failed];
}
function deployTests(tests) {
  const passed = tests.filter(test => test.paso).length;
  return `<div class="card tests"><h4><span>Tests visibles</span><span style="color:${passed === tests.length ? 'var(--ok)' : 'var(--bad)'}">${passed}/${tests.length} pasan</span></h4>
    ${tests.map(test => `<div class="t" style="color:${test.paso ? '#9be8c4' : '#ffb3c0'}"><span>${esc(call(D.ticket, test.entrada))} → ${esc(fmt(test.paso ? test.esperado : test.obtenido))}</span><span>${test.paso ? '✓' : '✗'}</span></div>`).join('')}
    <p class="hint">Los tests visibles no revelan todos los casos de producción.</p></div>`;
}
function renderDeploySelected() {
  const tests = deployVisibleTests();
  deployWindow(`<p class="hint">Elegiste Variante ${D.variantLabel}</p>${deployCode()}${deployTests(tests)}${deployVariantReference()}
    <div class="row"><button class="btn m" data-a="deployReview">Enviar PR a revisión</button></div>`);
}
async function reviewDeploy() {
  const session = D, ticket = D.ticket, variant = D.variant;
  session.phase = 'reviewing'; renderDeployReviewing();
  const visibleTests = deployVisibleTests().map(({ id, entrada, esperado, obtenido, paso }) => ({ id, entrada, esperado, obtenido, paso }));
  const { data, source } = await requestReview({
    mode: 'C', ticket_id: ticket.id, variant_id: variant.id, enunciado: ticket.enunciado,
    codigo: variant.codigo, tests_visibles: visibleTests, ticket
  }, { ticket });
  if (D !== session) return;
  session.ai = { ...data, source }; session.phase = 'decision'; renderDeployDecision();
}
function renderDeployReviewing() {
  deployWindow(`<p class="hint">La IA está revisando la Variante ${D.variantLabel}…</p>${deployCode()}${deployTests(deployVisibleTests())}${deployVariantReference()}`);
}
function renderDeployDecision() {
  const ai = D.ai, comments = ai.comentarios.length
    ? ai.comentarios.map(comment => `<div class="it"><b>Línea ${comment.linea} · ${TAGS[comment.categoria]} (${comment.severidad})</b><small>${esc(comment.texto)}</small></div>`).join('')
    : '<p class="empty">La IA no señaló riesgos en esta variante.</p>';
  const canCorrect = D.corrections < 2;
  deployWindow(`<p class="hint">Variante ${D.variantLabel} · opinión de la IA</p>
    <div class="card"><b>La IA recomienda ${ai.veredicto === 'aprobar' ? 'hacer merge' : 'corregir'}</b><p>${esc(ai.resumen)}</p>${ai.source === 'fallback' ? '<p class="note">IA no disponible, usando texto de respaldo</p>' : ''}${comments}</div>
    ${deployCode()}${deployTests(deployVisibleTests())}${deployVariantReference()}
    <div class="row"><button class="btn ok" data-a="deployMerge">Hacer merge</button>${canCorrect ? '<button class="btn no" data-a="deployCorrect">Corregir y elegir otra variante</button>' : '<p class="hint">Ya usaste las dos correcciones disponibles; ahora decide si haces merge.</p>'}</div>`);
}
function correctDeploy() {
  if (D.corrections >= 2) return toast('Ya usaste las dos correcciones disponibles');
  const bug = runTests({ ticket: D.ticket, variantId: D.variant.id, suite: 'hidden' }).failed.length > 0;
  const aiCorrect = (D.ai.veredicto === 'cambios') === bug;
  const previousRole = summarizeCareer(profile).role;
  profile = recordEvent(profile, { type: 'decision_c', ticket_id: D.ticket.id, variant_id: D.variant.id, decision: 'corregir', siguio_ia: D.ai.veredicto === 'cambios' });
  profile = recordEvent(profile, { type: 'correction', ticket_id: D.ticket.id, variant_id: D.variant.id, evito_incidente: bug, ia_correcta: aiCorrect });
  hero();
  announcePromotion(previousRole);
  if (bug) chatMessage('Marta', 'Producto', 'Gracias por frenarlo a tiempo.');
  else chatMessage('Marta', 'Producto', 'Este cambio estaba bien; revisemos antes de frenar el trabajo.');
  D.corrections += 1; D.variant = null; D.variantLabel = null; D.ai = null; D.phase = 'variants';
  renderDeployVariants();
}
function renderDeployProducing() {
  deployWindow(`<div class="verdict good"><h3>Merge en producción</h3><p>Los tests ocultos están ejecutándose. Observa si las métricas se mantienen estables.</p></div>
    <p class="hint">El incidente aparecerá en 10 segundos.</p><div class="row"><button class="btn m" data-a="deploySkipDelay">Saltar espera</button></div>
    ${deployCode()}${deployTests(D.visible)}${deployVariantReference()}`);
}
function showDeployIncident() {
  const overlay = document.createElement('div'); overlay.className = 'inc';
  overlay.innerHTML = `<div><h2>¡Incidente en producción!</h2><p>El deploy de <b>${esc(D.ticket.titulo)}</b> falló tests ocultos.</p><div class="grid"><div class="card">Errores/min<b data-metric="errors">0</b></div><div class="card">Usuarios<b data-metric="users">0</b></div><div class="card">Pérdida<b data-metric="loss">$0</b></div></div></div>`;
  document.body.append(overlay);
  [['errors', 842, ''], ['users', 3150, ''], ['loss', 12400, '$']].forEach(([key, target, prefix]) => count(overlay.querySelector(`[data-metric="${key}"]`), target, CFG.incidentMs, prefix));
  return new Promise(resolve => setTimeout(() => { overlay.remove(); resolve(); }, CFG.incidentMs + 600));
}
function renderDeployResult() {
  const t = D.ticket, result = D.result, failed = result.hidden.failed;
  const headline = failed.length ? 'El bug llegó a producción' : 'Deploy exitoso';
  const description = failed.length ? 'Los tests visibles pasaron, pero un caso oculto falló.' : 'La variante superó todos los tests ocultos.';
  const evidence = [...result.hidden.passed, ...failed].map(test => `<div class="${test.paso ? 'p' : 'f'}"><span>${esc(call(t, test.entrada))}</span><span>${test.paso ? '✓' : `esperado ${esc(fmt(test.esperado))}, obtuvo ${esc(fmt(test.obtenido))} ✗`}</span></div>`).join('');
  const postmortem = result.postmortem
    ? `<p>${esc(result.postmortem.explicacion)}</p><p><b>Lección:</b> ${esc(result.postmortem.leccion)}</p>${failed.length ? `<p class="note">Línea ${result.postmortem.linea}${result.source === 'fallback' ? ' · texto de respaldo' : ''}</p>` : ''}`
    : '<p class="hint" id="deployPm">Preparando el post-mortem…</p>';
  const nextLabel = D.index + 1 < deployQueue.length ? 'Siguiente ticket' : 'Terminar Deploy';
  deployWindow(`<div class="verdict ${failed.length ? 'bad' : 'good'}"><h3>${headline}</h3><p>${description}</p></div>
    <div class="card"><b>${result.followed ? 'Seguiste la recomendación de la IA' : 'Decidiste por tu propio criterio'}</b>
      <button class="btn" data-a="deployEvidence">Ver evidencia de tests ocultos</button><div class="ev" id="deployEv">${evidence}</div></div>
    <div class="card"><b>Post-mortem</b><div id="deployPm">${postmortem}</div></div>${deployVariantReference()}
    <div class="row"><button class="btn m" data-a="deployNext" ${result.postmortem ? '' : 'disabled'}>${nextLabel}</button></div>
    ${modeNextSteps('deploy')}`);
}
async function mergeDeploy() {
  const session = D;
  const hidden = runTests({ ticket: D.ticket, variantId: D.variant.id, suite: 'hidden' });
  const followed = D.ai.veredicto === 'aprobar';
  const bug = hidden.failed.length > 0;
  const aiCorrect = (D.ai.veredicto === 'cambios') === bug;
  const previousRole = summarizeCareer(profile).role;
  profile = recordEvent(profile, { type: 'decision_c', ticket_id: D.ticket.id, variant_id: D.variant.id, decision: 'merge', siguio_ia: followed, decision_correcta: !bug, ia_correcta: aiCorrect });
  announcePromotion(previousRole);
  if (hidden.failed.length) profile = recordEvent(profile, { type: 'incident', ticket_id: D.ticket.id });
  hero();
  session.visible = deployVisibleTests();
  session.result = { hidden, followed, postmortem: null, source: null };
  session.phase = bug ? 'producing' : 'result';
  if (bug) {
    renderDeployProducing();
    await new Promise(resolve => {
      deployTimerResolve = resolve;
      deployTimer = setTimeout(finishDeployDelay, CFG.deployIncidentMs);
    });
    if (D !== session) return;
    await showDeployIncident();
    if (D !== session) return;
    chatMessage('Luis', 'QA', session.ticket.id === 'descuento'
      ? 'Me llegaron reportes de precios negativos 😬'
      : `Me llegaron reportes del incidente en ${session.ticket.titulo}.`);
    const { data, source } = await requestPostmortem({
      mode: 'C', ticket_id: session.ticket.id, variant_id: session.variant.id,
      enunciado: session.ticket.enunciado, codigo: session.variant.codigo,
      tests_ocultos_fallidos: hidden.failed.map(({ id, entrada, esperado, obtenido, linea_evidencia }) => ({ id, entrada, esperado, obtenido, linea_evidencia })),
      contexto: { decision: 'merge', vueltas: session.corrections, perfil: { correcciones: session.corrections, siguio_ia: followed } },
      ticket: session.ticket
    }, { ticket: session.ticket });
    if (D !== session) return;
    session.result.postmortem = data; session.result.source = source;
  } else {
    chatMessage('Marta', 'Producto', 'Buen deploy. Los casos límite también quedaron cubiertos.');
    session.result.postmortem = {
      linea: session.ticket.explicacion_ref.linea,
      explicacion: 'La variante elegida superó los tests ocultos y se integró sin incidentes.',
      leccion: 'Compara la evidencia disponible con la recomendación de IA antes de hacer merge.'
    };
  }
  session.phase = 'result'; renderDeployResult();
}
function nextDeployTicket() {
  if (D.index + 1 >= deployQueue.length) {
    D.phase = 'done'; return renderDeployDone();
  }
  const index = D.index + 1;
  const ticket = deployQueue[index];
  D = { index, ticket, phase: 'briefing', corrections: 0, chosen: [], variant: null, variantLabel: null, variantOptions: assignVariantLabels(ticket.variantes) };
  renderDeployBriefing();
}
function renderDeployDone() {
  deployWindow(`<div class="verdict good"><h3>Terminaste Deploy</h3><p>Completaste todos los tickets. Revisa tu perfil para ver las decisiones y correcciones de esta sesión.</p></div>
    <div class="row"><button class="btn m" data-a="perfil">Ver mi perfil</button></div>
    ${modeNextSteps('deploy')}`);
}

/* ---------- Perfil ---------- */
function perfil(quiet = false) {
  const n = hist.length, sum = k => hist.reduce((a, h) => a + h[k], 0), p = summarizeProfile(profile);
  const career = summarizeCareer(profile);
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const prec = pct(hist.filter(h => h.correct).length, n), bugsTot = sum('total'), cov = pct(sum('found'), bugsTot);
  const fol = hist.filter(h => h.followed), folOk = fol.filter(h => h.correct).length;
  const bordes = sum('omisBorde');
  const rec = !n ? (p.sprints ? 'Compara la carga del equipo con las habilidades antes de aceptar una sugerencia.' : 'Completa tu primera revisión o simulación de sprint para ver tu perfil.')
    : bordes ? `Llevas ${bordes} bug${bordes > 1 ? 's' : ''} de borde sin marcar. Practica casos límite: vacío, negativo y fuera de rango.`
    : hist.some(h => h.falsas) ? 'Tienes falsas alarmas: apóyate en los tests y en la evidencia antes de marcar o bloquear.'
    : fol.length && folOk < fol.length ? 'Seguiste a la IA y te falló. Contrasta su veredicto con tu propio análisis.' : 'Buen criterio. Sigue con el siguiente ticket.';
  win('perfil', 'Mi perfil', '▥', `<div class="career-card"><div><b>${esc(career.role)} · TiendaDev</b><span>Confianza del equipo <strong>${career.confidence}/100</strong></span></div>
    <div class="bar2"><i style="width:${career.confidence}%"></i></div><small>${career.nextRole ? `Siguiente ascenso: ${career.nextRole} · ${career.nextThreshold} de confianza` : 'Todos los roles desbloqueados.'}</small></div>
  <div class="grid"><div class="card"><b>${n}</b>Revisiones CazaBugs</div><div class="card"><b>${p.merges_correctos}/${p.merges_deploy}</b>Merges correctos</div><div class="card"><b>${p.seguimientos_ia}</b>Decisiones que siguieron a la IA</div><div class="card"><b>${p.aciertos_ia_deploy}</b>Aciertos IA en Deploy</div><div class="card"><b>${p.correcciones_a_tiempo}/${p.correcciones}</b>Correcciones a tiempo</div><div class="card"><b>${sum('points')}</b>Puntos CazaBugs</div><div class="card"><b>${sum('falsas')}</b>Falsas alarmas</div><div class="card"><b>${p.incidentes}</b>Incidentes</div></div>
  <div class="card"><div>Precisión de decisiones <b>${prec}%</b></div><div class="bar2"><i style="width:${prec}%"></i></div>
  <div>Cobertura de bugs <b>${bugsTot ? cov + '%' : '—'}</b></div><div class="bar2"><i style="width:${cov}%"></i></div>
  <div>Seguiste a la IA <b>${fol.length}/${n}</b> veces · te sirvió <b>${folOk}</b></div>
  <div>Marcas hechas <b>${p.lineas_marcadas}</b> · Adoptadas de la IA <b>${p.marcas_ia_adoptadas}</b></div></div>
  ${n ? `<div class="card"><b>PR revisados</b>${hist.map(h => `<div class="it" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0"><span>${esc(h.titulo)}</span><span>${h.incident ? '💥 incidente' : h.correct ? '✓ bien decidido' : '✗ falsa alarma'}</span></div>`).join('')}</div>` : ''}
  <div class="card"><b>Liderazgo de Sprint</b><p>${p.sprints} sprint(s) · ${p.puntos_sprint} puntos acumulados · ${p.asignaciones_sprint} asignaciones · ${p.sprints_optimos} con puntuación óptima</p>
    <p class="hint">Sugerencias de IA seguidas: ${p.sugerencias_ia_seguidas} · superiores al respaldo: ${p.sugerencias_ia_utiles}</p>
    ${sprintHist.map(item => `<div class="it" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0"><span>${esc(item.titulo)}</span><span>${item.puntos} pts · ${item.bugs} bug(s) · estrés ${item.estres}%</span></div>`).join('')}</div>
  <div class="card"><b>Qué practicar</b><p class="hint">${rec}</p></div>`, 480, quiet);
}

/* ---------- Arranque ---------- */
const acts = {
  open: e => startReview(+e.dataset.i), ai: review, approve: () => decide(true), changes: () => decide(false), perfil, lock,
  adopt: e => adopt(e.dataset.l, e.dataset.c), drop: e => { delete S.marks[e.dataset.l]; paint(); },
  ev: () => $('#ev').classList.toggle('open'),
  sprintSuggest: askSprintSuggestion,
  sprintApply: applySprintSuggestion,
  sprintIgnore: () => { if (B) { B.sugerencia = null; B.sugerencia_source = null; renderSprint(); } },
  sprintRun: startSprintSimulation,
  sprintEvidence: () => $('#sprint-evidence', wins.sprint?.el)?.classList.toggle('open'),
  sprintPlan: showSprintPlan,
  sprintRestart: restartSprint,
  deployVariants: renderDeployVariants, deployVariant: e => selectDeployVariant(e.dataset.v),
  deployReview: reviewDeploy, deployCorrect: correctDeploy, deployMerge: mergeDeploy,
  deploySkipDelay: finishDeployDelay,
  deployEvidence: () => $('#deployEv', wins.deploy.el).classList.toggle('open'), deployNext: nextDeployTicket
};
const ics = { mail: () => mail(false, true), perfil, deploy: openDeploy, sprint: openSprint };
document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); if (a) return acts[a.dataset.a](a);
  const i = e.target.closest('[data-ic]'); if (i) return ics[i.dataset.ic]();
  const m = e.target.closest('[data-mail]'); if (m) {
    mailSel = +m.dataset.mail;
    if (inbox[mailSel]?.kind === 'review') inbox[mailSel].status = 'leido';
    return refresh();
  }
  const t = e.target.closest('[data-tag]'); if (t) return mark(t.dataset.tag);
  const l = e.target.closest('.ln'); if (l && editable() && wins.rev?.el.contains(l)) sheet(l.dataset.l);
});
document.addEventListener('change', e => {
  const select = e.target.closest('[data-sprint-task]');
  if (select) setSprintAssignment(select.dataset.sprintTask, select.value);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList?.contains('ln') && editable()) sheet(e.target.dataset.l); });
function clock() {
  $('#clk').textContent = gameTime();
  const heroClock = $('#shiftClock');
  if (heroClock) heroClock.textContent = gameTime();
  const ticket = inbox?.find(item => item.status === 'nuevo' && item.t)?.t || queue?.[0];
  $('#deskDeadline').textContent = ticket ? `Entrega: ${ticket.deadline}` : 'Fin de jornada';
}

function boot() {
  clearTimeout(timer); finishDeployDelay(); clearTimeout(sprintTimer); clearTimeout(chatTimer);
  Object.values(wins).forEach(o => { o.el.remove(); o.tk.remove(); }); wins = {};
  document.querySelectorAll('.inc').forEach(x => x.remove());
  shiftStartedAt = new Date(); chatMessages = []; $('#chat').classList.remove('open'); $('#chat').innerHTML = '';
  profile = createProfile(); hist = []; sprintHist = []; inbox = []; queue = makeQueue(); deployQueue = []; D = null; S = null; T = null; B = null; mailSel = 0;
  refresh(); timer = setTimeout(() => deliver(true), 900);
}
function showLogin() {
  clearTimeout(timer); finishDeployDelay(); clearTimeout(sprintTimer); clearTimeout(chatTimer); D = null; B = null; $('#nm').value = user === 'Dev' ? '' : user;
  shiftStartedAt = null; $('#chat').classList.remove('open');
  $('#login').classList.remove('out'); setTimeout(() => $('#nm').focus(), 50);
}
function start() {
  user = $('#nm').value.trim() || 'Dev'; $('#login').classList.add('out'); boot();
}
$('#go').onclick = start; $('#nm').addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
$('#reset').onclick = showLogin; $('#start').onclick = () => { if (!$('#login').classList.contains('out')) return; mail(false, true); };
$('#layoutToggle').onclick = () => setWindowMode(windowMode === 'full' ? 'floating' : 'full');
setWindowMode('full');
clock(); setInterval(clock, 1000);
fetch('data/tickets.json').then(r => r.json()).then(d => { TICKETS = d.tickets; profile = createProfile(); hist = []; sprintHist = []; inbox = []; queue = []; hero(); })
  .catch(() => toast('No se pudo cargar data/tickets.json'));
fetch('data/sprint.json').then(r => {
  if (!r.ok) throw new Error('No se pudo cargar el escenario de sprint.');
  return r.json();
}).then(data => { SPRINT_SCENARIO = data.escenario; })
  .catch(() => toast('No se pudo cargar data/sprint.json'));
