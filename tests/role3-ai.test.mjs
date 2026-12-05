import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import worker from "../worker/index.js";
import {
  requestAssignmentSuggestion,
  requestPostmortem,
  requestReview,
  requestSprintRetrospective
} from "../js/ai/client.js";
import {
  validateAssignmentSuggestion,
  validatePostmortem,
  validateReview,
  validateSprintRetrospective
} from "../js/ai/validate.js";
import { calculateSprint } from "../js/engine/sprint.js";

const ticket = {
  codigo: ["function applyDiscount(price, pct) {", "  return price - (price * pct) / 100;", "}"],
  comentarios_respaldo: [
    { variant_id: "A", comentarios: [], veredicto: "cambios", resumen: "Revisa los límites del porcentaje." },
  ],
  explicacion_ref: {
    linea: 2,
    explicacion: "El porcentaje no se limita y la operación puede producir un precio negativo.",
    leccion: "Prueba límites y valores fuera del intervalo habitual antes de aprobar.",
  },
};

const reviewInput = {
  mode: "A",
  ticket_id: "descuento",
  variant_id: "A",
  enunciado: "Revisar el cálculo del descuento.",
  codigo: ticket.codigo,
  tests_visibles: [{
    id: "v1",
    entrada: [100, 10],
    esperado: { tipo: "numero", valor: 90 },
    obtenido: { tipo: "numero", valor: 90 },
    paso: true,
  }],
};
const sprintScenario = JSON.parse(
  await readFile(new URL("../data/sprint.json", import.meta.url), "utf8")
).escenario;
const assignmentInput = {
  mode: "B",
  scenario_id: sprintScenario.id,
  dias_sprint: sprintScenario.duracion_dias,
  ritmo_base: sprintScenario.ritmo_base,
  umbral_bug: sprintScenario.umbral_bug,
  desarrolladores: sprintScenario.desarrolladores.map(({ id, rol, nivel, carga, dependencia_ia, habilidades }) =>
    ({ id, rol, nivel, carga, dependencia_ia, habilidades })),
  tareas: sprintScenario.tareas.map(({ id, titulo, descripcion, requisitos, horas, prioridad, deadline_dias, dificultad }) =>
    ({ id, titulo, descripcion, requisitos, horas, prioridad, deadline_dias, dificultad }))
};
const sprintResult = calculateSprint(sprintScenario, sprintScenario.sugerencia_respaldo.asignaciones);
const retrospectiveInput = {
  mode: "B",
  scenario_id: sprintScenario.id,
  resultado: {
    puntos: sprintResult.totales.puntos,
    optimo_puntos: 9.252,
    asignaciones: sprintResult.tareas.map(({ factores, ...task }) => task)
  },
  factores: sprintResult.factores
};

test("review rejects extra properties and citations outside the ticket", () => {
  assert.throws(() => validateReview({
    comentarios: [{ linea: 4, categoria: "borde", severidad: "media", texto: "Revisar." }],
    veredicto: "cambios",
    resumen: "Resumen válido.",
  }, ticket.codigo.length), /no existe/);

  assert.throws(() => validateReview({
    comentarios: [],
    veredicto: "aprobar",
    resumen: "Resumen válido.",
    extra: true,
  }, ticket.codigo.length), /esquema/);
});

test("postmortem only accepts a line in failed-test evidence", () => {
  const failedTests = [{ linea_evidencia: [2] }];
  assert.throws(() => validatePostmortem({
    linea: 1,
    explicacion: "Explicación.",
    leccion: "Lección.",
  }, failedTests), /evidencia/);
  assert.deepEqual(validatePostmortem({
    linea: 2,
    explicacion: "Explicación.",
    leccion: "Lección.",
  }, failedTests).linea, 2);
});

test("sprint AI validators enforce unique assignments and engine-grounded citations", () => {
  assert.throws(() => validateAssignmentSuggestion({
    asignaciones: [
      { tarea_id: "a", desarrollador_id: "x" },
      { tarea_id: "b", desarrollador_id: "x" }
    ],
    justificacion: "Propuesta."
  }, ["a", "b"], ["x", "y"]), /una sola vez/);

  assert.throws(() => validateSprintRetrospective({
    explicacion: "Hay un retraso.",
    factores_citados: ["factor-inventado"]
  }, ["factor-real"]), /no reportó/);
});

test("Worker preflight returns the configured CORS origin", async () => {
  const response = await worker.fetch(new Request("https://worker.test/review", {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:8000" },
  }), { ALLOWED_ORIGINS: "http://localhost:8000" });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
  assert.equal(response.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");

  const sprintResponse = await worker.fetch(new Request("https://worker.test/assignment", {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:8000" }
  }), { ALLOWED_ORIGINS: "http://localhost:8000" });
  assert.equal(sprintResponse.status, 204);
  assert.equal(sprintResponse.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
});

test("Worker uses OpenRouter and validates provider JSON while keeping CORS", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const result = {
    comentarios: [{ linea: 2, categoria: "borde", severidad: "media", texto: "Comprueba los límites." }],
    veredicto: "cambios",
    resumen: "Faltan pruebas para los límites.",
  };
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(result) } }],
    }), { status: 200 });
  };

  try {
    const response = await worker.fetch(new Request("https://worker.test/review", {
      method: "POST",
      headers: {
        Origin: "http://localhost:8000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(reviewInput),
    }), {
      ALLOWED_ORIGINS: "http://localhost:8000",
      OPENROUTER_API_KEY: "test-openrouter-key",
      OPENROUTER_MODEL: "meta-llama/llama-3.3-70b-instruct",
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
    assert.deepEqual(await response.json(), result);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(calls[0].options.headers.Authorization, "Bearer test-openrouter-key");
    const requestBody = JSON.parse(calls[0].options.body);
    assert.equal(requestBody.model, "meta-llama/llama-3.3-70b-instruct");
    assert.deepEqual(requestBody.response_format, { type: "json_object" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker retries OpenRouter once after a failed response", async () => {
  const originalFetch = globalThis.fetch;
  const result = { comentarios: [], veredicto: "aprobar", resumen: "No se detectaron problemas." };
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) return new Response("", { status: 503 });
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(result) } }],
    }), { status: 200 });
  };

  try {
    const response = await worker.fetch(new Request("https://worker.test/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reviewInput),
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });

    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((url) => url === "https://openrouter.ai/api/v1/chat/completions"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker does not call OpenRouter when its API key is missing", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("", { status: 500 });
  };

  try {
    const response = await worker.fetch(new Request("https://worker.test/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reviewInput),
    }), {});

    assert.equal(response.status, 502);
    assert.equal((await response.json()).error.code, "AI_UNAVAILABLE");
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker serves a postmortem only for cited failed-test evidence", async () => {
  const originalFetch = globalThis.fetch;
  const result = {
    linea: 2,
    explicacion: "El cálculo permite que el precio quede por debajo de cero.",
    leccion: "Incluye valores límite en las pruebas.",
  };
  const postmortemInput = {
    mode: "A",
    ticket_id: "descuento",
    variant_id: "A",
    enunciado: "Revisar el cálculo del descuento.",
    codigo: ticket.codigo,
    tests_ocultos_fallidos: [{
      id: "h1",
      entrada: [100, 150],
      esperado: { tipo: "numero", valor: 0 },
      obtenido: { tipo: "numero", valor: -50 },
      linea_evidencia: [2],
    }],
    contexto: { marcas_jugador: [], marcas_ia: [] },
  };
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(result) } }],
  }), { status: 200 });

  try {
    const response = await worker.fetch(new Request("https://worker.test/postmortem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(postmortemInput),
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), result);

    const invalidResponse = await worker.fetch(new Request("https://worker.test/postmortem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...postmortemInput,
        tests_ocultos_fallidos: [{
          ...postmortemInput.tests_ocultos_fallidos[0],
          linea_evidencia: [99],
        }],
      }),
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(invalidResponse.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker serves strict sprint assignments and rejects duplicate developers", async () => {
  const originalFetch = globalThis.fetch;
  const suggestion = {
    asignaciones: [
      { tarea_id: "checkout-seguro", desarrollador_id: "ana" },
      { tarea_id: "pagina-campana", desarrollador_id: "carla" },
      { tarea_id: "reporte-conversion", desarrollador_id: "bruno" }
    ],
    justificacion: "La experiencia y carga equilibran los plazos."
  };
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(suggestion) } }]
  }), { status: 200 });

  try {
    const response = await worker.fetch(new Request("https://worker.test/assignment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(assignmentInput)
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), suggestion);

    const invalid = {
      ...assignmentInput,
      desarrolladores: assignmentInput.desarrolladores.map((developer, index) =>
        index === 1 ? { ...developer, id: "ana" } : developer)
    };
    const invalidResponse = await worker.fetch(new Request("https://worker.test/assignment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invalid)
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(invalidResponse.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker only returns retrospective citations from supplied engine factors", async () => {
  const originalFetch = globalThis.fetch;
  const retrospective = {
    explicacion: "La asignación del checkout quedó por debajo del nivel que exige la tarea.",
    factores_citados: ["checkout-seguro:nivel"]
  };
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(retrospective) } }]
  }), { status: 200 });

  try {
    const response = await worker.fetch(new Request("https://worker.test/retrospective", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(retrospectiveInput)
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), retrospective);

    const badOutput = {
      explicacion: "Factores reportados.",
      factores_citados: ["inventado"]
    };
    globalThis.fetch = async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(badOutput) } }]
    }), { status: 200 });
    const invalidResponse = await worker.fetch(new Request("https://worker.test/retrospective", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(retrospectiveInput)
    }), { OPENROUTER_API_KEY: "test-openrouter-key" });
    assert.equal(invalidResponse.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("client returns validated ticket copy when Worker URL is not configured", async () => {
  const previousUrl = globalThis.DEVQUEST_WORKER_URL;
  delete globalThis.DEVQUEST_WORKER_URL;
  try {
    const result = await requestReview({ ...reviewInput, ticket });
    assert.equal(result.source, "fallback");
    assert.equal(result.data.resumen, "Revisa los límites del porcentaje.");
  } finally {
    if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
    else globalThis.DEVQUEST_WORKER_URL = previousUrl;
  }
});

test("client validates fallback comments against the selected variant line count", async () => {
  const previousUrl = globalThis.DEVQUEST_WORKER_URL;
  delete globalThis.DEVQUEST_WORKER_URL;
  const variantTicket = {
    codigo: ["function f() {", "  return 0;", "}"],
    comentarios_respaldo: [{
      variant_id: "B",
      comentarios: [{ linea: 4, categoria: "borde", severidad: "media", texto: "Revisa el límite." }],
      veredicto: "cambios",
      resumen: "Falta validar el límite inferior.",
    }],
  };
  try {
    const result = await requestReview({
      mode: "C",
      ticket_id: "descuento",
      variant_id: "B",
      enunciado: "Revisar el límite.",
      codigo: ["function f() {", "  const x = 1;", "  return x;", "}",],
      tests_visibles: [{ id: "v1", entrada: [], esperado: {}, obtenido: {}, paso: true }],
      ticket: variantTicket,
    });
    assert.equal(result.source, "fallback");
    assert.equal(result.data.comentarios[0].linea, 4);
  } finally {
    if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
    else globalThis.DEVQUEST_WORKER_URL = previousUrl;
  }
});

test("client uses fixed postmortem text if Worker URL is not configured", async () => {
  const previousUrl = globalThis.DEVQUEST_WORKER_URL;
  delete globalThis.DEVQUEST_WORKER_URL;
  try {
    const result = await requestPostmortem({
      mode: "A",
      ticket,
      tests_ocultos_fallidos: [{ linea_evidencia: [2] }],
    });

    test("client provides validated fixed sprint responses when Worker URL is not configured", async () => {
      const previousUrl = globalThis.DEVQUEST_WORKER_URL;
      delete globalThis.DEVQUEST_WORKER_URL;
      try {
        const suggestion = await requestAssignmentSuggestion(assignmentInput, { scenario: sprintScenario });
        assert.equal(suggestion.source, "fallback");
        assert.deepEqual(suggestion.data, sprintScenario.sugerencia_respaldo);

        const retrospective = await requestSprintRetrospective(retrospectiveInput, { scenario: sprintScenario });
        assert.equal(retrospective.source, "fallback");
        assert.equal(retrospective.data.explicacion, sprintScenario.retrospectiva_respaldo);
        assert.deepEqual(retrospective.data.factores_citados, retrospectiveInput.factores.map(({ id }) => id));
      } finally {
        if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
        else globalThis.DEVQUEST_WORKER_URL = previousUrl;
      }
    });

    test("client falls back when sprint Worker output is malformed", async () => {
      const previousUrl = globalThis.DEVQUEST_WORKER_URL;
      const originalFetch = globalThis.fetch;
      globalThis.DEVQUEST_WORKER_URL = "https://worker.test";
      globalThis.fetch = async (url) => new Response(JSON.stringify(
        String(url).endsWith("/assignment")
          ? {
            asignaciones: assignmentInput.tareas.map((task) => ({
              tarea_id: task.id,
              desarrollador_id: "ana"
            })),
            justificacion: "Propuesta no válida."
          }
          : { explicacion: "Cita un factor inexistente.", factores_citados: ["inventado"] }
      ), { status: 200 });

      try {
        const suggestion = await requestAssignmentSuggestion(assignmentInput, { scenario: sprintScenario });
        assert.equal(suggestion.source, "fallback");
        assert.deepEqual(suggestion.data, sprintScenario.sugerencia_respaldo);

        const retrospective = await requestSprintRetrospective(retrospectiveInput, { scenario: sprintScenario });
        assert.equal(retrospective.source, "fallback");
        assert.equal(retrospective.data.explicacion, sprintScenario.retrospectiva_respaldo);
      } finally {
        globalThis.fetch = originalFetch;
        if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
        else globalThis.DEVQUEST_WORKER_URL = previousUrl;
      }
    });
    assert.equal(result.source, "fallback");
    assert.equal(result.data.linea, 2);
    assert.equal(result.data.explicacion, ticket.explicacion_ref.explicacion);
  } finally {
    if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
    else globalThis.DEVQUEST_WORKER_URL = previousUrl;
  }
});

test("client falls back to failed-test evidence for Deploy postmortems", async () => {
  const previousUrl = globalThis.DEVQUEST_WORKER_URL;
  delete globalThis.DEVQUEST_WORKER_URL;
  const deployTicket = {
    ...ticket,
    explicacion_ref: { ...ticket.explicacion_ref, linea: null },
  };
  try {
    const result = await requestPostmortem({
      mode: "C",
      ticket: deployTicket,
      ticket_id: "descuento",
      variant_id: "C",
      tests_ocultos_fallidos: [{ linea_evidencia: [2] }],
      contexto: {
        decision: "merge",
        vueltas: 1,
        perfil: { correcciones: 1, siguio_ia: false },
      },
    });
    assert.equal(result.source, "fallback");
    assert.equal(result.data.linea, 2);
  } finally {
    if (previousUrl === undefined) delete globalThis.DEVQUEST_WORKER_URL;
    else globalThis.DEVQUEST_WORKER_URL = previousUrl;
  }
});
