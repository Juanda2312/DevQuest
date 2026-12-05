import {
  validateAssignmentSuggestion,
  validatePostmortem,
  validateReview,
  validateSprintRetrospective
} from "./validate.js";

const REQUEST_TIMEOUT_MS = 15_000;

function getWorkerUrl() {
  const configured = globalThis.DEVQUEST_WORKER_URL;
  if (typeof configured !== "string" || configured.trim() === "") return null;
  const url = new URL(configured);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new TypeError("DEVQUEST_WORKER_URL debe ser una URL HTTP(S) válida.");
  }
  return url.href.replace(/\/+$/, "");
}

function ticketFrom(input, options) {
  const ticket = options.ticket || input.ticket;
  if (!ticket || !Array.isArray(ticket.codigo) || ticket.codigo.length === 0) {
    throw new TypeError("Se requiere el ticket local para validar la respuesta y usar su respaldo.");
  }
  return ticket;
}

function fallbackReview(ticket, variantId, lineCount) {
  const entry = ticket.comentarios_respaldo?.find((item) => item.variant_id === variantId);
  if (!entry) throw new TypeError(`El ticket no tiene texto de respaldo para la variante ${variantId}.`);
  return validateReview(
    { comentarios: entry.comentarios, veredicto: entry.veredicto, resumen: entry.resumen },
    lineCount,
  );
}

function fallbackPostmortem(ticket, failedTests) {
  const reference = ticket.explicacion_ref;
  if (!reference || typeof reference.explicacion !== "string" || typeof reference.leccion !== "string") {
    throw new TypeError("El ticket no tiene un post-mortem fijo válido.");
  }
  const evidenceLines = new Set(failedTests.flatMap((test) => test.linea_evidencia || []));
  const linea = reference.linea ?? [...evidenceLines][0];
  return validatePostmortem(
    { linea, explicacion: reference.explicacion, leccion: reference.leccion },
    failedTests,
  );
}

async function postJson(url, body) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`El Worker respondió HTTP ${response.status}.`);
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

function withoutLocalTicket(input) {
  const { ticket: _ticket, ...requestBody } = input;
  return requestBody;
}

export async function requestReview(input, options = {}) {
  const ticket = ticketFrom(input, options);
  if (!Array.isArray(input.codigo) || input.codigo.length === 0) {
    throw new TypeError("Se requiere el código de la variante para validar la respuesta.");
  }
  const lineCount = input.codigo.length;
  const fallback = () => fallbackReview(ticket, input.variant_id, lineCount);
  const requestBody = withoutLocalTicket(input);
  let url;
  try {
    url = getWorkerUrl();
  } catch {
    return { data: fallback(), source: "fallback" };
  }
  if (!url) return { data: fallback(), source: "fallback" };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const value = await postJson(`${url}/review`, requestBody);
      return { data: validateReview(value, lineCount), source: "worker" };
    } catch {
      if (attempt === 1) return { data: fallback(), source: "fallback" };
    }
  }
  return { data: fallback(), source: "fallback" };
}

export async function requestPostmortem(input, options = {}) {
  const ticket = ticketFrom(input, options);
  const failedTests = input.tests_ocultos_fallidos;
  const fallback = () => fallbackPostmortem(ticket, failedTests);
  const requestBody = withoutLocalTicket(input);
  let url;
  try {
    url = getWorkerUrl();
  } catch {
    return { data: fallback(), source: "fallback" };
  }
  if (!url) return { data: fallback(), source: "fallback" };

  try {
    const value = await postJson(`${url}/postmortem`, requestBody);
    return { data: validatePostmortem(value, failedTests), source: "worker" };
  } catch {
    return { data: fallback(), source: "fallback" };
  }
}

function sprintScenario(options) {
  const scenario = options.scenario;
  if (!scenario || !Array.isArray(scenario.tareas) || !Array.isArray(scenario.desarrolladores)) {
    throw new TypeError("Se requiere el escenario local para validar la respuesta y usar su respaldo.");
  }
  return scenario;
}

function fallbackAssignment(scenario) {
  const reference = scenario.sugerencia_respaldo;
  if (!reference || !Array.isArray(reference.asignaciones) || typeof reference.justificacion !== "string") {
    throw new TypeError("El escenario no tiene una sugerencia fija válida.");
  }
  return validateAssignmentSuggestion(
    { asignaciones: reference.asignaciones, justificacion: reference.justificacion },
    scenario.tareas.map(({ id }) => id),
    scenario.desarrolladores.map(({ id }) => id),
  );
}

function assignmentIds(scenario) {
  return {
    tasks: scenario.tareas.map(({ id }) => id),
    developers: scenario.desarrolladores.map(({ id }) => id),
  };
}

export async function requestAssignmentSuggestion(input, options = {}) {
  const scenario = sprintScenario(options);
  const fallback = () => fallbackAssignment(scenario);
  let url;
  try {
    url = getWorkerUrl();
  } catch {
    return { data: fallback(), source: "fallback" };
  }
  if (!url) return { data: fallback(), source: "fallback" };

  const { tasks, developers } = assignmentIds(scenario);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const value = await postJson(`${url}/assignment`, input);
      return {
        data: validateAssignmentSuggestion(value, tasks, developers),
        source: "worker"
      };
    } catch {
      if (attempt === 1) return { data: fallback(), source: "fallback" };
    }
  }
  return { data: fallback(), source: "fallback" };
}

export async function requestSprintRetrospective(input, options = {}) {
  const scenario = sprintScenario(options);
  const factorIds = input.factores.map(({ id }) => id);
  const fallback = () => validateSprintRetrospective(
    {
      explicacion: scenario.retrospectiva_respaldo,
      factores_citados: factorIds
    },
    factorIds,
  );
  let url;
  try {
    url = getWorkerUrl();
  } catch {
    return { data: fallback(), source: "fallback" };
  }
  if (!url) return { data: fallback(), source: "fallback" };

  try {
    const value = await postJson(`${url}/retrospective`, input);
    return {
      data: validateSprintRetrospective(value, factorIds),
      source: "worker"
    };
  } catch {
    return { data: fallback(), source: "fallback" };
  }
}
