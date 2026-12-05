const CATEGORIES = new Set(["borde", "seguridad", "rendimiento", "logica", "estilo"]);
const SEVERITIES = new Set(["baja", "media", "alta"]);

function hasExactKeys(value, keys) {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key));
}

function assertText(value, label, maxLength) {
  if (typeof value !== "string" || value.length < 1 || value.length > maxLength) {
    throw new TypeError(`${label} debe tener entre 1 y ${maxLength} caracteres.`);
  }
}

export function validateReview(value, lineCount) {
  if (!hasExactKeys(value, ["comentarios", "veredicto", "resumen"])) {
    throw new TypeError("La revisión no cumple el esquema JSON esperado.");
  }
  if (!Number.isInteger(lineCount) || lineCount < 1) {
    throw new TypeError("El ticket no contiene un número de líneas válido.");
  }
  if (!Array.isArray(value.comentarios) || value.comentarios.length > 30) {
    throw new TypeError("La lista de comentarios no es válida.");
  }
  if (value.veredicto !== "aprobar" && value.veredicto !== "cambios") {
    throw new TypeError("El veredicto no es válido.");
  }
  assertText(value.resumen, "El resumen", 500);

  for (const comment of value.comentarios) {
    if (!hasExactKeys(comment, ["linea", "categoria", "severidad", "texto"])) {
      throw new TypeError("Un comentario no cumple el esquema JSON esperado.");
    }
    if (!Number.isInteger(comment.linea) || comment.linea < 1 || comment.linea > lineCount) {
      throw new TypeError("Un comentario cita una línea que no existe en el ticket.");
    }
    if (!CATEGORIES.has(comment.categoria) || !SEVERITIES.has(comment.severidad)) {
      throw new TypeError("Un comentario contiene una categoría o severidad inválida.");
    }
    assertText(comment.texto, "El comentario", 500);
  }
  return value;
}

export function validatePostmortem(value, failedTests) {
  if (!hasExactKeys(value, ["linea", "explicacion", "leccion"])) {
    throw new TypeError("El post-mortem no cumple el esquema JSON esperado.");
  }
  if (!Array.isArray(failedTests) || failedTests.length === 0) {
    throw new TypeError("El post-mortem requiere tests ocultos fallidos.");
  }
  const evidenceLines = new Set(
    failedTests.flatMap((test) => Array.isArray(test?.linea_evidencia) ? test.linea_evidencia : []),
  );
  if (!Number.isInteger(value.linea) || !evidenceLines.has(value.linea)) {
    throw new TypeError("El post-mortem debe citar una línea de evidencia de un test fallido.");
  }
  assertText(value.explicacion, "La explicación", 700);
  assertText(value.leccion, "La lección", 700);
  return value;
}
