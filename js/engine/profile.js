const EVENT_TYPES = new Set([
  "line_marked",
  "ai_mark_adopted",
  "decision_a",
  "variant_selected",
  "decision_c",
  "incident",
  "correction",
  "sprint_decision"
]);

const CAREER_LEVELS = [
  { role: "Dev Junior", threshold: 50 },
  { role: "Semi-senior", threshold: 65 },
  { role: "Tech Lead", threshold: 80 }
];

export function createProfile() {
  return { events: [] };
}

export function recordEvent(profile, event) {
  if (!profile || !Array.isArray(profile.events)) {
    throw new TypeError("El perfil debe contener un arreglo events.");
  }
  if (!event || !EVENT_TYPES.has(event.type)) {
    throw new TypeError(`Tipo de evento de perfil desconocido: ${event?.type}`);
  }

  return { ...profile, events: [...profile.events, { ...event }] };
}

export function summarizeProfile(profile) {
  if (!profile || !Array.isArray(profile.events)) {
    throw new TypeError("El perfil debe contener un arreglo events.");
  }

  const count = (type) => profile.events.filter((event) => event.type === type).length;
  const sprintEvents = profile.events.filter((event) => event.type === "sprint_decision");
  return {
    lineas_marcadas: count("line_marked"),
    marcas_ia_adoptadas: count("ai_mark_adopted"),
    decisiones_a: count("decision_a"),
    variantes_seleccionadas: count("variant_selected"),
    decisiones_c: count("decision_c"),
    merges_deploy: profile.events.filter((event) => event.type === "decision_c" && event.decision === "merge").length,
    merges_correctos: profile.events.filter((event) => event.type === "decision_c" && event.decision === "merge" && event.decision_correcta).length,
    seguimientos_ia: profile.events.filter((event) => event.type === "decision_c" && event.siguio_ia).length,
    aciertos_ia_deploy: profile.events.filter((event) =>
      (event.type === "decision_c" && event.decision === "merge" || event.type === "correction") && event.ia_correcta,
    ).length,
    incidentes: count("incident"),
    correcciones: count("correction"),
    sprints: sprintEvents.length,
    puntos_sprint: sprintEvents.reduce((sum, event) =>
      sum + (Number.isFinite(event.puntos) ? event.puntos : 0), 0),
    asignaciones_sprint: sprintEvents.reduce((sum, event) => sum + (event.asignaciones || 0), 0),
    sprints_optimos: sprintEvents.filter((event) => event.optimo).length,
    sugerencias_ia_seguidas: sprintEvents.filter((event) => event.siguio_ia).length,
    sugerencias_ia_utiles: sprintEvents.filter((event) => event.ia_ayudo).length,
    correcciones_a_tiempo: profile.events.filter((event) => event.type === "correction" && event.evito_incidente).length
  };
}

export function summarizeCareer(profile) {
  if (!profile || !Array.isArray(profile.events)) {
    throw new TypeError("El perfil debe contener un arreglo events.");
  }

  let confidence = 50;
  let peakConfidence = confidence;
  const applyOutcome = (correct) => {
    confidence = Math.max(0, Math.min(100, confidence + (correct ? 8 : -12)));
    peakConfidence = Math.max(peakConfidence, confidence);
  };

  for (const event of profile.events) {
    if (event.type === "decision_a" && typeof event.decision_correcta === "boolean") {
      applyOutcome(event.decision_correcta);
    } else if (event.type === "decision_c" && event.decision === "merge" &&
      typeof event.decision_correcta === "boolean") {
      applyOutcome(event.decision_correcta);
    } else if (event.type === "correction" && typeof event.evito_incidente === "boolean") {
      applyOutcome(event.evito_incidente);
    }
  }

  const levelIndex = CAREER_LEVELS.reduce((highest, level, index) =>
    peakConfidence >= level.threshold ? index : highest, 0);
  const level = CAREER_LEVELS[levelIndex];
  const nextLevel = CAREER_LEVELS[levelIndex + 1] || null;

  return {
    confidence,
    role: level.role,
    nextRole: nextLevel?.role || null,
    nextThreshold: nextLevel?.threshold || null
  };
}

export function summarizeDailyReview(reviews) {
  if (!Array.isArray(reviews) || reviews.some((review) =>
    !Number.isInteger(review.omisBorde) || review.omisBorde < 0)) {
    throw new TypeError("Las revisiones deben incluir omisiones de borde enteras y no negativas.");
  }

  const missedBorderBugs = reviews.reduce((sum, review) => sum + review.omisBorde, 0);
  return {
    missedBorderBugs,
    message: missedBorderBugs
      ? `Esta semana dejaste pasar ${missedBorderBugs} bug${missedBorderBugs === 1 ? '' : 's'} de borde. Te recomiendo practicar casos límite.`
      : 'Buen trabajo: no dejaste pasar bugs de borde esta semana. Mantén la práctica de casos límite.'
  };
}
