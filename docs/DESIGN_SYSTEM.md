# SFSTORE · Design System

**Base visual: 03/12/2026.**

Unifica `SFSTORE-ESTANDARES-DISENO-DESARROLLO.md` y `STOREFRONT-DESIGN-ARCHITECTURE.md`.

## 1. Fuentes de verdad

| Qué | Dónde |
| --- | --- |
| Valores (tokens) | [`app/storefront-theme.css`](../app/storefront-theme.css). Agregar valores al tema primero. |
| Reglas | §6–7. |
| Referencia visual | Ficha de Éclaire aprobada y su «Sobre este producto». |
| Arquitectura del tema | §6. |
| Sincronía | `tests/design-system.test.mjs` exige igualdad de tokens. |

**Alcance.**
- Los tokens `--boutique-*` existen dentro de `data-storefront-theme="boutique"` (home, catálogo, ficha, carrito) y de `data-storefront-chrome` (encabezado).
- El checkout y el comprobante todavía no están dentro del tema. Ahí cada token se escribe con su valor de respaldo, por ejemplo `var(--boutique-deep, #2f3a17)`.
- El panel admin queda fuera.

## 2. Tokens

### Color: superficies y texto

| Token | Valor | Uso |
| --- | --- | --- |
| `--boutique-canvas` | `#fcf7ef` | Lienzo marfil de la página. |
| `--boutique-page-background` | degradado | Lienzo con luz cálida (home, ficha). |
| `--boutique-surface` | `#fffcf6` | Tarjetas y paneles. |
| `--boutique-soft` | `#eee9d9` | Fondo de la caja de contado y de grupos suaves. |
| `--boutique-support-background` | degradado | Paneles de soporte de la ficha. |
| `--boutique-support-weight` | `750` | Peso de títulos de soporte. |
| `--boutique-note-surface` | `#fdf8ee` | Tarjetas de notas olfativas. |
| `--boutique-note-shadow` | sombra | Sombra de esas tarjetas. |
| `--boutique-photo` | `#f3ece0` | Marco de foto con `mix-blend-mode: multiply`. |
| `--boutique-border` | `#e2d6c6` | Bordes cálidos. |
| `--boutique-shadow` | sombra | Sombra general de superficies. |
| `--boutique-heading` | `#352416` | Títulos y nombres de producto. |
| `--boutique-ink` | `#3e3125` | Texto. |
| `--boutique-muted` | `#685748` | Texto secundario y precio de lista tachado. |
| `--boutique-disabled` | `#756b5e` | Controles deshabilitados. |

### Color: marca, acción y estados

| Token | Valor | Uso |
| --- | --- | --- |
| `--boutique-olive` | `#444f25` | Oliva de marca: marca del producto, enlaces, acentos. |
| `--boutique-action` | → olive | Acción principal. Rol propio. |
| `--boutique-action-hover` | `#303919` | Hover de acción. |
| `--boutique-price` | → olive | Precio final. Rol propio. |
| `--boutique-badge` | `#e5e8ce` | Fondo de etiquetas de la caja de precio. |
| `--boutique-title-line` | `#7a8a48` | Línea verde corta bajo el nombre. |
| `--boutique-focus` | `#637134` | Anillo de foco. |
| `--boutique-danger` | `#9a3324` | Errores: ladrillo apagado (decisión del 21/11). |
| `--boutique-buy-background` | degradado | Botón «Agregar al carrito». |
| `--boutique-buy-hover` | degradado | Hover del botón de compra. |
| `--boutique-buy-shadow` | sombra | Relieve del botón de compra. |
| `--boutique-contact-background` | degradado | Botón «Consultar por WhatsApp». |
| `--boutique-contact-hover` | degradado | Hover del botón de contacto. |
| `--boutique-contact-border` | `#b8ac85` | Borde del botón de contacto. |
| `--boutique-contact-shadow` | sombra | Relieve del botón de contacto. |

### Color: oferta del comprobante (combo, 03/12)

| Token | Valor | Uso |
| --- | --- | --- |
| `--boutique-deep` | `#2f3a17` | Fondo oliva profundo del bloque y de su botón. |
| `--boutique-deep-hover` | `#3d4b1f` | Hover del botón sobre ese fondo. |
| `--boutique-deep-shadow` | sombra | Elevación del botón en hover. |
| `--boutique-on-deep` | `#f7efe4` | Texto sobre oliva profundo. |
| `--boutique-on-deep-muted` | `#d9d2bd` | Texto secundario sobre oliva profundo. |
| `--boutique-highlight` | `#e9c46a` | Cuenta regresiva y foco. Sólo sobre `--boutique-deep`. |
| `--boutique-savings` | `#2f6b2f` | Texto verde de la píldora «Ahorrás …» (beneficio). |
| `--boutique-savings-surface` | `#e2efd5` | Fondo verde claro de esa píldora, con el brillo en bucle compartido. |

### Encabezado (`data-storefront-chrome`)

Tokens exclusivos del encabezado:
- `--boutique-header-olive`
- `--boutique-header-background`
- `--boutique-nav-background`
- `--boutique-header-foliage`
- `--boutique-header-foliage-shadow`
- `--boutique-nav-line`
- `--boutique-nav-active` (`#f4df9a`)
- `--boutique-nav-shadow`
- `--boutique-header-control`
- `--boutique-header-control-line`
- `--boutique-header-control-shadow`
- `--boutique-header-cart-ink`

### Tipografía

- Familia: Geist (`--font-geist-sans`, cargada en `app/layout.tsx`).
- Tamaños de título:
  - títulos de página: `--boutique-title-size` (34–48 px);
  - nombre en la ficha de perfume: `--boutique-perfume-title-size` (34–44 px);
  - títulos de sección de la home: `--boutique-home-section-title` (22–34 px).
- Escala por rol, ya en uso:

| Rol | Tamaño | Peso |
| --- | --- | --- |
| Marca sobre el nombre | 11 px, mayúsculas, `letter-spacing .12em` | 600 |
| Nombre en tarjeta del combo | 18 px, máx. 2 líneas | 700 |
| Precio de lista (caja de precio) | 24–32 px | 800 |
| Precio final de contado | 20–26 px, `letter-spacing -.04em` | 800 |
| Texto de apoyo del precio | 12–13 px | 400–750 |
| Chip de nota | 11 px | 500 |
| Botón | 15 px | 700 |
| Cifras que cambian (temporizador, contadores) | `font-variant-numeric: tabular-nums`, nunca monoespaciada | 700 |

### Forma, espacio y movimiento

- **Radios:**
  - tarjeta de home: `--boutique-home-card-radius` (20 px);
  - bloques: 20 px;
  - tarjeta interna: 14 px;
  - caja de contado: 12–14 px;
  - foto: 10 px;
  - botón compacto: 8 px;
  - chips y botones principales: `999px`.
- **Espacio:**
  - se usa la escala de Tailwind y de los módulos;
  - 16–24 px entre grupos de la ficha y 6–14 px dentro de una tarjeta;
  - el espacio vacío sin función se recorta (decisión del 03/12).
- **Fotos de producto:** marco cuadrado, `mix-blend-mode: multiply` sobre `--boutique-photo` o la superficie. Encuadre por contexto según §6.
- **Movimiento:**
  - transiciones de 0,2 s en color, sombra y `translateY(-1px)`;
  - el brillo de la caja de contado pasa una vez en la home y en bucle en la ficha;
  - toda animación no esencial va dentro de `prefers-reduced-motion: no-preference`, o se anula con `reduce`.
- **Recursos botánicos:** `--sf-botanical-corner`, `--sf-botanical-band` y `--sf-foliage`. «Sobre este producto» conserva sus tokens `--sf-perfume-*`.

## 3. Componentes

| Componente | Archivo | Partes y estados |
| --- | --- | --- |
| Tarjeta de producto («Los más elegidos» es la referencia) | `components/product-grid.tsx`, `app/home-product-card.tsx`, `components/product-card.module.css` | Orden: foto, marca, nombre, chips de notas (perfumes), caja de precio y «Agregar al carrito» de ancho completo. Estados: con stock, sin stock y «Sin stock: consultar». Es la misma tarjeta en home, catálogo, búsqueda y relacionados. |
| Caja de precio | `components/product-price-panel.tsx` + `.module.css` | Variante `options`: precio de lista (tachado si hay descuento) y «Mismo precio en N cuotas» sólo si hay cuotas. Debajo, la caja de contado con el valor y «Precio de contado. Ahorrás $X.». Va lado a lado desde 14rem de contenedor y apilada debajo de esa medida. La variante `compact` es para listas densas. |
| Chips de notas | `components/perfume-note-chips.tsx` | Una sola línea: se muestran sólo los chips que entran. Se calculan en el servidor (`lib/catalog/perfume-card-notes.ts`). Ficha, tarjetas y combo usan el mismo componente. |
| Botón de compra | `components/add-to-cart-button.tsx` | Tokens `--boutique-buy-background`, `--boutique-buy-hover` y `--boutique-buy-shadow`. Estados: normal, hover, foco, cargando, confirmado (con su verde propio), stock máximo y agotado. |
| Botón de contacto | ficha | «Consultar por WhatsApp», debajo del botón de compra. Tokens `--boutique-contact-background`, `--boutique-contact-hover`, `--boutique-contact-border` y `--boutique-contact-shadow`. |
| Oferta «Combinalo con» | `components/checkout-combo-offer.tsx`, `app/checkout/checkout.module.css` (`.offer*`) | Bloque `--boutique-deep` con título, tarjetas claras, «Termina en» con temporizador `HH:MM:SS` y nota. Cada tarjeta lleva foto con multiply, marca, nombre y chips. Abajo, el precio final grande con el de lista tachado al lado, «Ahorrás $X (5% OFF)» y el botón «Agregar al combo» (40 px, radio 8 px). Sin insignias ni caja dorada. |
| Seguimiento «Seguí tu envío» | `components/checkout-follow-up.tsx` | Pasos `done`, `current` y `pending`. Enlace inactivo hasta despacho. |
| Avisos | componentes de carrito y checkout | Los errores van en `--boutique-danger` y siempre con texto, nunca sólo con color. |

## 4. Decisiones del propietario

| Fecha | Decisión |
| --- | --- |
| 19/11 | Identidad boutique: marfil, oliva y marrón.  |
| 21/11 | Los errores usan ladrillo apagado, distinto del oliva. |
| 01/12 | «Los más elegidos»: sólo perfumes, 3 tarjetas por vista en escritorio y tablet, caja de precio de la captura aprobada y botón debajo. |
| 03/12 | Montos en pesos enteros, sin centavos ni «aprox.». |
| 03/12 | El ancho de cada bloque lo define el propietario; no se cambia por iniciativa propia. |
| 03/12 | Las tarjetas de catálogo, búsqueda y relacionados llevan los chips de notas de «Los más elegidos». |
| 03/12 | En tarjetas angostas, la caja de contado queda lado a lado con letra menor. Se apila debajo de 14rem. |
| 03/12 | Combo con dos productos para llenar el ancho. Sin insignia de %, precio final protagonista con el ahorro explícito y notas como chips, no como texto. |
| 03/12 | Nada de insignias acumuladas ni dorados decorativos. Dorado `--boutique-highlight` para temporizador. |

## 5. Antes de mostrar un cambio visual

- Controles §7. Actualizá tema y catálogo juntos.

## Deuda conocida

- `app/globals.css` declara Arial en `body`; las superficies con tema usan Geist.
- Algunos valores de respaldo del checkout difieren del tema: `#2b1a10` frente a `#352416`, y `#6b5847` frente a `#685748`. Se unifican cuando el checkout pase al tema (etapa 5 de la arquitectura).
- `components/add-to-cart-button.tsx` conserva azules en su variante de consulta.

## 6. Reglas por superficie

- Activá el tema por contenedor público. SiteHeader controla su barra y navegación con data-storefront-chrome. storefront-surface.module.css aporta lienzo y follaje donde corresponde. La ruta ordena; el componente posee estilos y estados. Evitá ganchos por aria-label, URL o posición. Admin y checkout conservan su ámbito. Dropdown #414b24 separado de la acción.
- Marca: encabezado liviano con /logo-sfstore-header.webp y /logo-sfstore.png de respaldo; /logo-sfstore-compartir.jpg para compartir. Nuevos activos requieren aprobación visual.
- Home: home_banners se edita en /admin/configuracion/banners (tag home-banners; 202611290009_home_banners.sql). Ante error, DEFAULT_HOME_SLIDES en lib/catalog/home-banners.ts. Banner: producto reconocible y espacio para texto/CTA de la UI, sin texto o logotipo incrustado. Conservá «¿Qué estás buscando?» y sus fotos. «Los más elegidos» y «Ritual Matero»: distribución aprobada, tarjeta compartida, un CTA principal y grupos sin vacíos.
- Descubrimiento: SiteHeader, CatalogSearchBox, CatalogSidebar y MobileCatalogFilters preservan /buscar, teclado, parámetros y disponibles primero. ProductCard/ProductGrid comparte estados de agotado y precio a confirmar. Bloqueá precios inválidos.
- Ficha: ProductDetailLayout, ProductDetailSummary, ProductImageGallery, ProductPricePanel, ProductAccordion y ProductSupportSections. Éclaire: notas/pirámides/acordes documentados. Foto íntegra centrada, sin franjas ni blur; miniaturas a izquierda en escritorio y debajo en móvil; flechas y foco. En la familia Stanley, portada Gris aprobada, sin SKU preseleccionado, «Elegí tu color» actualiza foto/precio/stock; preservar la excepción de miniaturas. CTA «Agregar al carrito» y WhatsApp contextual debajo según el flujo.
- Carrito: CartDrawer y CartContent evolucionan juntos. CartItemIdentity conserva SKU, foto y nombre/color exactos. Probá foco, cantidad, quitar, persistencia, avisos, totales y vacío. Flotantes fuera de compra, formulario y consentimiento. Checkout: entrega, CAPTCHA, reserva, errores y comprobante protegido. Transferencia solo en comprobantes históricos autorizados.
- Admin: primero dato y acción esenciales; detalle y cálculo avanzado a demanda. Un costo y una calculadora, sin doble captura. Distinguir precarga, aplicar sugerencia y guardar. Preservá permisos y errores útiles; probar vacío, carga, error, guardado y sin permisos.

### Formularios del panel admin

1. **Fuente única de verdad.** Capturá cada dato una vez. Derivá subtotales, totales, saldos, impuestos y pagos en tiempo real, con `useMemo` cuando corresponda. Evitá duplicarlos en estado.
2. **Carga rápida estilo POS.** Reducí clics y pulsaciones. Precompletá un solo medio de pago por el 100 % del total. Dejá pago dividido y descuento manual como opciones secundarias fáciles de activar.
3. **Orden de dependencias.** Anteponé el campo condicionante o recalculá el dependiente automáticamente. Por ejemplo, actualizá el precio sugerido al cambiar el medio de pago, sin obligar a retroceder.
4. **Interfaz limpia y alineada.** Mantené etiquetas uniformes. Alineá inputs y botones con `items-end` o `items-center`. Evitá párrafos largos. Usá tooltips o insignias breves solo si son indispensables.

## 7. Fotografía y aprobación

- Una principal por identidad exacta: packshot transparente aprobado, foto real de respaldo o ausencia explícita. Sin inferir por nombre, posición o similitud. Originales secundarios en orden relativo. En «Los más elegidos», lib/images/photo-background.ts distingue estudio/fondo con borde 24×24 px y umbral 0,7; en recuadros bajos (tablet/escritorio bajo 900 px de alto) el fondo puede llenar el marco. Estudio o lectura de píxeles no disponible conserva la foto entera. No extender ese recorte a la ficha.
- Cotejá SKU, silueta, color, proporciones, etiqueta, concentración, tamaño y piezas con originales ampliados y en tarjeta/ficha. Tecnología: conectores/patas/caja. Perfume: frasco/tapa/líquido. Matero: virola/costura/base/acabado. Ante alteración, edición controlada u original.
- Cuando se pida portada sólida: WebP de 1200 × 1200 px, marfil cálido, producto entero, alrededor de 70% del cuadro como partida y sombra leve. Transparencia real para packshots. Ambientación para banners o espacios autorizados. Conservar originales y aprobar visualmente antes de reemplazar.
- Vista web navegable o componente real con fixtures; capturas como evidencia. Compará 320/390/768/1366 px y 1024 px en su corte. Verificá teclado, foco, AA, objetivos táctiles de 44 px según alcance, zoom, semántica y movimiento reducido. Compará antes/después y pedí aprobación visual.
