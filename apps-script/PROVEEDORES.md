# Adaptadores de avisos de Ler Encargos

Borrador independiente, sin disparador ni configuración de producción. El adaptador solo actúa al recibir un evento ya validado por el flujo de Sheets y con habilitación explícita del canal. No realiza reintentos. El registro del flujo debe reclamar una clave persistente por encargo, estado y canal antes de invocarlo, y registrar una respuesta incierta para revisión en lugar de reenviar a ciegas.

- **Email:** `MailApp` desde la cuenta de la librería autorizada. Pasar `email: (m) => MailApp.sendEmail(m)` y `effectiveEmail: () => Session.getEffectiveUser().getEmail()` al inicializador del adaptador. No falsear el remitente.
- **WhatsApp:** `fetch: (url, opts) => UrlFetchApp.fetch(url, opts)` hacia Meta Cloud API. Requiere número empresarial autorizado, token limitado guardado fuera del repositorio y dos plantillas de utilidad aprobadas en español, con un parámetro de cuerpo para el código del encargo. Usar proyecto Apps Script independiente, bajo control de la librería; no incluir credenciales en una hoja o código compartido. Confirmar la versión de la API antes de habilitar.
- `true` indica aceptación por el proveedor, no entrega verificada. Ni un resultado incierto ni el canal alternativo autorizan reenvío. Con «ambos», la aplicación de reglas decide de antemano un aviso para cada canal.

Plantillas sugeridas:

- **Pedido:** «Ler Librerías: hemos pedido al proveedor un libro de tu encargo {{1}}. Puede tardar un poco. Te avisaremos cuando esté listo para recoger.»
- **Recibido:** «Ler Librerías: tu encargo {{1}} ya está en la tienda. Puedes pasar a recogerlo en nuestro horario habitual.»

Ejecutar `node --test apps-script/ProviderAdapters.test.mjs` para verificar sin red, mensajes, token real ni pedidos reales.
