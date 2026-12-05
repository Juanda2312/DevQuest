const POINTS = Object.freeze({
  exact: 2,
  wrongLabel: 1,
  falseAlarm: -0.5,
  omission: 0
});

/**
 * Scores line marks against ticket truth. A wrong label still identifies the bug line,
 * so it is partial credit rather than both a wrong label and an omission.
 */
export function scoreReview({ truth, marks }) {
  if (!Array.isArray(truth) || !Array.isArray(marks)) {
    throw new TypeError("truth y marks deben ser arreglos.");
  }

  const uniqueMarks = new Map();
  for (const mark of marks) {
    if (!Number.isInteger(mark.linea) || typeof mark.categoria !== "string") {
      throw new TypeError("Cada marca debe tener linea entera y categoria de texto.");
    }
    if (!uniqueMarks.has(mark.linea)) uniqueMarks.set(mark.linea, mark);
  }

  const truthByLine = new Map();
  for (const item of truth) {
    if (!Number.isInteger(item.linea) || typeof item.categoria !== "string") {
      throw new TypeError("Cada línea verdadera debe tener linea entera y categoria de texto.");
    }
    truthByLine.set(item.linea, item);
  }

  const exact = [];
  const wrongLabel = [];
  const falseAlarm = [];
  const omissions = [];

  for (const mark of uniqueMarks.values()) {
    const actual = truthByLine.get(mark.linea);
    if (!actual) {
      falseAlarm.push(mark);
    } else if (actual.categoria === mark.categoria) {
      exact.push(mark);
    } else {
      wrongLabel.push({ ...mark, categoria_correcta: actual.categoria });
    }
  }

  for (const actual of truthByLine.values()) {
    if (!uniqueMarks.has(actual.linea)) omissions.push(actual);
  }

  const points =
    exact.length * POINTS.exact +
    wrongLabel.length * POINTS.wrongLabel +
    falseAlarm.length * POINTS.falseAlarm +
    omissions.length * POINTS.omission;

  return {
    exact,
    wrongLabel,
    falseAlarm,
    omissions,
    points,
    breakdown: { ...POINTS }
  };
}
