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
