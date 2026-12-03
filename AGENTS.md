# Guía para contribuir a Ler Encargos

- Conserva las rutas de clientes y empleados y la estructura Next.js App Router. Mantén el texto visible en español.
- Supabase es la fuente de verdad. No cambies el esquema, permisos/RLS, credenciales o datos de producción sin un encargo explícito. No introduzcas claves de servicio en el navegador.
- No uses pedidos, datos personales, correos, WhatsApp ni Google Sheets reales al probar cambios. Usa fixtures o una integración local aislada.
- Conserva la opción de encargo manual, el correo opcional, el seguimiento por teléfono o correo y el icono de iPhone al cambiar el formulario o el diseño.
- Usa Node.js 22 y `npm ci`. Antes de abrir un PR, ejecuta `npm run lint` y `npm run build` y prueba el flujo modificado en el navegador cuando corresponda.
- Trabaja en ramas con commits descriptivos. Usa Preview para probar y publica producción solo cuando esté autorizado, tras verificar proyecto, commit y dominio.
- Actualiza el README si cambian rutas, variables de entorno, formas de prueba o pasos de despliegue. Documenta cualquier integración que quede pendiente.
