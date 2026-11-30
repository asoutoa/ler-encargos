# Ler Encargos

Web de encargos de libros para Ler Librerías (Santa Comba). Recogida y pago en tienda. Sin sincronización de stock ni cobro online.

## Instalación

`npm install` y `npm run dev`.

Configurar variables siguiendo `.env.example`. Crear el esquema de tablas en Supabase antes de permitir pedidos.

## Seguridad

Las tablas `stores`, `staff`, `orders` y `order_items` tienen RLS. El usuario empleado se habilita manualmente en Auth y se asocia a `staff`. Nunca exponer `SUPABASE_SECRET_KEY` en variables NEXT_PUBLIC. Las rutas públicas de pedidos y seguimiento necesitan protección de abuso y rate limiting antes de publicar para clientes reales.

## Primera versión

Buscador Google Books, selección de libros, solicitud de encargos, consulta del estado mediante código y email y panel autenticado para empleados. Sin emails automáticos todavía.
