function assertScenario(scenario) {
  if (
    !scenario ||
    !Array.isArray(scenario.desarrolladores) ||
    !Array.isArray(scenario.tareas) ||
    scenario.desarrolladores.length !== scenario.tareas.length ||
    scenario.desarrolladores.length < 2 ||
    !Number.isFinite(scenario.duracion_dias) ||
    scenario.duracion_dias < 1 ||
    !Number.isFinite(scenario.ritmo_base) ||
    scenario.ritmo_base <= 0
  ) {
    throw new TypeError("El escenario de sprint no es válido.");
  }
}

function assertAssignments(scenario, assignments) {
  if (!Array.isArray(assignments) || assignments.length !== scenario.tareas.length) {
    throw new TypeError("Asigna exactamente una persona a cada tarea.");
  }

  const taskIds = new Set(scenario.tareas.map(({ id }) => id));
  const developerIds = new Set(scenario.desarrolladores.map(({ id }) => id));
  const assignedTasks = new Set();
  const assignedDevelopers = new Set();

  for (const assignment of assignments) {
    if (
      !assignment ||
      !taskIds.has(assignment.tarea_id) ||
      !developerIds.has(assignment.desarrollador_id) ||
      assignedTasks.has(assignment.tarea_id) ||
      assignedDevelopers.has(assignment.desarrollador_id)
    ) {
      throw new TypeError("Cada tarea y cada persona deben aparecer una sola vez en la asignación.");
    }
    assignedTasks.add(assignment.tarea_id);
    assignedDevelopers.add(assignment.desarrollador_id);
  }
}

function taskFactors(task, developer, days, stress, bug) {
  const factors = [];
  if (developer.carga >= 0.8 || stress > 0) {
    factors.push({
      id: `${task.id}:carga`,
      descripcion: `${developer.nombre} tiene una carga del ${Math.round(developer.carga * 100)}% y esta asignación genera ${Math.round(stress * 100)}% de estrés estimado.`
    });
  }
  if (developer.nivel < task.dificultad) {
    factors.push({
      id: `${task.id}:nivel`,
      descripcion: `El nivel de ${developer.nombre} (${developer.nivel}) está por debajo de la dificultad ${task.dificultad}.`
    });
  }
  if (developer.dependencia_ia === "alta" && task.dificultad >= 4) {
    factors.push({
      id: `${task.id}:dependencia-ia`,
      descripcion: `${task.titulo} es difícil y ${developer.nombre} tiene dependencia alta de IA; requiere verificación adicional.`
    });
  }
  if (days > task.deadline_dias) {
    factors.push({
      id: `${task.id}:plazo`,
      descripcion: `${task.titulo} terminaría en ${days.toFixed(1)} días, después de su plazo de ${task.deadline_dias} días.`
    });
  }
  if (bug && !factors.some(({ id }) => id === `${task.id}:nivel` || id === `${task.id}:dependencia-ia`)) {
    factors.push({
      id: `${task.id}:riesgo`,
      descripcion: `El riesgo de calidad calculado para ${task.titulo} superó el umbral del escenario.`
    });
  }
  return factors;
}

function evaluateTask(scenario, task, developer) {
  const ratios = Object.entries(task.requisitos).map(([skill, requirement]) =>
    Math.min((developer.habilidades[skill] || 0) / requirement, 1.2),
  );
  const skillFit = ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  const effectiveCapacity = 1 - 0.5 * developer.carga;
  const days = task.horas / (skillFit * effectiveCapacity * scenario.ritmo_base);
  const risk = (developer.nivel < task.dificultad ? 0.6 : 0) +
    (developer.dependencia_ia === "alta" && task.dificultad >= 4 ? 0.6 : 0);
  const bug = risk >= scenario.umbral_bug;
  const completed = days <= scenario.duracion_dias;
  const onTime = completed && days <= task.deadline_dias;
  const stress = Math.max(0, developer.carga + days / scenario.duracion_dias - 1);
  const factors = taskFactors(task, developer, days, stress, bug);
  const points = (completed ? (onTime ? 3 : 1) : 0) + (bug ? -2 : 1) - stress;

  return {
    tarea_id: task.id,
    desarrollador_id: developer.id,
    dias_estimados: Number(days.toFixed(2)),
    completada: completed,
    a_tiempo: onTime,
    bug,
    estres: Number(stress.toFixed(3)),
    puntos: Number(points.toFixed(3)),
    factores: factors
  };
}

export function calculateSprint(scenario, assignments) {
  assertScenario(scenario);
  assertAssignments(scenario, assignments);

  const tasks = assignments.map(({ tarea_id, desarrollador_id }) => {
    const task = scenario.tareas.find(({ id }) => id === tarea_id);
    const developer = scenario.desarrolladores.find(({ id }) => id === desarrollador_id);
    return evaluateTask(scenario, task, developer);
  });
  const totals = {
    puntos: Number(tasks.reduce((sum, task) => sum + task.puntos, 0).toFixed(3)),
    a_tiempo: tasks.filter(({ a_tiempo }) => a_tiempo).length,
    retrasadas: tasks.filter(({ completada, a_tiempo }) => completada && !a_tiempo).length,
    no_terminadas: tasks.filter(({ completada }) => !completada).length,
    bugs: tasks.filter(({ bug }) => bug).length,
    estres: Math.round(tasks.reduce((sum, task) => sum + task.estres, 0) / tasks.length * 100)
  };
  return {
    tareas: tasks,
    totales: totals,
    factores: tasks.flatMap(({ factores }) => factores)
  };
}

function permutations(values) {
  if (values.length < 2) return [values];
  return values.flatMap((value, index) =>
    permutations([...values.slice(0, index), ...values.slice(index + 1)]).map((rest) => [value, ...rest]),
  );
}

export function findOptimalAssignment(scenario) {
  assertScenario(scenario);
  let best = null;
  for (const developers of permutations(scenario.desarrolladores)) {
    const assignments = scenario.tareas.map((task, index) => ({
      tarea_id: task.id,
      desarrollador_id: developers[index].id
    }));
    const result = calculateSprint(scenario, assignments);
    if (!best || result.totales.puntos > best.resultado.totales.puntos) {
      best = { asignaciones: assignments, resultado: result };
    }
  }
  return best;
}

export function sprintDay(scenario, result, day) {
  if (!Number.isInteger(day) || day < 1 || day > scenario.duracion_dias) {
    throw new RangeError("El día solicitado está fuera de la duración del sprint.");
  }
  return result.tareas.map((task) => ({
    tarea_id: task.tarea_id,
    progreso: Math.min(100, Math.round(day / task.dias_estimados * 100)),
    completada: task.completada && day >= Math.ceil(task.dias_estimados)
  }));
}
