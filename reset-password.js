// Restablece la contraseña de un administrador (o lo crea si no existe).
// Uso: node reset-password.js <usuario> <nueva-contraseña>
const [, , username, password] = process.argv;
if (!username || !password || password.length < 8) {
  console.log('Uso: node reset-password.js <usuario> <nueva-contraseña>  (mínimo 8 caracteres)');
  process.exit(1);
}
const { db, hashPassword } = require('./db');
const exists = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
if (exists) db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(password), exists.id);
else db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(username, hashPassword(password));
console.log(exists ? `Contraseña de "${username}" actualizada.` : `Administrador "${username}" creado.`);
console.log('Reinicia la tienda (Ctrl + C y npm start) para cerrar las sesiones abiertas.');
