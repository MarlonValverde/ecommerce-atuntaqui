// ===== Atuntaqui Shop — página de producto =====
const productId = Number(location.pathname.split('/').pop());

function renderProduct(p) {
  const sizes = sizesOf(p), d = discountPct(p);
  let size = sizes.length === 1 ? sizes[0] : null, qty = 1;
  document.title = `${p.name} — Atuntaqui Shop`;
  $('meta[name="description"]').content = `${p.name} de ${p.store_name || 'Atuntaqui'}: ${p.description || ''}`.slice(0, 160);
  $('#crumbs').innerHTML = `<a href="/">Inicio</a> <i class="bi bi-chevron-right mx-1" style="font-size:.7rem"></i>
    <a href="/?cat=${esc(p.category_slug || '')}#catalogo">${esc(p.category_name || 'Catálogo')}</a> <i class="bi bi-chevron-right mx-1" style="font-size:.7rem"></i> <span>${esc(p.name)}</span>`;
  const stockPct = Math.min(100, p.stock / 40 * 100);
  const shareUrl = location.origin + '/producto/' + p.id;
  const shareText = `Mira esto en Atuntaqui Shop: ${p.name} a ${money(p.price)} ${shareUrl}`;

  $('#pd').innerHTML = `
    <div class="col-lg-7">
      <div class="gallery" id="gallery">
        <img src="${productImage(p)}" alt="${esc(p.name)}" id="gImg">
        <div class="flags">${d ? `<span class="flag sale">-${d}%</span>` : ''}${p.featured ? '<span class="flag">Destacado</span>' : ''}</div>
      </div>
    </div>
    <div class="col-lg-5">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <a href="/?tienda=${p.store_id}#catalogo" class="small fw-bold text-uppercase text-decoration-none text-leaf" style="letter-spacing:.12em">${esc(p.store_name || '')}</a>
        <button class="fav-btn position-static ${Shop.favs.includes(p.id) ? 'on' : ''}" style="background:var(--surface);border:1px solid var(--line)" data-fav="${p.id}" aria-label="Guardar en favoritos"><i class="bi bi-heart"></i></button>
      </div>
      <h1 class="pd-title mt-2 mb-3">${esc(p.name)}</h1>
      <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
        <span class="pd-price ${d ? 'text-accent' : ''}">${money(p.price)}</span>
        ${d ? `<span class="price-old fs-5">${money(p.compare_at_price)}</span><span class="save-pill">Ahorras ${money(p.compare_at_price - p.price)}</span>` : ''}
      </div>
      <p class="small text-muted-2 mb-4">IVA incluido · Envío local gratis desde $60</p>
      <p class="mb-4">${esc(p.description)}</p>

      ${sizes.length ? `<div class="d-flex justify-content-between align-items-baseline mb-2"><span class="fw-bold">Talla${size ? ': <span id="sizeLbl">' + esc(size) + '</span>' : ' <span id="sizeLbl" class="text-muted-2 fw-normal">— elige una</span>'}</span>
        <button class="btn btn-link p-0 small fw-bold text-decoration-underline" style="color:var(--ink)" data-open="sizes"><i class="bi bi-rulers me-1"></i>Guía de tallas</button></div>
        <div class="size-pick mb-4" id="sizes">${sizes.map(s => `<button type="button" class="${s === size ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}

      <div class="mb-4">
        <div class="small fw-bold ${p.stock <= 5 ? 'text-accent' : 'text-leaf'}">${p.stock === 0 ? 'Agotado' : p.stock <= 5 ? `<i class="bi bi-fire me-1"></i>¡Solo quedan ${p.stock}!` : `<i class="bi bi-check-circle me-1"></i>En stock · ${p.stock} disponibles`}</div>
        <div class="stock-bar ${p.stock <= 5 ? 'low' : ''}"><div style="width:${stockPct}%"></div></div>
      </div>

      <div class="d-flex gap-2 mb-3" id="buyBox">
        <div class="stepper" style="height:56px"><button id="qMinus" aria-label="Menos" style="height:54px;width:44px"><i class="bi bi-dash"></i></button><span id="qVal">1</span><button id="qPlus" aria-label="Más" style="height:54px;width:44px"><i class="bi bi-plus"></i></button></div>
        <button class="btn btn-accent flex-grow-1 py-3" id="addBtn" ${p.stock === 0 ? 'disabled' : ''}><i class="bi bi-bag-plus me-2"></i>${p.stock === 0 ? 'Agotado' : 'Agregar al carrito'}</button>
      </div>
      <button class="btn btn-ink w-100 py-3 mb-3" id="buyNow" ${p.stock === 0 ? 'disabled' : ''}>Comprar ahora</button>
      <div class="d-flex gap-2 mb-4">
        <a class="btn btn-ghost flex-grow-1" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText)}"><i class="bi bi-whatsapp me-1 text-success"></i>Compartir</a>
        <button class="btn btn-ghost flex-grow-1" id="copyLink"><i class="bi bi-link-45deg me-1"></i>Copiar enlace</button>
      </div>

      <div class="perks mb-4">
        <div class="perk"><i class="bi bi-truck"></i>Envío local</div>
        <div class="perk"><i class="bi bi-cash-coin"></i>Paga al recibir</div>
        <div class="perk"><i class="bi bi-shop"></i>Taller local</div>
      </div>

      <div class="accordion" id="pdAcc">
        <div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#a1">Envío y entrega</button></h2>
          <div id="a1" class="accordion-collapse collapse" data-bs-parent="#pdAcc"><div class="accordion-body small">Entregamos en Atuntaqui, Andrade Marín, San Roque, Natabuela, Chaltura, Imbaya, Ibarra y Otavalo, y enviamos a todo el país. El costo depende de tu zona y es gratis en compras locales desde $60. También puedes retirar en tienda.</div></div></div>
        <div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#a2">Formas de pago</button></h2>
          <div id="a2" class="accordion-collapse collapse" data-bs-parent="#pdAcc"><div class="accordion-body small">Efectivo contra entrega, transferencia bancaria o pago en tienda. No necesitas crear una cuenta para comprar.</div></div></div>
        <div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#a3">El taller</button></h2>
          <div id="a3" class="accordion-collapse collapse" data-bs-parent="#pdAcc"><div class="accordion-body small"><b>${esc(p.store_name || '')}</b>${p.store_address ? ` · <i class="bi bi-geo-alt"></i> ${esc(p.store_address)}` : ''}.
            <a href="/?tienda=${p.store_id}#catalogo" class="d-block mt-2 fw-bold text-accent">Ver todos sus productos →</a></div></div></div>
      </div>
    </div>`;

  // Barra fija de compra (móvil)
  $('#stickyBuy').innerHTML = `<img src="${productImage(p)}" alt="" width="44" height="55" style="object-fit:cover;border-radius:10px">
    <div class="flex-grow-1 lh-sm"><div class="fw-bold small text-truncate" style="max-width:40vw">${esc(p.name)}</div><div class="small">${priceHtml(p)}</div></div>
    <button class="btn btn-accent px-4" id="stickyAdd" ${p.stock === 0 ? 'disabled' : ''}><i class="bi bi-bag-plus me-1"></i>Agregar</button>`;
  const buyBox = $('#buyBox');
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => {
    const show = !en.isIntersecting && en.boundingClientRect.top < 0;
    $('#stickyBuy').classList.toggle('show', show); $('#stickyBuy').setAttribute('aria-hidden', !show);
    document.querySelector('.bottom-nav')?.style.setProperty('transform', show ? 'translateY(140%)' : '');
  }).observe(buyBox);

  // Zoom en la imagen (seguir el puntero)
  const g = $('#gallery'), img = $('#gImg');
  g.addEventListener('mousemove', e => { const r = g.getBoundingClientRect(); img.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; });
  g.addEventListener('click', () => g.classList.toggle('zoom'));
  g.addEventListener('mouseleave', () => g.classList.remove('zoom'));

  if (sizes.length) $('#sizes').onclick = e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    size = b.dataset.s;
    $$('#sizes [data-s]').forEach(x => x.classList.toggle('on', x === b));
    $('#sizeLbl').textContent = size; $('#sizeLbl').className = '';
  };
  $('#qMinus').onclick = () => { qty = Math.max(1, qty - 1); $('#qVal').textContent = qty; };
  $('#qPlus').onclick = () => { qty = Math.min(p.stock, qty + 1); $('#qVal').textContent = qty; };
  const add = () => {
    if (sizes.length && !size) {
      const s = $('#sizes'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake');
      s.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('Elige una talla primero', 'exclamation-circle'); return false;
    }
    addToCart(p, size, qty);
    toast(`<b>${esc(p.name)}</b>${size ? ' · talla ' + esc(size) : ''} agregado`, 'bag-check');
    return true;
  };
  $('#addBtn').onclick = add;
  $('#stickyAdd').onclick = add;
  $('#buyNow').onclick = () => { if (add()) openCheckout(); };
  $('#copyLink').onclick = async () => {
    try { await navigator.clipboard.writeText(shareUrl); toast('Enlace copiado', 'link-45deg'); }
    catch { prompt('Copia este enlace:', shareUrl); }
  };
}

(async function init() {
  await mountShop();
  let p;
  try { p = await api('/api/products/' + productId); }
  catch {
    $('#pd').innerHTML = `<div class="col-12"><div class="empty-state"><span class="ico">🧵</span><p class="fw-bold text-body">Este producto ya no está disponible</p>
      <a href="/#catalogo" class="btn btn-ink mt-2">Ver catálogo</a></div></div>`;
    return;
  }
  remember([p]);
  renderProduct(p);

  // Vistos recientemente
  const recentIds = store.get('atq_recent', []).filter(id => id !== p.id);
  store.set('atq_recent', [p.id, ...recentIds].slice(0, 12));

  await allProducts();
  const related = [...Shop.cache.values()].filter(x => x.id !== p.id && x.active !== 0)
    .sort((a, b) => (b.category_slug === p.category_slug) - (a.category_slug === p.category_slug) || (b.store_id === p.store_id) - (a.store_id === p.store_id))
    .slice(0, 8);
  if (related.length) { $('#related').innerHTML = related.map(cardHtml).join(''); $('#relatedSec').hidden = false; }
  const recent = recentIds.map(id => Shop.cache.get(id)).filter(Boolean).slice(0, 8);
  if (recent.length) { $('#recent').innerHTML = recent.map(cardHtml).join(''); $('#recentSec').hidden = false; }
  observeReveal();
})();
