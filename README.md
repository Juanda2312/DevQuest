<p align="center"><img src="https://raw.githubusercontent.com/AECODE-ConstruThon/correo-assets/main/encabezado-construthon.jpg" alt="ConstruThon: un edificio dibujado con letras y símbolos de código" width="100%"></p>

# DevQuest

> **ConstruThon 2026** · Equipo de 3 personas · Simulador para entrenar el criterio de revisión de código.

**Juego:** [Abrir DevQuest](https://juanda2312.github.io/ct-082-synnous/) · **Video:** [Ver presentación](https://youtu.be/e9owaOAJjOc)

1. Abre el juego; no necesitas crear una cuenta.
2. Escribe un nombre o apodo para esta sesión local.
3. Prueba CazaBugs, Deploy o Liderazgo de Sprint y contrasta cada recomendación con la evidencia.

**Estado:** La demo está publicada en [GitHub Pages](https://juanda2312.github.io/ct-082-synnous/). CazaBugs, Deploy y Liderazgo de Sprint están conectados a sus motores; el Worker de producción ofrece las rutas de IA mediante OpenRouter.

## 1. Problema e impacto — criterio A

**Problema:** quienes están por entrar al mundo laboral saben la teoría, pero casi no han practicado decidir con consecuencias reales: aprobar, entregar, priorizar. Y hoy la IA los empuja a aceptar sin verificar. DevQuest les deja practicar esas decisiones en un puesto simulado y ver qué pasa después.

**Para quién:** estudiantes y personas egresadas que se preparan para trabajar en desarrollo de software, además de universidades y bootcamps que las acompañan.

**Qué cambia:** la persona puede recorrer CazaBugs, Deploy o Liderazgo de Sprint en el orden que prefiera. El turno reúne las misiones y su progreso en un panel; el perfil aparece primero en los accesos del escritorio, las actividades se abren a pantalla completa por defecto y se puede alternar a ventanas flotantes. La progresión de Junior a Semi-senior y Tech Lead representa la confianza ganada en esta sesión, sin bloquear modos ni sustituir el criterio profesional. Cada resultado muestra evidencia; la decisión final sigue siendo de quien juega.

## 2. Cómo probar la solución — criterio B

La interfaz de escritorio ofrece un panel del turno con métricas de CazaBugs, Deploy y Liderazgo de Sprint, accesos directos a las tres misiones y un perfil completo. El icono Mi perfil aparece primero; el correo del primer PR llega al escritorio, pero no se abre automáticamente al iniciar. Las misiones se abren a pantalla completa por defecto; el control de diseño de la barra inferior permite alternar a ventanas flotantes y volver al modo maximizado. Los iconos del escritorio también permiten abrir cada modo y muestran solo su nombre. Al iniciar o terminar un ciclo se sugieren los otros modos. No hay un orden obligatorio y el perfil de la sesión es compartido:

- **CazaBugs:** abre los PR que llegan al correo, con encabezado, autor, checks de CI y diff visual. Permite marcar hasta tres líneas, consultar y ajustar una vez la opinión de IA, y decidir si aprobar o pedir cambios. Los tests ocultos determinan el resultado y la confianza del equipo; los mensajes fijos de Marta y QA comunican consecuencias sin usar IA.
- **Deploy:** permite comparar el código de las tres variantes A/B/C, cuyas letras se asignan al azar en cada ejercicio y sesión, y elegir una sin pistas en sus títulos. Después puedes revisar su PR con la misma IA y hacer merge o corregir (máximo dos correcciones). El merge ejecuta los tests ocultos; si fallan, aparece un incidente diferido y un post-mortem con evidencia.
- **Liderazgo de Sprint:** asigna tres tareas a tres perfiles, simula el sprint día por día y compara la puntuación con las seis permutaciones posibles. Permite consultar, aplicar o ignorar una sugerencia de IA; el resultado muestra factores y evidencia del motor, y el perfil registra puntos acumulados y resultados por sprint durante la sesión.

La carrera comienza en **Dev Junior · TiendaDev**: confianza de 65 alcanza Semi-senior y 80 alcanza Tech Lead. La confianza inicia en 50, suma 8 por una decisión correcta y resta 12 por una incorrecta, limitada a 0–100; los ascensos se conservan durante el turno, pero los tres modos siguen disponibles en cualquier orden. El reloj parte de la fecha y hora locales actuales y avanza un minuto simulado por segundo real; los deadlines son presión visual, no bloquean la sesión. Al terminar los cuatro PR llega un correo fijo del manager con una recomendación calculada desde los casos límite que se dejaron pasar.

Ante fallo de red, clave ausente o respuesta inválida, se muestra el texto fijo del ticket o del escenario. La IA no decide el resultado: el motor determinista ejecuta las implementaciones locales y conserva la evidencia. Los tests de tickets, motor, puntuación, perfil, Worker y respaldos se comprueban con `npm test`. La demo pública está disponible en [juanda2312.github.io/ct-082-synnous](https://juanda2312.github.io/ct-082-synnous/).

El proxy de IA está desplegado en Cloudflare Worker: `https://devquest-ai-proxy.devquest-synnous025.workers.dev`.

El Worker de producción ya usa OpenRouter y ofrece `/review`, `/postmortem`, `/assignment` y `/retrospective`. El secreto `OPENROUTER_API_KEY` se configura en Cloudflare; la clave nunca se incluye en el sitio web.

**Ejecución local prevista:** servir los archivos estáticos desde la raíz del repositorio con:

```bash
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000`, ingresar un nombre y elegir **CazaBugs**, **Deploy** o **Liderazgo de Sprint** desde el escritorio. El perfil aparece primero y el correo inicial no se abre automáticamente; se puede abrir desde su acceso cuando se quiera. También se puede cambiar de modo desde las pantallas de briefing y resultado; el perfil compartido conserva las decisiones de la sesión. Deploy reutiliza tickets existentes y muestra el incidente a los 10 segundos, con opción para saltar la espera; Sprint permite probar asignaciones y abrir la evidencia. El botón Reiniciar permanece visible durante la sesión.

Para desarrollar localmente desde la raíz del repositorio, copia `worker/.dev.vars.example` a `worker/.dev.vars` y completa allí `OPENROUTER_API_KEY`:

```bash
cp worker/.dev.vars.example worker/.dev.vars
# Completar OPENROUTER_API_KEY en worker/.dev.vars solo localmente; nunca subirlo.
npx wrangler@latest dev --config worker/wrangler.toml
```

El Worker ya está desplegado. Para configurar o rotar la clave (Wrangler la pide interactivamente):

```bash
npx wrangler@latest login
npx wrangler@latest secret put OPENROUTER_API_KEY --config worker/wrangler.toml
```

Para publicar cambios posteriores del Worker:

```bash
npx wrangler@latest deploy --config worker/wrangler.toml
```

No pegues la clave en el chat ni la guardes en el repositorio o el navegador.

`worker/wrangler.toml` permite `http://localhost:8000`, `http://127.0.0.1:8000` y el origen esperado de GitHub Pages, `https://juanda2312.github.io`. Confirmar o ajustar ese origen si Pages usa un dominio personalizado. La URL pública se configura en `index.html` mediante `globalThis.DEVQUEST_WORKER_URL`.

La planificación de archivos, contratos, horarios y verificación está en [docs/plan-inicial-ejecutable.md](./docs/plan-inicial-ejecutable.md).

## 3. Uso de IA — criterio C

La integración ofrece `/review` y `/postmortem` para CazaBugs y Deploy, y `/assignment` y `/retrospective` para Liderazgo de Sprint. Los tres modos se pueden alternar durante la sesión y comparten el perfil local; cambiar de misión no reinicia ni mezcla sus motores. El Worker consulta OpenRouter con `meta-llama/llama-3.3-70b-instruct`, reintenta una vez si la respuesta falla y valida localmente cada respuesta antes de devolverla. La UI envía solo tests visibles a `/review` y solo tests ocultos fallidos confirmados por el motor a `/postmortem`; los clientes validan los esquemas y que las líneas citadas existan en el código de la variante revisada. En Deploy, el motor conserva el ID real de cada implementación: el barajado de las etiquetas A/B/C solo cambia cómo se presentan al jugador. Las rutas de Sprint reciben perfiles y resultados ficticios del escenario, validan asignaciones únicas y solo admiten factores calculados por el motor. Ante clave ausente, fallo de red o respuesta inválida, se usa texto fijo con `source:"fallback"`. La IA aporta una segunda opinión, pero no decide puntuaciones, merges ni resultados de producción.

| Herramienta o modelo | Para qué se usa | Dónde corre |
|---|---|---|
| OpenRouter (`meta-llama/llama-3.3-70b-instruct`) | Revisa PR, redacta post-mortems y propone asignaciones y retrospectivas en JSON validado | API compatible con OpenAI llamada desde Cloudflare Worker; `OPENROUTER_API_KEY` solo como secreto |
| Motor determinista de DevQuest | Ejecutar tests, puntuar marcas, simular duración/riesgo/carga del sprint y registrar eventos de perfil | JavaScript en módulos ES; usa implementaciones y escenarios estáticos y nunca ejecuta código de tickets |
| GitHub Copilot (Copilot SDK en VS Code) | Apoya la escritura, revisión y prueba de código y documentación durante el desarrollo | Entorno de desarrollo; no se ejecuta en la demo |

El jugador conserva la decisión final; la puntuación, el resultado de producción y el incidente siguen determinados por el motor, no por el modelo de IA. El panel del turno y su vista de métricas presentan el progreso de los tres modos sin cambiar las decisiones ni los resultados de los motores.

La progresión de rol y la confianza del equipo también son deterministas: se derivan de las decisiones correctas o incorrectas del motor y muestran el avance profesional sin restringir el acceso a los modos. El mini chat y el correo de cierre usan mensajes fijos por resultado; no envían texto al modelo ni agregan solicitudes, modelos o riesgos de IA.

## 4. Viabilidad — criterio D

- **Costo de IA estimado:** una sesión completa (4 PR de CazaBugs, 4 de Deploy y Sprint) genera aproximadamente 12–17 solicitudes según los post-mortems y si se pide sugerencia de sprint. Los prompts de prueba rondan 5–6 mil tokens de entrada; el Worker limita la salida a 500 tokens por solicitud. Con las tarifas publicadas para [Llama 3.3 70B Instruct en OpenRouter](https://openrouter.ai/meta-llama/llama-3.3-70b-instruct) al 5 de diciembre de 2026 (USD 0,59/M tokens de entrada y USD 0,79/M de salida), el techo estimado es de alrededor de **USD 0,011 por sesión completa sin reintentos**; el uso típico debería ser menor. Un saldo de USD 5 cubriría aproximadamente **450 sesiones completas** bajo ese techo. Precios, disponibilidad y límites pueden cambiar; verificar antes de la demo.
- **Límites:** cantidad de solicitudes y tokens, disponibilidad del proveedor y cobertura limitada de tickets. Hay timeout y un reintento acotado; si OpenRouter falla, se conserva el flujo con texto de respaldo.
- **Simulación:** Deploy aleatoriza las etiquetas A/B/C en cada ticket y sesión, mantiene el código de las tres opciones disponible para comparar y muestra un incidente después de 10 segundos (o antes si se salta la espera); ajustar `deployIncidentMs` en `js/ui/app.js` para cambiar el plazo.
- **Recorrido entre modos:** las misiones se pueden iniciar o alternar sin orden obligatorio; el perfil conserva el progreso mientras no se reinicie la sesión.
- **Interfaz:** el modo de pantalla completa es el predeterminado; se puede cambiar en cualquier momento a ventanas flotantes desde la barra inferior. En pantallas pequeñas, las misiones ocupan el espacio disponible para mantener legibles los controles.
- **Inicio de sesión:** el primer correo llega sin abrir una ventana automáticamente; el escritorio permite abrirlo cuando la persona lo decida. El perfil está primero en la lista de accesos.
- **Reloj y confianza:** el reloj acelerado y los plazos del ticket son señales de urgencia, no bloqueos. La confianza representa solo esta sesión de práctica; no mide desempeño profesional real.
- **Privacidad y seguridad:** se solicita un nombre o apodo para mostrar durante la sesión; se mantiene en memoria del navegador y no se envía al Worker. Las claves no se incluyen en el repositorio ni en el navegador. Los tickets usan datos de prueba y fragmentos de código preparados por el equipo.
- **Alcance del simulador:** el sprint usa tres perfiles ficticios, tres tareas y fórmulas deterministas explícitas. El resultado orienta una conversación de equipo; no reemplaza estimaciones ni decisiones profesionales reales.
- **Siguiente paso para un piloto:** ampliar tickets y escenarios, medir el uso/costo real y evaluar cuentas de usuario solo si hacen falta.
- **Usuarios potenciales:** universidades, bootcamps y equipos que acompañan a desarrolladores junior.

## 5. Componentes reutilizados y licencias

El código del proyecto se publica bajo MIT; el titular de copyright está indicado en [LICENSE](./LICENSE). El registro de recursos y dependencias externas está en [THIRD_PARTY.md](./THIRD_PARTY.md). La imagen del encabezado se incluyó en la plantilla de repositorio proporcionada para ConstruThon.

| Componente | Origen y licencia | Estado |
|---|---|---|
| HTML, CSS y JavaScript ES Modules | APIs nativas del navegador; sin dependencia de framework | CazaBugs con PR/diff, chat fijo, correo de cierre, confianza y progresión de roles; Deploy, Liderazgo de Sprint, panel de turno, perfil primero en accesos, correo no autoabierto, vistas a pantalla completa o ventanas flotantes, navegación libre y perfil compartido |
| Fuentes Bricolage Grotesque y JetBrains Mono | Bricolage Grotesque, diseñada por Mathieu Triay: SIL Open Font License (OFL); JetBrains Mono: SIL Open Font License 1.1 (OFL-1.1). Ver [THIRD_PARTY.md](./THIRD_PARTY.md) | En uso en la interfaz |
| Node.js test runner | Herramienta incluida con Node.js; sin dependencia de terceros | Usado para probar el motor con `npm test` |
| Cloudflare Workers y GitHub Pages | Servicios de alojamiento/proxy; revisar sus términos vigentes | Cloudflare Worker para la API de IA; GitHub Pages para la aplicación estática |
| OpenRouter y Meta Llama 3.3 70B Instruct | API de modelos; revisar términos, precios y límites vigentes | Rutas de revisión, post-mortem, sugerencia y retrospectiva; clave solo en secreto del Worker |
| Imagen de encabezado ConstruThon | `encabezado-construthon.jpg`, incluida en la plantilla de repositorio proporcionada para ConstruThon; no se indica una licencia individual | Recurso suministrado con la plantilla |
| Código de DevQuest | MIT; ver [LICENSE](./LICENSE) | Elegida; titular indicado |

## Hoja de ruta

- Incorporar escenarios por sector, empezando por arquitectura, ingeniería y construcción (AEC).
- Preparar un informe de competencias y evidencias para docentes.
- Explorar la edición de una línea con ejecución aislada y segura.
- Añadir límites de solicitudes por IP y caché por ticket en el Worker.

## Equipo

| Integrante | Responsabilidad |
|---|---|
| Jose Manuel Bedoya | UI y flujo de juego |
| Juan David Tapiero | Motor, tickets y tests |
| Santiago Torres | Worker, IA y despliegue |
