import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateSprint, findOptimalAssignment, sprintDay } from "../js/engine/sprint.js";
import { createProfile, recordEvent, summarizeProfile } from "../js/engine/profile.js";

const scenario = JSON.parse(
  await readFile(new URL("../data/sprint.json", import.meta.url), "utf8")
).escenario;

const balancedPlan = [
  { tarea_id: "checkout-seguro", desarrollador_id: "ana" },
  { tarea_id: "pagina-campana", desarrollador_id: "carla" },
  { tarea_id: "reporte-conversion", desarrollador_id: "bruno" }
];

test("the deterministic sprint engine exposes skill, deadline, load, and quality outcomes", () => {
  const result = calculateSprint(scenario, [
    { tarea_id: "checkout-seguro", desarrollador_id: "carla" },
    { tarea_id: "pagina-campana", desarrollador_id: "bruno" },
    { tarea_id: "reporte-conversion", desarrollador_id: "ana" }
  ]);
  const security = result.tareas.find(({ tarea_id }) => tarea_id === "checkout-seguro");

  assert.equal(security.bug, true);
  assert.equal(security.completada, false);
  assert.ok(security.factores.some(({ id }) => id === "checkout-seguro:nivel"));
  assert.ok(security.factores.some(({ id }) => id === "checkout-seguro:dependencia-ia"));
  assert.equal(result.totales.bugs, 1);
});

test("assignment validation requires a complete one-to-one task and developer mapping", () => {
  assert.throws(() => calculateSprint(scenario, balancedPlan.slice(0, 2)), /exactamente una persona/);
  assert.throws(() => calculateSprint(scenario, [
    ...balancedPlan.slice(0, 2),
    { tarea_id: "reporte-conversion", desarrollador_id: "carla" }
  ]), /una sola vez/);
});

test("brute force optimal assignment matches the highest deterministic score", () => {
  const optimal = findOptimalAssignment(scenario);
  const expected = [
    { tarea_id: "checkout-seguro", desarrollador_id: "ana" },
    { tarea_id: "pagina-campana", desarrollador_id: "carla" },
    { tarea_id: "reporte-conversion", desarrollador_id: "bruno" }
  ];

  assert.deepEqual(optimal.asignaciones, expected);
  assert.equal(optimal.resultado.totales.puntos, calculateSprint(scenario, expected).totales.puntos);
  assert.ok(optimal.resultado.totales.puntos > calculateSprint(scenario, scenario.sugerencia_respaldo.asignaciones).totales.puntos);
});

test("timeline progress is bounded and completion follows estimated work days", () => {
  const result = calculateSprint(scenario, balancedPlan);
  const dayOne = sprintDay(scenario, result, 1);
  const dayFive = sprintDay(scenario, result, 5);
  const unfinished = calculateSprint(scenario, [
    { tarea_id: "checkout-seguro", desarrollador_id: "carla" },
    { tarea_id: "pagina-campana", desarrollador_id: "bruno" },
    { tarea_id: "reporte-conversion", desarrollador_id: "ana" }
  ]);
  const unfinishedDayFive = sprintDay(scenario, unfinished, 5)
    .find(({ tarea_id }) => tarea_id === "checkout-seguro");

  assert.ok(dayOne.every(({ progreso }) => progreso >= 0 && progreso <= 100));
  assert.ok(dayFive.every(({ progreso }) => progreso === 100));
  assert.ok(unfinishedDayFive.progreso < 100);
  assert.equal(unfinishedDayFive.completada, false);
  assert.throws(() => sprintDay(scenario, result, 0), /fuera/);
});

test("profile aggregates sprint points and outcomes without mutating its previous state", () => {
  const initial = createProfile();
  const firstSprint = recordEvent(initial, {
    type: "sprint_decision",
    asignaciones: 3,
    optimo: true,
    siguio_ia: true,
    ia_ayudo: false,
    puntos: 6.5
  });
  const updated = recordEvent(firstSprint, {
    type: "sprint_decision",
    asignaciones: 3,
    optimo: false,
    siguio_ia: false,
    ia_ayudo: false,
    puntos: 4.25
  });

  assert.deepEqual(initial.events, []);
  assert.deepEqual(summarizeProfile(updated), {
    lineas_marcadas: 0,
    marcas_ia_adoptadas: 0,
    decisiones_a: 0,
    variantes_seleccionadas: 0,
    decisiones_c: 0,
    merges_deploy: 0,
    merges_correctos: 0,
    seguimientos_ia: 0,
    aciertos_ia_deploy: 0,
    incidentes: 0,
    correcciones: 0,
    sprints: 2,
    puntos_sprint: 10.75,
    asignaciones_sprint: 6,
    sprints_optimos: 1,
    sugerencias_ia_seguidas: 1,
    sugerencias_ia_utiles: 0,
    correcciones_a_tiempo: 0
  });
});
