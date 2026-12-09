# SFSTORE — Estado y cola única

## Corte comprobado

- 09/12/2026, Argentina. El dominio https://sfstore-ten.vercel.app apunta al deployment dpl_Hwft2EB2x8doR1nz6ZKvwUC8nByM, READY, target production. SHA 546d9d0058c0522811b4c2fc704ca65c9d8d4a7b, igual al HEAD observado de Fedee17/sfstore. PR #175: margen de ventas cargadas con fecha anterior. [Commit](https://github.com/Fedee17/sfstore/commit/546d9d0058c0522811b4c2fc704ca65c9d8d4a7b)
- Vercel sfstore, proyecto prj_XSoey2X2Oyqr8O5rBT8FBidxMrKV, equipo team_tab21Li6WWDl2lVutglfhidX. Supabase xspvoicelbxlmtqoiolc. Revalidar antes de actuar.
- [PENDIENTE DE VERIFICACIÓN EN ENTORNO] Configuración efectiva de Mercado Pago, variables, permisos/RLS efectivos de Supabase, cotizaciones, scheduler de reservas y configuración actual de Ignored Build Step. READY ni un merge acreditan SQL aplicado, cobros o jobs activos.

## Cola

| ID | Estado y próximo paso |
|---|---|
| Checkout / Andreani | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Confirmar evidencia de aplicación de supabase/migrations/202612040002_checkout_mp_quoted_shipping.sql y supabase/migrations/202612040003_checkout_solo_andreani.sql. Contrastar con [PR #134](https://github.com/Fedee17/sfstore/pull/134) y [PR #137](https://github.com/Fedee17/sfstore/pull/137). Si ya se aplicaron, registrar cierre. |
| Sheets | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Comprobar retiro de GOOGLE_SHEETS_SYNC_SECRET y del disparador Apps Script. El código de importación y sincronización se retiró en [PR #161](https://github.com/Fedee17/sfstore/pull/161). |
| QA | En copia del SHA activo: npm test, 1481 pases, 19 fallos y 24 omitidas, mismos que la base. Investigar fallos preexistentes y medir TypeScript. |
| P02 / CAT-02 | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Revisar qué fichas siguen sin foto. Inventario base del 26/11 debajo. Para Lata Matera, pedir foto de ambas latas reales cerradas y una identificación si existe. Para Pampa, cotejar la unidad negra con SKU fabricante 10110001 antes de producir. |
| P08 | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Recuperar solo identidades, presentaciones y descripciones todavía sin aprobación. Excluir lotes 01/02/03 cerrados, volumen I5 y decants retirados. No inferir notas. |
| Analytics | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Determinar si sigue aislado consent-review/release-candidate. Última conciliación documentada: WARN, cero filas, sin reenvíos. Destino aprobado 271185065 / G-DN509ZFRDZ. Emisor cada 15 minutos apagado en el candidato. Confirmar estado real y conciliación antes de proponer corte. |
| ADM-01 | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Validar cuatro dimensiones de disponibilidad e identidades históricas en admin con sesión autorizada. PR #36 publicado, prueba autenticada pendiente. |
| Rendimiento | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Medir LCP y waterfall móvil del corte con caché y región actualizadas. El valor de laboratorio de 6,392 s pertenece a un diagnóstico anterior. [PR #166](https://github.com/Fedee17/sfstore/pull/166) |
| Boutique | **[PENDIENTE DE VERIFICACIÓN EN ENTORNO]** Comparar Home, carrito y checkout actuales con referencias aprobadas. Abrir solo diferencias reproducibles con ancho y superficie. |
| P02 / perfiles | Prueba en Work realizada. Validación en .codex/agents/ de product_researcher, perfume_photographer, product_photographer, image_reviewer, design_reviewer, frontend_developer, ux_cro_reviewer y technical_reviewer y del límite de .codex/config.toml pendiente en un CLI operativo; el piloto falló al abrir estado local. |

### Inventario CAT-02 del 26/11

- autocebante-2-en-1
- botella-termica-botellas-stanley-650ml
- cargador-3-8a-cable-tipo-c
- lata-matera
- mate-camionero-virola-de-acero-inox
- mate-imperial-premium
- mate-imperial-virola-alpaca-cincelada-premium
- mate-pampa-original-boca-abierta
- mate-torpedo-virola-alpaca-cincelada
- sfstore-cable-usbc-lightning-cargador

### Cierres con efecto operativo

- Identidades citadas en correcciones y auditorías: club-de-nuit-intense-man, lattafa-khamrah-100ml, lattafa-yara-tous, perfume-lattafa-yara-tous, rasasi-hawas-for-him, rassasi-hawas-for-him, termo-stanley-1l-matesystem-ver y /producto/lattafa-asad. Conservar alias y redirecciones vigentes; no deducir cambios de datos.

- CAT-01 aplicado el 27/11: imperial-con-refuerzo-alpaca-y-base-de-bolitas y torpedo-criollo-con-base pasaron de Accesorios a Mates. Slugs, IDs, precios, fotos y stock preservados. I3 publicó orden por ?orden=; disponibles primero.
- I5: 202611280001_perfume_volume_attribute.sql aplicada el 27/11 y PR #37 integrado como 92d9a38. Evidencia en reports/i5-publicacion-volumen.md. Rollback: primero código, después reports/perfume-volume-attribute-rollback.sql, dentro del corte autorizado.
- Decants: se archivaron 10 identidades operativas, 13 unidades de stock sin cambios. Slugs: decant-game-of-spades-full-house, decant-hawas-elixir, decant-hawas-fire, decant-hawas-kobra, decant-hawas-malibu, decant-hawas-tropical, decant-hawas-verde, decant-lattafa-khamrah, decant-liquid-brun, decant-rayhaan-elixir. Otros 16 ya estaban en borrador. Reactivación solo por decisión comercial.
- P02 lote cerrado: 51 fotos nuevas, 37 productos, 75 imágenes finales con 24 previas preservadas. Evitar repetir cargas de lotes cerrados. P10, CONV-01/02, CAT-03, UX-RES01 y P12 conservan cierres documentados; reabrir ante evidencia nueva.

Actualizá evidencia por SHA y entorno. Retirá ítems cerrados.
