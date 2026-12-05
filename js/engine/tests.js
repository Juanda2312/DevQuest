const implementations = {
  descuento: {
    A: (price, pct) => price - (price * pct) / 100,
    B: (price, pct) => {
      const boundedPct = Math.min(Math.max(pct, 0), 100);
      return price - (price * boundedPct) / 100;
    },
    C: (price, pct) => Math.max(0, price - (price * pct) / 100)
  }
};

function toExpectedValue(value) {
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? { tipo: "numero", valor: value }
      : { tipo: "no_finito", valor: String(value) };
  }
  if (Array.isArray(value)) return { tipo: "array", valor: value };
  if (typeof value === "string") return { tipo: "texto", valor: value };
  if (typeof value === "boolean") return { tipo: "booleano", valor: value };
  throw new TypeError(`El ejecutor devolvió un valor no soportado: ${typeof value}`);
}

function deepEqual(left, right) {
  if (left === right) return true;
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => deepEqual(value, right[index]));
}

function matchesExpected(actual, expected) {
  if (actual.tipo !== expected.tipo) return false;
  if (actual.tipo === "error") return actual.nombre === expected.nombre;
  return deepEqual(actual.valor, expected.valor);
}

function runCase(executor, testCase) {
  let obtenido;
  try {
    obtenido = toExpectedValue(executor(...testCase.entrada));
  } catch (error) {
    obtenido = {
      tipo: "error",
      nombre: error instanceof Error ? error.name : "Error"
    };
  }

  const result = {
    id: testCase.id,
    entrada: testCase.entrada,
    esperado: testCase.esperado,
    obtenido,
    paso: matchesExpected(obtenido, testCase.esperado),
    linea_evidencia: testCase.linea_evidencia
  };
  return result;
}

/**
 * Runs ticket-authored test data against implementations maintained in this module.
 * The ticket's code snippets are display-only and are never evaluated.
 */
export function runTests({ ticket, variantId, suite }) {
  if (!ticket || typeof ticket.id !== "string") {
    throw new TypeError("Se requiere un ticket válido.");
  }
  if (suite !== "visible" && suite !== "hidden") {
    throw new RangeError(`Suite de tests desconocida: ${suite}`);
  }

  const executor = implementations[ticket.id]?.[variantId];
  if (!executor) {
    throw new RangeError(`No hay implementación para ${ticket.id}/${variantId}.`);
  }

  const testCases = suite === "visible" ? ticket.tests_visibles : ticket.tests_ocultos;
  if (!Array.isArray(testCases)) {
    throw new TypeError(`El ticket ${ticket.id} no contiene la suite ${suite}.`);
  }

  const results = testCases.map((testCase) => runCase(executor, testCase));
  const passed = results.filter((result) => result.paso);
  const failed = results.filter((result) => !result.paso);
  return { passed, failed, allPassed: failed.length === 0 };
}
