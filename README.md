<p align="center"><img src="https://raw.githubusercontent.com/AECODE-ConstruThon/correo-assets/main/encabezado-construthon.jpg" alt="ConstruThon: un edificio dibujado con letras y símbolos de código" width="100%"></p>

# DevQuest

> **ConstruThon 2026** · Equipo de 3 personas · Simulador para entrenar el criterio de revisión de código.

**Estado:** interfaz de escritorio con el Modo A de revisión de PR y el Modo B de liderazgo de sprint, motores deterministas y rutas de IA implementadas. Hay que volver a desplegar el Worker para activar las rutas nuevas del Modo B; el despliegue público del juego sigue pendiente.

## Antes de entregar

- [ ] Completar el ciclo principal del Modo A sin errores.
- [ ] Publicar un enlace de prueba que abra sin iniciar sesión y probarlo en incógnito y en móvil.
- [ ] Agregar la cuenta de AECODE como miembro del repositorio.
- [ ] Revisar el repositorio y su historial para confirmar que no haya claves, contraseñas ni datos personales.
- [ ] Declarar los modelos de IA, herramientas y licencias realmente utilizados.
- [ ] Completar una prueba con una persona externa y enviar el formulario oficial.

## 1. Problema e impacto — criterio A

**Problema:** quienes empiezan a programar, y quienes usan IA, aprueban código sin criterio. DevQuest entrena esa decisión y muestra su consecuencia.

**Para quién:** estudiantes de programación, bootcamps, universidades y equipos que incorporan desarrolladores junior.

**Qué cambia:** la persona practica revisar código ajeno y liderar un sprint, comprobar resultados con evidencia y comparar sus decisiones con una referencia determinista. El perfil de sesión muestra precisión, falsas alarmas, resultados de sprint y cuándo una sugerencia de IA ayudó o perjudicó. La decisión final sigue siendo de quien juega.

## 2. Cómo probar la solución — criterio B

La interfaz ofrece dos flujos. El Modo A carga tickets, ejecuta tests visibles y ocultos, muestra una segunda opinión del Worker y solicita post-mortem si hay tests ocultos fallidos. El Modo B asigna tres tareas a tres perfiles, simula el sprint día por día, calcula puntuación y la compara con las seis permutaciones posibles; permite pedir una sugerencia y una retrospectiva de IA. El motor y el cliente validan asignaciones únicas y que los factores citados pertenezcan a la evidencia calculada. Si el Worker falla, el Modo B usa una sugerencia y una retrospectiva fijas del escenario. Los tests de tickets, motores, perfil, clientes y Worker se comprueban con `npm test`. No hay enlace público del juego.

El proxy de IA está desplegado en Cloudflare Worker: `https://devquest-ai-proxy.devquest-synnous025.workers.dev`.

Las rutas nuevas `/assignment` y `/retrospective` están en el código local del Worker. Para activarlas en esa URL, ejecutar el comando de despliegue indicado abajo; los secretos ya cargados en Cloudflare se conservan y no hace falta volver a introducirlos.

**Ejecución local prevista:** servir los archivos estáticos desde la raíz del repositorio con:

```bash
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000`, crear una sesión y elegir Correo para el Modo A o Liderazgo de Sprint en el escritorio para el Modo B. El Modo A permite revisar un PR, marcar hasta tres líneas, decidir si aprobar o pedir cambios y consultar la resolución. En el Modo B se puede asignar manualmente, consultar o ignorar una sugerencia, simular los cinco días y abrir la evidencia de cada resultado. El botón Reiniciar permanece visible durante la sesión. El Modo C sigue fuera del alcance de esta entrega.

Para desarrollar localmente desde la raíz del repositorio:

```bash
cp worker/.dev.vars.example worker/.dev.vars
# Completar worker/.dev.vars solo localmente; nunca subirlo al repositorio.
npx wrangler@latest dev --config worker/wrangler.toml
```

Para desplegar o actualizar el Worker, iniciar sesión con `npx wrangler@latest login`, ejecutar `npx wrangler@latest deploy --config worker/wrangler.toml` y cargar cada clave con `npx wrangler@latest secret put GEMINI_API_KEY --config worker/wrangler.toml` (y `GROQ_API_KEY` si se usa). Wrangler pide cada valor interactivamente. No guardar claves en el repo ni en el navegador.

`worker/wrangler.toml` permite `http://localhost:8000`, `http://127.0.0.1:8000` y el origen esperado de GitHub Pages, `https://juanda2312.github.io`. Confirmar o ajustar ese origen si Pages usa un dominio personalizado. La URL pública se configura en `index.html` mediante `globalThis.DEVQUEST_WORKER_URL`.

La planificación de archivos, contratos, horarios y verificación está en [docs/plan-inicial-ejecutable.md](./docs/plan-inicial-ejecutable.md).

## 3. Uso de IA — criterio C

La integración ofrece `/review` y `/postmortem` para el Modo A, y `/assignment` y `/retrospective` para el Modo B, mediante el Worker con Groq como proveedor primario y Gemini como respaldo según los secretos configurados. La UI envía solo tests visibles a `/review`; para `/postmortem` envía solo tests ocultos fallidos confirmados por el motor. Las rutas de sprint reciben únicamente perfiles y resultados del escenario de prueba. El cliente valida los esquemas, que cada tarea/persona aparezca una sola vez y que los factores citados existan en la salida determinista. Ante fallo de red o respuesta inválida, usa texto fijo del ticket o escenario y devuelve `source:"fallback"` para indicarlo. La IA aporta una segunda opinión, pero no decide la puntuación ni sustituye la decisión de la persona. Tras desplegar el Worker actualizado se activan ambas rutas B; hasta entonces el cliente conserva el modo con respaldo local.

| Herramienta o modelo | Para qué se prevé usar | Dónde corre |
|---|---|---|
| Groq (`llama-3.3-70b-versatile`) y Gemini (`gemini-2.5-flash`) | Revisión de PR, post-mortem, sugerencia de asignación y retrospectiva, con salida JSON estricta | API del proveedor llamada desde un Cloudflare Worker; claves `GROQ_API_KEY` y `GEMINI_API_KEY` configuradas solo como secretos |
| Motor determinista de DevQuest | Ejecutar tests, puntuar marcas, simular duración/riesgo/carga del sprint y registrar eventos de perfil | JavaScript en módulos ES; usa implementaciones y escenarios estáticos y nunca ejecuta código de tickets |

El jugador conserva la decisión final; la puntuación y el incidente siguen determinados por el motor, no por el modelo de IA.

## 4. Viabilidad — criterio D

- **Costo previsto para la demo:** objetivo de $0 usando planes gratuitos de hosting y del proveedor de IA, sujeto a sus cuotas y condiciones vigentes; no se garantiza costo cero si se exceden.
- **Límites:** cantidad de solicitudes y tokens, disponibilidad del proveedor y cobertura limitada de tickets. Hay timeout, reintento acotado y proveedor secundario; si ambos fallan, se conserva el flujo con texto de respaldo.
- **Privacidad y seguridad:** no se solicitan datos personales; las claves no se incluyen en el repositorio ni en el navegador. Los tickets usan datos de prueba y fragmentos de código preparados por el equipo. El Worker es público: CORS restringe orígenes de navegador, pero no autentica clientes ni evita solicitudes directas; añadir límites de uso antes de difundirlo ampliamente.
- **Alcance del simulador:** el sprint usa tres perfiles ficticios, tres tareas y fórmulas deterministas explícitas. El resultado orienta una conversación de equipo; no reemplaza estimaciones ni decisiones profesionales reales.
- **Siguiente paso para un piloto:** ampliar tickets y escenarios, medir el uso/costo real y evaluar cuentas de usuario solo si hacen falta.
- **Usuarios potenciales:** universidades, bootcamps y equipos que acompañan a desarrolladores junior.

## 5. Componentes reutilizados y licencias

El código del proyecto se publica bajo MIT; el titular de copyright debe completarse en [LICENSE](./LICENSE). El registro de recursos y dependencias externas está en [THIRD_PARTY.md](./THIRD_PARTY.md); el permiso/licencia de la imagen del encabezado sigue pendiente de verificación.

| Componente | Origen y licencia | Estado |
|---|---|---|
| HTML, CSS y JavaScript ES Modules | APIs nativas del navegador; sin dependencia de framework | UI de escritorio, revisión A, liderazgo de sprint B y motores conectados |
| Fuentes Bricolage Grotesque y JetBrains Mono | Google Fonts; SIL Open Font License 1.1 (ver [THIRD_PARTY.md](./THIRD_PARTY.md)) | En uso en la interfaz |
| Node.js test runner | Herramienta incluida con Node.js; sin dependencia de terceros | Usado para probar el motor con `npm test` |
| Cloudflare Workers y GitHub Pages | Servicios de alojamiento/proxy; revisar sus términos vigentes | Worker para A y B; juego pendiente |
| Groq y Gemini | APIs de modelos; revisar términos y límites del plan elegido | Rutas de revisión, post-mortem, sugerencia y retrospectiva; claves solo en secretos del Worker |
| Imagen de encabezado ConstruThon | Recurso alojado en `AECODE-ConstruThon/correo-assets`; licencia/permiso por verificar | Pendiente |
| Código de DevQuest | MIT; ver [LICENSE](./LICENSE) | Elegida; completar titular de copyright |

## Equipo

| Integrante | Responsabilidad prevista |
|---|---|
| Persona 1 | UI y flujo de juego |
| Persona 2 | Motor, tickets y tests |
| Persona 3 | Worker, IA y despliegue |

Los nombres se añadirán cuando el equipo confirme cómo presentarlos.

## Demo

Todavía no hay demo ni video. Si se graba un video para la entrega, se añadirá aquí.
