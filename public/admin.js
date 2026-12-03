// ===== Atuntaqui Shop — panel de administración (Bootstrap 5) =====
const $ = s => document.querySelector(s);
const money = n => '$' + Number(n).toFixed(2);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const statusClass = s => 's-' + String(s).replace(/\s/g, '-').replace('ó', 'o');
let token = sessionStorage.getItem('atq_admin') || '';
let currentTab = 'dash';
const modal = new bootstrap.Modal($('#appModal'));

async function api(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.endsWith('/login')) { logout(); throw new Error('Sesión expirada'); }
  if (!res.ok) throw new Error(data.error || 'Error');
  return data;
}
function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${type} border-0`;
  el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(msg)}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
  $('#toasts').appendChild(el);
  new bootstrap.Toast(el, { delay: 2500 }).show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}
const alertBox = (msg, type = 'danger') => `<div class="alert alert-${type} py-2"><i class="bi bi-exclamation-triangle me-1"></i>${esc(msg)}</div>`;
function openModal(title, html) { $('#appModalTitle').innerHTML = title; $('#appModalBody').innerHTML = html; modal.show(); }

// ---------- Sesión ----------
function showApp(logged) {
  $('#loginView').hidden = logged; $('#appView').hidden = !logged;
  if (logged) { $('#whoami').textContent = sessionStorage.getItem('atq_admin_user') || 'admin'; renderTab(); }
}
function logout() {
  if (token) fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
  token = ''; sessionStorage.removeItem('atq_admin'); showApp(false);
}
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const r = await api('/api/admin/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    token = r.token; sessionStorage.setItem('atq_admin', token); sessionStorage.setItem('atq_admin_user', r.username); showApp(true);
  } catch (err) { $('#loginErr').innerHTML = alertBox(err.message); }
};
$('#logoutBtn').onclick = e => { e.preventDefault(); logout(); };
$('#tabs').onclick = e => {
  const a = e.target.closest('[data-tab]'); if (!a) return;
  e.preventDefault();
  currentTab = a.dataset.tab;
  document.querySelectorAll('#tabs .nav-link').forEach(x => x.classList.toggle('active', x === a));
  renderTab();
};

$('#pwdBtn').onclick = e => {
  e.preventDefault();
  openModal('<i class="bi bi-key text-brand me-2"></i>Cambiar contraseña', `
    <form id="pwdForm">
      <div class="form-floating mb-3"><input class="form-control" id="p1" name="current_password" type="password" placeholder="x" required autocomplete="current-password"><label for="p1">Contraseña actual</label></div>
      <div class="form-floating mb-3"><input class="form-control" id="p2" name="new_password" type="password" placeholder="x" required minlength="8" autocomplete="new-password"><label for="p2">Nueva contraseña (mínimo 8 caracteres)</label></div>
      <div class="form-floating mb-3"><input class="form-control" id="p3" name="confirm" type="password" placeholder="x" required minlength="8" autocomplete="new-password"><label for="p3">Repetir nueva contraseña</label></div>
      <div id="pwdMsg"></div>
      <button class="btn btn-brand rounded-pill px-4">Guardar</button>
    </form>`);
  $('#pwdForm').onsubmit = async ev => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(ev.target));
    if (d.new_password !== d.confirm) { $('#pwdMsg').innerHTML = alertBox('Las contraseñas nuevas no coinciden.'); return; }
    try {
      await api('/api/admin/password', { method: 'POST', body: JSON.stringify(d) });
      modal.hide(); toast('Contraseña actualizada');
    } catch (err) { $('#pwdMsg').innerHTML = alertBox(err.message); }
  };
};

async function renderTab() {
  const el = $('#tabContent');
  el.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-secondary"></div></div>';
  try {
    if (currentTab === 'dash') await renderDash(el);
    if (currentTab === 'orders') await renderOrders(el);
    if (currentTab === 'products') await renderProducts(el);
    if (currentTab === 'stores') await renderStores(el);
  } catch (err) { el.innerHTML = alertBox(err.message); }
}
function setPending(n) { const b = $('#pendingBadge'); b.textContent = n; b.classList.toggle('d-none', !n); }

// ---------- Resumen ----------
async function renderDash(el) {
  const s = await api('/api/admin/stats');
  setPending(s.pending);
  const stat = (label, value, icon, cls) => `<div class="col-6 col-xl-3"><div class="card stat-card h-100"><div class="card-body d-flex align-items-center gap-3">
      <div class="ico ${cls}"><i class="bi ${icon}"></i></div><div><div class="text-body-secondary small">${label}</div><div class="fs-3 fw-bold lh-1 mt-1">${value}</div></div></div></div></div>`;
  const maxQty = Math.max(1, ...s.top.map(t => t.qty));
  el.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-4"><h1 class="h3 fw-bold mb-0">Resumen</h1><span class="text-body-secondary small">${new Date().toLocaleDateString('es-EC', { dateStyle: 'full' })}</span></div>
    <div class="row g-3 mb-4">
      ${stat('Ventas totales', money(s.revenue), 'bi-currency-dollar', 'bg-accent-soft text-accent')}
      ${stat('Pedidos', s.orders, 'bi-receipt', 'bg-primary-subtle text-primary-emphasis')}
      ${stat('Pendientes', s.pending, 'bi-hourglass-split', 'bg-warning-subtle text-warning-emphasis')}
      ${stat('Productos activos', s.products, 'bi-tags', 'bg-brand-soft text-brand')}
    </div>
    <div class="row g-3">
      <div class="col-lg-7"><div class="card panel h-100"><div class="card-body">
        <h5 class="fw-bold mb-3"><i class="bi bi-trophy text-warning me-2"></i>Más vendidos</h5>
        ${s.top.length ? s.top.map(t => `<div class="mb-3"><div class="d-flex justify-content-between small mb-1"><span class="fw-semibold">${esc(t.product_name)}</span><span>${t.qty} u · ${money(t.amount)}</span></div>
          <div class="progress" style="height:8px"><div class="progress-bar" style="width:${t.qty / maxQty * 100}%;background:var(--brand)"></div></div></div>`).join('')
          : '<p class="text-body-secondary mb-0">Aún no hay ventas.</p>'}
      </div></div></div>
      <div class="col-lg-5"><div class="card panel h-100"><div class="card-body">
        <h5 class="fw-bold mb-3"><i class="bi bi-exclamation-diamond text-danger me-2"></i>Stock bajo (≤ 5)</h5>
        ${s.lowStock.length ? `<ul class="list-group list-group-flush">${s.lowStock.map(p => `<li class="list-group-item d-flex justify-content-between px-0">${esc(p.name)}<span class="badge rounded-pill ${p.stock === 0 ? 'text-bg-dark' : 'bg-brand'}">${p.stock}</span></li>`).join('')}</ul>`
          : '<p class="text-body-secondary mb-0"><i class="bi bi-check-circle text-accent me-1"></i>Todo el inventario está bien.</p>'}
      </div></div></div>
    </div>`;
}

// ---------- Pedidos ----------
let orderFilter = '';
async function renderOrders(el) {
  const { orders, statuses } = await api('/api/admin/orders' + (orderFilter ? '?status=' + encodeURIComponent(orderFilter) : ''));
  if (!orderFilter) setPending(orders.filter(o => o.status === 'pendiente').length);
  el.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <h1 class="h3 fw-bold mb-0">Pedidos</h1>
      <div class="d-flex flex-wrap gap-1" id="ordFilter">
        <button class="btn btn-sm rounded-pill ${!orderFilter ? 'btn-dark' : 'btn-light'}" data-f="">Todos</button>
        ${statuses.map(s => `<button class="btn btn-sm rounded-pill text-capitalize ${s === orderFilter ? 'btn-dark' : 'btn-light'}" data-f="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>
    </div>
    <div class="card panel"><div class="table-responsive">${orders.length ? `<table class="table table-hover align-middle mb-0">
      <thead><tr><th>Pedido</th><th>Cliente</th><th>Entrega</th><th>Productos</th><th>Total</th><th>Pago</th><th>Estado</th></tr></thead><tbody>
      ${orders.map(o => `<tr>
        <td class="nowrap"><strong>${esc(o.code)}</strong><br><small class="text-body-secondary">${esc(o.created_at)}</small></td>
        <td>${esc(o.customer_name)}<br><a class="small text-decoration-none nowrap" href="https://wa.me/593${esc(o.phone.slice(1))}" target="_blank" rel="noopener"><i class="bi bi-whatsapp text-success"></i> ${esc(o.phone)}</a>
          ${o.customer_id_number ? `<br><small class="text-body-secondary">CI ${esc(o.customer_id_number)}</small>` : ''}</td>
        <td><span class="fw-semibold">${esc(o.zone_name)}</span><br><small class="text-body-secondary">${esc(o.address)}</small>${o.notes ? `<br><small class="fst-italic text-body-secondary"><i class="bi bi-chat-left-text"></i> ${esc(o.notes)}</small>` : ''}</td>
        <td class="small">${o.items.map(i => `${i.quantity}× ${esc(i.product_name)}${i.size ? ` <span class="text-body-secondary">(${esc(i.size)})</span>` : ''}`).join('<br>')}</td>
        <td class="nowrap"><strong>${money(o.total)}</strong><br><small class="text-body-secondary">envío ${money(o.shipping)}</small></td>
        <td class="small text-capitalize">${esc(o.payment_method)}</td>
        <td><select class="form-select form-select-sm status-select ${statusClass(o.status)}" data-order="${o.id}">${statuses.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      </tr>`).join('')}</tbody></table>`
      : '<div class="text-center text-body-secondary py-5"><i class="bi bi-inbox display-4 d-block mb-2"></i>No hay pedidos.</div>'}</div></div>`;
  $('#ordFilter').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { orderFilter = b.dataset.f; renderTab(); } };
  el.querySelectorAll('select[data-order]').forEach(sel => sel.onchange = async () => {
    try { await api('/api/admin/orders/' + sel.dataset.order, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) }); toast(`Pedido marcado como "${sel.value}"`); }
    catch (err) { toast(err.message, 'danger'); }
    renderTab();
  });
}

// ---------- Productos ----------
let cache = {}, prodSearch = '';
async function renderProducts(el) {
  const [products, categories, stores] = await Promise.all([api('/api/admin/products'), api('/api/categories'), api('/api/stores')]);
  cache = { products, categories, stores };
  el.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <h1 class="h3 fw-bold mb-0">Productos <span class="text-body-secondary fs-6">(${products.length})</span></h1>
      <div class="d-flex gap-2">
        <input class="form-control rounded-pill" id="prodSearch" placeholder="Buscar…" value="${esc(prodSearch)}" style="max-width:220px">
        <button class="btn btn-brand rounded-pill nowrap" id="newProd"><i class="bi bi-plus-lg me-1"></i>Nuevo</button>
      </div>
    </div>
    <div class="card panel"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
      <thead><tr><th>Producto</th><th>Categoría</th><th>Tienda</th><th>Precio</th><th>Stock</th><th>Tallas</th><th>Estado</th><th></th></tr></thead>
      <tbody id="prodRows"></tbody></table></div></div>`;
  const draw = () => {
    const q = prodSearch.toLowerCase();
    $('#prodRows').innerHTML = products.filter(p => !q || p.name.toLowerCase().includes(q)).map(p => `<tr class="${p.active ? '' : 'opacity-50'}">
      <td><div class="d-flex align-items-center gap-2">${p.image_url ? `<img class="thumb" src="${esc(p.image_url)}" alt="">` : '<div class="thumb bg-body-tertiary d-grid" style="place-items:center"><i class="bi bi-image text-body-secondary"></i></div>'}
        <div><span class="fw-semibold">${esc(p.name)}</span> ${p.featured ? '<i class="bi bi-star-fill text-warning" title="Destacado"></i>' : ''}<br><small class="text-body-secondary">#${p.id}</small></div></div></td>
      <td>${esc(p.category_name)}</td><td class="small">${esc(p.store_name)}</td><td class="fw-semibold nowrap">${money(p.price)}${p.compare_at_price > p.price ? `<br><small class="text-body-secondary text-decoration-line-through fw-normal">${money(p.compare_at_price)}</small> <span class="badge bg-brand">-${Math.round((1 - p.price / p.compare_at_price) * 100)}%</span>` : ''}</td>
      <td><span class="badge rounded-pill ${p.stock === 0 ? 'text-bg-dark' : p.stock <= 5 ? 'bg-brand' : 'text-bg-light border'}">${p.stock}</span></td>
      <td class="small">${esc(p.sizes) || '—'}</td>
      <td>${p.active ? '<span class="badge bg-accent-soft text-accent">Visible</span>' : '<span class="badge text-bg-secondary">Oculto</span>'}</td>
      <td class="text-end"><button class="btn btn-sm btn-light rounded-pill" data-edit="${p.id}"><i class="bi bi-pencil"></i> Editar</button></td></tr>`).join('');
  };
  draw();
  $('#prodSearch').oninput = e => { prodSearch = e.target.value; draw(); };
  $('#newProd').onclick = () => productForm();
  $('#prodRows').onclick = e => { const b = e.target.closest('[data-edit]'); if (b) productForm(products.find(p => p.id === Number(b.dataset.edit))); };
}

function productForm(p = { name: '', description: '', price: '', compare_at_price: '', stock: 0, sizes: '', image_url: '', category_id: '', store_id: '', featured: 0, active: 1 }) {
  const opt = (list, sel) => list.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  openModal(`<i class="bi ${p.id ? 'bi-pencil-square' : 'bi-plus-circle'} text-brand me-2"></i>${p.id ? 'Editar' : 'Nuevo'} producto`, `
    <form id="prodForm" class="row g-3">
      <div class="col-12"><label class="form-label fw-semibold small">Nombre *</label><input class="form-control" name="name" required value="${esc(p.name)}"></div>
      <div class="col-12"><label class="form-label fw-semibold small">Descripción</label><textarea class="form-control" name="description" rows="3">${esc(p.description)}</textarea></div>
      <div class="col-sm-6"><label class="form-label fw-semibold small">Precio *</label><div class="input-group"><span class="input-group-text">$</span><input class="form-control" name="price" type="number" step="0.01" min="0" required value="${esc(p.price)}"></div><div class="form-text">USD, IVA incluido</div></div>
      <div class="col-sm-6"><label class="form-label fw-semibold small">Precio anterior (oferta)</label><div class="input-group"><span class="input-group-text">$</span><input class="form-control" name="compare_at_price" type="number" step="0.01" min="0" value="${esc(p.compare_at_price ?? '')}" placeholder="Opcional"></div><div class="form-text">Si es mayor al precio, se muestra tachado con el % de descuento.</div></div>
      <div class="col-sm-6"><label class="form-label fw-semibold small">Stock *</label><input class="form-control" name="stock" type="number" min="0" required value="${esc(p.stock)}"></div>
      <div class="col-sm-6"><label class="form-label fw-semibold small">Categoría</label><select class="form-select" name="category_id"><option value="">—</option>${opt(cache.categories, p.category_id)}</select></div>
      <div class="col-sm-6"><label class="form-label fw-semibold small">Tienda</label><select class="form-select" name="store_id"><option value="">—</option>${opt(cache.stores, p.store_id)}</select></div>
      <div class="col-12"><label class="form-label fw-semibold small">Tallas</label><input class="form-control" name="sizes" value="${esc(p.sizes)}" placeholder="S,M,L,XL"><div class="form-text">Separadas por coma. Déjalo vacío si no aplica.</div></div>
      <div class="col-12"><label class="form-label fw-semibold small">URL de la imagen</label><input class="form-control" name="image_url" value="${esc(p.image_url)}" placeholder="https://…"></div>
      <div class="col-sm-6"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="swF" name="featured" ${p.featured ? 'checked' : ''}><label class="form-check-label" for="swF">Destacado</label></div></div>
      <div class="col-sm-6"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="swA" name="active" ${p.active ? 'checked' : ''}><label class="form-check-label" for="swA">Visible en la tienda</label></div></div>
      <div class="col-12" id="prodErr"></div>
      <div class="col-12 d-flex gap-2"><button class="btn btn-brand rounded-pill px-4">Guardar</button><button type="button" class="btn btn-light rounded-pill" data-bs-dismiss="modal">Cancelar</button></div>
    </form>`);
  $('#prodForm').onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.featured = !!d.featured; d.active = !!d.active;
    try {
      await api('/api/admin/products' + (p.id ? '/' + p.id : ''), { method: p.id ? 'PUT' : 'POST', body: JSON.stringify(d) });
      modal.hide(); toast(p.id ? 'Producto actualizado' : 'Producto creado'); renderTab();
    } catch (err) { $('#prodErr').innerHTML = alertBox(err.message); }
  };
}

// ---------- Tiendas ----------
async function renderStores(el) {
  const stores = await api('/api/stores');
  el.innerHTML = `
    <h1 class="h3 fw-bold mb-4">Tiendas</h1>
    <div class="row g-3">
      <div class="col-lg-8"><div class="card panel"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th>Tienda</th><th>Dirección</th><th>Teléfono</th><th>Productos</th></tr></thead><tbody>
        ${stores.map(s => `<tr><td><strong>${esc(s.name)}</strong><br><small class="text-body-secondary">${esc(s.description)}</small></td>
          <td class="small">${esc(s.address)}</td><td class="nowrap small">${esc(s.phone)}</td><td><span class="badge text-bg-light border">${s.product_count}</span></td></tr>`).join('')}
        </tbody></table></div></div></div>
      <div class="col-lg-4"><div class="card panel"><div class="card-body">
        <h5 class="fw-bold mb-3"><i class="bi bi-plus-circle text-brand me-2"></i>Agregar tienda</h5>
        <form id="storeForm" class="d-grid gap-2">
          <input class="form-control" name="name" placeholder="Nombre *" required>
          <input class="form-control" name="phone" placeholder="Teléfono">
          <input class="form-control" name="address" placeholder="Dirección">
          <textarea class="form-control" name="description" rows="2" placeholder="Descripción"></textarea>
          <div id="storeErr"></div>
          <button class="btn btn-brand rounded-pill">Agregar</button>
        </form>
      </div></div></div>
    </div>`;
  $('#storeForm').onsubmit = async e => {
    e.preventDefault();
    try { await api('/api/admin/stores', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); toast('Tienda agregada'); renderTab(); }
    catch (err) { $('#storeErr').innerHTML = alertBox(err.message); }
  };
}

showApp(!!token);
