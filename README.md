# Atuntaqui Shop — Sistema de e-commerce para Atuntaqui

Tienda en línea multi-tienda para los productores textiles de Atuntaqui (cantón Antonio Ante, Imbabura).

## Funciones
**Tienda (clientes)**
- Catálogo con búsqueda, filtro por categoría y por tienda/productor, orden por precio
- Detalle de producto con tallas, stock disponible y cantidad
- Carrito persistente (se guarda en el navegador)
- Checkout con zonas de entrega locales (Atuntaqui, Andrade Marín, San Roque, Natabuela, Chaltura, Imbaya, Ibarra, Otavalo, nacional) y costo de envío por zona
- Envío local gratis desde $60
- Pagos: efectivo contra entrega, transferencia bancaria o pago en tienda
- Validación de celular ecuatoriano (09XXXXXXXX) y de cédula (algoritmo módulo 10)
- Seguimiento de pedido con código + celular

**Administración** (`/admin.html`)
- Resumen: ventas, pedidos, pendientes, más vendidos y alertas de stock bajo
- Pedidos: filtro por estado, cambio de estado, enlace directo a WhatsApp del cliente
- Al cancelar un pedido el stock se devuelve automáticamente
- Productos: crear, editar, ocultar, marcar como destacado
- Tiendas: alta de nuevos productores

**Seguridad**: precios y stock se calculan en el servidor (el cliente no puede alterarlos), descuento de stock en transacción, contraseñas con scrypt, sesiones con token, salida HTML escapada.

## Diseño
Interfaz construida con **Bootstrap 5.3** y **Bootstrap Icons**, instalados con npm y servidos desde
`/vendor/` (no dependen de un CDN). Tipografía Poppins (Google Fonts; si no hay internet usa la del sistema).
Los colores de la marca están al inicio de `public/styles.css` (`--brand`, `--accent`).

Botón flotante de WhatsApp: define la variable `WHATSAPP` con el número de la tienda, por ejemplo
`WHATSAPP=0991234567 npm start` (en PowerShell: `$env:WHATSAPP="0991234567"; npm.cmd start`).

## Requisitos
Node.js 22.5 o superior (usa el SQLite integrado `node:sqlite`, sin dependencias nativas).

## Instalación
```bash
npm install
npm start
```
Abrir http://localhost:3000 — panel en http://localhost:3000/admin.html

Usuario inicial: `admin` / `atuntaqui2026`. **Cámbialo antes de publicar**, definiendo las variables
la primera vez que arranca (antes de que exista `atuntaqui.db`):
```bash
ADMIN_USER=miusuario ADMIN_PASS='clave-segura' npm start
```

### Cambiar la contraseña
- Desde el panel: botón **Cambiar contraseña** (arriba a la derecha).
- Si la olvidaste: con la tienda apagada, ejecuta `npm run reset-password -- admin NuevaClave123`

Variables: `PORT` (3000), `DB_PATH` (./atuntaqui.db), `ADMIN_USER`, `ADMIN_PASS`, `WHATSAPP`.

## Estructura
```
server.js        API REST (Express)
db.js            Esquema SQLite + datos de ejemplo
public/          Tienda (index.html, app.js) y panel (admin.html, admin.js)
```

## Próximos pasos sugeridos
- Pasarela de pago con tarjeta (p. ej. Payphone, Kushki o Datafast)
- Facturación electrónica SRI
- Subida de fotos de productos (hoy se usa una URL de imagen)
- Cuentas de cliente y acceso por tienda para cada productor
- Notificaciones por WhatsApp/correo al cambiar el estado del pedido
