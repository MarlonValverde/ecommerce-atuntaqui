// ===== Atuntaqui Shop — tienda (Bootstrap 5) =====
const $ = s => document.querySelector(s);
const money = n => '$' + Number(n).toFixed(2);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FREE_SHIPPING_FROM = 60;

const state = { category: '', store: '', q: '', sort: '', products: [], categories: [], stores: [], zones: [], config: null };
let cart = loadCart();

const modalEl = $('#appModal');
const modal = new bootstrap.Modal(modalEl);
const drawer = new bootstrap.Offcanvas($('#cartDrawer'));

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error de conexión');
  return data;
}

// Imagen de respaldo generada cuando el producto no tiene foto
const ICONS = { mujer: '👗', hombre: '👕', ninos: '🧸', deportiva: '🏃', hogar: '🛏️', accesorios: '🧣' };
function productImage(p) {
  if (p.image_url) return esc(p.image_url);
  const hue = (p.id * 47) % 360;
  const icon = ICONS[p.category_slug] || '🧵';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,88%)"/><stop offset="1" stop-color="hsl(${(hue + 35) % 360},50%,72%)"/></linearGradient>
    <pattern id="p" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="24" fill="#fff" opacity=".18"/></pattern></defs>
    <rect width="300" height="300" fill="url(#g)"/><rect width="300" height="300" fill="url(#p)"/>
    <circle cx="150" cy="150" r="88" fill="#fff" opacity=".35"/><text x="150" y="182" font-size="96" text-anchor="middle">${icon}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const AVATAR_COLORS = ['#b23a48', '#2f6f62', '#c27c0e', '#4b2d8f', '#1f4a8a', '#7d2533'];
const initials = n => n.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('').toUpperCase();

// ---------- Notificaciones ----------
function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${type} border-0`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="d-flex"><div class="toast-body"><i class="bi ${type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} me-2"></i>${esc(msg)}</div>
    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
  $('#toasts').appendChild(el);
  const t = new bootstrap.Toast(el, { delay: 2500 }); t.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

// ---------- Carga inicial ----------
async function init() {
  $('#year').textContent = new Date().getFullYear();
  renderSkeleton();
  const [cats, stores, zones, config] = await Promise.all([api('/api/categories'), api('/api/stores'), api('/api/zones'), api('/api/config')]);
  Object.assign(state, { categories: cats, stores, zones, config });

  $('#categories').innerHTML = `<div class="col"><button class="cat-tile active" data-cat=""><span class="emoji">🛍️</span><span class="label">Todo</span></button></div>` +
    cats.map(c => `<div class="col"><button class="cat-tile" data-cat="${esc(c.slug)}"><span class="emoji">${ICONS[c.slug] || '🧵'}</span><span class="label">${esc(c.name)}</span></button></div>`).join('');
  $('#categories').onclick = e => { const b = e.target.closest('.cat-tile'); if (b) setCategory(b.dataset.cat); };
  document.querySelectorAll('[data-goto-cat]').forEach(b => b.onclick = () => { setCategory(b.dataset.gotoCat); $('#catalogo').scrollIntoView({ behavior: 'smooth' }); });

  $('#storeFilter').innerHTML += stores.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('#storeFilter').onchange = e => setStore(e.target.value);
  $('#stores').innerHTML = stores.map((s, i) => `<div class="col"><div class="store-card p-3" data-store="${s.id}">
      <div class="d-flex gap-3 align-items-center mb-2"><div class="store-avatar" style="background:${AVATAR_COLORS[i % AVATAR_COLORS.length]}">${esc(initials(s.name))}</div>
      <div><div class="fw-bold lh-sm">${esc(s.name)}</div><small class="text-body-secondary">${s.product_count} productos</small></div></div>
      <p class="small text-body-secondary mb-2">${esc(s.description)}</p>
      <small class="text-body-secondary"><i class="bi bi-geo-alt-fill text-brand me-1"></i>${esc(s.address)}</small></div></div>`).join('');
  $('#stores').onclick = e => {
    const c = e.target.closest('.store-card'); if (!c) return;
    setStore(state.store === c.dataset.store ? '' : c.dataset.store);
    $('#catalogo').scrollIntoView({ behavior: 'smooth' });
  };

  $('#statStores').textContent = stores.length;
  $('#statZones').textContent = zones.filter(z => z.shipping_cost > 0).length;
  if (config.whatsapp) {
    $('#waFloat').href = 'https://wa.me/593' + config.whatsapp.replace(/\D/g, '').replace(/^0/, '');
    $('#waFloat').classList.remove('d-none');
  }

  let t;
  $('#search').oninput = e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); loadProducts(); }, 250); };
  $('#sort').onchange = e => { state.sort = e.target.value; loadProducts(); };
  $('#clearFilters').onclick = () => { state.q = ''; $('#search').value = ''; setStore(''); setCategory(''); };
  $('#cartBtn').onclick = openCart;
  $('#trackBtn').onclick = openTrack;
  $('#checkoutBtn').onclick = openCheckout;
  renderCartCount();
  await loadProducts();
  $('#statProducts').textContent = state.products.length;
}

function setCategory(slug) {
  state.category = slug;
  document.querySelectorAll('.cat-tile').forEach(x => x.classList.toggle('active', x.dataset.cat === slug));
  loadProducts();
}
function setStore(id) {
  state.store = id;
  $('#storeFilter').value = id;
  document.querySelectorAll('.store-card').forEach(x => x.classList.toggle('active', x.dataset.store === id));
  loadProducts();
}

function renderSkeleton() {
  $('#products').innerHTML = Array.from({ length: 8 }, () => `<div class="col"><div class="product-card" aria-hidden="true">
    <div class="img-wrap placeholder-glow"><span class="placeholder w-100 h-100"></span></div>
    <div class="p-3 placeholder-glow"><span class="placeholder col-5 mb-2"></span><span class="placeholder col-10"></span><span class="placeholder col-4 mt-2"></span></div></div></div>`).join('');
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category) params.set('category', state.category);
  if (state.store) params.set('store', state.store);
  if (state.sort) params.set('sort', state.sort);
  state.products = await api('/api/products?' + params);

  const cat = state.categories.find(c => c.slug === state.category);
  const store = state.stores.find(s => String(s.id) === state.store);
  $('#catalogTitle').textContent = state.q ? `Resultados para “${state.q}”` : [cat?.name, store?.name].filter(Boolean).join(' · ') || 'Todos los productos';
  $('#resultInfo').textContent = `${state.products.length} producto(s)`;
  $('#clearFilters').classList.toggle('d-none', !(state.q || state.category || state.store));

  $('#products').innerHTML = state.products.length ? state.products.map(p => `
    <div class="col"><article class="product-card d-flex flex-column" data-id="${p.id}">
      <div class="img-wrap">
        <img src="${productImage(p)}" alt="${esc(p.name)}" loading="lazy">
        <div class="badges">
          ${p.featured ? '<span class="badge rounded-pill text-bg-warning"><i class="bi bi-star-fill"></i> Destacado</span>' : ''}
          ${p.stock === 0 ? '<span class="badge rounded-pill text-bg-dark">Agotado</span>' : p.stock <= 5 ? `<span class="badge rounded-pill bg-brand">¡Quedan ${p.stock}!</span>` : ''}
        </div>
        <button class="btn btn-brand rounded-circle quick" data-quick="${p.id}" ${p.stock === 0 ? 'disabled' : ''} aria-label="Agregar ${esc(p.name)}"><i class="bi bi-bag-plus-fill"></i></button>
      </div>
      <div class="p-3 d-flex flex-column flex-grow-1">
        <span class="store mb-1">${esc(p.store_name || '')}</span>
        <span class="title mb-2">${esc(p.name)}</span>
        <div class="d-flex justify-content-between align-items-center mt-auto">
          <span class="price">${money(p.price)}</span>
          ${p.sizes ? `<small class="text-body-secondary">${p.sizes.split(',').length > 1 ? p.sizes.split(',').length + ' tallas' : 'Talla única'}</small>` : ''}
        </div>
      </div>
    </article></div>`).join('')
    : `<div class="col-12 w-100"><div class="text-center py-5 text-body-secondary"><i class="bi bi-search display-4 d-block mb-3"></i>No encontramos productos con esos filtros.</div></div>`;

  $('#products').onclick = e => {
    const q = e.target.closest('[data-quick]');
    if (q) {
      e.stopPropagation();
      const p = state.products.find(x => x.id === Number(q.dataset.quick));
      if (p.sizes && p.sizes.split(',').length > 1) return openProduct(p.id);
      addToCart(p, p.sizes || null, 1); toast(`${p.name} agregado al carrito`);
      return;
    }
    const c = e.target.closest('.product-card'); if (c) openProduct(Number(c.dataset.id));
  };
}

// ---------- Modal ----------
function openModal(title, html, size = 'modal-lg') {
  $('#appModalDialog').className = `modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`;
  $('#appModalTitle').innerHTML = title;
  $('#appModalBody').innerHTML = html;
  modal.show();
}

// ---------- Detalle de producto ----------
function openProduct(id) {
  const p = state.products.find(x => x.id === id); if (!p) return;
  const sizes = p.sizes ? p.sizes.split(',') : [];
  let size = sizes.length === 1 ? sizes[0] : null, qty = 1;
  openModal('', `
    <div class="row g-4">
      <div class="col-md-6"><img class="product-detail-img" src="${productImage(p)}" alt="${esc(p.name)}"></div>
      <div class="col-md-6 d-flex flex-column">
        <div class="small text-accent fw-semibold text-uppercase">${esc(p.store_name || '')}</div>
        <h3 class="fw-bold mt-1 mb-2">${esc(p.name)}</h3>
        <div class="mb-3"><span class="badge text-bg-light border">${esc(p.category_name || '')}</span>
          ${p.stock > 0 ? `<span class="badge bg-accent-soft text-accent"><i class="bi bi-check-circle"></i> ${p.stock} disponibles</span>` : '<span class="badge text-bg-dark">Agotado</span>'}</div>
        <div class="display-6 fw-black text-brand mb-3">${money(p.price)}</div>
        <p class="text-body-secondary">${esc(p.description)}</p>
        ${sizes.length ? `<div class="fw-semibold mb-2">Talla</div><div class="d-flex flex-wrap gap-2 mb-3" id="sizes">
          ${sizes.map(s => `<button type="button" class="btn ${s === size ? 'btn-brand' : 'btn-outline-secondary'} size-btn" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
        <div class="fw-semibold mb-2">Cantidad</div>
        <div class="input-group qty-group mb-4">
          <button class="btn btn-outline-secondary" type="button" id="qMinus"><i class="bi bi-dash"></i></button>
          <input class="form-control" id="qVal" value="1" readonly aria-label="Cantidad">
          <button class="btn btn-outline-secondary" type="button" id="qPlus"><i class="bi bi-plus"></i></button>
        </div>
        <div id="addErr"></div>
        <button class="btn btn-brand btn-lg rounded-pill mt-auto" id="addBtn" ${p.stock === 0 ? 'disabled' : ''}><i class="bi bi-bag-plus-fill me-2"></i>Agregar al carrito</button>
        <div class="d-flex gap-3 small text-body-secondary mt-3"><span><i class="bi bi-truck me-1"></i>Envío local</span><span><i class="bi bi-cash-coin me-1"></i>Pago contra entrega</span></div>
      </div>
    </div>`, 'modal-xl');
  if (sizes.length) $('#sizes').onclick = e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    size = b.dataset.s;
    document.querySelectorAll('#sizes [data-s]').forEach(x => { x.classList.toggle('btn-brand', x === b); x.classList.toggle('btn-outline-secondary', x !== b); });
    $('#addErr').innerHTML = '';
  };
  $('#qMinus').onclick = () => { qty = Math.max(1, qty - 1); $('#qVal').value = qty; };
  $('#qPlus').onclick = () => { qty = Math.min(p.stock, qty + 1); $('#qVal').value = qty; };
  $('#addBtn').onclick = () => {
    if (sizes.length && !size) { $('#addErr').innerHTML = '<div class="alert alert-warning py-2"><i class="bi bi-exclamation-circle me-1"></i>Selecciona una talla.</div>'; return; }
    addToCart(p, size, qty);
    modal.hide(); toast(`${p.name} agregado al carrito`); openCart();
  };
}

// ---------- Carrito ----------
function loadCart() { try { return JSON.parse(localStorage.getItem('atq_cart')) || []; } catch { return []; } }
function saveCart() { try { localStorage.setItem('atq_cart', JSON.stringify(cart)); } catch {} renderCartCount(); }
function renderCartCount() { $('#cartCount').textContent = cart.reduce((a, i) => a + i.quantity, 0); }
const cartSubtotal = () => cart.reduce((a, i) => a + i.price * i.quantity, 0);

function addToCart(p, size, quantity) {
  const key = `${p.id}|${size || ''}`;
  const ex = cart.find(i => i.key === key);
  if (ex) ex.quantity = Math.min(p.stock, ex.quantity + quantity);
  else cart.push({ key, product_id: p.id, name: p.name, price: p.price, size, quantity, stock: p.stock, img: productImage(p) });
  saveCart();
}

function renderCart() {
  $('#cartItems').innerHTML = cart.length ? cart.map((i, idx) => `
    <div class="cart-line d-flex gap-3 py-3 border-bottom">
      <img src="${i.img}" alt="">
      <div class="flex-grow-1">
        <div class="d-flex justify-content-between"><strong class="lh-sm">${esc(i.name)}</strong>
          <button class="btn btn-sm btn-link text-body-secondary p-0 ms-2" data-a="del" data-i="${idx}" aria-label="Quitar"><i class="bi bi-trash3"></i></button></div>
        <small class="text-body-secondary">${i.size ? 'Talla ' + esc(i.size) + ' · ' : ''}${money(i.price)} c/u</small>
        <div class="d-flex justify-content-between align-items-center mt-2">
          <div class="input-group input-group-sm" style="width:100px">
            <button class="btn btn-outline-secondary" data-a="minus" data-i="${idx}"><i class="bi bi-dash"></i></button>
            <input class="form-control text-center" value="${i.quantity}" readonly aria-label="Cantidad">
            <button class="btn btn-outline-secondary" data-a="plus" data-i="${idx}"><i class="bi bi-plus"></i></button>
          </div>
          <strong>${money(i.price * i.quantity)}</strong>
        </div>
      </div>
    </div>`).join('')
    : `<div class="text-center py-5 text-body-secondary"><i class="bi bi-bag display-3 d-block mb-3 opacity-50"></i><p>Tu carrito está vacío.</p>
       <button class="btn btn-outline-brand rounded-pill" data-bs-dismiss="offcanvas">Seguir comprando</button></div>`;
  const sub = cartSubtotal();
  const pct = Math.min(100, sub / FREE_SHIPPING_FROM * 100);
  $('#cartSubtotal').textContent = money(sub);
  $('#freeShip').innerHTML = !cart.length ? '' : `<small class="d-block mb-1">${sub >= FREE_SHIPPING_FROM
      ? '<i class="bi bi-gift-fill text-accent me-1"></i><strong>¡Tienes envío local gratis!</strong>'
      : `Agrega <strong>${money(FREE_SHIPPING_FROM - sub)}</strong> más para envío local gratis`}</small>
    <div class="progress" style="height:6px"><div class="progress-bar" style="width:${pct}%;background:var(--accent)"></div></div>`;
  $('#checkoutBtn').disabled = !cart.length;
}
$('#cartItems').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const idx = Number(b.dataset.i), i = cart[idx];
  if (b.dataset.a === 'plus') i.quantity = Math.min(i.stock || 99, i.quantity + 1);
  if (b.dataset.a === 'minus') i.quantity = Math.max(1, i.quantity - 1);
  if (b.dataset.a === 'del') cart.splice(idx, 1);
  saveCart(); renderCart();
};
function openCart() { renderCart(); drawer.show(); }

// ---------- Checkout ----------
function shippingFor(zone, sub) {
  if (!zone) return 0;
  return sub >= FREE_SHIPPING_FROM && zone.shipping_cost > 0 && zone.shipping_cost < 7 ? 0 : zone.shipping_cost;
}
const PAY_ICONS = { 'efectivo contra entrega': 'bi-cash-coin', 'transferencia bancaria': 'bi-bank', 'pago en tienda': 'bi-shop-window' };

function openCheckout() {
  drawer.hide();
  const sub = cartSubtotal();
  openModal('<i class="bi bi-bag-check text-brand me-2"></i>Finalizar compra', `
    <form id="checkoutForm" class="row g-4" novalidate>
      <div class="col-lg-7">
        <h6 class="fw-bold text-uppercase small text-body-secondary mb-3">1. Tus datos</h6>
        <div class="row g-3">
          <div class="col-sm-6"><div class="form-floating"><input class="form-control" id="fName" name="customer_name" placeholder="Nombre" required autocomplete="name"><label for="fName">Nombre completo *</label><div class="invalid-feedback">Ingresa tu nombre.</div></div></div>
          <div class="col-sm-6"><div class="form-floating"><input class="form-control" id="fPhone" name="phone" placeholder="Celular" required inputmode="tel" pattern="0\\d{9}" autocomplete="tel"><label for="fPhone">Celular * (09XXXXXXXX)</label><div class="invalid-feedback">10 dígitos, empieza con 0.</div></div></div>
          <div class="col-sm-6"><div class="form-floating"><input class="form-control" id="fCI" name="customer_id_number" placeholder="Cédula" inputmode="numeric" maxlength="10" pattern="\\d{10}"><label for="fCI">Cédula (para factura)</label><div class="invalid-feedback">10 dígitos.</div></div></div>
          <div class="col-sm-6"><div class="form-floating"><input class="form-control" id="fMail" name="email" type="email" placeholder="Correo" autocomplete="email"><label for="fMail">Correo electrónico</label></div></div>
        </div>
        <h6 class="fw-bold text-uppercase small text-body-secondary mt-4 mb-3">2. Entrega</h6>
        <div class="row g-3">
          <div class="col-12"><div class="form-floating"><select class="form-select" id="zoneSel" name="zone_id" required>
            <option value="">Selecciona…</option>
            ${state.zones.map(z => `<option value="${z.id}">${esc(z.name)} — ${z.shipping_cost ? money(z.shipping_cost) : 'Gratis'}</option>`).join('')}
          </select><label for="zoneSel">Zona de entrega *</label><div class="invalid-feedback">Selecciona una zona.</div></div></div>
          <div class="col-12"><div class="form-floating"><input class="form-control" id="fAddr" name="address" placeholder="Dirección" required><label for="fAddr">Dirección y referencia *</label><div class="invalid-feedback">Ingresa la dirección.</div></div></div>
          <div class="col-12"><div class="form-floating"><textarea class="form-control" id="fNotes" name="notes" placeholder="Notas" style="height:80px"></textarea><label for="fNotes">Notas (horario, color preferido…)</label></div></div>
        </div>
        <h6 class="fw-bold text-uppercase small text-body-secondary mt-4 mb-3">3. Forma de pago</h6>
        <div class="row g-2">
          ${state.config.paymentMethods.map((m, i) => `<div class="col-sm-4">
            <input type="radio" class="btn-check" name="payment_method" id="pm${i}" value="${esc(m)}" ${i === 0 ? 'checked' : ''}>
            <label class="btn pay-option w-100 py-3" for="pm${i}"><i class="bi ${PAY_ICONS[m] || 'bi-wallet2'} d-block fs-4 mb-1"></i><small class="fw-semibold">${esc(m[0].toUpperCase() + m.slice(1))}</small></label></div>`).join('')}
        </div>
      </div>
      <div class="col-lg-5">
        <div class="bg-body-tertiary rounded-4 p-3 position-sticky" style="top:0">
          <h6 class="fw-bold mb-3">Resumen del pedido</h6>
          ${cart.map(i => `<div class="d-flex gap-2 align-items-center mb-2">
            <div class="position-relative"><img src="${i.img}" alt="" width="48" height="48" class="rounded-3" style="object-fit:cover">
            <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill text-bg-secondary">${i.quantity}</span></div>
            <div class="flex-grow-1 small ms-2 lh-sm">${esc(i.name)}${i.size ? `<br><span class="text-body-secondary">Talla ${esc(i.size)}</span>` : ''}</div>
            <strong class="small">${money(i.price * i.quantity)}</strong></div>`).join('')}
          <hr>
          <div class="d-flex justify-content-between small"><span>Subtotal</span><span>${money(sub)}</span></div>
          <div class="d-flex justify-content-between small"><span>Envío</span><span id="shipVal">—</span></div>
          <div class="d-flex justify-content-between fs-5 fw-bold mt-2"><span>Total</span><span class="text-brand" id="totalVal">${money(sub)}</span></div>
          <div id="coErr" class="mt-3"></div>
          <button class="btn btn-brand btn-lg w-100 rounded-pill mt-3" id="placeBtn"><i class="bi bi-lock-fill me-1"></i>Confirmar pedido</button>
          <small class="d-block text-center text-body-secondary mt-2">Te contactaremos por WhatsApp para coordinar.</small>
        </div>
      </div>
    </form>`, 'modal-xl');
  $('#zoneSel').onchange = e => {
    const z = state.zones.find(x => x.id === Number(e.target.value));
    const ship = shippingFor(z, sub);
    $('#shipVal').innerHTML = z ? (ship ? money(ship) : '<span class="text-accent fw-semibold">Gratis</span>') : '—';
    $('#totalVal').textContent = money(sub + ship);
  };
  $('#checkoutForm').onsubmit = async e => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
    const data = Object.fromEntries(new FormData(form));
    data.items = cart.map(i => ({ product_id: i.product_id, size: i.size, quantity: i.quantity }));
    const btn = $('#placeBtn');
    btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Procesando…';
    $('#coErr').innerHTML = '';
    try {
      const r = await api('/api/orders', { method: 'POST', body: JSON.stringify(data) });
      cart = []; saveCart(); loadProducts();
      openModal('', `<div class="text-center py-4">
        <div class="display-1 text-accent mb-2"><i class="bi bi-check-circle-fill"></i></div>
        <h3 class="fw-bold">¡Gracias por tu compra!</h3>
        <p class="text-body-secondary mb-2">Tu código de pedido es</p>
        <div class="d-inline-block bg-brand-soft text-brand fw-black fs-2 px-4 py-2 rounded-4 mb-3">${esc(r.code)}</div>
        <p>Total: <strong>${money(r.total)}</strong> · Envío ${r.shipping ? money(r.shipping) : 'gratis'}</p>
        <div class="alert ${data.payment_method === 'transferencia bancaria' ? 'alert-warning' : 'alert-success'} text-start mx-auto" style="max-width:480px">
          ${data.payment_method === 'transferencia bancaria'
            ? '<i class="bi bi-bank me-1"></i> Te enviaremos los datos bancarios por WhatsApp. Al transferir, envía el comprobante con tu código de pedido.'
            : '<i class="bi bi-whatsapp me-1"></i> Te contactaremos por WhatsApp para coordinar la entrega.'}
        </div>
        <p class="small text-body-secondary">Guarda tu código: con él y tu celular puedes rastrear el pedido.</p>
        <button class="btn btn-brand rounded-pill px-4" data-bs-dismiss="modal">Seguir comprando</button></div>`, 'modal-md');
    } catch (err) {
      $('#coErr').innerHTML = `<div class="alert alert-danger py-2 mb-0"><i class="bi bi-exclamation-triangle me-1"></i>${esc(err.message)}</div>`;
      btn.disabled = false; btn.innerHTML = '<i class="bi bi-lock-fill me-1"></i>Confirmar pedido';
    }
  };
}

// ---------- Seguimiento ----------
function openTrack() {
  drawer.hide();
  openModal('<i class="bi bi-box-seam text-brand me-2"></i>Rastrear mi pedido', `
    <form id="trackForm" class="row g-2 align-items-end">
      <div class="col-sm-5"><label class="form-label small fw-semibold">Código de pedido</label><input class="form-control" name="code" required placeholder="ATQ-XXXXXX"></div>
      <div class="col-sm-4"><label class="form-label small fw-semibold">Celular</label><input class="form-control" name="phone" required placeholder="09XXXXXXXX"></div>
      <div class="col-sm-3"><button class="btn btn-brand w-100"><i class="bi bi-search me-1"></i>Buscar</button></div>
    </form><div id="trackRes"></div>`);
  $('#trackForm').onsubmit = async e => {
    e.preventDefault();
    const p = new URLSearchParams(new FormData(e.target));
    $('#trackRes').innerHTML = '<div class="text-center py-4"><div class="spinner-border text-secondary"></div></div>';
    try {
      const o = await api('/api/orders/track?' + p);
      const steps = [['pendiente', 'bi-hourglass-split'], ['confirmado', 'bi-check2'], ['en preparación', 'bi-box'], ['enviado', 'bi-truck'], ['entregado', 'bi-house-check']];
      const cur = steps.findIndex(s => s[0] === o.status);
      $('#trackRes').innerHTML = `<div class="mt-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div><span class="fw-bold fs-5">${esc(o.code)}</span> <small class="text-body-secondary ms-2">${esc(o.created_at)}</small></div>
          <span class="badge rounded-pill status-badge s-${o.status.replace(/\s/g, '-').replace('ó', 'o')} fs-6">${esc(o.status)}</span>
        </div>
        ${o.status === 'cancelado' ? '<div class="alert alert-danger mt-3">Este pedido fue cancelado.</div>' : `<div class="steps">
          ${steps.map(([s, ic], i) => `<div class="step ${i < cur ? 'done' : i === cur ? 'current' : ''}"><div class="dot"><i class="bi ${ic}"></i></div>${s}</div>`).join('')}</div>`}
        <ul class="list-group list-group-flush">
          ${o.items.map(i => `<li class="list-group-item d-flex justify-content-between px-0"><span>${i.quantity}× ${esc(i.product_name)}${i.size ? ` <small class="text-body-secondary">(${esc(i.size)})</small>` : ''}</span><span>${money(i.unit_price * i.quantity)}</span></li>`).join('')}
          <li class="list-group-item d-flex justify-content-between px-0"><span>Envío · ${esc(o.zone_name)}</span><span>${money(o.shipping)}</span></li>
          <li class="list-group-item d-flex justify-content-between px-0 fw-bold fs-5"><span>Total</span><span class="text-brand">${money(o.total)}</span></li>
        </ul></div>`;
    } catch (err) { $('#trackRes').innerHTML = `<div class="alert alert-danger mt-3">${esc(err.message)}</div>`; }
  };
}

init().catch(err => { $('#products').innerHTML = `<div class="col-12 w-100"><div class="alert alert-danger">No se pudo cargar la tienda: ${esc(err.message)}</div></div>`; });
