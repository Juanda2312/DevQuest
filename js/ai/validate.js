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

export function validateAssignmentSuggestion(value, taskIds, developerIds) {
  if (!hasExactKeys(value, ["asignaciones", "justificacion"])) {
    throw new TypeError("La sugerencia de sprint no cumple el esquema JSON esperado.");
  }
  if (
    !Array.isArray(taskIds) ||
    !Array.isArray(developerIds) ||
    taskIds.length < 2 ||
    taskIds.length !== developerIds.length ||
    !Array.isArray(value.asignaciones) ||
    value.asignaciones.length !== taskIds.length
  ) {
    throw new TypeError("El escenario de sprint no contiene tareas y personas válidas.");
  }
  assertText(value.justificacion, "La justificación", 700);
  const taskSet = new Set(taskIds);
  const developerSet = new Set(developerIds);
  const assignedTasks = new Set();
  const assignedDevelopers = new Set();

  for (const assignment of value.asignaciones) {
    if (!hasExactKeys(assignment, ["tarea_id", "desarrollador_id"])) {
      throw new TypeError("Una asignación no cumple el esquema JSON esperado.");
    }
    if (
      !taskSet.has(assignment.tarea_id) ||
      !developerSet.has(assignment.desarrollador_id) ||
      assignedTasks.has(assignment.tarea_id) ||
      assignedDevelopers.has(assignment.desarrollador_id)
    ) {
      throw new TypeError("La sugerencia debe asignar cada tarea y persona una sola vez.");
    }
    assignedTasks.add(assignment.tarea_id);
    assignedDevelopers.add(assignment.desarrollador_id);
  }
  return value;
}

export function validateSprintRetrospective(value, factorIds) {
  if (!hasExactKeys(value, ["explicacion", "factores_citados"])) {
    throw new TypeError("La retrospectiva no cumple el esquema JSON esperado.");
  }
  assertText(value.explicacion, "La explicación", 700);
  if (!Array.isArray(factorIds) || !Array.isArray(value.factores_citados) || value.factores_citados.length > 30) {
    throw new TypeError("La lista de factores citados no es válida.");
  }
  const availableFactors = new Set(factorIds);
  const citedFactors = new Set();
  for (const id of value.factores_citados) {
    if (typeof id !== "string" || !availableFactors.has(id) || citedFactors.has(id)) {
      throw new TypeError("La retrospectiva cita un factor que el motor no reportó.");
    }
    citedFactors.add(id);
  }
  return value;
}
