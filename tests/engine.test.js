import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { scoreReview } from "../js/engine/scoring.js";
import { createProfile, recordEvent, summarizeCareer, summarizeDailyReview, summarizeProfile } from "../js/engine/profile.js";
import { runTests } from "../js/engine/tests.js";
import { assignVariantLabels } from "../js/engine/variants.js";

const ticketData = JSON.parse(
  await readFile(new URL("../data/tickets.json", import.meta.url), "utf8")
);
const ticket = ticketData.tickets.find(({ id }) => id === "descuento");

test("Ticket 1 conserva líneas numeradas, variantes A/B/C y respaldos", () => {
  assert.deepEqual(ticket.lineas_bug, [{ linea: 2, categoria: "borde" }]);
  assert.deepEqual(ticket.variantes.map(({ id }) => id), ["A", "B", "C"]);
  assert.deepEqual(
    ticket.variantes[0].codigo,
    ticket.codigo
  );
  assert.deepEqual(
    ticket.comentarios_respaldo.map(({ variant_id }) => variant_id),
    ["A", "B", "C"]
  );
  assert.equal(ticket.comentarios_respaldo[0].veredicto, "aprobar");
});

test("las tres variantes pasan los tests visibles y fallan los ocultos definidos", () => {
  for (const variantId of ["A", "B", "C"]) {
    assert.equal(runTests({ ticket, variantId, suite: "visible" }).allPassed, true);
  }

  const hiddenA = runTests({ ticket, variantId: "A", suite: "hidden" });
  const hiddenB = runTests({ ticket, variantId: "B", suite: "hidden" });
  const hiddenC = runTests({ ticket, variantId: "C", suite: "hidden" });
  assert.deepEqual(hiddenA.failed.map(({ id }) => id), [
    "oculto-porcentaje-mayor-a-100",
    "oculto-porcentaje-negativo"
  ]);
  assert.equal(hiddenB.allPassed, true);
  assert.deepEqual(hiddenC.failed.map(({ id }) => id), ["oculto-porcentaje-negativo"]);
  assert.deepEqual(hiddenA.failed[0].obtenido, { tipo: "numero", valor: -50 });
});

test("las etiquetas A/B/C se asignan aleatoriamente sin cambiar las implementaciones", () => {
  const variants = ticket.variantes;
  const labels = assignVariantLabels(variants, () => 0);

  assert.deepEqual(labels.map(({ label }) => label), ["A", "B", "C"]);
  assert.deepEqual(labels.map(({ variant }) => variant.id), ["B", "C", "A"]);
  assert.deepEqual(
    assignVariantLabels(variants, () => 0.99).map(({ variant }) => variant.id),
    ["A", "B", "C"]
  );
  assert.throws(() => assignVariantLabels(variants.slice(0, 2)), /exactamente tres/);
});

test("el ejecutor rechaza suites y variantes desconocidas", () => {
  assert.throws(
    () => runTests({ ticket, variantId: "D", suite: "hidden" }),
    /No hay implementación/
  );
  assert.throws(
    () => runTests({ ticket, variantId: "A", suite: "all" }),
    /Suite de tests desconocida/
  );
});

test("la puntuación distingue acierto exacto, etiqueta, falsa alarma y omisión", () => {
  const score = scoreReview({
    truth: [
      { linea: 2, categoria: "borde" },
      { linea: 5, categoria: "logica" }
    ],
    marks: [
      { linea: 2, categoria: "borde" },
      { linea: 5, categoria: "seguridad" },
      { linea: 3, categoria: "estilo" }
    ]
  });

  assert.equal(score.exact.length, 1);
  assert.equal(score.wrongLabel.length, 1);
  assert.equal(score.falseAlarm.length, 1);
  assert.equal(score.omissions.length, 0);
  assert.equal(score.points, 2.5);
});

test("la puntuación no duplica marcas en una misma línea y cuenta omisiones", () => {
  const score = scoreReview({
    truth: [{ linea: 2, categoria: "borde" }],
    marks: [
      { linea: 2, categoria: "estilo" },
      { linea: 2, categoria: "borde" }
    ]
  });

  assert.equal(score.wrongLabel.length, 1);
  assert.equal(score.exact.length, 0);
  assert.equal(score.omissions.length, 0);
  assert.equal(score.points, 1);

  const omission = scoreReview({
    truth: [{ linea: 2, categoria: "borde" }],
    marks: []
  });
  assert.equal(omission.omissions.length, 1);
  assert.equal(omission.points, 0);
});

test("el perfil agrega eventos sin mutar el estado anterior", () => {
  const initial = createProfile();
  const marked = recordEvent(initial, { type: "line_marked", linea: 2, categoria: "borde" });
  const updated = recordEvent(marked, { type: "incident", ticket_id: "descuento" });

  assert.deepEqual(initial.events, []);
  assert.equal(updated.events.length, 2);
  assert.deepEqual(summarizeProfile(updated), {
    lineas_marcadas: 1,
    marcas_ia_adoptadas: 0,
    decisiones_a: 0,
    variantes_seleccionadas: 0,
    decisiones_c: 0,
    merges_deploy: 0,
    merges_correctos: 0,
    seguimientos_ia: 0,
    aciertos_ia_deploy: 0,
    incidentes: 1,
    correcciones: 0,
    correcciones_a_tiempo: 0,
    sprints: 0,
    puntos_sprint: 0,
    asignaciones_sprint: 0,
    sprints_optimos: 0,
    sugerencias_ia_seguidas: 0,
    sugerencias_ia_utiles: 0
  });
  assert.throws(() => recordEvent(updated, { type: "unknown" }), /desconocido/);
});

test("el perfil resume decisiones, seguimiento de IA y merges correctos de Deploy", () => {
  const merged = recordEvent(createProfile(), {
    type: "decision_c",
    decision: "merge",
    decision_correcta: true,
    siguio_ia: true,
    ia_correcta: true,
  });
  const profile = recordEvent(merged, {
    type: "correction",
    evito_incidente: true,
    ia_correcta: true,
  });
  assert.deepEqual(summarizeProfile(profile), {
    lineas_marcadas: 0,
    marcas_ia_adoptadas: 0,
    decisiones_a: 0,
    variantes_seleccionadas: 0,
    decisiones_c: 1,
    merges_deploy: 1,
    merges_correctos: 1,
    seguimientos_ia: 1,
    aciertos_ia_deploy: 2,
    incidentes: 0,
    correcciones: 1,
    sprints: 0,
    puntos_sprint: 0,
    asignaciones_sprint: 0,
    sprints_optimos: 0,
    sugerencias_ia_seguidas: 0,
    sugerencias_ia_utiles: 0,
    correcciones_a_tiempo: 1
  });
});

test("la confianza cambia con las decisiones y conserva los ascensos ya desbloqueados", () => {
  let profile = createProfile();
  assert.deepEqual(summarizeCareer(profile), {
    confidence: 50,
    role: "Dev Junior",
    nextRole: "Semi-senior",
    nextThreshold: 65
  });

  for (let index = 0; index < 2; index += 1) {
    profile = recordEvent(profile, { type: "decision_a", decision_correcta: true });
  }
  assert.deepEqual(summarizeCareer(profile), {
    confidence: 66,
    role: "Semi-senior",
    nextRole: "Tech Lead",
    nextThreshold: 80
  });

  profile = recordEvent(profile, { type: "decision_a", decision_correcta: false });
  assert.equal(summarizeCareer(profile).confidence, 54);
  assert.equal(summarizeCareer(profile).role, "Semi-senior");
  for (let index = 0; index < 4; index += 1) {
    profile = recordEvent(profile, { type: "decision_a", decision_correcta: true });
  }
  assert.equal(summarizeCareer(profile).role, "Tech Lead");
});

test("el correo de cierre recomienda practicar según los bugs de borde omitidos", () => {
  assert.deepEqual(summarizeDailyReview([{ omisBorde: 1 }, { omisBorde: 1 }]), {
    missedBorderBugs: 2,
    message: "Esta semana dejaste pasar 2 bugs de borde. Te recomiendo practicar casos límite."
  });
  assert.match(summarizeDailyReview([{ omisBorde: 0 }]).message, /no dejaste pasar bugs de borde/);
  assert.throws(() => summarizeDailyReview([{ omisBorde: -1 }]), /no negativas/);
});


// ---- Tickets 2 a 4: resultado esperado por variante (regla de oro) ----
const EXPECTED_HIDDEN_FAILS = {
  descuento: { A: 2, B: 0, C: 1 },
  promedio: { A: 1, B: 0, C: 1 },
  paginacion: { A: 2, B: 0, C: 1 },
  facturacion: { A: 0, B: 0, C: 1 }
};

for (const [id, byVariant] of Object.entries(EXPECTED_HIDDEN_FAILS)) {
  const t = ticketData.tickets.find((item) => item.id === id);
  for (const [variantId, failures] of Object.entries(byVariant)) {
    test(`${id}/${variantId}: pasa todos los visibles y falla ${failures} oculto(s)`, () => {
      assert.ok(t, `falta el ticket ${id}`);
      assert.equal(runTests({ ticket: t, variantId, suite: "visible" }).allPassed, true);
      assert.equal(runTests({ ticket: t, variantId, suite: "hidden" }).failed.length, failures);
    });
  }
}
