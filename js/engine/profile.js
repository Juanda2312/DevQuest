const EVENT_TYPES = new Set([
  "line_marked",
  "ai_mark_adopted",
  "decision_a",
  "variant_selected",
  "decision_c",
  "incident",
  "correction"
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
  return {
    lineas_marcadas: count("line_marked"),
    marcas_ia_adoptadas: count("ai_mark_adopted"),
    decisiones_a: count("decision_a"),
    variantes_seleccionadas: count("variant_selected"),
    decisiones_c: count("decision_c"),
    incidentes: count("incident"),
    correcciones: count("correction")
  };
}
