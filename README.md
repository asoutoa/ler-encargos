# Ler Encargos

Aplicación de Ler Librerías de Santa Comba para buscar y encargar libros, consultar su estado y gestionar los pedidos desde el panel de empleados. Recogida y pago en tienda.

- [Aplicación](https://ler-encargos.vercel.app/)
- [Seguimiento](https://ler-encargos.vercel.app/seguimiento): código y teléfono o correo electrónico usado en el encargo.
- [Panel de empleados](https://ler-encargos.vercel.app/admin): acceso mediante Supabase Auth y permisos de la tienda.

## Desarrollo

Requisitos: Node.js 22, npm y un entorno Supabase **de pruebas** para probar persistencia o autenticación.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Abre [localhost:3000](http://localhost:3000). Para comprobar cambios antes de publicarlos:

```bash
npm run lint   # Comprobación de tipos
npm run build  # Compilación de producción
```

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `app/page.tsx` | Catálogo, encargo manual, carrito y formulario del cliente. |
| `app/seguimiento/` | Consulta del estado del encargo. |
| `app/admin/` | Acceso del personal y gestión de estados con permisos Supabase. |
| `app/api/` | Rutas de búsqueda, creación de encargos y seguimiento. |
| `lib/` | Conexiones a Supabase y Google Sheets. |
| `public/` | Recursos de marca e icono para la pantalla de inicio de iPhone. |

La búsqueda consulta Google Books y Open Library; si no aparece el libro, el cliente puede solicitarlo manualmente. Supabase es la fuente principal de encargos. El esquema existente usa las funciones `place_book_order` y `track_book_order`, y las tablas `orders`, `order_items` y `staff` con RLS. El esquema productivo se gestiona fuera de este repositorio: no lo recrees ni cambies para ejecutar un smoke test.

## Configuración

- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: proyecto Supabase correspondiente al entorno. La segunda es la clave publicable, no la clave de administración ni la de servicio.
- `GOOGLE_SERVICE_ACCOUNT_JSON` y `GOOGLE_SHEETS_ID`: opcionales, solo en el servidor. Configúralos únicamente en el entorno que deba exportar encargos. Mantén privada la hoja y comparte con la cuenta de servicio solo la hoja necesaria.
- Los pedidos se guardan en Supabase antes de intentar la exportación. La exportación añade filas al crear un pedido; no sincroniza cambios de estado ni activa notificaciones. Si falla, el pedido sigue en Supabase. No hay reintento automático actualmente.

El selector de canal de aviso está desactivado por defecto. Consulta [preferencias de avisos del encargo](docs/preferencia-de-avisos.md).

No subas `.env.local`, claves de servicio, datos de clientes ni archivos con accesos internos. Usa valores de prueba para desarrollar y automatizar.

## Publicación y verificación

1. Crea una rama, revisa el cambio por PR y guarda los cambios en commits descriptivos.
2. Ejecuta las comprobaciones y usa una Preview protegida de Vercel para la última revisión.
3. Publica el commit verificado en el proyecto Vercel `ler-encargos`. Comprueba la portada, el buscador y el icono en el dominio de producción. No cambies Supabase ni la hoja al publicar código.
4. Prueba la creación de pedidos y el guardado de estados solo en un entorno aislado con fixtures. Para validar el panel, cubre guardado correcto, rechazo y cambio concurrente.

Para las reglas de trabajo de este repositorio, consulta [AGENTS.md](AGENTS.md).
