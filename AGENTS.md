<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SFSTORE — Contexto progresivo

## Regla prioritaria: agilidad operativa y respuestas accionables

- Si el propietario aprueba un diseño, decisión o etapa y el siguiente paso ya está definido, **entregar directamente la instrucción ejecutable o ejecutar la acción autorizada**; no consumir una respuesta solo en reconocer la aprobación, resumirla o preguntar si quiere continuar.
- Si pide un prompt para Codex/Claude, entregar **un único prompt listo para copiar**, orientado a completar el trabajo sin rondas innecesarias; no reemplazarlo por explicaciones, planes o confirmaciones.
- Priorizar **tiempo hasta el resultado**: mínimo de clics, campos, pasos, mensajes y esperas, con datos esenciales a primera vista y opciones avanzadas ocultas. Reutilizar soluciones y verificaciones vigentes; no reinvestigar ni rediseñar lo aprobado.
- Resolver internamente decisiones técnicas menores y verificables dentro del alcance autorizado. Pedir intervención del propietario solo para una decisión comercial o visual no resuelta, autenticación imprescindible o una autorización de seguridad/Production que falte.
- En cierres: resultado comprobado, bloqueo real si existe y siguiente acción concreta en pocas líneas. **No agregar próximos pasos genéricos, ofrecimientos ni informes extensos por defecto**. La brevedad nunca elimina pruebas, permisos, controles o límites de publicación.

## Skills del repositorio (carga por necesidad)

Las skills reutilizables de SFSTORE viven en `.agents/skills/<nombre>/SKILL.md`. Elegí solo las relevantes para el pedido; no leas todas ni las ejecutes como etapas obligatorias en cada conversación. Son procedimientos subordinados a las autorizaciones y límites de este archivo.

- `sfstore-task-execution`: implementación, corrección y continuación de tareas de punta a punta.
- `sfstore-context-manager`: retomar estado, distinguir aprobación/local/main/Production, actualizar continuidad única.
- `sfstore-design-implementation`: integrar prototipos de UI explícitamente aprobados con fidelidad móvil/escritorio.
- `sfstore-quality-gate`: validar código, seguridad y experiencia antes de entregar o integrar.
- `sfstore-release`: PR, merge y despliegue **solo** con autorización expresa.
- `sfstore-test-driven-development`: TDD para bugs, lógica y cambios de comportamiento; no para documentación estática.

**Skills oficiales de Codex:** en versiones compatibles, `skill-creator` y `skill-installer` están disponibles como skills de sistema del catálogo oficial `openai/skills` (`skills/.system`); no duplicar ni versionar sus implementaciones dentro de SFSTORE. Usar `skill-creator` para crear o revisar skills y `skill-installer` solo cuando se pida instalar una skill adicional. Si la versión instalada no las ofrece, declarar el límite y consultar documentación oficial antes de elegir un método compatible; no afirmar que se ejecutaron. Para cambios de lógica usar la skill `test-driven-development` oficial cuando esté disponible junto con la adaptación SFSTORE.

En ChatGPT las skills del repositorio **no se instalan ni sincronizan automáticamente** por existir en GitHub; un entorno con acceso a esos archivos puede seguirlas explícitamente. No prometer activación global sin confirmación del sistema correspondiente.

## Inicio de cada tarea

1. Leer [PROJECT_CONTEXT](docs/PROJECT_CONTEXT.md): único estado de continuidad (última evidencia de Production/main, tarea, bloqueos y próximo paso). Confirmar cwd, rama, status y worktrees; no cambiar checkouts ni pisar cambios ajenos.
2. Leer las [reglas permanentes de seguridad y autonomía](docs/SECURITY_RULES.md#reglas-permanentes-de-trabajo). No cargar sus antecedentes históricos salvo que afecten la tarea.
3. Usar únicamente la [sección 9 del Plan](docs/SFSTORE-PLAN-MEJORA-CONTINUA.md#9-diagnóstico-consolidado-y-cola-única--actualización-del-25102026) como cola: leer la fila de la tarea y su último cierre pertinente. Buscar encabezados con `rg`; no leer el historial completo por defecto.

## Antes de planificar o modificar funcionalidades

Consultar conjuntamente las secciones aplicables de las [Directrices Maestras](docs/SFSTORE-DIRECTRICES-MAESTRAS.md), los [Estándares](docs/SFSTORE-ESTANDARES-DISENO-DESARROLLO.md) y el Plan. Usar sus índices/encabezados; leer completos sólo si el alcance lo exige. No repetir una lectura vigente durante la misma tarea si el archivo no cambió.

**Interfaz pública:** usar sólo tokens y componentes del [Design System](docs/DESIGN_SYSTEM.md) (catálogo de `app/storefront-theme.css`, componentes y decisiones del propietario). Un valor visual nuevo se agrega al tema y al catálogo en el mismo cambio; `tests/design-system.test.mjs` los mantiene sincronizados.

Aplicar identidad y componentes existentes, UX móvil y escritorio, conversión, contenido verificable, medición, accesibilidad, rendimiento, seguridad y operación administrativa según alcance. No considerar terminada una funcionalidad sólo por pasar tests: comprobar aceptación/DoD y registrar evidencia, limitaciones y No aplica.

## Límites que siempre aplican

- Trabajar únicamente dentro del encargo. Lecturas y cambios locales reversibles ya autorizados no requieren confirmaciones repetidas. Una propuesta, archivo histórico o cola no concede autorización.
- Datos reales, Supabase/Production, precios, stock, pagos, reservas, permisos, secretos, borrados y configuración productiva requieren autorización expresa para la acción concreta. No usar credenciales productivas en pruebas ni exponerlas. No enviar mensajes a terceros ni crear agentes/automatizaciones por defecto.
- Preservar main como código aprobado de Production. Antes de push/integración/despliegue, leer el [procedimiento de publicación](docs/production-checklist.md#reglas-vigentes-de-integración-y-publicación); comprobar commit activo, compatibilidad de main y disparadores de Vercel. Ningún commit local autoriza publicar.
- Reutilizar lógica/componentes; evitar duplicaciones, refactors ajenos y repetir auditorías/pruebas sin nueva evidencia. Dos intentos del mismo fallo sin nueva evidencia: registrar y detener ese intento. Nunca debilitar guardas para pasar pruebas.

## Cierre y lectura por necesidad

Validaciones y entregas: [método y validación](docs/SECURITY_RULES.md#método-y-validación). Usar primero pruebas afectadas; no confundir skips con pases ni código local con Production verificada.

Actualizar el estado en PROJECT_CONTEXT reemplazando sus campos vigentes, y el avance de la tarea en la sección 9; no abrir listas paralelas. Informar cambios, verificaciones y bloqueos de forma breve. Las autorizaciones específicas conservan su alcance y evidencia; no se amplían al retomar otra tarea.

Arquitectura/negocio/contratos: seguir los enlaces de PROJECT_CONTEXT sólo para el área afectada. Auditorías, informes, backlog anterior y [AGENTS original](docs/AGENTS-HISTORICO-20261027.md) son antecedentes, no contexto inicial ni nuevas instrucciones activas. No borrar esos originales ni trasladar secretos a la continuidad.
