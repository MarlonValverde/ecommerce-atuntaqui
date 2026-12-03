// Base de datos SQLite (módulo nativo de Node.js >= 22)
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'atuntaqui.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  address TEXT,
  phone TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  price REAL NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sizes TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  category_id INTEGER REFERENCES categories(id),
  store_id INTEGER REFERENCES stores(id),
  featured INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  shipping_cost REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_id_number TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT NOT NULL,
  zone_id INTEGER REFERENCES zones(id),
  payment_method TEXT NOT NULL,
  notes TEXT,
  subtotal REAL NOT NULL,
  shipping REAL NOT NULL,
  total REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendiente',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  product_name TEXT NOT NULL,
  size TEXT,
  unit_price REAL NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
`);

// Migraciones simples para bases de datos ya existentes
const productCols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
if (!productCols.includes('compare_at_price')) db.exec('ALTER TABLE products ADD COLUMN compare_at_price REAL');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

function seed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (count > 0) return;

  const insStore = db.prepare('INSERT INTO stores (name, description, address, phone) VALUES (?,?,?,?)');
  const stores = [
    ['Textiles El Telar', 'Fábrica familiar de tejido de punto desde 1975.', 'Av. Julio Miguel Aguinaga, Atuntaqui', '0990000001'],
    ['Confecciones Andrade Marín', 'Ropa deportiva y uniformes con tradición de la antigua fábrica Imbabura.', 'Parroquia Andrade Marín', '0990000002'],
    ['Moda Imbabura', 'Moda casual para toda la familia.', 'Calle General Enríquez, Atuntaqui', '0990000003'],
    ['Pequeños Tejedores', 'Ropa infantil 100% algodón.', 'Calle Bolívar, Atuntaqui', '0990000004'],
    ['Hogar Andino', 'Cobijas, manteles y textiles para el hogar.', 'Parroquia San Roque', '0990000005'],
  ];
  stores.forEach(s => insStore.run(...s));

  const insCat = db.prepare('INSERT INTO categories (name, slug) VALUES (?,?)');
  [['Mujer', 'mujer'], ['Hombre', 'hombre'], ['Niños', 'ninos'], ['Deportiva', 'deportiva'],
   ['Hogar', 'hogar'], ['Accesorios', 'accesorios']].forEach(c => insCat.run(...c));

  const insZone = db.prepare('INSERT INTO zones (name, shipping_cost) VALUES (?,?)');
  [['Atuntaqui (centro)', 1.50], ['Andrade Marín', 2.00], ['San Roque', 2.50], ['Natabuela', 2.50],
   ['Chaltura', 3.00], ['Imbaya', 3.50], ['Ibarra', 4.50], ['Otavalo', 5.00],
   ['Retiro en tienda', 0], ['Envío nacional (Servientrega)', 7.00]].forEach(z => insZone.run(...z));

  const insProd = db.prepare(`INSERT INTO products
    (name, description, price, stock, sizes, category_id, store_id, featured) VALUES (?,?,?,?,?,?,?,?)`);
  const products = [
    ['Buzo de lana tejido', 'Buzo cuello redondo tejido en lana acrílica, ideal para el clima andino.', 18.50, 40, 'S,M,L,XL', 1, 1, 1],
    ['Chompa con capucha unisex', 'Chompa de algodón perchado con capucha y bolsillo canguro.', 22.00, 35, 'S,M,L,XL', 2, 3, 1],
    ['Camiseta polo hombre', 'Polo de algodón piqué con bordado en el pecho.', 12.00, 60, 'S,M,L,XL,XXL', 2, 3, 0],
    ['Blusa bordada', 'Blusa de algodón con bordados inspirados en la tradición imbabureña.', 16.00, 25, 'S,M,L', 1, 3, 1],
    ['Calentador deportivo completo', 'Conjunto chompa + pantalón en tela tricot, varios colores.', 28.00, 30, 'S,M,L,XL', 4, 2, 1],
    ['Pantalón jogger', 'Jogger de algodón con puños y cordón ajustable.', 14.00, 50, 'S,M,L,XL', 4, 2, 0],
    ['Camiseta deportiva dry-fit', 'Camiseta transpirable para running y fútbol.', 9.50, 80, 'S,M,L,XL', 4, 2, 0],
    ['Pijama infantil', 'Pijama de dos piezas en algodón suave con estampados.', 11.00, 45, '2,4,6,8,10', 3, 4, 1],
    ['Body para bebé (pack x3)', 'Pack de tres bodies 100% algodón hipoalergénico.', 13.50, 30, '0-3m,3-6m,6-12m', 3, 4, 0],
    ['Chompa escolar', 'Chompa de lana para uniforme escolar, colores a pedido.', 15.00, 40, '6,8,10,12,14,16', 3, 1, 0],
    ['Cobija de doble plaza', 'Cobija abrigada tipo borrega, diseños andinos.', 25.00, 20, '', 5, 5, 1],
    ['Juego de sábanas 2 plazas', 'Juego de sábanas de algodón percal 180 hilos.', 21.00, 18, '', 5, 5, 0],
    ['Mantel bordado', 'Mantel rectangular para 6 puestos con bordado artesanal.', 17.00, 15, '', 5, 5, 0],
    ['Bufanda de alpaca', 'Bufanda suave tejida en mezcla de alpaca.', 10.00, 40, '', 6, 1, 0],
    ['Gorro tejido', 'Gorro de lana con pompón.', 6.50, 60, '', 6, 1, 0],
    ['Leggings deportivos mujer', 'Leggings de licra con cintura alta.', 12.50, 45, 'S,M,L', 1, 2, 0],
    ['Vestido casual', 'Vestido de algodón stretch, manga corta.', 19.00, 20, 'S,M,L', 1, 3, 0],
    ['Medias de algodón (pack x6)', 'Pack de seis pares de medias tobilleras.', 7.00, 100, 'Única', 6, 3, 0],
  ];
  products.forEach(p => insProd.run(...p));
  // Algunas ofertas de ejemplo (precio anterior tachado)
  const offer = db.prepare('UPDATE products SET compare_at_price = ? WHERE name = ?');
  [[28, 'Chompa con capucha unisex'], [35, 'Calentador deportivo completo'], [32, 'Cobija de doble plaza'],
   [13, 'Bufanda de alpaca'], [24, 'Vestido casual'], [14.5, 'Pijama infantil']].forEach(o => offer.run(...o));

  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASS || 'atuntaqui2026';
  db.prepare('INSERT OR IGNORE INTO admins (username, password_hash) VALUES (?,?)').run(adminUser, hashPassword(adminPass));
  console.log(`Datos de ejemplo creados. Admin: ${adminUser} / ${adminPass} (cámbialo con ADMIN_USER y ADMIN_PASS)`);
}
seed();

function transaction(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, transaction, verifyPassword, hashPassword };
