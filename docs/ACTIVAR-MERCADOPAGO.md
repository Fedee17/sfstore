# Activar Mercado Pago en SFSTORE

Estos pasos habilitan el **precio de contado en un solo pago** con Checkout Pro. La transferencia sigue disponible y las cuotas quedan apagadas. Hacé primero las pruebas en un entorno separado. Si algún resultado no coincide con lo indicado, frená antes de abrir el medio de pago al público.

## 1. Prepará la aplicación y las claves

1. En [Mercado Pago Developers → Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app), ingresá con la cuenta vendedora de SFSTORE y elegí **Sf Store**. Si estás armando otra instalación y todavía no existe una aplicación, creá una para pagos online con **Checkout Pro (Preferencias)**. Para SFSTORE usá la que ya existe. [Guía oficial de Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/overview)
2. En **Credenciales**, elegí **Prueba** para el entorno aislado o **Producción** para la tienda real. Copiá la **Public Key** y el **Access Token** del mismo entorno y de la misma aplicación. Si Producción todavía figura sin activar, completá los datos que pide Mercado Pago. Identificá las claves por el entorno que muestra el panel, porque el prefijo del Access Token de prueba también puede ser `APP_USR`. Pegá las claves directamente en el destino. Mantené privados el Access Token y el secreto de Webhooks. [Credenciales oficiales](https://www.mercadopago.com.ar/developers/es/docs/your-integrations/credentials)
3. En **Webhooks → Configurar notificaciones**, elegí **Modo productivo**. Verificá la dirección `https://sfstore-ten.vercel.app/api/mercadopago/webhook` y que esté marcado **Pagos**. Conservá los eventos ya configurados. Guardá si tuviste que corregir algo. Copiá la **clave secreta** que muestra Webhooks. Si Producción ya funciona con esa clave, no la regeneres. Para pruebas usá la configuración de prueba y la dirección HTTPS del entorno aislado. [Notificaciones de Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/payment-notifications)

## 2. Habilitá el pago de contado

1. En Vercel abrí **sfstore → Settings → Environment Variables**. Para cada variable elegí únicamente **Production**.

   | Variable | Valor |
   | --- | --- |
   | `MERCADO_PAGO_ACCESS_TOKEN` | Access Token de Producción de **Sf Store** |
   | `MERCADO_PAGO_WEBHOOK_SECRET` | Clave secreta de Webhooks de esa aplicación |
   | `NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY` | Public Key de Producción de esa aplicación |
   | `MERCADOPAGO_PAYMENTS_ENABLED` | `1` |

   Verificá que `NEXT_PUBLIC_SITE_URL` en **Production** sea `https://sfstore-ten.vercel.app`. Esa dirección se usa para devolver al comprador a su pedido y para recibir el aviso de pago.
2. En **Deployments**, abrí el despliegue que sirve Producción, elegí **Redeploy** y esperá a que figure **Ready**. Las variables nuevas se aplican a partir del nuevo despliegue. [Variables de entorno en Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables)
3. En el **SQL Editor** del proyecto de Supabase de SFSTORE, consultá primero la fila de configuración.

   ```sql
   select mercadopago_enabled, mercadopago_installments_enabled
   from public.checkout_payment_settings
   where id is true;
   ```

   Antes del encendido, esperá una fila con ambos valores en `false`. Si falta la fila, hay un error o las cuotas están activas, frená y revisá la configuración. Pegá y ejecutá [mercadopago-encender.sql](sql/mercadopago-encender.sql). El resultado debe mostrar una fila con `mercadopago_enabled = true` y `mercadopago_installments_enabled = false`.
4. Abrí [el estado de Mercado Pago en SFSTORE](https://sfstore-ten.vercel.app/api/mercadopago/status). Debe mostrar `enabled: true`, `installments: false` y una `publicKey`. Revisá que en el checkout aparezcan Mercado Pago para contado y transferencia, sin enviar ningún pedido. Si el estado no coincide o no podés verificarlo, ejecutá el SQL de apagado del paso 3 y confirmá que el pago quedó deshabilitado antes de reintentar.

**Ficha de producto.** El texto «Precio de lista (pago en cuotas no disponible)» identifica la opción de lista deshabilitada. Es esperable que siga con esta activación de contado. Hoy la ficha usa un ajuste fijo en `lib/payments/installments.ts`, independiente de los interruptores de Mercado Pago. Antes de ofrecer cuotas desde la ficha habrá que conectar esa presentación con la disponibilidad efectiva.

## 3. Cómo apagarlo

1. En el SQL Editor de SFSTORE, ejecutá [mercadopago-apagar.sql](sql/mercadopago-apagar.sql). Confirmá que devuelva una fila con `mercadopago_enabled = false`.
2. Abrí [el estado de Mercado Pago](https://sfstore-ten.vercel.app/api/mercadopago/status) y verificá `{"enabled":false,"installments":false}`. Si no podés usar Supabase, quitá `MERCADOPAGO_PAYMENTS_ENABLED` de **Production** en Vercel, hacé **Redeploy** y verificá el mismo resultado cuando sirva el nuevo despliegue.
3. Si ya había compradores con un enlace de pago abierto, controlá esos pedidos en el panel de Mercado Pago. Apagar SFSTORE no cancela los enlaces ya emitidos. Mientras esté apagado, SFSTORE tampoco procesa las notificaciones. Conciliá cualquier cobro que haya entrado durante la pausa antes de considerar cerrado el incidente. Evitá pedirle al comprador que vuelva a pagar hasta confirmar qué pasó con el pago anterior.

## Pruebas antes de habilitar la tienda

Usá una instalación separada con su propia base de datos, inventario ficticio, claves de prueba y URL HTTPS. Habilitá contado con los mismos dos interruptores únicamente en esa instalación. Configurá allí el aviso **Pagos** y verificá que el enlace generado corresponda a la cuenta vendedora de prueba antes de ingresar una tarjeta. Si el proveedor no entrega un enlace utilizable con el comprador de prueba o la notificación no llega, registrá el escenario como pendiente. [Cuentas de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/test-accounts)

Entrá en una ventana privada con el **comprador de prueba** de Argentina, separado del vendedor. Usá una tarjeta publicada por Mercado Pago, con los datos vigentes de esa página. Elegí `APRO` para aprobar y `OTHE` para simular un rechazo general. Usá un pedido ficticio nuevo para cada escenario, excepto para el reenvío. [Tarjetas y estados oficiales de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases)

| Caso | Qué hacer y qué verificar |
| --- | --- |
| **Contado aprobado** | Compará el total del pedido, incluido el envío si corresponde, con lo que muestra Checkout Pro y con el importe finalmente cobrado en Mercado Pago. Debe ser el mismo importe en ARS, en un pago. Verificá que el pedido figure pagado y confirmado después de la notificación y que la reserva se convierta en una sola salida de stock. |
| **Pago rechazado** | Usá `OTHE`. El pedido debe seguir sin confirmación de pago. La reserva sigue su ciclo normal y el rechazo no genera una venta ni un descuento definitivo de stock. |
| **Notificación duplicada** | Reenviá desde Mercado Pago, si está disponible, el aviso auténtico del mismo pago aprobado. Esperá una sola confirmación, un solo movimiento de stock y ninguna devolución por ese reenvío. Si el panel no permite reenviar, repetí la notificación del mismo pago dentro de una prueba local con el proveedor simulado. |
| **Pago aprobado con reserva vencida** | En la instalación de prueba, simulá que el aviso de un pago aprobado llega después del vencimiento de la reserva. Si la ventana de pago impide reproducirlo, usá una prueba local con una respuesta aprobada simulada del proveedor y una reserva ficticia vencida. Debe figurar **Requiere devolución**, sin confirmar el pedido ni volver a tocar su stock. |

En **Pedidos web → Pedidos**, verificá el estado de pago, la reserva y el total. En **Pedidos web → Mercado Pago**, revisá el motivo, el importe cobrado frente al del pedido y el identificador de Mercado Pago. La bandeja muestra cobros que quedaron en revisión. La devolución se hace en Mercado Pago y después se registra en SFSTORE con **Registrar la devolución**. SFSTORE no devuelve dinero automáticamente.
