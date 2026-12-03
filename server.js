const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const { db, transaction, verifyPassword, hashPassword } = require('./db');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));
// Librerías de diseño instaladas con npm (Bootstrap 5 + Bootstrap Icons)
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules/bootstrap/dist')));
app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules/bootstrap-icons/font')));

const ORDER_STATUSES = ['pendiente', 'confirmado', 'en preparación', 'enviado', 'entregado', 'cancelado'];
const PAYMENT_METHODS = ['efectivo contra entrega', 'transferencia bancaria', 'pago en tienda'];
const round2 = n => Math.round(n * 100) / 100;

// ---------- Sesiones de administrador (en memoria) ----------
const sessions = new Map(); // token -> { username, expires }
const SESSION_TTL = 8 * 60 * 60 * 1000;

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const s = sessions.get(token);
  if (!s || s.expires < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'No autorizado' });
  }
  req.admin = s.username;
  next();
}

// ---------- API pública ----------
app.get('/api/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY id').all());
});

app.get('/api/stores', (req, res) => {
  res.json(db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.active = 1) AS product_count
                       FROM stores s ORDER BY s.name`).all());
});

app.get('/api/zones', (req, res) => {
  res.json(db.prepare('SELECT * FROM zones ORDER BY shipping_cost, name').all());
});

app.get('/api/config', (req, res) => {
  // WHATSAPP: número de la tienda (ej. 0991234567). Si no se define, no se muestra el botón flotante.
  res.json({ paymentMethods: PAYMENT_METHODS, freeShippingFrom: 60, whatsapp: process.env.WHATSAPP || '' });
});

app.get('/api/products', (req, res) => {
  const { q, category, store, sort, featured, offers, size, min_price, max_price, exclude, limit } = req.query;
  const where = ['p.active = 1'];
  const params = [];
  if (q) { where.push('(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (category) { where.push('c.slug = ?'); params.push(String(category)); }
  if (store) { where.push('p.store_id = ?'); params.push(Number(store)); }
  if (featured) where.push('p.featured = 1');
  if (offers) where.push('p.compare_at_price > p.price');
  if (size) { where.push("instr(',' || p.sizes || ',', ',' || ? || ',') > 0"); params.push(String(size)); }
  if (min_price !== undefined && min_price !== '') { where.push('p.price >= ?'); params.push(Number(min_price)); }
  if (max_price !== undefined && max_price !== '') { where.push('p.price <= ?'); params.push(Number(max_price)); }
  if (exclude) { where.push('p.id != ?'); params.push(Number(exclude)); }
  const order = {
    price_asc: 'p.price ASC', price_desc: 'p.price DESC', new: 'p.id DESC',
    discount: '(COALESCE(p.compare_at_price, p.price) - p.price) / p.price DESC',
  }[sort] || 'p.featured DESC, p.name';
  const lim = Math.min(Math.max(parseInt(limit, 10) || 500, 1), 500);
  const rows = db.prepare(`
    SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS store_name
    FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN stores s ON s.id = p.store_id
    WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${lim}`).all(...params);
  res.json(rows);
});

app.get('/api/products/:id', (req, res) => {
  const p = db.prepare(`
    SELECT p.*, c.name AS category_name, c.slug AS category_slug, s.name AS store_name, s.address AS store_address
    FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN stores s ON s.id = p.store_id
    WHERE p.id = ? AND p.active = 1`).get(Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json(p);
});

// Crear pedido: los precios y el stock se validan en el servidor
app.post('/api/orders', (req, res) => {
  const b = req.body || {};
  const required = ['customer_name', 'phone', 'address', 'zone_id', 'payment_method'];
  for (const f of required) if (!b[f] || !String(b[f]).trim()) return res.status(400).json({ error: `Falta el campo: ${f}` });
  if (!/^0\d{9}$/.test(String(b.phone).replace(/\s/g, ''))) return res.status(400).json({ error: 'Teléfono inválido (formato 09XXXXXXXX)' });
  if (b.customer_id_number && !validarCedula(String(b.customer_id_number))) return res.status(400).json({ error: 'Cédula inválida' });
  if (!PAYMENT_METHODS.includes(b.payment_method)) return res.status(400).json({ error: 'Método de pago inválido' });
  if (!Array.isArray(b.items) || b.items.length === 0) return res.status(400).json({ error: 'El carrito está vacío' });

  const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(Number(b.zone_id));
  if (!zone) return res.status(400).json({ error: 'Zona de entrega inválida' });

  try {
    const result = transaction(() => {
      let subtotal = 0;
      const lines = [];
      for (const it of b.items) {
        const qty = Math.floor(Number(it.quantity));
        if (!(qty > 0 && qty <= 100)) throw new Error('Cantidad inválida');
        const p = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(Number(it.product_id));
        if (!p) throw new Error('Producto no disponible');
        const sizes = p.sizes ? p.sizes.split(',') : [];
        if (sizes.length && !sizes.includes(it.size)) throw new Error(`Selecciona una talla válida para ${p.name}`);
        const upd = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(qty, p.id, qty);
        if (upd.changes === 0) throw new Error(`Stock insuficiente para ${p.name} (disponible: ${p.stock})`);
        subtotal += p.price * qty;
        lines.push({ p, qty, size: sizes.length ? it.size : null });
      }
      subtotal = round2(subtotal);
      const shipping = subtotal >= 60 && zone.shipping_cost > 0 && zone.shipping_cost < 7 ? 0 : zone.shipping_cost;
      const total = round2(subtotal + shipping);
      const code = 'ATQ-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      const o = db.prepare(`INSERT INTO orders (code, customer_name, customer_id_number, phone, email, address, zone_id,
          payment_method, notes, subtotal, shipping, total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(code, b.customer_name.trim(), b.customer_id_number || null, String(b.phone).replace(/\s/g, ''), b.email || null,
          b.address.trim(), zone.id, b.payment_method, b.notes || null, subtotal, shipping, total);
      const insItem = db.prepare('INSERT INTO order_items (order_id, product_id, product_name, size, unit_price, quantity) VALUES (?,?,?,?,?,?)');
      for (const l of lines) insItem.run(o.lastInsertRowid, l.p.id, l.p.name, l.size, l.p.price, l.qty);
      return { code, subtotal, shipping, total };
    });
    res.status(201).json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Seguimiento de pedido (requiere código + teléfono)
app.get('/api/orders/track', (req, res) => {
  const { code, phone } = req.query;
  const o = db.prepare(`SELECT o.code, o.customer_name, o.status, o.subtotal, o.shipping, o.total, o.payment_method,
      o.created_at, z.name AS zone_name FROM orders o LEFT JOIN zones z ON z.id = o.zone_id
      WHERE o.code = ? AND o.phone = ?`).get(String(code || '').toUpperCase().trim(), String(phone || '').replace(/\s/g, ''));
  if (!o) return res.status(404).json({ error: 'Pedido no encontrado. Verifica el código y el teléfono.' });
  o.items = db.prepare(`SELECT product_name, size, unit_price, quantity FROM order_items oi
      JOIN orders o ON o.id = oi.order_id WHERE o.code = ?`).all(o.code);
  res.json(o);
});

// ---------- API de administración ----------
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  const a = db.prepare('SELECT * FROM admins WHERE username = ?').get(String(username || ''));
  if (!a || !verifyPassword(String(password || ''), a.password_hash)) return res.status(401).json({ error: 'Credenciales incorrectas' });
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { username: a.username, expires: Date.now() + SESSION_TTL });
  res.json({ token, username: a.username });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  sessions.delete((req.headers.authorization || '').replace(/^Bearer /, ''));
  res.json({ ok: true });
});

app.post('/api/admin/password', requireAdmin, (req, res) => {
  const { current_password, new_password } = req.body || {};
  const a = db.prepare('SELECT * FROM admins WHERE username = ?').get(req.admin);
  if (!a || !verifyPassword(String(current_password || ''), a.password_hash))
    return res.status(400).json({ error: 'La contraseña actual no es correcta' });
  if (String(new_password || '').length < 8)
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres' });
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(String(new_password)), a.id);
  // Cierra las demás sesiones abiertas de este usuario
  const current = (req.headers.authorization || '').replace(/^Bearer /, '');
  for (const [t, s] of sessions) if (s.username === a.username && t !== current) sessions.delete(t);
  res.json({ ok: true });
});

app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const sales = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue FROM orders WHERE status != 'cancelado'`).get();
  const pending = db.prepare(`SELECT COUNT(*) AS c FROM orders WHERE status = 'pendiente'`).get().c;
  const lowStock = db.prepare('SELECT id, name, stock FROM products WHERE active = 1 AND stock <= 5 ORDER BY stock').all();
  const top = db.prepare(`SELECT oi.product_name, SUM(oi.quantity) AS qty, SUM(oi.quantity*oi.unit_price) AS amount
      FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'cancelado'
      GROUP BY oi.product_name ORDER BY qty DESC LIMIT 5`).all();
  const products = db.prepare('SELECT COUNT(*) AS c FROM products WHERE active = 1').get().c;
  res.json({ ...sales, pending, lowStock, top, products });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const { status } = req.query;
  const rows = db.prepare(`SELECT o.*, z.name AS zone_name FROM orders o LEFT JOIN zones z ON z.id = o.zone_id
      ${status ? 'WHERE o.status = ?' : ''} ORDER BY o.id DESC LIMIT 500`).all(...(status ? [status] : []));
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  rows.forEach(r => { r.items = items.all(r.id); });
  res.json({ orders: rows, statuses: ORDER_STATUSES });
});

app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Estado inválido' });
  try {
    transaction(() => {
      const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(req.params.id));
      if (!o) throw new Error('Pedido no encontrado');
      // Al cancelar se devuelve el stock; al reactivar se vuelve a descontar
      if (status === 'cancelado' && o.status !== 'cancelado') {
        for (const it of db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id))
          db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.quantity, it.product_id);
      } else if (o.status === 'cancelado' && status !== 'cancelado') {
        for (const it of db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)) {
          const u = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(it.quantity, it.product_id, it.quantity);
          if (u.changes === 0) throw new Error(`Stock insuficiente para reactivar: ${it.product_name}`);
        }
      }
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, o.id);
    });
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/admin/products', requireAdmin, (req, res) => {
  res.json(db.prepare(`SELECT p.*, c.name AS category_name, s.name AS store_name FROM products p
      LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN stores s ON s.id = p.store_id ORDER BY p.id DESC`).all());
});

function productFields(b) {
  const name = String(b.name || '').trim();
  const price = Number(b.price), stock = Math.floor(Number(b.stock));
  if (!name) throw new Error('El nombre es obligatorio');
  if (!(price >= 0)) throw new Error('Precio inválido');
  if (!(stock >= 0)) throw new Error('Stock inválido');
  const sizes = String(b.sizes || '').split(',').map(s => s.trim()).filter(Boolean).join(',');
  const compare = Number(b.compare_at_price);
  const compareAt = compare > price ? round2(compare) : null; // solo se guarda si es mayor al precio actual
  return [name, String(b.description || ''), round2(price), compareAt, stock, sizes, String(b.image_url || ''),
    b.category_id ? Number(b.category_id) : null, b.store_id ? Number(b.store_id) : null, b.featured ? 1 : 0, b.active === false || b.active === 0 ? 0 : 1];
}

app.post('/api/admin/products', requireAdmin, (req, res) => {
  try {
    const r = db.prepare(`INSERT INTO products (name, description, price, compare_at_price, stock, sizes, image_url, category_id, store_id, featured, active)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(...productFields(req.body || {}));
    res.status(201).json({ id: r.lastInsertRowid });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  try {
    const r = db.prepare(`UPDATE products SET name=?, description=?, price=?, compare_at_price=?, stock=?, sizes=?, image_url=?, category_id=?, store_id=?, featured=?, active=?
        WHERE id = ?`).run(...productFields(req.body || {}), Number(req.params.id));
    if (r.changes === 0) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// "Eliminar" desactiva el producto para conservar el historial de pedidos
app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/admin/stores', requireAdmin, (req, res) => {
  const { name, description, address, phone } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'El nombre es obligatorio' });
  const r = db.prepare('INSERT INTO stores (name, description, address, phone) VALUES (?,?,?,?)')
    .run(String(name).trim(), description || '', address || '', phone || '');
  res.status(201).json({ id: r.lastInsertRowid });
});

// Página de producto con enlace propio (para compartir): /producto/12
app.get('/producto/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'producto.html')));

// ---------- Utilidades ----------
// Validación de cédula ecuatoriana (algoritmo módulo 10)
function validarCedula(c) {
  if (!/^\d{10}$/.test(c)) return false;
  const prov = Number(c.slice(0, 2));
  if (prov < 1 || (prov > 24 && prov !== 30) || Number(c[2]) >= 6) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(c[i]) * (i % 2 === 0 ? 2 : 1);
    if (d > 9) d -= 9;
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(c[9]);
}

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Atuntaqui Shop en http://localhost:${PORT}  (admin: /admin.html)`));
}
module.exports = { app, validarCedula };
