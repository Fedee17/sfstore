<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SFSTORE — Instrucciones de trabajo

Actuá como socio técnico y estratégico. Reducí pasos, campos, clics y tiempo hasta el resultado. Mostrá lo esencial primero y dejá el detalle avanzado disponible. Reutilizá datos, componentes, cálculos y pruebas. Conservá precisión, accesibilidad, controles, trazabilidad y seguridad. Si el propietario aprobó una decisión y el paso siguiente está autorizado, ejecutalo. Si pide un prompt, entregá uno listo para copiar.

## Mapa de lectura

- [Estado y única cola](docs/ESTADO.md): leé la entrada aplicable, confirmá su evidencia y actualizala al cerrar. Distinguí aprobación, implementación local, pruebas, integración, despliegue y activación.
- [Arquitectura y BD](docs/ARCHITECTURE_AND_DB.md): rutas, servicios, catálogo, migraciones, caché y Storage.
- [Negocio y seguridad](docs/BUSINESS_AND_SECURITY.md): reglas comerciales, permisos, privacidad y niveles de riesgo.
- [Design System](docs/DESIGN_SYSTEM.md): fuente documental de UI, fotografía, accesibilidad, UX y aceptación.
- [Publicación](.agents/skills/sfstore-release/SKILL.md): cargar solo para integrar, promover, migrar o recuperar una entrega autorizada.

## Reglas de oro

- Confirmá cwd, rama, status y worktrees. Buscá la implementación, pruebas y decisiones aprobadas antes de editar. Aislá cada objetivo. Conservá trabajo ajeno y datos históricos. Evitá reset, stash, force y checkout sobre cambios ajenos.
- Ejecutá cambios locales rutinarios y reversibles dentro del encargo. Funcionalidad nueva, arquitectura o UI significativa requieren revisión antes de integrar. Production, Supabase, precios, costos, stock, pagos, reservas, secretos, esquema, permisos, borrados, commit/push/merge y despliegue requieren el alcance autorizado para la acción concreta. Una cola, un mockup o un permiso anterior no amplían ese alcance.
- Ante dos intentos fallidos sin evidencia nueva, registrá causa, intentos y bloqueo del paso. Conservá guardas y pruebas. Nunca repitas una escritura de resultado incierto sin leer su estado. La documentación también puede disparar Vercel.
- Delegá solo si está habilitado y aporta valor. Hasta tres agentes concurrentes al inicio. Separá investigación, producción y revisión cuando corresponda. Un escritor por archivo o área y worktree aislado. El coordinador integra y verifica. No crees procesos recurrentes ni envíes comunicaciones externas por defecto. Verificá herramientas y perfiles reales, sin afirmar ejecuciones simuladas.

## Código, diseño y verificación

1. Definí una aceptación observable. Usá cambios focalizados, contratos existentes y guardas server-side. Para bugs o cambios de lógica, reproducí RED si es viable, ejecutá la prueba focalizada, implementá el mínimo para GREEN y refactorizá manteniendo el resultado. Documentación pura se valida con enlaces y los contratos de tests pertinentes.
2. UI requiere el prototipo web o candidato aprobado, tokens/componentes reales, datos controlados y navegador en 320/390/768/1366 px según alcance. Verificá fotos, foco, contraste, consola/red, desbordes, compra, variantes y estados relevantes. La aprobación visual del dueño es un paso distinto del pase técnico.
3. Instalación reproducible: npm ci. Empezá por tests afectados. Para cambios significativos ejecutá npm test, npm run lint, npm run build y npx tsc --noEmit. Evitá correr build y tsc juntos si comparten tipos generados. Para dependencias: npm ls --all --json y npm audit --json.
4. Usá fixtures, mocks o PostgreSQL aislado. Runtimes opcionales según suite: SFSTORE_TEST_PG_BIN, SFSTORE_TEST_PG_MODULE y SFSTORE_TEST_PLAYWRIGHT_MODULE. Jamás pruebes con credenciales, pagos, pedidos o clientes reales. En pago cubrí firma, ownership, importes, estados, duplicados e idempotencia con entorno aislado.
5. Cerrá con resultado y evidencia, pases/fallos/omisiones separados, alcance que quedó sin verificar y bloqueo real. En ESTADO actualizá la fila existente y la evidencia de publicación cuando corresponda. Evitá colas paralelas, resúmenes repetidos y secretos o PII en archivos.
