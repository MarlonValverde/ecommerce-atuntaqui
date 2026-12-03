// =========================================================
// Atuntaqui Shop — núcleo compartido de la tienda
// (cabecera, pie, carrito, favoritos, buscador, checkout, tarjetas)
// =========================================================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Number(n).toFixed(2);
const FREE_SHIPPING_FROM = 60;
const CATEGORY_ICONS = { mujer: '👗', hombre: '👕', ninos: '🧸', deportiva: '🏃', hogar: '🛏️', accesorios: '🧣' };

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error de conexión');
  return data;
}
const store = {
  get(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const Shop = {
  cache: new Map(),        // productos ya cargados, por id
  config: null, zones: [],
  cart: store.get('atq_cart', []),
  favs: store.get('atq_favs', []),
  onSearch: null,          // la portada lo define para filtrar sin recargar
};

// ---------- Utilidades de producto ----------
const discountPct = p => p.compare_at_price > p.price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;
const sizesOf = p => (p.sizes ? p.sizes.split(',').filter(Boolean) : []);
function productImage(p) {
  if (p.image_url) return esc(p.image_url);
  const PALETTE = [['#ff3d7f', '#ffb3cd'], ['#7b4dff', '#c9b8ff'], ['#ffc93c', '#fff0b8'], ['#19c9a6', '#b4f2e4'], ['#3ea8ff', '#bfe1ff'], ['#ff8a3d', '#ffd2b3']];
  const [c1, c2] = PALETTE[p.id % PALETTE.length], [d1] = PALETTE[(p.id + 2) % PALETTE.length];
  const icon = CATEGORY_ICONS[p.category_slug] || '🧵';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
    <rect width="400" height="500" fill="${c2}"/>
    <circle cx="340" cy="70" r="120" fill="${c1}" fill-opacity=".55"/><circle cx="40" cy="460" r="90" fill="${d1}" fill-opacity=".6"/>
    <circle cx="70" cy="90" r="10" fill="#fff" fill-opacity=".8"/><circle cx="330" cy="400" r="14" fill="#fff" fill-opacity=".7"/><circle cx="110" cy="380" r="6" fill="${c1}"/>
    <circle cx="200" cy="250" r="112" fill="#fff"/><text x="200" y="290" font-size="112" text-anchor="middle">${icon}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function remember(products) { products.forEach(p => Shop.cache.set(p.id, p)); return products; }
let allProductsPromise;
function allProducts() { return (allProductsPromise ||= api('/api/products').then(remember)); }

function priceHtml(p) {
  return discountPct(p)
    ? `<span class="price sale">${money(p.price)}</span><span class="price-old">${money(p.compare_at_price)}</span>`
    : `<span class="price">${money(p.price)}</span>`;
}

function cardHtml(p) {
  const sizes = sizesOf(p), d = discountPct(p);
  const flags = [
    d ? `<span class="flag sale">-${d}%</span>` : '',
    p.stock === 0 ? '<span class="flag out">Agotado</span>' : p.stock <= 5 ? `<span class="flag low">Últimas ${p.stock}</span>` : '',
    p.featured && !d ? '<span class="flag">Destacado</span>' : '',
  ].join('');
  const quick = p.stock === 0 ? '' : sizes.length > 1
    ? `<div class="quick"><div class="lbl">Agregar talla</div><div class="sizes">${sizes.map(s => `<button type="button" class="sz" data-add="${p.id}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`
    : `<div class="quick"><button type="button" class="btn btn-ink add-one" data-add="${p.id}" data-size="${esc(sizes[0] || '')}"><i class="bi bi-bag-plus me-1"></i>Agregar</button></div>`;
  return `<article class="pcard reveal" data-id="${p.id}">
    <div class="media">
      <a href="/producto/${p.id}" class="media-link" tabindex="-1" aria-hidden="true"><img src="${productImage(p)}" alt="" loading="lazy" width="400" height="500"></a>
      <div class="flags">${flags}</div>
      <button type="button" class="fav-btn ${Shop.favs.includes(p.id) ? 'on' : ''}" data-fav="${p.id}" aria-label="Guardar ${esc(p.name)} en favoritos"><i class="bi bi-heart"></i></button>
      ${quick}
      ${p.stock > 0 ? `<button type="button" class="touch-add" data-sheet="${p.id}" aria-label="Agregar ${esc(p.name)}"><i class="bi bi-plus-lg"></i></button>` : ''}
    </div>
    <div class="meta">
      <div class="store">${esc(p.store_name || '')}</div>
      <a href="/producto/${p.id}" class="name d-block text-decoration-none">${esc(p.name)}</a>
      <div>${priceHtml(p)}</div>
      ${sizes.length > 1 ? `<div class="dots">${sizes.slice(0, 5).map(s => `<span>${esc(s)}</span>`).join('')}${sizes.length > 5 ? `<span>+${sizes.length - 5}</span>` : ''}</div>` : ''}
    </div>
  </article>`;
}
function skeletonCards(n) {
  return Array.from({ length: n }, () => `<div><div class="skel" style="aspect-ratio:4/5;border-radius:22px"></div>
    <div class="skel mt-3" style="height:10px;width:40%"></div><div class="skel mt-2" style="height:14px;width:80%"></div><div class="skel mt-2" style="height:14px;width:30%"></div></div>`).join('');
}

// Acciones dentro de las tarjetas (favorito, agregar rápido, hoja de tallas en móvil)
document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav]');
  if (fav) { e.preventDefault(); e.stopPropagation(); toggleFav(Number(fav.dataset.fav)); return; }
  const add = e.target.closest('[data-add]');
  if (add) {
    e.preventDefault(); e.stopPropagation();
    const p = Shop.cache.get(Number(add.dataset.add));
    if (p) { addToCart(p, add.dataset.size || null, 1); toast(`<b>${esc(p.name)}</b>${add.dataset.size ? ' · talla ' + esc(add.dataset.size) : ''} agregado`, 'bag-check'); }
    return;
  }
  const sheet = e.target.closest('[data-sheet]');
  if (sheet) { e.preventDefault(); e.stopPropagation(); openSizeSheet(Number(sheet.dataset.sheet)); }
});

function openSizeSheet(id) {
  const p = Shop.cache.get(id); if (!p) return;
  const sizes = sizesOf(p);
  if (sizes.length <= 1) { addToCart(p, sizes[0] || null, 1); toast(`<b>${esc(p.name)}</b> agregado`, 'bag-check'); return; }
  openModal(esc(p.name), `
    <div class="d-flex gap-3 align-items-center mb-3"><img src="${productImage(p)}" alt="" width="64" height="80" style="object-fit:cover;border-radius:12px">
      <div><div class="text-muted-2 small fw-bold text-uppercase">${esc(p.store_name || '')}</div>${priceHtml(p)}</div></div>
    <div class="fw-bold mb-2">Elige tu talla</div>
    <div class="size-pick mb-3">${sizes.map(s => `<button type="button" data-add="${p.id}" data-size="${esc(s)}" data-bs-dismiss="modal">${esc(s)}</button>`).join('')}</div>
    <a href="/producto/${p.id}" class="link-arrow small">Ver detalles del producto <i class="bi bi-arrow-right"></i></a>`, 'modal-dialog-centered');
}

// ---------- Carrito y favoritos ----------
function saveCart() { store.set('atq_cart', Shop.cart); updateCounts('cart'); }
function saveFavs() { store.set('atq_favs', Shop.favs); updateCounts('fav'); }
function updateCounts(which) {
  const n = Shop.cart.reduce((a, i) => a + i.quantity, 0);
  $$('[data-count="cart"]').forEach(el => { el.textContent = n || ''; el.dataset.n = n; });
  $$('[data-count="fav"]').forEach(el => { el.textContent = Shop.favs.length || ''; el.dataset.n = Shop.favs.length; });
  if (which) $$(`[data-count="${which}"]`).forEach(el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); });
}
function addToCart(p, size, quantity) {
  const key = `${p.id}|${size || ''}`;
  const ex = Shop.cart.find(i => i.key === key);
  if (ex) ex.quantity = Math.min(p.stock, ex.quantity + quantity);
  else Shop.cart.push({ key, product_id: p.id, name: p.name, price: p.price, size, quantity: Math.min(quantity, p.stock), stock: p.stock, img: productImage(p) });
  saveCart();
}
function toggleFav(id) {
  const i = Shop.favs.indexOf(id);
  if (i >= 0) Shop.favs.splice(i, 1); else Shop.favs.unshift(id);
  saveFavs();
  $$(`[data-fav="${id}"]`).forEach(b => b.classList.toggle('on', i < 0));
  if (i < 0) toast('Guardado en favoritos', 'heart-fill');
  if ($('#favDrawer')?.classList.contains('show')) renderFavs();
}
const cartSubtotal = () => Shop.cart.reduce((a, i) => a + i.price * i.quantity, 0);

function renderCart() {
  const sub = cartSubtotal(), pct = Math.min(100, sub / FREE_SHIPPING_FROM * 100);
  $('#cartBody').innerHTML = Shop.cart.length ? `
    <div class="mb-2 small fw-bold">${sub >= FREE_SHIPPING_FROM ? '<i class="bi bi-gift text-leaf me-1"></i>¡Tienes envío local gratis!' : `Te faltan <span class="text-accent">${money(FREE_SHIPPING_FROM - sub)}</span> para envío local gratis`}</div>
    <div class="progress-ship mb-3"><div style="width:${pct}%"></div></div>
    ${Shop.cart.map((i, idx) => `<div class="line-item">
      <a href="/producto/${i.product_id}"><img src="${i.img}" alt=""></a>
      <div class="flex-grow-1 d-flex flex-column">
        <div class="d-flex justify-content-between gap-2"><a href="/producto/${i.product_id}" class="fw-bold text-decoration-none lh-sm">${esc(i.name)}</a>
          <button class="btn-icon" style="width:32px;height:32px;font-size:.95rem" data-cart="del" data-i="${idx}" aria-label="Quitar"><i class="bi bi-x-lg"></i></button></div>
        <div class="small text-muted-2">${i.size ? 'Talla ' + esc(i.size) : 'Talla única'}</div>
        <div class="d-flex justify-content-between align-items-center mt-auto pt-2">
          <div class="stepper"><button data-cart="minus" data-i="${idx}" aria-label="Menos"><i class="bi bi-dash"></i></button><span>${i.quantity}</span><button data-cart="plus" data-i="${idx}" aria-label="Más"><i class="bi bi-plus"></i></button></div>
          <span class="fw-bold">${money(i.price * i.quantity)}</span>
        </div>
      </div></div>`).join('')}`
    : `<div class="empty-state"><span class="ico">🧺</span><p class="fw-bold text-body mb-1">Tu carrito está vacío</p><p class="small">Descubre lo que tejen los talleres de Atuntaqui.</p>
       <a href="/#catalogo" class="btn btn-ink mt-2" data-bs-dismiss="offcanvas">Ver catálogo</a></div>`;
  $('#cartFoot').hidden = !Shop.cart.length;
  $('#cartSubtotal').textContent = money(sub);
}
function renderFavs() {
  allProducts().then(() => {
    const items = Shop.favs.map(id => Shop.cache.get(id)).filter(Boolean);
    $('#favBody').innerHTML = items.length ? items.map(p => `<div class="line-item">
        <a href="/producto/${p.id}"><img src="${productImage(p)}" alt=""></a>
        <div class="flex-grow-1 d-flex flex-column">
          <div class="d-flex justify-content-between gap-2"><a href="/producto/${p.id}" class="fw-bold text-decoration-none lh-sm">${esc(p.name)}</a>
            <button class="btn-icon" style="width:32px;height:32px;font-size:.95rem" data-fav="${p.id}" aria-label="Quitar de favoritos"><i class="bi bi-x-lg"></i></button></div>
          <div class="small text-muted-2">${esc(p.store_name || '')}</div>
          <div class="d-flex justify-content-between align-items-center mt-auto pt-2"><div>${priceHtml(p)}</div>
            ${p.stock > 0 ? `<button class="btn btn-ink btn-sm py-2 px-3" data-sheet="${p.id}"><i class="bi bi-bag-plus me-1"></i>Agregar</button>` : '<span class="flag out">Agotado</span>'}</div>
        </div></div>`).join('')
      : `<div class="empty-state"><span class="ico">🤍</span><p class="fw-bold text-body mb-1">Aún no tienes favoritos</p><p class="small">Toca el corazón de un producto para guardarlo aquí.</p></div>`;
  });
}

// ---------- Interfaz compartida ----------
function toast(html, icon = 'check-circle') {
  const el = document.createElement('div');
  el.className = 'toast align-items-center';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="d-flex"><div class="toast-body d-flex align-items-center gap-2"><i class="bi bi-${icon} text-accent fs-5"></i><span>${html}</span></div>
    <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar"></button></div>`;
  $('#toasts').appendChild(el);
  new bootstrap.Toast(el, { delay: 2600 }).show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}
let modal;
function openModal(title, html, dialogClass = 'modal-lg modal-dialog-centered') {
  $('#appModalDialog').className = `modal-dialog modal-dialog-scrollable ${dialogClass}`;
  $('#appModalTitle').innerHTML = title;
  $('#appModalBody').innerHTML = html;
  modal.show();
}

function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.bsTheme = dark ? 'dark' : 'light';
  $$('[data-theme-icon]').forEach(i => { i.className = dark ? 'bi bi-sun' : 'bi bi-moon-stars'; });
}

function headerHtml() {
  const msgs = ['<i class="bi bi-truck"></i> Envío local gratis desde $60', '<i class="bi bi-cash-coin"></i> Paga al recibir tu pedido',
    '<i class="bi bi-stars"></i> Hecho por talleres de Atuntaqui', '<i class="bi bi-geo-alt"></i> Entregas en Antonio Ante, Ibarra y Otavalo'];
  const loop = [...msgs, ...msgs, ...msgs, ...msgs].map(m => `<span>${m}</span>`).join('');
  return `
  <div class="announce" aria-label="Anuncios"><div class="track">${loop}</div></div>
  <header class="site-header" id="siteHeader">
    <div class="container-xxl bar">
      <a class="logo" href="/" aria-label="Atuntaqui Shop, inicio"><span class="mark"><span>A</span></span><span class="word">Atuntaqui<small>Shop · Imbabura</small></span></a>
      <nav class="main-nav d-none d-xl-flex ms-3" aria-label="Principal">
        <a href="/#catalogo">Catálogo</a><a href="/?ofertas=1#catalogo" class="hot" data-nav="offers">Ofertas</a><a href="/#talleres">Talleres</a><a href="/#como-comprar">Cómo comprar</a>
      </nav>
      <form class="search" role="search" id="searchForm" autocomplete="off">
        <i class="bi bi-search"></i>
        <input id="searchInput" type="search" placeholder="Busca buzos, calentadores, cobijas…" aria-label="Buscar productos" aria-autocomplete="list" aria-controls="suggest">
        <div class="suggest" id="suggest" role="listbox"></div>
      </form>
      <div class="d-flex align-items-center gap-1 actions">
        <button class="btn-icon" id="themeBtn" aria-label="Cambiar modo claro u oscuro"><i data-theme-icon class="bi bi-moon-stars"></i></button>
        <button class="btn-icon d-none d-lg-inline-grid" data-open="track" aria-label="Rastrear pedido" title="Rastrear pedido"><i class="bi bi-box-seam"></i></button>
        <button class="btn-icon d-none d-lg-inline-grid" data-open="fav" aria-label="Favoritos"><i class="bi bi-heart"></i><span class="count-dot" data-count="fav"></span></button>
        <button class="btn-icon" data-open="cart" aria-label="Carrito"><i class="bi bi-bag"></i><span class="count-dot" data-count="cart"></span></button>
      </div>
    </div>
  </header>`;
}
function footerHtml() {
  return `<footer class="site-footer">
    <div class="container-xxl">
      <div class="row g-4">
        <div class="col-lg-4">
          <a class="logo mb-3" href="/"><span class="mark"><span>A</span></span><span class="word">Atuntaqui<small>Shop · Imbabura</small></span></a>
          <p class="small mt-3 mb-0" style="max-width:22rem">Tienda en línea de los talleres textiles de Atuntaqui, cantón Antonio Ante. Precios en dólares, IVA incluido.</p>
        </div>
        <div class="col-6 col-lg-2"><h6>Tienda</h6><ul class="list-unstyled small d-grid gap-2">
          <li><a href="/#catalogo">Catálogo</a></li><li><a href="/?ofertas=1#catalogo">Ofertas</a></li><li><a href="/#talleres">Talleres</a></li></ul></div>
        <div class="col-6 col-lg-3"><h6>Ayuda</h6><ul class="list-unstyled small d-grid gap-2">
          <li><a href="#" data-open="track">Rastrear mi pedido</a></li><li><a href="#" data-open="sizes">Guía de tallas</a></li><li><a href="/#como-comprar">Cómo comprar</a></li></ul></div>
        <div class="col-lg-3"><h6>Pagos</h6><ul class="list-unstyled small d-grid gap-2">
          <li><i class="bi bi-cash-coin me-2"></i>Efectivo contra entrega</li><li><i class="bi bi-bank me-2"></i>Transferencia bancaria</li><li><i class="bi bi-shop-window me-2"></i>Pago en tienda</li></ul></div>
      </div>
      <div class="d-flex flex-wrap justify-content-between gap-2 small mt-5 pt-4" style="border-top:1px solid rgba(255,255,255,.12)">
        <span>© ${new Date().getFullYear()} Atuntaqui Shop</span><a href="/admin.html"><i class="bi bi-lock me-1"></i>Administración</a>
      </div>
      <div class="footer-word" aria-hidden="true">Atuntaqui</div>
    </div>
  </footer>
  <nav class="bottom-nav" aria-label="Navegación rápida">
    <a href="/" class="${location.pathname === '/' ? 'active' : ''}"><i class="bi bi-house"></i>Inicio</a>
    <a href="/#catalogo"><i class="bi bi-grid"></i>Catálogo</a>
    <button data-open="fav"><i class="bi bi-heart"></i>Favoritos<span class="count-dot" data-count="fav"></span></button>
    <button data-open="cart"><i class="bi bi-bag"></i>Carrito<span class="count-dot" data-count="cart"></span></button>
    <button data-open="track"><i class="bi bi-box-seam"></i>Pedido</button>
  </nav>
  <a class="wa-float d-none" id="waFloat" target="_blank" rel="noopener" aria-label="Escríbenos por WhatsApp"><i class="bi bi-whatsapp"></i></a>
  <div class="offcanvas offcanvas-end" tabindex="-1" id="cartDrawer" aria-labelledby="cartTitle" style="--bs-offcanvas-width:440px">
    <div class="offcanvas-header"><h5 class="offcanvas-title" id="cartTitle">Tu carrito</h5><button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Cerrar"></button></div>
    <div class="offcanvas-body" id="cartBody"></div>
    <div class="p-3 border-top" id="cartFoot" style="border-color:var(--line)!important">
      <div class="d-flex justify-content-between align-items-baseline mb-1"><span class="fw-bold">Subtotal</span><span class="fs-4 fw-bold" id="cartSubtotal">$0.00</span></div>
      <p class="small text-muted-2 mb-3">El envío se calcula según tu zona.</p>
      <button class="btn btn-accent w-100 py-3" id="checkoutBtn">Finalizar compra <i class="bi bi-arrow-right ms-1"></i></button>
    </div>
  </div>
  <div class="offcanvas offcanvas-end" tabindex="-1" id="favDrawer" aria-labelledby="favTitle" style="--bs-offcanvas-width:440px">
    <div class="offcanvas-header"><h5 class="offcanvas-title" id="favTitle">Favoritos</h5><button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Cerrar"></button></div>
    <div class="offcanvas-body" id="favBody"></div>
  </div>
  <div class="modal fade" id="appModal" tabindex="-1" aria-hidden="true" aria-labelledby="appModalTitle">
    <div class="modal-dialog modal-dialog-scrollable modal-lg modal-dialog-centered" id="appModalDialog"><div class="modal-content">
      <div class="modal-header border-0 pb-0"><h4 class="modal-title" id="appModalTitle"></h4><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button></div>
      <div class="modal-body" id="appModalBody"></div>
    </div></div>
  </div>
  <div class="toast-container position-fixed bottom-0 start-50 translate-middle-x p-3" id="toasts" style="z-index:1090;margin-bottom:84px"></div>`;
}

// ---------- Buscador con sugerencias ----------
function setupSearch() {
  const input = $('#searchInput'), box = $('#suggest');
  let timer, items = [], active = -1;
  const hl = (text, q) => esc(text).replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
  const close = () => { box.classList.remove('open'); active = -1; };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { close(); if (!q && Shop.onSearch) Shop.onSearch(''); return; }
    timer = setTimeout(async () => {
      items = remember(await api('/api/products?limit=6&q=' + encodeURIComponent(q)));
      box.innerHTML = items.length
        ? items.map((p, i) => `<a href="/producto/${p.id}" role="option" data-i="${i}"><img src="${productImage(p)}" alt="">
            <div class="flex-grow-1"><div class="fw-bold small">${hl(p.name, q)}</div><div class="small text-muted-2">${esc(p.category_name || '')}</div></div>
            <div class="small">${priceHtml(p)}</div></a>`).join('') + `<a href="/?q=${encodeURIComponent(q)}#catalogo" class="all" data-all>Ver todos los resultados <i class="bi bi-arrow-right"></i></a>`
        : `<div class="p-3 small text-muted-2">Sin resultados para “${esc(q)}”.</div>`;
      box.classList.add('open'); active = -1;
    }, 180);
  });
  input.addEventListener('keydown', e => {
    const links = $$('a', box);
    if (!box.classList.contains('open') || !links.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
      links.forEach((a, i) => a.classList.toggle('active', i === active));
    } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); links[active].click(); }
    else if (e.key === 'Escape') close();
  });
  $('#searchForm').addEventListener('submit', e => {
    e.preventDefault(); close();
    const q = input.value.trim();
    if (Shop.onSearch) Shop.onSearch(q); else location.href = '/?q=' + encodeURIComponent(q) + '#catalogo';
  });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-all]') && Shop.onSearch) { e.preventDefault(); close(); Shop.onSearch(input.value.trim()); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('#searchForm')) close(); });
}

// ---------- Checkout ----------
const PAY_ICONS = { 'efectivo contra entrega': 'bi-cash-coin', 'transferencia bancaria': 'bi-bank', 'pago en tienda': 'bi-shop-window' };
const shippingFor = (zone, sub) => !zone ? 0 : (sub >= FREE_SHIPPING_FROM && zone.shipping_cost > 0 && zone.shipping_cost < 7 ? 0 : zone.shipping_cost);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const waLink = (text) => Shop.config?.whatsapp ? `https://wa.me/593${Shop.config.whatsapp.replace(/\D/g, '').replace(/^0/, '')}?text=${encodeURIComponent(text)}` : '';

function openCheckout() {
  bootstrap.Offcanvas.getInstance($('#cartDrawer'))?.hide();
  const sub = cartSubtotal();
  const field = (id, name, label, attrs = '', fb = '') => `<div class="form-floating"><input class="form-control" id="${id}" name="${name}" placeholder="${label}" ${attrs}><label for="${id}">${label}</label>${fb ? `<div class="invalid-feedback">${fb}</div>` : ''}</div>`;
  openModal('Finalizar compra', `
    <form id="checkoutForm" class="row g-4" novalidate>
      <div class="col-lg-7">
        <div class="kicker">Paso 1 · Tus datos</div>
        <div class="row g-2 mb-4">
          <div class="col-sm-6">${field('fName', 'customer_name', 'Nombre completo *', 'required autocomplete="name"', 'Ingresa tu nombre.')}</div>
          <div class="col-sm-6">${field('fPhone', 'phone', 'Celular * (09XXXXXXXX)', 'required inputmode="tel" pattern="0\\d{9}" autocomplete="tel"', '10 dígitos, empieza con 0.')}</div>
          <div class="col-sm-6">${field('fCI', 'customer_id_number', 'Cédula (para factura)', 'inputmode="numeric" maxlength="10" pattern="\\d{10}"', '10 dígitos.')}</div>
          <div class="col-sm-6">${field('fMail', 'email', 'Correo electrónico', 'type="email" autocomplete="email"')}</div>
        </div>
        <div class="kicker">Paso 2 · Entrega</div>
        <div class="row g-2 mb-4">
          <div class="col-12"><div class="form-floating"><select class="form-select" id="zoneSel" name="zone_id" required><option value="">Selecciona…</option>
            ${Shop.zones.map(z => `<option value="${z.id}">${esc(z.name)} — ${z.shipping_cost ? money(z.shipping_cost) : 'Gratis'}</option>`).join('')}</select>
            <label for="zoneSel">Zona de entrega *</label><div class="invalid-feedback">Selecciona una zona.</div></div></div>
          <div class="col-12">${field('fAddr', 'address', 'Dirección y referencia *', 'required', 'Ingresa la dirección.')}</div>
          <div class="col-12"><div class="form-floating"><textarea class="form-control" id="fNotes" name="notes" placeholder="Notas" style="height:84px"></textarea><label for="fNotes">Notas (horario, color preferido…)</label></div></div>
        </div>
        <div class="kicker">Paso 3 · Pago</div>
        <div class="row g-2">${Shop.config.paymentMethods.map((m, i) => `<div class="col-sm-4 pay-opt">
          <input type="radio" name="payment_method" id="pm${i}" value="${esc(m)}" ${i === 0 ? 'checked' : ''}>
          <label for="pm${i}"><i class="bi ${PAY_ICONS[m] || 'bi-wallet2'}"></i><span class="small lh-sm">${esc(cap(m))}</span></label></div>`).join('')}</div>
      </div>
      <div class="col-lg-5">
        <div class="summary-box position-sticky" style="top:0">
          <div class="fw-bold mb-3">Resumen del pedido</div>
          ${Shop.cart.map(i => `<div class="d-flex gap-3 align-items-center mb-3">
            <div class="position-relative flex-shrink-0"><img src="${i.img}" alt="" width="52" height="65" style="object-fit:cover;border-radius:10px">
              <span class="count-dot" style="top:-6px;right:-8px">${i.quantity}</span></div>
            <div class="flex-grow-1 small lh-sm"><div class="fw-bold">${esc(i.name)}</div><span class="text-muted-2">${i.size ? 'Talla ' + esc(i.size) : 'Talla única'}</span></div>
            <span class="small fw-bold">${money(i.price * i.quantity)}</span></div>`).join('')}
          <hr style="border-color:var(--line);opacity:1">
          <div class="d-flex justify-content-between small mb-1"><span class="text-muted-2">Subtotal</span><span>${money(sub)}</span></div>
          <div class="d-flex justify-content-between small"><span class="text-muted-2">Envío</span><span id="shipVal">Elige tu zona</span></div>
          <div class="d-flex justify-content-between align-items-baseline mt-3"><span class="fw-bold">Total</span><span class="fs-3 fw-bold" id="totalVal">${money(sub)}</span></div>
          <div id="coErr" class="mt-3"></div>
          <button class="btn btn-accent w-100 py-3 mt-2" id="placeBtn"><i class="bi bi-lock me-1"></i>Confirmar pedido</button>
          <p class="small text-muted-2 text-center mt-2 mb-0">Te contactaremos para coordinar la entrega.</p>
        </div>
      </div>
    </form>`, 'modal-xl modal-dialog-centered modal-fullscreen-lg-down');
  $('#zoneSel').onchange = e => {
    const z = Shop.zones.find(x => x.id === Number(e.target.value)), ship = shippingFor(z, sub);
    $('#shipVal').innerHTML = z ? (ship ? money(ship) : '<span class="text-leaf fw-bold">Gratis</span>') : 'Elige tu zona';
    $('#totalVal').textContent = money(sub + ship);
  };
  $('#checkoutForm').onsubmit = async e => {
    e.preventDefault();
    const form = e.target;
    if (!form.checkValidity()) { form.classList.add('was-validated'); form.querySelector(':invalid')?.focus(); return; }
    const data = Object.fromEntries(new FormData(form));
    data.items = Shop.cart.map(i => ({ product_id: i.product_id, size: i.size, quantity: i.quantity }));
    const btn = $('#placeBtn');
    btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Procesando…';
    $('#coErr').innerHTML = '';
    try {
      const r = await api('/api/orders', { method: 'POST', body: JSON.stringify(data) });
      const lines = Shop.cart.map(i => `• ${i.quantity}× ${i.name}${i.size ? ' (' + i.size + ')' : ''}`).join('\n');
      Shop.cart = []; saveCart();
      const wa = waLink(`Hola, acabo de hacer el pedido ${r.code} en Atuntaqui Shop:\n${lines}\nTotal: ${money(r.total)}`);
      openModal('', `<div class="text-center py-3">
        <div class="mx-auto mb-3 d-grid" style="width:84px;height:84px;border-radius:50%;background:var(--leaf-soft);color:var(--leaf);place-items:center;font-size:2.6rem"><i class="bi bi-check-lg"></i></div>
        <h3 class="font-display fw-semibold">¡Gracias por tu compra!</h3>
        <p class="text-muted-2 mb-2">Tu código de pedido es</p>
        <div class="d-inline-block font-display fw-semibold fs-2 px-4 py-2 mb-3" style="background:var(--accent-soft);color:var(--accent);border-radius:16px">${esc(r.code)}</div>
        <p class="mb-3">Total <b>${money(r.total)}</b> · Envío ${r.shipping ? money(r.shipping) : 'gratis'}</p>
        <p class="small text-muted-2 mx-auto" style="max-width:26rem">${data.payment_method === 'transferencia bancaria'
          ? 'Te enviaremos los datos bancarios. Al transferir, envía el comprobante con tu código de pedido.'
          : 'Te contactaremos para coordinar la entrega.'} Guarda tu código para rastrear el pedido con tu celular.</p>
        <div class="d-flex flex-wrap justify-content-center gap-2 mt-3">
          ${wa ? `<a class="btn btn-accent" href="${wa}" target="_blank" rel="noopener"><i class="bi bi-whatsapp me-1"></i>Enviar pedido por WhatsApp</a>` : ''}
          <button class="btn btn-ghost" data-bs-dismiss="modal">Seguir comprando</button></div></div>`, 'modal-dialog-centered');
      document.dispatchEvent(new CustomEvent('shop:ordered'));
    } catch (err) {
      $('#coErr').innerHTML = `<div class="alert alert-danger py-2 mb-0 small">${esc(err.message)}</div>`;
      btn.disabled = false; btn.innerHTML = '<i class="bi bi-lock me-1"></i>Confirmar pedido';
    }
  };
}

// ---------- Seguimiento ----------
function openTrack() {
  openModal('Rastrear mi pedido', `
    <form id="trackForm" class="row g-2 align-items-stretch">
      <div class="col-sm-5"><div class="form-floating"><input class="form-control" id="tCode" name="code" required placeholder="Código"><label for="tCode">Código (ATQ-XXXXXX)</label></div></div>
      <div class="col-sm-4"><div class="form-floating"><input class="form-control" id="tPhone" name="phone" required placeholder="Celular"><label for="tPhone">Celular</label></div></div>
      <div class="col-sm-3"><button class="btn btn-ink w-100 h-100"><i class="bi bi-search me-1"></i>Buscar</button></div>
    </form><div id="trackRes"></div>`);
  $('#trackForm').onsubmit = async e => {
    e.preventDefault();
    $('#trackRes').innerHTML = '<div class="text-center py-4"><div class="spinner-border"></div></div>';
    try {
      const o = await api('/api/orders/track?' + new URLSearchParams(new FormData(e.target)));
      const steps = [['pendiente', 'hourglass-split'], ['confirmado', 'check2'], ['en preparación', 'box'], ['enviado', 'truck'], ['entregado', 'house-check']];
      const cur = steps.findIndex(s => s[0] === o.status);
      $('#trackRes').innerHTML = `<div class="mt-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2"><div><span class="font-display fs-4 fw-semibold">${esc(o.code)}</span>
          <span class="small text-muted-2 ms-2">${esc(o.created_at)}</span></div><span class="flag ${o.status === 'cancelado' ? 'out' : 'sale'} text-capitalize">${esc(o.status)}</span></div>
        ${o.status === 'cancelado' ? '<div class="alert alert-danger mt-3">Este pedido fue cancelado.</div>' : `<div class="track-steps">${steps.map(([s, ic], i) =>
          `<div class="tstep ${i < cur ? 'done' : i === cur ? 'current' : ''}"><div class="dot"><i class="bi bi-${ic}"></i></div>${cap(s)}</div>`).join('')}</div>`}
        <div class="summary-box">${o.items.map(i => `<div class="d-flex justify-content-between small mb-2"><span>${i.quantity}× ${esc(i.product_name)}${i.size ? ` <span class="text-muted-2">(${esc(i.size)})</span>` : ''}</span><span>${money(i.unit_price * i.quantity)}</span></div>`).join('')}
          <div class="d-flex justify-content-between small"><span class="text-muted-2">Envío · ${esc(o.zone_name)}</span><span>${money(o.shipping)}</span></div>
          <div class="d-flex justify-content-between fw-bold mt-2 pt-2" style="border-top:1px solid var(--line)"><span>Total</span><span>${money(o.total)}</span></div></div></div>`;
    } catch (err) { $('#trackRes').innerHTML = `<div class="alert alert-danger mt-3 small">${esc(err.message)}</div>`; }
  };
}

// ---------- Guía de tallas ----------
function openSizeGuide() {
  openModal('Guía de tallas', `
    <p class="small text-muted-2">Medidas referenciales en centímetros. Cada taller puede variar ligeramente; si tienes dudas, escríbenos antes de comprar.</p>
    <div class="kicker mt-3">Adultos</div>
    <div class="table-responsive"><table class="table size-table small"><thead><tr><th>Talla</th><th>Pecho</th><th>Cintura</th><th>Cadera</th></tr></thead><tbody>
      <tr><td><b>S</b></td><td>86–91</td><td>71–76</td><td>89–94</td></tr><tr><td><b>M</b></td><td>91–97</td><td>76–81</td><td>94–99</td></tr>
      <tr><td><b>L</b></td><td>97–104</td><td>81–89</td><td>99–106</td></tr><tr><td><b>XL</b></td><td>104–112</td><td>89–97</td><td>106–114</td></tr>
      <tr><td><b>XXL</b></td><td>112–120</td><td>97–106</td><td>114–122</td></tr></tbody></table></div>
    <div class="kicker mt-2">Niños</div>
    <div class="table-responsive"><table class="table size-table small"><thead><tr><th>Talla</th><th>Edad</th><th>Estatura</th></tr></thead><tbody>
      <tr><td><b>2</b></td><td>2 años</td><td>86–92</td></tr><tr><td><b>4</b></td><td>3–4 años</td><td>98–104</td></tr><tr><td><b>6</b></td><td>5–6 años</td><td>110–116</td></tr>
      <tr><td><b>8</b></td><td>7–8 años</td><td>122–128</td></tr><tr><td><b>10</b></td><td>9–10 años</td><td>134–140</td></tr><tr><td><b>12–16</b></td><td>11–16 años</td><td>146–170</td></tr></tbody></table></div>
    <p class="small text-muted-2 mb-0"><i class="bi bi-lightbulb me-1"></i>Mide sobre ropa ligera. Si estás entre dos tallas, elige la mayor.</p>`);
}

// ---------- Animaciones al hacer scroll ----------
const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); } });
}, { rootMargin: '0px 0px -8% 0px' }) : null;
function observeReveal(root = document) { $$('.reveal:not(.in)', root).forEach(el => revealObserver ? revealObserver.observe(el) : el.classList.add('in')); }

// ---------- Montaje ----------
async function mountShop() {
  $('#header').outerHTML = headerHtml();
  $('#footer').outerHTML = footerHtml();
  modal = new bootstrap.Modal($('#appModal'));
  const cartDrawer = new bootstrap.Offcanvas($('#cartDrawer')), favDrawer = new bootstrap.Offcanvas($('#favDrawer'));
  applyTheme(store.get('atq_theme', null));
  $('#themeBtn').onclick = () => {
    const dark = document.documentElement.dataset.bsTheme === 'dark';
    store.set('atq_theme', dark ? 'light' : 'dark'); applyTheme(dark ? 'light' : 'dark');
  };
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (!o) return;
    e.preventDefault();
    ({ cart: () => { renderCart(); cartDrawer.show(); }, fav: () => { renderFavs(); favDrawer.show(); }, track: openTrack, sizes: openSizeGuide })[o.dataset.open]?.();
  });
  $('#cartBody').addEventListener('click', e => {
    const b = e.target.closest('[data-cart]'); if (!b) return;
    const idx = Number(b.dataset.i), i = Shop.cart[idx];
    if (b.dataset.cart === 'plus') i.quantity = Math.min(i.stock || 99, i.quantity + 1);
    if (b.dataset.cart === 'minus') i.quantity = Math.max(1, i.quantity - 1);
    if (b.dataset.cart === 'del') Shop.cart.splice(idx, 1);
    saveCart(); renderCart();
  });
  $('#checkoutBtn').onclick = openCheckout;
  // Al agregar al carrito desde la hoja de tallas, cerrar el modal se hace con data-bs-dismiss
  const header = $('#siteHeader');
  const setH = () => document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
  setH(); addEventListener('resize', setH);
  addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 10), { passive: true });
  setupSearch();
  updateCounts();
  const [config, zones] = await Promise.all([api('/api/config'), api('/api/zones')]);
  Shop.config = config; Shop.zones = zones;
  if (config.whatsapp) { $('#waFloat').href = waLink('Hola, tengo una consulta sobre Atuntaqui Shop'); $('#waFloat').classList.remove('d-none'); }
}
