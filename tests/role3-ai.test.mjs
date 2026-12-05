import assert from "node:assert/strict";
import test from "node:test";
import worker from "../worker/index.js";
import { requestPostmortem, requestReview } from "../js/ai/client.js";
import { validatePostmortem, validateReview } from "../js/ai/validate.js";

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

test("Worker preflight returns the configured CORS origin", async () => {
  const response = await worker.fetch(new Request("https://worker.test/review", {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:8000" },
  }), { ALLOWED_ORIGINS: "http://localhost:8000" });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
  assert.equal(response.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
});

test("Worker validates provider JSON and keeps CORS on its response", async () => {
  const originalFetch = globalThis.fetch;
  const result = {
    comentarios: [{ linea: 2, categoria: "borde", severidad: "media", texto: "Comprueba los límites." }],
    veredicto: "cambios",
    resumen: "Faltan pruebas para los límites.",
  };
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(result) } }],
  }), { status: 200 });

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
      GROQ_API_KEY: "not-a-real-secret",
      AI_PROVIDER: "groq",
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
    assert.deepEqual(await response.json(), result);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker retries the primary provider once before using the secondary", async () => {
  const originalFetch = globalThis.fetch;
  const result = { comentarios: [], veredicto: "aprobar", resumen: "No se detectaron problemas." };
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes("groq.com")) return new Response("", { status: 503 });
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
    }), { status: 200 });
  };

  try {
    const response = await worker.fetch(new Request("https://worker.test/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reviewInput),
    }), {
      AI_PROVIDER: "groq",
      GROQ_API_KEY: "not-a-real-secret",
      GEMINI_API_KEY: "also-not-a-real-secret",
    });

    assert.equal(response.status, 200);
    assert.equal(calls.length, 3);
    assert.ok(calls[0].includes("groq.com"));
    assert.ok(calls[1].includes("groq.com"));
    assert.ok(calls[2].includes("googleapis.com"));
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
    }), { GROQ_API_KEY: "not-a-real-secret", AI_PROVIDER: "groq" });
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
    }), { GROQ_API_KEY: "not-a-real-secret", AI_PROVIDER: "groq" });
    assert.equal(invalidResponse.status, 400);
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
