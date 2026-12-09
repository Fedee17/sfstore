---
name: sfstore-release
description: Integrar, publicar o recuperar un corte autorizado de SFSTORE en GitHub, Vercel y Supabase.
---

# Publicación controlada SFSTORE

1. Confirmá autorización por acción: commit, push, PR, merge, cambios de Vercel, SQL, promoción o rollback según alcance. Documentación también puede activar builds. Ante permiso faltante, seguí con preparación y evidencia de solo lectura.
2. Identificá el SHA que sirve el dominio desde su alias, el SHA remoto de main y el candidato exacto. Confirmá rama/worktree, cambios paralelos y builds pendientes. Si Production tiene código ausente en main, prepará su integración primero. Conservá la funcionalidad productiva y los trabajos independientes.
3. Revisá diff, CI, Preview, pruebas afectadas y regresiones según AGENTS.md. Verificá dependencias, variables por nombre y ámbito, migraciones y rollback. Una migración con ROLLBACK hace escrituras. No cambies secretos, RLS, esquemas ni datos sin permiso específico.
4. Antes del primer push/merge que pueda disparar Vercel, verificá disparadores. Si el runbook autorizado exige bloqueo temporal, registrá deployment activo e Ignored Build Step original, aplicá el bloqueo y comprobalo. Prepará el deployment sin dominio activo. Aplicá SQL solo en el orden indicado por el runbook y con guardas de identidad, recuentos y recuperación. Promové tras el control previo.
5. Contrastá SHA, alias, READY, rutas afectadas y logs. Verificá datos comerciales por lectura y usá pruebas sintéticas aisladas para efectos de compra, pagos y reservas. Restaurá y comprobá el Ignored Build Step original, incluidos los casos de parada. Actualizá ESTADO con fecha, SHA de main, deployment, pruebas, migraciones verificadas y pendientes.
6. Ante discrepancia, autorización dudosa, fallo crítico o escritura de resultado incierto, detené solo esa operación. Leé el resultado antes de reintentar. Informá antes de rollback. Conservá ventas, pagos, stock y contenido posteriores; un rollback de frontend no autoriza restaurar DB. Promover código no habilita Mercado Pago, schedulers, Storage apply ni integraciones.
