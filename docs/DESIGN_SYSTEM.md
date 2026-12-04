# SFSTORE · Design System

**Versión 2.0 · 03/12/2026.** Reemplaza el inventario azul del 10/10/2026, que ya no es la identidad.

Este documento es el **catálogo**: qué tokens y componentes existen, con qué valores y en qué archivo. Las **reglas** viven sólo en los [Estándares §2–3](SFSTORE-ESTANDARES-DISENO-DESARROLLO.md#2-identidad-ui-sistema-antes-que-pantallas): cuándo y cómo usar cada pieza, accesibilidad y protocolo de mockups. Si los dos documentos no coinciden, mandan los Estándares y se corrige este catálogo.

## 1. Fuentes de verdad

| Qué | Dónde |
| --- | --- |
| Valores (tokens) | [`app/storefront-theme.css`](../app/storefront-theme.css). Ningún color o sombra nuevo se escribe en una pantalla: primero se agrega acá. |
| Reglas | [Estándares](SFSTORE-ESTANDARES-DISENO-DESARROLLO.md) §2 identidad, §3 responsive y accesibilidad, §5 tarjetas, §6 ficha, §7 checkout. |
| Referencia visual | Ficha de Éclaire aprobada y su «Sobre este producto». |
| Arquitectura del tema | [STOREFRONT-DESIGN-ARCHITECTURE](STOREFRONT-DESIGN-ARCHITECTURE.md): activación, límites y orden de migración. |
| Sincronía | `tests/design-system.test.mjs` falla si este catálogo y el tema no nombran los mismos tokens. |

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
| `--boutique-action` | → olive | Acción principal. Tiene rol propio aunque hoy comparta valor. |
| `--boutique-action-hover` | `#303919` | Hover de acción. |
| `--boutique-price` | → olive | Precio final. Tiene rol propio aunque hoy comparta valor. |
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

Estos tokens son exclusivos del encabezado y no se usan en otras superficies:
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

- Familia: Geist (`--font-geist-sans`, cargada en `app/layout.tsx`). No se agrega otra.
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
- **Fotos de producto:** marco cuadrado, `mix-blend-mode: multiply` sobre `--boutique-photo` o sobre la superficie, imagen completa.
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
| Seguimiento «Seguí tu envío» | `components/checkout-follow-up.tsx` | Pasos `done`, `current` y `pending`. El enlace del transportista queda inactivo hasta el despacho. |
| Avisos | componentes de carrito y checkout | Los errores van en `--boutique-danger` y siempre con texto, nunca sólo con color. |

## 4. Decisiones del propietario

| Fecha | Decisión |
| --- | --- |
| 19/11 | Identidad boutique: marfil, oliva y marrón. El azul histórico deja de ser la identidad del storefront. |
| 21/11 | Los errores usan ladrillo apagado, distinto del oliva. |
| 01/12 | «Los más elegidos»: sólo perfumes, 3 tarjetas por vista en escritorio y tablet, caja de precio de la captura aprobada y botón debajo. |
| 03/12 | Montos en pesos enteros, sin centavos ni «aprox.». |
| 03/12 | El ancho de cada bloque lo define el propietario; no se cambia por iniciativa propia. |
| 03/12 | Las tarjetas de catálogo, búsqueda y relacionados llevan los chips de notas de «Los más elegidos». |
| 03/12 | En tarjetas angostas, la caja de contado queda lado a lado con letra menor. Se apila sólo donde no entra. |
| 03/12 | Combo con dos productos para llenar el ancho. Sin insignia de %, precio final protagonista con el ahorro explícito y notas como chips, no como texto. |
| 03/12 | Nada de insignias acumuladas ni dorados decorativos. El dorado `--boutique-highlight` se reserva para la cuenta regresiva. |

## 5. Antes de mostrar un cambio visual

1. ¿Usa tokens existentes? Si falta uno, se agrega en el mismo cambio al tema, con un comentario sobre la decisión, y a este catálogo.
2. ¿Reutiliza un componente de la sección 3 en lugar de copiarlo?
3. ¿Se ve bien a 320, 390, 768 y 1366 px, con un nombre largo, un precio ancho y sin stock?
4. ¿Tiene foco visible y contraste AA? ¿Ningún estado depende sólo del color? ¿Respeta el movimiento reducido?
5. ¿Hay espacio vacío sin función, insignias o textos de más? Recortarlos antes de mostrar.
6. Se muestra al propietario una captura real del componente. Que pasen los tests no alcanza para aprobarlo.

## Deuda conocida

- `app/globals.css` declara Arial en `body`; las superficies con tema usan Geist.
- Algunos valores de respaldo del checkout difieren del tema: `#2b1a10` frente a `#352416`, y `#6b5847` frente a `#685748`. Se unifican cuando el checkout pase al tema (etapa 5 de la arquitectura).
- `components/add-to-cart-button.tsx` conserva azules en su variante de consulta.
