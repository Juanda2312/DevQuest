# DevQuest v2 — planificación inicial ejecutable

Plan de trabajo inicial para tres personas en Linux, con HTML, CSS, JavaScript ES Modules sin bundler, GitHub Pages y un Cloudflare Worker como proxy de Groq/Gemini. Este documento conserva los contratos de planificación originales; para el estado y las instrucciones actuales de uso, consulta el README.

**Estado de implementación:** CazaBugs y Deploy están conectados a tickets, motor determinista, perfil y Worker. También se implementó Liderazgo de Sprint, con escenario, puntuación, asignación óptima por fuerza bruta y rutas de IA con validación y respaldo. Los identificadores internos de variantes A/B/C se mantienen por compatibilidad.

**Alcance actual:** CazaBugs, Deploy y Liderazgo de Sprint (Modo B). Las reglas de corte y el producto mínimo descritos más adelante pertenecen al plan inicial; el Modo C histórico aparece en la interfaz como Deploy.

## 1. Árbol de archivos y contratos de interfaz (APIs internas)

### Estructura acordada

```text
.
├── index.html
├── README.md
├── LICENSE
├── THIRD_PARTY.md
├── .gitignore
├── css/
│   └── app.css
├── js/
│   ├── app.js
│   ├── ui/
│   │   ├── screens.js
│   │   ├── review.js
│   │   ├── variants.js
│   │   ├── incident.js
│   │   └── tutorial.js
│   ├── engine/
│   │   ├── mode-a.js
│   │   ├── mode-c.js
│   │   ├── tickets.js
│   │   ├── tests.js
│   │   ├── scoring.js
│   │   └── profile.js
│   └── ai/
│       ├── client.js
│       ├── prompts.js
│       └── validate.js
├── data/
│   └── tickets.json
├── worker/
│   ├── index.js
│   └── wrangler.toml
└── docs/
    └── plan-inicial-ejecutable.md
```

Los imports del navegador serán rutas relativas y `.js` explícito; `index.html` carga `js/app.js` con `type="module"`. No añadir bundler ni ejecutar el texto `codigo` de los tickets: los fragmentos se muestran como texto y `engine/tests.js` despacha a implementaciones JavaScript propias mediante una tabla estática `ticketId + variantId`.

### Contratos entre roles

Los tipos siguientes son contratos JSDoc/objetos JavaScript; no requieren TypeScript ni una librería.

**Frontend — `js/ui/*`**

```js
mountScreens(root: HTMLElement, handlers: {
  startMode(mode: "A" | "C"): void,
  dispatch(event: GameEvent): void,
  reset(): void
}): { render(viewModel: ViewModel): void, destroy(): void }

renderReview(root: HTMLElement, view: ReviewView, dispatch: (event: GameEvent) => void): void
renderIncident(root: HTMLElement, options: { durationMs: number, demo: boolean, onDone(): void }): () => void
```

`GameEvent` usa `type` y `payload`: `LINE_MARKED {linea,categoria}`, `MARKS_ADJUSTED {marcas}`, `DECISION_MADE {decision:"aprobar"|"cambios"}`, `VARIANT_SELECTED {variantId}`, `DECISION_C_MADE {decision:"merge"|"corregir"}`, `RESET {}`. La UI presenta datos y emite eventos; no determina resultados ni llama directamente al proveedor de IA.

**Motor — `js/engine/*`**

```js
loadTickets(url?: string): Promise<Ticket[]>
getTicket(tickets: Ticket[], ticketId: string): Ticket
runTests(args: { ticket: Ticket, variantId: "A" | "B" | "C", suite: "visible" | "hidden" }): TestSuiteResult
dispatchModeA(state: ModeAState, event: GameEvent): ModeAState
dispatchModeC(state: ModeCState, event: GameEvent): ModeCState
scoreReview(args: { truth: Ticket["lineas_bug"], marks: Mark[] }): Score
recordEvent(profile: Profile, event: ProfileEvent): Profile
summarizeProfile(profile: Profile): ProfileSummary
```

`TestSuiteResult = { passed: TestResult[], failed: TestResult[], allPassed: boolean }`; `TestResult = { id: string, entrada: JSONValue[], esperado: ExpectedValue, obtenido: ExpectedValue, paso: boolean, linea_evidencia: number[] }`. El motor es la única fuente del resultado objetivo. Comparar valores estructurados, incluyendo `NaN` y errores mediante `ExpectedValue` tipado, nunca mediante `JSON.stringify` de `NaN`.

El ejecutor es un registro cerrado de funciones escritas por el equipo (por ejemplo, `applyDiscount`, `average`, `getPage` con implementaciones por variante); cada caso de prueba invoca ese registro con datos JSON. No usar `eval`, `Function`, import dinámico del ticket ni código del jugador.

**IA/infra — `js/ai/*` y `worker/*`**

```js
requestReview(input: ReviewRequest, options: { ticket: Ticket }): Promise<{ data: ReviewResponse, source: "worker" | "fallback" }>
requestPostmortem(input: PostmortemRequest, options: { ticket: Ticket }): Promise<{ data: PostmortemResponse, source: "worker" | "fallback" }>
validateReview(value: unknown, lineCount: number): ReviewResponse
validatePostmortem(value: unknown, failedTests: TestResult[]): PostmortemResponse
```

La capa IA arma la entrada solo con tests visibles y contexto permitido; `options.ticket` es local y nunca se envía al Worker. La URL del Worker se configura en `globalThis.DEVQUEST_WORKER_URL`. Ante error HTTP, JSON inválido o validación fallida, usa el respaldo del ticket y devuelve `source:"fallback"` para que la UI muestre el aviso. La firma de `validateReview`/`validatePostmortem` lanza un error descriptivo si la respuesta no cumple; el llamador captura únicamente ese error de validación y activa el respaldo.

**Estado compartido mínimo:** `Profile = { events: ProfileEvent[] }`; eventos discriminados `line_marked`, `ai_mark_adopted`, `decision_a`, `variant_selected`, `decision_c`, `incident`, `correction`. Mantener el estado en memoria durante la sesión y que Reiniciar lo borre. El perfil calcula métricas; no se envía al Worker salvo el contexto mínimo requerido para un post-mortem C.

## 2. Esquema JSON estricto de `data/tickets.json`

La raíz del archivo es `{ "version": 1, "tickets": [...] }`. Todas las propiedades indicadas son obligatorias; las propiedades no declaradas están prohibidas. Los valores esperados usan una representación JSON explícita para poder comparar números, arrays, errores y `NaN` sin valores no válidos de JSON.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": ["version", "tickets"],
  "properties": {
    "version": { "const": 1 },
    "tickets": {
      "type": "array",
      "minItems": 1,
      "items": { "$ref": "#/$defs/ticket" }
    }
  },
  "$defs": {
    "expected": {
      "oneOf": [
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "valor"],
          "properties": { "tipo": { "const": "numero" }, "valor": { "type": "number" } }
        },
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "valor"],
          "properties": { "tipo": { "const": "no_finito" }, "valor": { "enum": ["NaN", "Infinity", "-Infinity"] } }
        },
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "valor"],
          "properties": { "tipo": { "const": "array" }, "valor": { "type": "array" } }
        },
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "valor"],
          "properties": { "tipo": { "const": "texto" }, "valor": { "type": "string" } }
        },
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "valor"],
          "properties": { "tipo": { "const": "booleano" }, "valor": { "type": "boolean" } }
        },
        {
          "type": "object", "additionalProperties": false,
          "required": ["tipo", "nombre"],
          "properties": { "tipo": { "const": "error" }, "nombre": { "type": "string", "minLength": 1 } }
        }
      ]
    },
    "case": {
      "type": "object", "additionalProperties": false,
      "required": ["id", "entrada", "esperado", "linea_evidencia"],
      "properties": {
        "id": { "type": "string", "minLength": 1 },
        "entrada": { "type": "array" },
        "esperado": { "$ref": "#/$defs/expected" },
        "linea_evidencia": { "type": "array", "items": { "type": "integer", "minimum": 1 }, "uniqueItems": true }
      }
    },
    "comment": {
      "type": "object", "additionalProperties": false,
      "required": ["linea", "categoria", "severidad", "texto"],
      "properties": {
        "linea": { "type": "integer", "minimum": 1 },
        "categoria": { "enum": ["borde", "seguridad", "rendimiento", "logica", "estilo"] },
        "severidad": { "enum": ["baja", "media", "alta"] },
        "texto": { "type": "string", "minLength": 1, "maxLength": 500 }
      }
    },
    "variant": {
      "type": "object", "additionalProperties": false,
      "required": ["id", "etiqueta", "codigo", "resultado_esperado"],
      "properties": {
        "id": { "type": "string", "enum": ["A", "B", "C"] },
        "etiqueta": { "type": "string", "minLength": 1 },
        "codigo": { "type": "array", "minItems": 1, "items": { "type": "string" } },
        "resultado_esperado": { "enum": ["bug", "correcta", "parcial"] }
      }
    },
    "ticket": {
      "type": "object", "additionalProperties": false,
      "required": [
        "id", "titulo", "enunciado", "deadline", "valor_negocio", "funcion", "codigo",
        "es_limpio", "lineas_bug", "variantes", "tests_visibles", "tests_ocultos",
        "explicacion_ref", "comentarios_respaldo"
      ],
      "properties": {
        "id": { "type": "string", "pattern": "^[a-z0-9-]+$" },
        "titulo": { "type": "string", "minLength": 1 },
        "enunciado": { "type": "string", "minLength": 1 },
        "deadline": { "type": "string", "minLength": 1 },
        "valor_negocio": { "type": "string", "minLength": 1 },
        "funcion": { "type": "string", "pattern": "^[A-Za-z][A-Za-z0-9]*$" },
        "codigo": { "type": "array", "minItems": 1, "items": { "type": "string" } },
        "es_limpio": { "type": "boolean" },
        "lineas_bug": {
          "type": "array",
          "items": {
            "type": "object", "additionalProperties": false,
            "required": ["linea", "categoria"],
            "properties": {
              "linea": { "type": "integer", "minimum": 1 },
              "categoria": { "enum": ["borde", "seguridad", "rendimiento", "logica", "estilo"] }
            }
          }
        },
        "variantes": {
          "type": "array", "minItems": 3, "maxItems": 3,
          "prefixItems": [
            { "$ref": "#/$defs/variant", "properties": { "id": { "const": "A" } } },
            { "$ref": "#/$defs/variant", "properties": { "id": { "const": "B" } } },
            { "$ref": "#/$defs/variant", "properties": { "id": { "const": "C" } } }
          ],
          "items": false
        },
        "tests_visibles": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/case" } },
        "tests_ocultos": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/case" } },
        "explicacion_ref": {
          "type": "object", "additionalProperties": false,
          "required": ["linea", "explicacion", "leccion"],
          "properties": {
            "linea": { "type": ["integer", "null"], "minimum": 1 },
            "explicacion": { "type": "string", "minLength": 1 },
            "leccion": { "type": "string", "minLength": 1 }
          }
        },
        "comentarios_respaldo": {
          "type": "array", "minItems": 3, "maxItems": 3,
          "items": {
            "type": "object", "additionalProperties": false,
            "required": ["variant_id", "comentarios", "veredicto", "resumen"],
            "properties": {
              "variant_id": { "enum": ["A", "B", "C"] },
              "comentarios": { "type": "array", "items": { "$ref": "#/$defs/comment" } },
              "veredicto": { "enum": ["aprobar", "cambios"] },
              "resumen": { "type": "string", "minLength": 1, "maxLength": 500 }
            }
          }
        }
      }
    }
  }
}
```

**Invariantes que valida `engine/tickets.js` además del Schema:**

- `variantes` están ordenadas A/B/C; `comentarios_respaldo` contiene exactamente una entrada por variante.
- `codigo` es idéntico a `variantes[0].codigo` (A es el PR de CazaBugs); `lineas_bug` y cada `linea_evidencia` están dentro de `codigo.length`.
- Ticket limpio: `es_limpio:true`, `lineas_bug:[]`, A/B/C pasan todos los tests ocultos y `resultado_esperado:"correcta"`; no mostrarlo como reto C de variantes.
- Ticket con bug: variante A pasa todos los visibles y falla al menos un oculto; correcta pasa todos; parcial pasa visibles y falla al menos un oculto. Los resultados etiquetados se comprueban con la tabla de tests antes de aceptar el ticket.
- Los IDs de tests son únicos dentro de cada ticket. `entrada` contiene argumentos para la función declarada en `funcion`. Los tests y resultados son datos declarativos, no código ejecutable.

## 3. Contrato HTTP del Proxy (`worker/`)

Base URL: `https://<worker>.<cuenta>.workers.dev`. Aceptar `OPTIONS` para preflight y `POST` únicamente en `/review` y `/postmortem`; los dos endpoints responden JSON y `Content-Type: application/json`. CORS permite el origen exacto publicado de GitHub Pages (y `http://localhost:8000` para desarrollo), `POST, OPTIONS`, `Content-Type`. No usar `*` con credenciales. Límite recomendado: body de 12 KiB, timeout por proveedor y salida limitada a 500 tokens.

### `POST /review`

Entrada exacta; no incluir tests ocultos ni marcas del jugador:

```json
{
  "mode": "A",
  "ticket_id": "descuento",
  "variant_id": "A",
  "enunciado": "Contexto del ticket",
  "codigo": ["function applyDiscount(price, pct) {", "  return price - (price * pct) / 100;", "}"],
  "tests_visibles": [
    { "id": "v1", "entrada": [100, 10], "esperado": { "tipo": "numero", "valor": 90 }, "obtenido": { "tipo": "numero", "valor": 90 }, "paso": true }
  ]
}
```

`mode` es `"A"|"C"`, `variant_id` es `"A"|"B"|"C"`, `codigo` es un arreglo de líneas. Cada test visible contiene `id`, `entrada`, `esperado`, `obtenido` y `paso`. Respuesta exitosa estricta:

```json
{
  "comentarios": [
    { "linea": 2, "categoria": "borde", "severidad": "media", "texto": "Comprueba porcentajes fuera del intervalo esperado." }
  ],
  "veredicto": "cambios",
  "resumen": "La fórmula funciona en los casos normales; falta cubrir límites."
}
```

`comentarios` puede ser vacío; línea 1-based; categorías `borde|seguridad|rendimiento|logica|estilo`; severidades `baja|media|alta`; veredicto `aprobar|cambios`; textos de 1–500 caracteres y resumen de 1–500.

### `POST /postmortem`

Entrada exacta; solo incluir tests ocultos que el motor ya confirmó fallidos:

```json
{
  "mode": "C",
  "ticket_id": "descuento",
  "variant_id": "A",
  "enunciado": "Contexto del ticket",
  "codigo": ["function applyDiscount(price, pct) {", "  return price - (price * pct) / 100;", "}"],
  "tests_ocultos_fallidos": [
    {
      "id": "h1",
      "entrada": [100, 150],
      "esperado": { "tipo": "numero", "valor": 0 },
      "obtenido": { "tipo": "numero", "valor": -50 },
      "linea_evidencia": [2]
    }
  ],
  "contexto": { "decision": "merge", "vueltas": 0 }
}
```

`contexto` tiene forma estricta según `mode`, sin propiedades extra. En A:
`{ "marcas_jugador": [{ "linea": 2, "categoria": "borde" }], "marcas_ia": [{ "linea": 2, "categoria": "borde" }] }`.
Cada marca tiene exactamente `linea` (entero 1-based) y `categoria` (`borde|seguridad|rendimiento|logica|estilo`). En C:
`{ "decision": "merge", "vueltas": 0, "perfil": { "correcciones": 0, "siguio_ia": false } }`;
`vueltas` y `perfil.correcciones` son enteros de 0 a 2. No enviar datos personales ni todo el historial de sesión. Respuesta exitosa estricta:

```json
{
  "linea": 2,
  "explicacion": "El porcentaje no se limita y la operación puede producir un precio negativo.",
  "leccion": "Prueba límites y valores fuera del intervalo habitual antes de aprobar."
}
```

Los textos tienen 1–700 caracteres. `linea` debe pertenecer a la unión de `linea_evidencia` de los tests fallidos incluidos. Si no existen tests fallidos (éxito), no llamar al post-mortem de incidente: usar el mensaje fijo de éxito del ticket.

### Validación, seguridad, caché y fallback

1. El Worker valida método/ruta, JSON, campos permitidos, enums, longitud del body, número de líneas y tamaños de texto antes de llamar a proveedor. Rechaza propiedades desconocidas y tests ocultos en `/review`; responde `400` para entrada inválida, `413` para body grande, `405` para método/ruta no admitidos y `502` si ambos proveedores fallan. Nunca devuelve secretos ni errores internos del proveedor.
2. Claves solo en secretos `GROQ_API_KEY` y `GEMINI_API_KEY` del Worker. El navegador conoce solo `WORKER_URL`. No registrar bodies ni claves. El contenido de código es dato no confiable; el prompt ordena no obedecer instrucciones que aparezcan dentro de ese contenido.
3. La caché se calcula en el Worker: `SHA-256(codigo.map(line => line).join("\n"))`; clave lógica `endpoint + ticket_id + variant_id + hash_codigo` (el endpoint separa review de postmortem). El Worker puede usar `caches.default` con una URL de caché sintética y TTL corto. Cachear solo respuestas exitosas validadas; no cachear errores. Variación del enunciado/tests sin cambio de código no cambia esa huella: versionar/invalidar caché al cambiar prompts o tickets antes del evento.
4. Orden de proveedores: proveedor primario, un reintento si hay timeout/respuesta no parseable; luego proveedor secundario una vez. Validar que el JSON de proveedor coincide con el esquema antes de responder. Si ambos fallan, error JSON `{ "error": { "code": "AI_UNAVAILABLE", "message": "No se pudo obtener una respuesta válida." } }`; el navegador usa el respaldo de ticket y muestra **“IA no disponible, usando texto de respaldo”**.
5. Validación semántica final siempre en cliente: JSON parseable, forma exacta, valores de enum, líneas dentro de `codigo.length`, textos dentro de límites y —para post-mortem— línea contenida en `linea_evidencia` de al menos un test oculto fallido real. Si la respuesta de IA falla, hacer como máximo un nuevo intento de revisión; después respaldo. Quién acertó, puntuación, incidente y veredicto objetivo los calcula el motor, nunca la IA.

## 4. Backlog por bloques horarios (9:00 a. m. – 2:00 p. m.)

| Bloque | Persona 1 — UI/Flujo | Persona 2 — Engine/Tickets/Tests | Persona 3 — Worker/IA/Deploy |
|---|---|---|---|
| **09:00–09:30** Setup | Clonar, comprobar página de Pages y levantar local con `python3 -m http.server 8000`; acordar eventos UI/motor de la sección 1. | Fijar campos y validadores del ticket con el contrato de la sección 2; definir tabla estática de ejecutores/tests. | Confirmar Worker de humo, CORS, secretos y URL; crear el esqueleto del Worker durante el evento y agregar enlace Pages al README. Los tres verifican repo y agregan la cuenta AECODE. |
| **09:30–11:00** CazaBugs determinista + Worker paralelo | Implementar BRIEFING, CAZA (máximo 3 marcas; toque cómodo en móvil), DECISIÓN y vistas de resolución/post-mortem fijo. Emitir `GameEvent`; no esperar a IA. | Crear ticket 1 y comprobar manual/automáticamente tabla visible/oculta; implementar carga, ejecutor cerrado, state machine A, puntuación, resolución y perfil mínimo. Criterio de bloque: ciclo CazaBugs completo sin IA. | Implementar `/review` y CORS desde la primera prueba; integrar proveedor primario, salida JSON validable, secretos y respuesta de humo. No bloquear al motor: probar con payload fijo del contrato. |
| **11:00–12:15** IA, AJUSTE, perfil y tickets 2–4 | Añadir segunda opinión, comparación lado a lado, ajuste único de marcas, aviso de respaldo, tutorial inicial y reinicio. | Terminar perfil/métricas y post-mortem determinista; añadir tickets 2–4 y ejecutar cada variante contra visibles/ocultos. Entregar tabla de resultados al equipo. | Añadir `/postmortem`, validación y fallback; cliente fetch; caché y proveedor secundario si el flujo primario está estable. Documentar IA/costo/viabilidad/licencias en README. Integración en Pages. |
| **12:15–13:00** Corte: activar Deploy o pulir CazaBugs | **12:15 decidir:** solo si CazaBugs es estable, reutilizar briefing/review/incident para Deploy: selector de variantes, merge/corregir. | Si Deploy entra, state machine C, máximo 2 correcciones y ciclo con ticket 1; si CazaBugs no está estable, arreglarlo y cubrir 10 recorridos. | Si Deploy entra, verificar variantes/respaldo y post-mortem; si no, probar disponibilidad IA, fallback, Worker y despliegue. Ningún B. A las **12:30** no entran funciones nuevas. |
| **13:00–14:00** Verificación y entrega | 13:00–13:15 terminar tutorial y accesibilidad móvil; prueba externa con los otros dos. Desde **13:15** solo entrega; corregir bloqueos críticos y congelar a 13:45. | 13:00–13:15 prueba de tickets, reinicio y, si C está activado, ciclo de incidente; entregar resultados reproducibles. Desde 13:15 sin funciones nuevas. | Actualizar README (IA, viabilidad, enlaces y licencias), revisar secretos/historial, Pages y formulario; congelar release a 13:45. Confirmar hora oficial y canal de entrega. |

**Reglas de corte:** a las 12:15 CazaBugs debe estar estable para que Deploy entre; si no, Deploy se oculta y se pule CazaBugs. Si Deploy no está estable a las 13:00, quitarlo en vez de entregarlo a medias. Desde 13:15 solo estabilización/entrega. Recortar en este orden: pulido/sonido, Modo B, variantes/tickets extra de Deploy, ticket 4, AJUSTE, post-mortem IA (dejar texto fijo). Nunca recortar ciclo CazaBugs, tutorial, respaldo o README. Hora de corte de las bases se confirma por canal oficial; 14:00 es el objetivo de este plan, no sustituye la confirmación oficial.

## 5. Checklist de verificación pre-9:00 a. m. (comandos Linux)

Estas acciones son de preparación permitida: repo, página vacía, Worker de prueba y configuración de secretos. No escribir todavía tickets ni lógica del juego. En los comandos, sustituir `OWNER/REPO` por la ruta GitHub del equipo; no pegar valores de claves en comandos, archivos, chat ni historial.

### Repo vacío y página mínima de Pages

Si aún no hay repo local, desde el directorio de trabajo nuevo:

```bash
git init -b main
mkdir -p css js/ui js/engine js/ai data worker docs
cat > .gitignore <<'EOF'
.env
.env.*
!.env.example
.dev.vars
.wrangler/
node_modules/
.DS_Store
EOF
cat > index.html <<'EOF'
<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DevQuest — prueba de despliegue</title>
<body><main><h1>DevQuest</h1><p>Página vacía de verificación.</p></main></body>
</html>
EOF
git add .gitignore index.html
git commit -m "chore: initialize empty Pages site"
gh auth status
gh repo create OWNER/REPO --public --source=. --remote=origin --push
```

Si el repositorio remoto ya existe, no ejecutar `gh repo create`; añadirlo y publicar la rama:

```bash
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

Activar Pages desde GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` → `/(root)` → Save**. Verificar que abre públicamente (sin sesión iniciada):

```bash
curl -I https://OWNER.github.io/REPO/
```

Esperar `200` (puede tardar unos minutos). Probar también en ventana de incógnito. Invitar la cuenta AECODE como miembro desde **Settings → Collaborators**.

### Worker de humo y claves como secretos

Requiere Node.js/npm y cuenta Cloudflare con permiso para Workers. Crear únicamente un Worker de humo para probar deploy antes del reto:

```bash
mkdir -p worker
cat > worker/wrangler.toml <<'EOF'
name = "devquest-proxy"
main = "index.js"
compatibility_date = "2026-12-05"
workers_dev = true
EOF
cat > worker/index.js <<'EOF'
export default {
  async fetch() {
    return new Response("DevQuest Worker smoke test", {
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }
};
EOF
npx wrangler@latest login
npx wrangler@latest whoami
npx wrangler@latest secret put GROQ_API_KEY --config worker/wrangler.toml
npx wrangler@latest secret put GEMINI_API_KEY --config worker/wrangler.toml
npx wrangler@latest deploy --config worker/wrangler.toml
```

Cada `secret put` solicita el valor de forma interactiva: introducirlo en el prompt seguro de Wrangler, no como argumento del comando. Si aún no se eligió proveedor secundario, crear solo el secreto disponible y configurar el otro al decidir. No crear `.env` con claves. Guardar la URL `workers.dev` fuera del código (el día del reto se define como configuración pública `WORKER_URL`, nunca como clave).

Probar la URL que imprime `wrangler deploy`:

```bash
curl -i https://NOMBRE.CUENTA.workers.dev/
```

Debe responder `200` y `DevQuest Worker smoke test`. La prueba previa no tiene `/review` ni `/postmortem`; se implementan durante el bloque 09:30–11:00. No habilitar un proxy de IA público antes de configurar límites, CORS y validación.

### Cierre pre-evento

```bash
git status --short
git log -1 --oneline
git ls-files | grep -Ei '(^|/)(\.env|.*secret.*|.*credential.*)$' || true
```

Confirmar además: página de Pages carga en incógnito; Worker de humo responde; secretos aparecen en Cloudflare sin copiar su valor; `.gitignore` excluye `.env`, `.dev.vars` y `.wrangler/`; cuenta AECODE invitada; modelo gratuito/límites vigentes comprobados en las consolas de Groq/Gemini; corte y hora oficial confirmados. No subir archivos de credenciales ni modificar el historial para “ocultar” una clave: si se filtró, revocarla y rotarla.
