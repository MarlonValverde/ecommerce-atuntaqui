// ===== Atuntaqui Shop — portada y catálogo =====
const params = new URLSearchParams(location.search);
const state = {
  q: params.get('q') || '', category: params.get('cat') || '', store: params.get('tienda') || '', size: params.get('talla') || '',
  min: params.get('min') || '', max: params.get('max') || '', offers: params.get('ofertas') === '1', sort: params.get('orden') || '',
};
let categories = [], stores = [], all = [];
const PRICE_RANGES = [['', '10', 'Hasta $10'], ['10', '20', '$10 – $20'], ['20', '30', '$20 – $30'], ['30', '', 'Más de $30']];

function syncUrl() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.category) p.set('cat', state.category);
  if (state.store) p.set('tienda', state.store);
  if (state.size) p.set('talla', state.size);
  if (state.min) p.set('min', state.min);
  if (state.max) p.set('max', state.max);
  if (state.offers) p.set('ofertas', '1');
  if (state.sort) p.set('orden', state.sort);
  const qs = p.toString();
  history.replaceState(null, '', (qs ? '?' + qs : location.pathname) + location.hash);
}

async function loadCatalog() {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.category) p.set('category', state.category);
  if (state.store) p.set('store', state.store);
  if (state.size) p.set('size', state.size);
  if (state.min) p.set('min_price', state.min);
  if (state.max) p.set('max_price', state.max);
  if (state.offers) p.set('offers', '1');
  if (state.sort) p.set('sort', state.sort);
  $('#grid').innerHTML = skeletonCards(8);
  const items = remember(await api('/api/products?' + p));
  const cat = categories.find(c => c.slug === state.category);
  $('#catTitle').innerHTML = state.q ? `Resultados para <em>“${esc(state.q)}”</em>` : state.offers ? 'Todas las <em>ofertas</em>' : cat ? `<em>${esc(cat.name)}</em>` : 'Todo el <em>catálogo</em>';
  $('#resultCount').textContent = `${items.length} producto${items.length === 1 ? '' : 's'}`;
  $('#applyFilters').textContent = `Ver ${items.length} producto${items.length === 1 ? '' : 's'}`;
  $('#grid').innerHTML = items.length ? items.map(cardHtml).join('')
    : `<div class="empty-state"><span class="ico">🧶</span><p class="fw-bold text-body mb-1">No encontramos productos con esos filtros</p>
       <button class="btn btn-ghost mt-2" data-clear>Limpiar filtros</button></div>`;
  observeReveal($('#grid'));
  renderChips();
  $$('.cat-pill').forEach(b => b.classList.toggle('active', b.dataset.cat === state.category));
  $('#sort').value = state.sort;
  syncUrl();
}

function renderChips() {
  const chips = [];
  const st = stores.find(s => String(s.id) === state.store);
  const cat = categories.find(c => c.slug === state.category);
  if (state.q) chips.push(['q', `“${state.q}”`]);
  if (cat) chips.push(['category', cat.name]);
  if (st) chips.push(['store', st.name]);
  if (state.size) chips.push(['size', 'Talla ' + state.size]);
  if (state.min || state.max) chips.push(['price', state.min && state.max ? `$${state.min} – $${state.max}` : state.min ? `Desde $${state.min}` : `Hasta $${state.max}`]);
  if (state.offers) chips.push(['offers', 'En oferta']);
  $('#chips').innerHTML = chips.map(([k, l]) => `<span class="chip">${esc(l)}<button data-unset="${k}" aria-label="Quitar filtro ${esc(l)}"><i class="bi bi-x-lg"></i></button></span>`).join('')
    + (chips.length > 1 ? '<button class="btn btn-link btn-sm text-muted-2 fw-bold p-0 ms-1" data-clear>Limpiar todo</button>' : '');
  const n = chips.filter(c => c[0] !== 'q').length;
  $('#filterCount').hidden = !n; $('#filterCount').textContent = n;
}

function renderFilters() {
  const allSizes = [...new Set(all.flatMap(sizesOf))];
  $('#filterBody').innerHTML = `
    <div class="filter-group"><h6>Categoría</h6>
      ${[{ slug: '', name: 'Todas' }, ...categories].map(c => `<div class="form-check mb-2"><input class="form-check-input" type="radio" name="f-cat" id="fc-${c.slug || 'all'}" value="${esc(c.slug)}" ${state.category === c.slug ? 'checked' : ''}>
        <label class="form-check-label" for="fc-${c.slug || 'all'}">${c.slug ? (CATEGORY_ICONS[c.slug] || '') + ' ' : ''}${esc(c.name)}</label></div>`).join('')}</div>
    <div class="filter-group"><h6>Talla</h6>
      <label class="size-opt"><input type="radio" name="f-size" value="" ${!state.size ? 'checked' : ''}><span>Todas</span></label>
      ${allSizes.map(s => `<label class="size-opt"><input type="radio" name="f-size" value="${esc(s)}" ${state.size === s ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
    <div class="filter-group"><h6>Precio</h6>
      <div class="d-flex flex-wrap gap-2 mb-3">${PRICE_RANGES.map(([a, b, l]) => `<button class="chip ${state.min === a && state.max === b ? 'border-dark' : ''}" data-range="${a}|${b}">${l}</button>`).join('')}</div>
      <div class="row g-2"><div class="col"><input class="form-control" type="number" min="0" placeholder="Mín $" id="fMin" value="${esc(state.min)}"></div>
        <div class="col"><input class="form-control" type="number" min="0" placeholder="Máx $" id="fMax" value="${esc(state.max)}"></div></div></div>
    <div class="filter-group"><h6>Taller</h6>
      <select class="form-select" id="fStore"><option value="">Todos los talleres</option>${stores.map(s => `<option value="${s.id}" ${String(s.id) === state.store ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
    <div class="filter-group border-0"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="fOffers" ${state.offers ? 'checked' : ''}>
      <label class="form-check-label fw-bold" for="fOffers">Solo productos en oferta</label></div></div>`;
}

$('#filterBody').addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'f-cat') state.category = t.value;
  if (t.name === 'f-size') state.size = t.value;
  if (t.id === 'fStore') state.store = t.value;
  if (t.id === 'fOffers') state.offers = t.checked;
  if (t.id === 'fMin') state.min = t.value;
  if (t.id === 'fMax') state.max = t.value;
  loadCatalog();
});
$('#filterBody').addEventListener('click', e => {
  const r = e.target.closest('[data-range]'); if (!r) return;
  [state.min, state.max] = r.dataset.range.split('|');
  renderFilters(); loadCatalog();
});
$('#filterDrawer').addEventListener('show.bs.offcanvas', renderFilters);
$('#clearFilters').onclick = () => { clearFilters(); renderFilters(); };
$('#sort').onchange = e => { state.sort = e.target.value; loadCatalog(); };

function clearFilters() { Object.assign(state, { q: '', category: '', store: '', size: '', min: '', max: '', offers: false }); $('#searchInput').value = ''; loadCatalog(); }
const goCatalog = () => $('#catalogo').scrollIntoView({ behavior: 'smooth' });

document.addEventListener('click', e => {
  const un = e.target.closest('[data-unset]');
  if (un) {
    const k = un.dataset.unset;
    if (k === 'price') { state.min = ''; state.max = ''; } else if (k === 'offers') state.offers = false; else state[k] = '';
    if (k === 'q') $('#searchInput').value = '';
    loadCatalog(); return;
  }
  if (e.target.closest('[data-clear]')) { clearFilters(); return; }
  const cat = e.target.closest('[data-goto-cat]');
  if (cat) { state.category = cat.dataset.gotoCat; state.offers = false; loadCatalog(); goCatalog(); return; }
  const off = e.target.closest('[data-goto="offers"], [data-nav="offers"]');
  if (off) { e.preventDefault(); Object.assign(state, { offers: true, category: '', sort: 'discount' }); loadCatalog(); goCatalog(); return; }
  const pill = e.target.closest('.cat-pill');
  if (pill) { state.category = state.category === pill.dataset.cat ? '' : pill.dataset.cat; loadCatalog(); return; }
  const st = e.target.closest('[data-store]');
  if (st) { state.store = st.dataset.store; loadCatalog(); goCatalog(); return; }
  const sc = e.target.closest('[data-scroll]');
  if (sc) { const row = $(sc.dataset.scroll); row.scrollBy({ left: row.clientWidth * 0.8 * Number(sc.dataset.dir), behavior: 'smooth' }); }
});

Shop.onSearch = q => { state.q = q; loadCatalog(); if (q) goCatalog(); };

const AVATAR_COLORS = ['#c8442f', '#2f5d50', '#b7832b', '#5b3f8c', '#2c5d8f'];
const initials = n => n.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('').toUpperCase();

function renderHome() {
  const featured = all.filter(p => p.featured);
  const offers = all.filter(p => discountPct(p)).sort((a, b) => discountPct(b) - discountPct(a));
  const hero = offers.find(p => p.featured) || featured[0] || all[0];
  if (hero) {
    const tile = $('#featureTile');
    tile.href = '/producto/' + hero.id;
    tile.innerHTML = `<img src="${productImage(hero)}" alt="">
      ${discountPct(hero) ? `<span class="tag flag sale">-${discountPct(hero)}%</span>` : '<span class="tag flag">Destacado</span>'}
      <div class="info"><div><div class="small text-muted-2 fw-bold text-uppercase" style="letter-spacing:.1em;font-size:.68rem">${esc(hero.store_name || '')}</div>
        <div class="fw-bold">${esc(hero.name)}</div><div>${priceHtml(hero)}</div></div><span class="btn btn-ink py-2 px-3 flex-shrink-0">Ver <i class="bi bi-arrow-right"></i></span></div>`;
  }
  $('#maxOff').textContent = offers.length ? `-${discountPct(offers[0])}%` : 'Nuevas';
  const words = ['Buzos', 'Calentadores', 'Cobijas', 'Chompas', 'Pijamas', 'Bufandas', 'Sábanas', 'Leggings', 'Blusas bordadas'];
  $('#ribbon').innerHTML = [...words, ...words].map(w => `<span>${w}</span><i class="sep"></i>`).join('');
  $('#catRail').innerHTML = categories.map(c => {
    const n = all.filter(p => p.category_slug === c.slug).length;
    return `<button class="cat-pill" data-cat="${esc(c.slug)}"><span class="em">${CATEGORY_ICONS[c.slug] || '🧵'}</span>${esc(c.name)} <small>${n}</small></button>`;
  }).join('');
  $('#featuredRow').innerHTML = featured.map(cardHtml).join('');
  $('#offersRow').innerHTML = offers.length ? offers.map(cardHtml).join('') : '<p class="text-muted-2">Pronto tendremos nuevas ofertas.</p>';
  $('#ofertas').hidden = !offers.length;
  ['#stProducts', '#stProducts2'].forEach(s => { $(s).textContent = all.length; });
  ['#stStores', '#stStores2'].forEach(s => { $(s).textContent = stores.length; });
  $('#stZones').textContent = Shop.zones.filter(z => z.shipping_cost > 0).length || '—';
  $('#stores').innerHTML = stores.map((s, i) => `<div class="col"><div class="store-card reveal" data-store="${s.id}" role="button" tabindex="0">
      <div class="cover" style="background:${AVATAR_COLORS[i % AVATAR_COLORS.length]}"></div>
      <div class="avatar" style="background:${AVATAR_COLORS[i % AVATAR_COLORS.length]}">${esc(initials(s.name))}</div>
      <div class="body"><div class="fw-bold">${esc(s.name)}</div><p class="small text-muted-2 my-2">${esc(s.description)}</p>
        <div class="small text-muted-2 d-flex justify-content-between"><span><i class="bi bi-geo-alt me-1"></i>${esc(s.address)}</span></div>
        <div class="small fw-bold mt-2 text-accent">${s.product_count} productos <i class="bi bi-arrow-right"></i></div></div></div></div>`).join('');
  observeReveal();
}

(async function init() {
  $('#grid').innerHTML = skeletonCards(8);
  $('#featuredRow').innerHTML = skeletonCards(4);
  await mountShop();
  if (state.q) $('#searchInput').value = state.q;
  [categories, stores, all] = await Promise.all([api('/api/categories'), api('/api/stores'), allProducts()]);
  renderHome();
  await loadCatalog();
  if (location.hash === '#catalogo' && (state.q || state.offers || state.category)) setTimeout(goCatalog, 50);
  document.addEventListener('shop:ordered', () => { allProductsPromise = null; loadCatalog(); });
})().catch(err => { $('#grid').innerHTML = `<div class="empty-state">No se pudo cargar la tienda: ${esc(err.message)}</div>`; });
