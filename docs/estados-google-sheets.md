# Estados de encargos en Google Sheets

La pestaña `Encargos` tiene una fila por libro. Las filas de un mismo encargo comparten el código de la columna A; cada línea tiene también su propio identificador (columna M). El estado de la línea está en la columna J.

| Estado | Cuándo usarlo | Aviso previsto (no incluido en este cambio) |
| --- | --- | --- |
| Pendiente | El cliente ya hizo el encargo y la tienda aún no tiene respuesta sobre el libro. Es el estado inicial de cada línea nueva. | Ninguno. |
| Pedido | La librería ya lo ha pedido al proveedor. No implica una fecha de llegada. | El libro ya se ha pedido y avisaremos cuando llegue. |
| Recibido | El libro está en la tienda y ya se puede recoger. | El libro ya está disponible para recoger. |

El valor «Recibido» de las filas exportadas por versiones anteriores **no demuestra** que esos libros llegaran a la tienda: se escribía al entrar el encargo. No se modifican esas filas ni debe usarse ese valor histórico para despachar avisos. Revisa las validaciones de la columna J de la hoja de pruebas antes del despliegue. Verifica primero este cambio antes de habilitar los avisos o el registro de preferencias de envío en la hoja real.

Esta PR cambia solo el estado inicial de la exportación. No cambia los estados de Supabase ni la pantalla de seguimiento, no instala un activador y no envía mensajes. Para revertirla, revierte el commit y revisa la hoja de pruebas; no se reescriben los encargos ya exportados.

Prueba aislada con Node.js 22: `node --experimental-strip-types --test tests/sheets-initial-status.test.mjs`. Intercepta las solicitudes a OAuth y Sheets; no necesita credenciales reales ni escribe en la hoja.
