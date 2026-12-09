# SFSTORE — Arquitectura y BD

## Stack y fronteras

- Next.js 16.4.6 App Router, React 19.2.4, TypeScript, Tailwind CSS 4, ESLint 9, Zustand, Supabase JS/SSR, Mercado Pago SDK, HEIC y compresión de imágenes. Versiones en package.json y package-lock.json; SHA en ESTADO.md.
- app/ contiene rutas, Server Actions, APIs y metadata. components/ contiene UI. services/ coordina Supabase y RPC. lib/ concentra contratos, políticas y cálculos. store/ persiste el carrito local. data/ contiene respaldo y artefactos. supabase/schema.sql es el esquema inicial, no la BD evolucionada. Leer supabase/migrations/ y fixtures SQL. Revisar scripts/ antes de ejecutarlos: algunos escriben.
- Clientes: lib/supabase/client.ts usa URL y anon key públicas. lib/supabase/auth-server.ts usa SSR/cookies y auth.getUser(). lib/supabase/server.ts usa service_role solo en servidor. Cada entrada protegida valida permisos; un layout, ID o control visual no sustituye el guard.

## Rutas

- Tienda: /, /perfumes, /mates, /accesorios, /buscar, /producto/[slug], /ayuda, /carrito, /checkout, /checkout/entrega, /checkout/exito, /checkout/pendiente, /checkout/fallo, /robots.txt y /sitemap.xml. Mantener enlaces y redirecciones históricas.
- Admin: /admin, /admin/login, /admin/consulta, /admin/configuracion, /admin/analytics, /admin/inventario; productos, proveedores, compras, pedidos y ventas. Contratos en app/admin/. /admin/productos/importar y /api/integrations/google-sheets/product-sync se retiraron en PR #161. lib/product-import/workbook.ts, lib/product-import/aliases.ts y xlsx permanecen para scripts históricos.
- API: /api/catalog/cart, /api/catalog/suggestions, /api/checkout, /api/checkout/session, /api/checkout/shipping, /api/checkout/quotation, /api/checkout/payment-proof/[orderId], /api/checkout/payment-report/[orderId], /api/embudo, /api/envio/cotizar, /api/mercadopago/card-payment, /api/mercadopago/create-preference, /api/mercadopago/status y /api/mercadopago/webhook. Handlers en app/api/mercadopago/create-preference/route.ts y app/api/mercadopago/webhook/route.ts.

## Catálogo y persistencia

| Entidad o campo | Contrato |
|---|---|
| products | slug único y estable para URL, sku opcional y único, name editable, category_id requerido, stock entero no negativo, featured para destacados. status: draft, active, archived. |
| products.price, products.transfer_price, products.cost | Lista, especial persistido nullable y costo efectivo. Ver reglas de contado y checkout. No exponer costos por vistas públicas. |
| categories | Clasificación y habilitación de categoría. No deducir nuevas secciones públicas del giro comercial. |
| product_attributes | Filas name/value. Un valor por clave unívoca, una fila por valor en multivalor. Preservar Tipo, Marca, Proveedor y claves históricas. Fuente: lib/catalog/attribute-config.ts. |
| product_images | Galería por identidad, con is_primary y sort_order. Principal explícita, luego menor sort_order. Sin filas asociadas no hay imagen propia. |
| inventory_movements | Movimientos trazables. No inferir completitud histórica ni reemplazar el stock real por un recuento documental. |
| orders, order_items | Identidad del comprador, reserva, precios congelados, ítems y estados. Confirmación y pago son efectos distintos. |
| public_catalog_skus | Vista pública security_invoker. Conservar su contrato de sku/stock sin reexponer transfer_price ni Proveedor. Revisar 202610300001_public_attribute_boundary.sql y 202611110001_revoke_public_transfer_price.sql. |

Claves de atributos: commercial_category, olfactory_family, intensity, occasion, gender, mate_type, material, color, use_case y perfume_accords_v1. Unívocas de perfume: commercial_category (arabe, disenador, nicho, inspirado, otro), intensity (suave, media, intensa), gender (masculino, femenino, unisex). Multivalor: olfactory_family (dulce, fresco, frutal, citrico, amaderado, especiado, ambarado, floral, aromatico, acuatico, gourmand, cuero), occasion (diario, trabajo, salida, cita, noche, evento, regalo). Validar volume_managed y valores en el código. Contenido/volumen: 202611280001_perfume_volume_attribute.sql y save_product_atomic_internal. Acordes: 202611180001_perfume_accord_attribute.sql como referencia de candidato documentado; verificar disponibilidad y aplicación. Preservar identidades históricas de Yara y redirects de next.config.ts.

## Visibilidad y caché

- services/products.ts y lib/catalog/public-product-visibility.ts aplican los contratos de lectura pública. Taxonomía: lib/catalog/matero-taxonomy.ts, compartida por visibilidad, recomendación y filtros.
- services/cached-public-catalog.ts: getPublicCatalog, getPublicProductsByCategory y getPublicProductBySlug comparten la etiqueta public-catalog con fichas, Home, categoría, buscar, carrito y sugerencias. unstable_cache usa public-catalog-publications-v1 y public-product-by-slug-v1. Un fallo de lectura no se cachea; Home/secciones pueden volver a la lectura directa y su respaldo; relacionados se omiten si falla el catálogo.
- lib/catalog/public-catalog-revalidation.ts invalida public-catalog con revalidateTag(tag, { expire: 0 }); el TTL de 60 s cubre cambios ajenos a escrituras administrativas. revalidateAfterWrite evita que un fallo posterior de invalidación presente como fallida una operación ya guardada. Checkout revalida stock y precio en servidor. El sitemap usa lectura estricta.

## Storage, guardado y recuperación

- Bucket product-images, PRODUCT_IMAGES_BUCKET, rutas products/[productId]/. URL pública no concede subida o borrado anónimo. Preservar JPEG/PNG/WebP y entrada HEIC/HEIF normalizada a WebP/JPEG; validar MIME, contenido, tamaño y hash según lib/products/product-image-files.ts y services/product-save.ts.
- Guardado: guard → validación y plan de galería → preparar operación → upload → RPC create/update atómica con versión → recuperar o encolar. product_save_operations y product_storage_tasks registran efecto y recuperación. PostgreSQL y Storage tienen efectos separados.
- Quitar metadata no demuestra borrado físico. Conservar referencias compartidas y protección de concurrencia. Consultar delete_product_image_metadata_and_queue y árbol de migraciones antes de intervenir. 202610100001_product_storage_task_results.sql y 202610100002_durable_admin_image_delete.sql son los identificadores del corte histórico de PR #1.
- El package expone storage-tasks:dry-run y storage-tasks:apply. No ejecutar en Production sin permiso ni ampliar policies para tests.

## Referencias SQL y de entorno

- 202611070001_store_sale_agreed_unit_prices.sql, 202611080001_store_sale_commercial_date.sql y 202611080003_stock_health_snapshot.sql. Referencias: supabase_migrations, job_run_details, adjust_inventory_stock, sale_unit_price, store_sale_date, component_offer_publications, public_component_offers, resolve_commercial_lines, edit_component_gallery_image, save_component_gallery_atomic, set_component_offer_images, stored_cash_ok.
- Antecedentes: ADMIN_DEV_TOKEN, CHECKOUT_PAY01 y SUPABASE_PERMISSIONS_SEC01. SFSTORE_TEST_DOCKER pertenece al entorno aislado de pruebas. Conservar alcance y contratos originales.

## Integraciones y variables

- Públicas: NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_ADMIN_TURNSTILE_SITE_KEY, NEXT_PUBLIC_CHECKOUT_TURNSTILE_SITE_KEY, NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY, NEXT_PUBLIC_GA4_MEASUREMENT_ID, NEXT_PUBLIC_GA4_SITE_ORIGIN.
- Solo servidor/operación: SUPABASE_SERVICE_ROLE_KEY, ADMIN_ALLOWED_EMAILS, CHECKOUT_GUEST_ENABLED, SUPABASE_AUTH_CAPTCHA_SECRET, MERCADOPAGO_PAYMENTS_ENABLED, MERCADO_PAGO_ACCESS_TOKEN, MERCADO_PAGO_WEBHOOK_SECRET, STORAGE_TASKS_SERVICE_ROLE_KEY. GOOGLE_SHEETS_SYNC_SECRET pertenece a la integración retirada. ADMIN_EMAIL no es fallback de ADMIN_ALLOWED_EMAILS.
- Checkout: checkout_payment_reports, checkout_shipping_quote_requests, request_checkout_shipping_quote, get_checkout_shipping_quote, transition_checkout_atomic. Reservas: expire_checkout_reservations, run_checkout_expiration, get_checkout_expiration_health y sfstore_reservation_executor. Runbooks: docs/MERCADOPAGO-ACTIVACION.md y docs/CHECKOUT_RESERVATION_EXECUTOR.md.
