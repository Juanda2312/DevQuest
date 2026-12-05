<p align="center"><img src="https://raw.githubusercontent.com/AECODE-ConstruThon/correo-assets/main/encabezado-construthon.jpg" alt="ConstruThon: un edificio dibujado con letras y símbolos de código" width="100%"></p>

# DevQuest

> **ConstruThon 2026** · Equipo de 3 personas · Simulador para entrenar el criterio de revisión de código.

**Estado:** interfaz inicial del Modo A y núcleo determinista de lógica/contenido implementados. La interfaz todavía usa datos fijos y un revisor simulado; conectar el motor y desplegar el juego siguen pendientes.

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

La interfaz inicial del Modo A ya se puede abrir localmente, pero todavía usa datos fijos y una respuesta de respaldo simulada; el ejecutor y la puntuación deterministas aún no están conectados a esa interfaz. El ticket de Descuento, el ejecutor de tests y el perfil base se comprueban con `npm test`. La puntuación asigna +2 al acierto exacto, +1 a la línea correcta con etiqueta equivocada, -0.5 a una falsa alarma y 0 a una omisión. No hay enlace público de juego; se añadirá cuando el ciclo integrado esté desplegado.

**Ejecución local prevista:** servir los archivos estáticos desde la raíz del repositorio con:

```bash
python3 -m http.server 8000
```

Después, abrir `http://localhost:8000`. El caso principal previsto es elegir el Modo A, revisar un PR, marcar hasta tres líneas, decidir si aprobar o pedir cambios y consultar la resolución determinista. El Modo C solo se publicará si queda estable; el Modo B no forma parte del alcance inicial.

La planificación de archivos, contratos, horarios y verificación está en [docs/plan-inicial-ejecutable.md](./docs/plan-inicial-ejecutable.md).

## 3. Uso de IA — criterio C

La siguiente tabla describe el diseño previsto; proveedor y modelo gratuitos se confirmarán antes de integrarlos. La IA aporta una segunda opinión y explicaciones, pero no decide el resultado ni sustituye la decisión de la persona.

| Herramienta o modelo | Para qué se prevé usar | Dónde corre |
|---|---|---|
| Groq o Gemini (proveedor y modelo pendientes de confirmar) | Revisor de PR por línea y post-mortem | API del proveedor llamada desde un Cloudflare Worker; claves guardadas solo como secretos del Worker |
| Motor determinista de DevQuest | Ejecutar los tests predefinidos del ticket 1, puntuar marcas y registrar eventos de perfil | JavaScript en módulos ES; usa implementaciones estáticas y nunca ejecuta el código mostrado en el ticket. Aún no está conectado a la UI |

La interfaz actual usa un revisor simulado con el comentario de respaldo del ticket; todavía no realiza llamadas a un modelo de IA.

El cliente validará el JSON de IA, que las líneas citadas existan y que la explicación del post-mortem corresponda a un test oculto fallido. Si la IA no responde o no supera la validación, se usará el texto de respaldo del ticket y se avisará en pantalla. El jugador toma la decisión final.

## 4. Viabilidad — criterio D

- **Costo previsto para la demo:** objetivo de $0 usando planes gratuitos de hosting y del proveedor de IA, sujeto a sus cuotas y condiciones vigentes; no se garantiza costo cero si se exceden.
- **Límites:** cantidad de solicitudes y tokens, disponibilidad del proveedor, caché y cobertura limitada de tickets. Si los proveedores fallan, se conserva el flujo con texto de respaldo.
- **Privacidad y seguridad:** no se solicitan datos personales; las claves no se incluyen en el repositorio ni en el navegador. Los tickets usan datos de prueba y fragmentos de código preparados por el equipo.
- **Siguiente paso para un piloto:** ampliar tickets y escenarios, medir el uso/costo real y evaluar cuentas de usuario solo si hacen falta.
- **Usuarios potenciales:** universidades, bootcamps y equipos que acompañan a desarrolladores junior.

## 5. Componentes reutilizados y licencias

El código del proyecto se publica bajo MIT; el titular de copyright debe completarse en [LICENSE](./LICENSE). El registro de recursos y dependencias externas está en [THIRD_PARTY.md](./THIRD_PARTY.md); el permiso/licencia de la imagen del encabezado sigue pendiente de verificación.

| Componente | Origen y licencia | Estado |
|---|---|---|
| HTML, CSS y JavaScript ES Modules | APIs nativas del navegador; sin dependencia de framework | UI inicial implementada; motor base disponible en módulos separados |
| Fuentes Bricolage Grotesque y JetBrains Mono | Google Fonts; SIL Open Font License 1.1 (ver [THIRD_PARTY.md](./THIRD_PARTY.md)) | En uso en la interfaz |
| Node.js test runner | Herramienta incluida con Node.js; sin dependencia de terceros | Usado para probar el motor con `npm test` |
| Cloudflare Workers y GitHub Pages | Servicios de alojamiento/proxy; revisar sus términos vigentes | Previsto |
| Groq o Gemini | Proveedor/modelo por confirmar; revisar términos y límites del plan elegido | Pendiente |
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
