<p align="center"><img src="https://raw.githubusercontent.com/AECODE-ConstruThon/correo-assets/main/encabezado-construthon.jpg" alt="ConstruThon: un edificio dibujado con letras y símbolos de código" width="100%"></p>

# DevQuest

> **ConstruThon 2026** · Equipo de 3 personas · Simulador para entrenar el criterio de revisión de código.

**Estado:** interfaz de escritorio del Modo A conectada a los tickets, al motor determinista y al Worker de IA. El despliegue público del juego sigue pendiente.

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

**Qué cambia:** la persona practica cómo revisar código ajeno, decidir si aprobarlo y comprobar el resultado con evidencia. El perfil de sesión busca mostrar precisión, falsas alarmas y cuándo seguir una sugerencia de IA ayudó o perjudicó. La decisión final sigue siendo de quien juega.

## 2. Cómo probar la solución — criterio B

La interfaz de escritorio carga los tickets, ejecuta sus tests visibles y ocultos y muestra una segunda opinión del Worker. Si se aprueba un PR con tests ocultos fallidos, solicita también el post-mortem. Ante fallo de red o respuesta inválida, muestra el texto fijo del ticket. Los tests del ticket, el motor, la puntuación y el perfil se comprueban con `npm test`. No hay enlace público del juego.

El proxy de IA está desplegado en Cloudflare Worker: `https://devquest-ai-proxy.devquest-synnous025.workers.dev`.

**Ejecución local prevista:** servir los archivos estáticos desde la raíz del repositorio con:

```bash
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000`. El caso principal previsto es elegir el Modo A, revisar un PR, marcar hasta tres líneas, decidir si aprobar o pedir cambios y consultar la resolución determinista. El Modo C solo se publicará si queda estable; el Modo B no forma parte del alcance inicial.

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

La integración ofrece `/review` y `/postmortem` mediante el Worker, con Groq como proveedor primario y Gemini como respaldo según los secretos configurados. La UI envía solo tests visibles a `/review`; para `/postmortem` envía solo tests ocultos fallidos confirmados por el motor. El cliente valida el esquema y que las líneas citadas existan. Ante fallo de red o respuesta inválida, usa el texto fijo del ticket y devuelve `source:"fallback"` para indicarlo. La IA aporta una segunda opinión, pero no decide el resultado ni sustituye la decisión de la persona.

| Herramienta o modelo | Para qué se prevé usar | Dónde corre |
|---|---|---|
| Groq (`llama-3.3-70b-versatile`) y Gemini (`gemini-2.5-flash`) | Revisor de PR por línea y post-mortem, con salida JSON estricta | API del proveedor llamada desde un Cloudflare Worker; claves `GROQ_API_KEY` y `GEMINI_API_KEY` configuradas solo como secretos |
| Motor determinista de DevQuest | Ejecutar tests, puntuar marcas y registrar eventos de perfil | JavaScript en módulos ES; usa implementaciones estáticas y nunca ejecuta el código mostrado en el ticket |

El jugador conserva la decisión final; la puntuación y el incidente siguen determinados por el motor, no por el modelo de IA.

## 4. Viabilidad — criterio D

- **Costo previsto para la demo:** objetivo de $0 usando planes gratuitos de hosting y del proveedor de IA, sujeto a sus cuotas y condiciones vigentes; no se garantiza costo cero si se exceden.
- **Límites:** cantidad de solicitudes y tokens, disponibilidad del proveedor y cobertura limitada de tickets. Hay timeout, reintento acotado y proveedor secundario; si ambos fallan, se conserva el flujo con texto de respaldo.
- **Privacidad y seguridad:** no se solicitan datos personales; las claves no se incluyen en el repositorio ni en el navegador. Los tickets usan datos de prueba y fragmentos de código preparados por el equipo. El Worker es público: CORS restringe orígenes de navegador, pero no autentica clientes ni evita solicitudes directas; añadir límites de uso antes de difundirlo ampliamente.
- **Siguiente paso para un piloto:** ampliar tickets y escenarios, medir el uso/costo real y evaluar cuentas de usuario solo si hacen falta.
- **Usuarios potenciales:** universidades, bootcamps y equipos que acompañan a desarrolladores junior.

## 5. Componentes reutilizados y licencias

El código del proyecto se publica bajo MIT; el titular de copyright debe completarse en [LICENSE](./LICENSE). El registro de recursos y dependencias externas está en [THIRD_PARTY.md](./THIRD_PARTY.md); el permiso/licencia de la imagen del encabezado sigue pendiente de verificación.

| Componente | Origen y licencia | Estado |
|---|---|---|
| HTML, CSS y JavaScript ES Modules | APIs nativas del navegador; sin dependencia de framework | UI de escritorio y motor conectados |
| Fuentes Bricolage Grotesque y JetBrains Mono | Google Fonts; SIL Open Font License 1.1 (ver [THIRD_PARTY.md](./THIRD_PARTY.md)) | En uso en la interfaz |
| Node.js test runner | Herramienta incluida con Node.js; sin dependencia de terceros | Usado para probar el motor con `npm test` |
| Cloudflare Workers y GitHub Pages | Servicios de alojamiento/proxy; revisar sus términos vigentes | Worker desplegado; juego pendiente |
| Groq y Gemini | APIs de modelos; revisar términos y límites del plan elegido | Integradas mediante secretos del Worker |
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
