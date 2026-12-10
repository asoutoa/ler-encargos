# Avisos de Ler Encargos a partir de Google Sheets

**Borrador verificable, no activado.** No cambia Google Sheets, Vercel o Supabase. No llama a proveedores ni envía mensajes. La única entrada de Apps Script funciona en simulación y no acepta un modo de envío real.

## Contrato de la hoja de prueba

- Pestaña `Encargos`. Fila 1 de cabecera. Edición manual de una sola celda de la columna J (Estado). No se consideran los pegados de varias celdas, las fórmulas o las escrituras de la API. Cambiar otro campo o reescribir el mismo estado no avisa.
- A: código de encargo; B: fecha ISO de exportación; D: teléfono; E: correo; J: estado; M: identificador de línea `código-índice`. N: cabecera `Canal de aviso`, con valor expreso `email`, `whatsapp` o `both`. O: cabecera `Total de líneas`, con el número de líneas distintas de ese encargo, no la cantidad total de ejemplares. N/O son nuevas y deben ser coherentes en las filas de cada encargo.
- `Pendiente` es el estado inicial, sin aviso. `Pedido` avisa una sola vez por canal de que se ha pedido al proveedor al menos un libro, sin comprometer fecha. `Recibido` avisa una sola vez por canal cuando han llegado todas las líneas. Se exige el total declarado en O y que las claves en M formen una secuencia completa, sin duplicados. Las filas anteriores al corte, sin preferencia explícita o con metadatos incoherentes quedan excluidas. No se envían avisos retroactivos.
- Las pruebas no pretenden verificar el libro ni el proveedor real. No se actualiza el estado de la web de seguimiento: la sincronización con Supabase requeriría su propio cambio.

## Prueba aislada

```sh
node --test apps-script/avisos.test.cjs
```

La función `lerNoticesOnEdit` está pensada para un activador instalable de un proyecto independiente bajo control de una cuenta aprobada por la librería. Solo ejecuta simulaciones si recibe `LER_NOTICE_MODE=dry-run`, un `LER_NOTICE_SPREADSHEET_ID` coincidente y un `LER_NOTICE_CUTOVER` ISO. El registro de simulación muestra únicamente el estado, los canales y si hay datos de contacto válidos. No copiar datos reales a la hoja de pruebas. Esta PR no instala el activador.

Referencias: [activadores instalables](https://developers.google.com/apps-script/guides/triggers/installable) y [eventos de edición](https://developers.google.com/apps-script/guides/triggers/events). La cuenta que instala el activador también determina su autorización.

## Antes de permitir envíos

Conectar un remitente autorizado por canal y una bitácora duradera con reserva atómica por encargo, estado y canal. La interfaz `lerDispatchNotice_` reserva primero, después pasa `channel`, `address`, `text`, `code`, `state` e `idempotencyKey` al adaptador. Devolver `true` solo cuando el proveedor acepte el envío; aceptación no es entrega. Si hay un timeout o respuesta incierta, reconciliar con el proveedor antes de volver a enviar. No registrar el cuerpo ni los datos del cliente. Mantener el proyecto y sus credenciales en una cuenta de la tienda aprobada, con acceso separado de los editores de la hoja; proteger las columnas de identidad, contacto, preferencia y control de líneas para que no se puedan editar como un estado. Confirmar que no hay automatizaciones preexistentes con los mismos destinatarios y revisar por separado los requisitos de plantillas de WhatsApp, canal/remitente y autorización de activación. Para descartar: cerrar esta PR; para revertir el borrador tras incorporarlo: revertir sus commits.
