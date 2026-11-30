# Ler Encargos

Web de encargos de libros para Ler Librerías de Santa Comba.

## Funcionalidades

- Búsqueda bibliográfica en Google Books.
- Carrito de encargos con recogida y pago en tienda.
- Registro de pedidos y seguimiento mediante código + email.
- Panel administrativo autenticado con Supabase Auth y RLS.

## Desarrollo

Instala dependencias con `npm install`, copia `.env.example` a `.env.local` y ejecuta `npm run dev`.

Variables necesarias: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publicable).

El esquema de Supabase requiere las funciones `place_book_order` y `track_book_order` con ejecución limitada a roles `anon` y `authenticated`. Ambas funciones acceden a datos como `security definer`, con parámetros validados. El acceso directo a tablas de encargos no está permitido a clientes anónimos.

Para habilitar un empleado, créalo en Supabase Auth y añade su usuario a la tabla `staff` indicando el ID de la tienda.

### Pendientes antes de apertura pública

- Revisar la política de privacidad, identidad del responsable y periodo de conservación.
- Añadir captcha y protección frente a abuso al formulario y consultas.
- Configurar emails transaccionales y probar flujo completo con personal real.
- Confirmar precios, condiciones y las normas de recogida.
- Activar el alojamiento y despliegue de Vercel.
