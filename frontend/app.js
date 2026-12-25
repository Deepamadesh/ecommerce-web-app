/* ═══════════════════════════════════════════════════════════
   ShopEase — Complete Frontend Application
   ═══════════════════════════════════════════════════════════ */
'use strict';

// Auto-detect API URL for local dev (Express-served or file://)
const API = (() => {
  if (window.location.protocol === 'file:') return 'http://localhost:5000/api';
  if (window.location.port === '5000') return `${window.location.origin}/api`;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'http://localhost:5000/api';
  }
  return `${window.location.origin}/api`;
})();

const FREE_SHIPPING_THRESHOLD = 75;
const STANDARD_SHIPPING_FEE = 7.99;
const EXPRESS_SHIPPING_FEE = 14.99;
const TAX_RATE = 0.08;
const PLACEHOLDER_IMG = 'https://placehold.co/600x450/f3f1ed/64748b?text=ShopEase';

// ── State ────────────────────────────────────────────────────
let token = localStorage.getItem('token') || null;
let currentUser = safeJSON(localStorage.getItem('user'), null);
let cart = safeJSON(localStorage.getItem('cart'), []);
let wishlist = safeJSON(localStorage.getItem('wishlist'), []);
let recentlyViewed = safeJSON(localStorage.getItem('recentlyViewed'), []);

let categoriesCache = [];
let productsById = new Map();
let adminProductsCache = [];
let adminOrdersCache = [];
let myOrdersCache = [];

let shopState = {
  search: '',
  category: '',
  minPrice: '',
  maxPrice: '',
  minRating: '',
  inStock: false,
  tag: '',
  sort: 'newest',
  page: 1,
  limit: 9
};

let detailQty = 1;
let currentDetailProduct = null;
let selectedRating = 0;
let searchTimer = null;
let shopFilterTimer = null;
let toastTimer = null;

// ── Utilities ────────────────────────────────────────────────
function safeJSON(raw, fallback) {
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

function esc(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(val) {
  return `$${Number(val || 0).toFixed(2)}`;
}

function stars(rating) {
  const r = Math.round(Number(rating) || 0);
  return '★'.repeat(Math.max(0, Math.min(5, r))) + '☆'.repeat(Math.max(0, 5 - Math.max(0, Math.min(5, r))));
}

function cacheProducts(list = []) {
  list.forEach(p => { if (p && p._id) productsById.set(p._id, p); });
}

function toast(msg, type = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast show ${type}`.trim();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

async function apiFetch(path, method = 'GET', body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const opts = { method, headers };
  if (body !== null) opts.body = JSON.stringify(body);

  let res;
  try {
    res = await fetch(API + path, opts);
  } catch {
    throw new Error('Cannot reach backend API. Make sure the server is running on port 5000.');
  }

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const text = await res.text();
    data = { message: text || 'Unexpected server response' };
  }

  if (res.status === 401 && token && !path.includes('/auth/login')) {
    clearSession();
    toast('Session expired. Please sign in again.', 'error');
    navigate('auth');
  }
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

// ── Navigation ───────────────────────────────────────────────
function navigate(page) {
  // Route guards
  if (['orders', 'profile', 'checkout'].includes(page) && !token) {
    toast('Please sign in to continue.');
    page = 'auth';
  }
  if (page === 'admin') {
    window.location.href = '/admin';
    return;
  }

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-menu a[data-nav]').forEach(a => {
    a.classList.toggle('active', a.dataset.nav === page);
  });

  hideSuggestions();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (page === 'home') loadHome().then(initScrollReveal);
  if (page === 'shop') loadShopProducts();
  if (page === 'cart') renderCart();
  if (page === 'wishlist') loadWishlistPage();
  if (page === 'checkout') prepareCheckout();
  if (page === 'orders') loadMyOrders();
  if (page === 'profile') loadProfile();
  if (page === 'admin') switchAdminTab('overview');
}

function openShop(overrides = {}) {
  shopState = {
    search: '',
    category: '',
    minPrice: '',
    maxPrice: '',
    minRating: '',
    inStock: false,
    tag: '',
    sort: 'newest',
    page: 1,
    limit: 9,
    ...overrides
  };
  syncShopFilterInputs();
  navigate('shop');
}

function toggleMobileMenu() {
  document.getElementById('mobile-nav')?.classList.toggle('open');
}

function updateNav() {
  const loggedIn = !!token;
  const isAdmin = loggedIn && currentUser?.role === 'admin';
  const show = (id, visible) => {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  };

  show('nav-auth', !loggedIn);
  show('nav-logout', loggedIn);
  show('nav-orders', loggedIn);
  show('nav-profile', loggedIn);
  show('nav-admin', isAdmin);
  show('m-orders', loggedIn);
  show('m-profile', loggedIn);
  show('m-admin', isAdmin);

  updateBadges();
}

function updateBadges() {
  const cartCount = cart.reduce((sum, i) => sum + Number(i.qty || 0), 0);
  const cEl = document.getElementById('cart-badge');
  if (cEl) { cEl.textContent = cartCount; cEl.dataset.count = cartCount; }

  const wCount = wishlist.length;
  const wEl = document.getElementById('wishlist-badge');
  if (wEl) { wEl.textContent = wCount; wEl.dataset.count = wCount; }
}

function clearSession() {
  token = null;
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  updateNav();
}

function logout() {
  clearSession();
  toast('Signed out successfully.');
  navigate('home');
}

// ── Product Card Template ────────────────────────────────────
function renderProductCard(p) {
  const inWish = wishlist.includes(p._id);
  const hasSale = p.compareAtPrice && Number(p.compareAtPrice) > Number(p.price);
  const discountPct = hasSale
    ? Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100)
    : 0;
  const isNew = (p.tags || []).includes('new');

  let badgeHtml = '';
  if (p.stock === 0) badgeHtml += '<span class="pill pill-out">Out of Stock</span>';
  else if (p.stock <= 5) badgeHtml += `<span class="pill pill-low">Only ${p.stock} left</span>`;
  if (hasSale) badgeHtml += `<span class="pill pill-sale">-${discountPct}%</span>`;
  else if (isNew && p.stock > 5) badgeHtml += '<span class="pill pill-new">New</span>';

  return `
    <article class="product-card">
      <div class="product-media" onclick="openProductDetail('${esc(p._id)}')">
        <div class="card-badges">${badgeHtml}</div>
        <button class="card-wish-btn ${inWish ? 'active' : ''}" type="button"
          title="${inWish ? 'Remove from wishlist' : 'Add to wishlist'}"
          onclick="event.stopPropagation(); toggleWishlist('${esc(p._id)}', this)">
          ${inWish ? '♥' : '♡'}
        </button>
        <img src="${esc(p.image || PLACEHOLDER_IMG)}" alt="${esc(p.name)}" loading="lazy"
          onerror="this.src='${PLACEHOLDER_IMG}'" />
      </div>
      <div class="product-body">
        <span class="product-cat">${esc(p.category || 'General')}</span>
        <h3 class="product-title" onclick="openProductDetail('${esc(p._id)}')">${esc(p.name)}</h3>
        <div class="product-rating">
          ${p.avgRating > 0
            ? `${stars(p.avgRating)} <small>${Number(p.avgRating).toFixed(1)} (${p.reviewCount || 0})</small>`
            : '<small style="color:var(--muted-light)">No reviews yet</small>'}
        </div>
        <div class="product-price-row">
          <span class="price-current">${money(p.price)}</span>
          ${hasSale ? `<span class="price-compare">${money(p.compareAtPrice)}</span>` : ''}
        </div>
        <div class="product-footer">
          <button class="btn btn-primary btn-sm btn-block"
            ${p.stock < 1 ? 'disabled' : ''}
            onclick="addToCart('${esc(p._id)}', 1)">
            ${p.stock < 1 ? 'Sold Out' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>`;
}

function skeletonCards(count = 4) {
  return Array.from({ length: count }, () => '<div class="skeleton skeleton-card"></div>').join('');
}

// ── Home Page ────────────────────────────────────────────────
async function loadCategories() {
  try {
    categoriesCache = await apiFetch('/categories');
    const filterSel = document.getElementById('filter-category');
    if (filterSel) {
      const current = filterSel.value;
      filterSel.innerHTML = `<option value="">All Categories</option>` +
        categoriesCache.map(c => `<option value="${esc(c.name)}">${esc(c.name)} (${c.productCount || 0})</option>`).join('');
      filterSel.value = current;
    }
    const datalist = document.getElementById('cat-datalist');
    if (datalist) {
      datalist.innerHTML = categoriesCache.map(c => `<option value="${esc(c.name)}"></option>`).join('');
    }
  } catch {
    categoriesCache = [];
  }
}

async function loadHome() {
  const catEl = document.getElementById('home-categories');
  const trendEl = document.getElementById('home-trending');
  const bestEl = document.getElementById('home-bestsellers');
  const newEl = document.getElementById('home-newarrivals');

  if (trendEl) trendEl.innerHTML = skeletonCards(4);
  if (bestEl) bestEl.innerHTML = skeletonCards(4);
  if (newEl) newEl.innerHTML = skeletonCards(4);

  try {
    await loadCategories();
    if (catEl) {
      catEl.innerHTML = categoriesCache.length
        ? categoriesCache.slice(0, 6).map(c => `
          <div class="category-card" onclick="openShop({ category: '${esc(c.name)}' })">
            <img src="${esc(c.image || PLACEHOLDER_IMG)}" alt="${esc(c.name)}" loading="lazy"
              onerror="this.src='${PLACEHOLDER_IMG}'" />
            <div class="category-card-body">
              <h4>${esc(c.name)}</h4>
              <span>${c.productCount || 0} items</span>
            </div>
          </div>`).join('')
        : '<p style="color:var(--muted)">No categories available yet.</p>';
    }

    const [trendingRes, bestRes, newRes] = await Promise.all([
      apiFetch('/products?tag=trending&limit=4'),
      apiFetch('/products?sort=popular&limit=4'),
      apiFetch('/products?sort=newest&limit=4')
    ]);

    const tList = trendingRes.products || [];
    const bList = bestRes.products || [];
    const nList = newRes.products || [];
    cacheProducts([...tList, ...bList, ...nList]);

    if (trendEl) trendEl.innerHTML = (tList.length ? tList : bList).map(renderProductCard).join('') || emptyProductsHtml();
    if (bestEl) bestEl.innerHTML = bList.map(renderProductCard).join('') || emptyProductsHtml();
    if (newEl) newEl.innerHTML = nList.map(renderProductCard).join('') || emptyProductsHtml();
  } catch (err) {
    const msg = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>Couldn't load products</h3><p>${esc(err.message)}</p><button class="btn btn-primary btn-sm" onclick="loadHome()">Retry</button></div>`;
    if (trendEl) trendEl.innerHTML = msg;
    if (bestEl) bestEl.innerHTML = '';
    if (newEl) newEl.innerHTML = '';
  }
}

function emptyProductsHtml(btnText = 'Browse All Products') {
  return `<div class="empty-state">
    <div class="empty-icon">🛍️</div>
    <h3>No products found</h3>
    <p>Try adjusting your search or clearing active filters.</p>
    <button class="btn btn-outline btn-sm" onclick="clearShopFilters()">${esc(btnText)}</button>
  </div>`;
}

// ── Search Autocomplete ──────────────────────────────────────
function handleSearchInput(val) {
  clearTimeout(searchTimer);
  const q = val.trim();
  if (q.length < 2) { hideSuggestions(); return; }
  searchTimer = setTimeout(async () => {
    try {
      const items = await apiFetch(`/products/suggestions?q=${encodeURIComponent(q)}`);
      const box = document.getElementById('search-suggestions');
      if (!box) return;
      if (!items.length) {
        box.innerHTML = `<div style="padding:0.9rem;color:var(--muted);font-size:0.85rem">No matches for "${esc(q)}"</div>`;
      } else {
        box.innerHTML = items.map(p => `
          <div class="suggestion-item" onclick="hideSuggestions(); openProductDetail('${esc(p._id)}')">
            <img src="${esc(p.image || PLACEHOLDER_IMG)}" alt="${esc(p.name)}" onerror="this.src='${PLACEHOLDER_IMG}'" />
            <div>
              <div class="s-name">${esc(p.name)}</div>
              <div class="s-meta">${esc(p.category || '')}</div>
            </div>
            <div class="s-price">${money(p.price)}</div>
          </div>`).join('');
      }
      box.classList.add('show');
    } catch { hideSuggestions(); }
  }, 240);
}

function hideSuggestions() {
  document.getElementById('search-suggestions')?.classList.remove('show');
}

function submitGlobalSearch() {
  const q = (document.getElementById('global-search')?.value || '').trim();
  hideSuggestions();
  openShop({ search: q });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav-search')) hideSuggestions();
});

// ── Shop / Filtering / Pagination ────────────────────────────
function syncShopFilterInputs() {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('filter-search', shopState.search);
  setVal('filter-category', shopState.category);
  setVal('filter-min-price', shopState.minPrice);
  setVal('filter-max-price', shopState.maxPrice);
  setVal('filter-rating', shopState.minRating);
  setVal('filter-sort', shopState.sort);
  const stockCb = document.getElementById('filter-instock');
  if (stockCb) stockCb.checked = !!shopState.inStock;
}

function debouncedShopFilter() {
  clearTimeout(shopFilterTimer);
  shopFilterTimer = setTimeout(applyShopFilters, 300);
}

function applyShopFilters() {
  shopState.search = (document.getElementById('filter-search')?.value || '').trim();
  shopState.category = document.getElementById('filter-category')?.value || '';
  shopState.minPrice = document.getElementById('filter-min-price')?.value || '';
  shopState.maxPrice = document.getElementById('filter-max-price')?.value || '';
  shopState.minRating = document.getElementById('filter-rating')?.value || '';
  shopState.inStock = !!document.getElementById('filter-instock')?.checked;
  shopState.sort = document.getElementById('filter-sort')?.value || 'newest';
  shopState.page = 1;
  loadShopProducts();
}

function clearShopFilters() {
  shopState = {
    search: '', category: '', minPrice: '', maxPrice: '',
    minRating: '', inStock: false, tag: '', sort: 'newest', page: 1, limit: 9
  };
  syncShopFilterInputs();
  loadShopProducts();
}

function renderFilterChips() {
  const chips = [];
  if (shopState.search) chips.push({ label: `Search: "${shopState.search}"`, clear: () => { shopState.search = ''; } });
  if (shopState.category) chips.push({ label: shopState.category, clear: () => { shopState.category = ''; } });
  if (shopState.tag) chips.push({ label: `Tag: ${shopState.tag}`, clear: () => { shopState.tag = ''; } });
  if (shopState.minPrice) chips.push({ label: `Min $${shopState.minPrice}`, clear: () => { shopState.minPrice = ''; } });
  if (shopState.maxPrice) chips.push({ label: `Max $${shopState.maxPrice}`, clear: () => { shopState.maxPrice = ''; } });
  if (shopState.minRating) chips.push({ label: `${shopState.minRating}★+`, clear: () => { shopState.minRating = ''; } });
  if (shopState.inStock) chips.push({ label: 'In stock', clear: () => { shopState.inStock = false; } });

  const container = document.getElementById('active-filter-chips');
  if (!container) return;
  container.innerHTML = chips.map((c, idx) =>
    `<span class="chip">${esc(c.label)} <button type="button" onclick="removeShopChip(${idx})">×</button></span>`
  ).join('');
  window.__shopChipClearers = chips.map(c => c.clear);
}

function removeShopChip(idx) {
  const fn = window.__shopChipClearers?.[idx];
  if (fn) fn();
  shopState.page = 1;
  syncShopFilterInputs();
  loadShopProducts();
}

async function loadShopProducts() {
  if (!categoriesCache.length) await loadCategories();
  syncShopFilterInputs();
  renderFilterChips();

  const heading = document.getElementById('shop-heading');
  if (heading) {
    heading.textContent = shopState.category
      ? shopState.category
      : shopState.tag
        ? `${shopState.tag.charAt(0).toUpperCase() + shopState.tag.slice(1)} Collection`
        : 'Shop All Products';
  }

  const grid = document.getElementById('shop-grid');
  if (grid) grid.innerHTML = skeletonCards(6);

  const q = new URLSearchParams();
  if (shopState.search) q.set('search', shopState.search);
  if (shopState.category) q.set('category', shopState.category);
  if (shopState.tag) q.set('tag', shopState.tag);
  if (shopState.minPrice) q.set('minPrice', shopState.minPrice);
  if (shopState.maxPrice) q.set('maxPrice', shopState.maxPrice);
  if (shopState.minRating) q.set('minRating', shopState.minRating);
  if (shopState.inStock) q.set('inStock', 'true');
  q.set('sort', shopState.sort);
  q.set('page', shopState.page);
  q.set('limit', shopState.limit);

  try {
    const res = await apiFetch('/products?' + q.toString());
    const products = res.products || [];
    cacheProducts(products);

    const countEl = document.getElementById('shop-count');
    if (countEl) countEl.textContent = `Showing ${products.length} of ${res.total} product${res.total === 1 ? '' : 's'}.`;

    if (grid) {
      grid.innerHTML = products.length ? products.map(renderProductCard).join('') : emptyProductsHtml();
    }
    renderPagination(res.page, res.pages);
  } catch (err) {
    if (grid) grid.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>Error loading catalog</h3><p>${esc(err.message)}</p></div>`;
  }
}

function renderPagination(current, totalPages) {
  const el = document.getElementById('shop-pagination');
  if (!el) return;
  if (totalPages <= 1) { el.innerHTML = ''; return; }
  let html = `<button class="page-btn" ${current <= 1 ? 'disabled' : ''} onclick="goShopPage(${current - 1})">←</button>`;
  for (let i = 1; i <= totalPages; i++) {
    html += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="goShopPage(${i})">${i}</button>`;
  }
  html += `<button class="page-btn" ${current >= totalPages ? 'disabled' : ''} onclick="goShopPage(${current + 1})">→</button>`;
  el.innerHTML = html;
}

function goShopPage(page) {
  shopState.page = page;
  loadShopProducts();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Product Detail Page ──────────────────────────────────────
async function openProductDetail(productId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-product').classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  const container = document.getElementById('product-detail-container');
  container.innerHTML = '<div class="skeleton" style="height:440px;margin:2rem 0"></div>';

  try {
    const [{ product, related }, reviewData] = await Promise.all([
      apiFetch(`/products/${productId}`),
      apiFetch(`/reviews/${productId}`)
    ]);
    currentDetailProduct = product;
    detailQty = 1;
    selectedRating = 0;
    cacheProducts([product, ...(related || [])]);
    recordRecentlyViewed(product);

    const hasSale = product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price);
    const pct = hasSale ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100) : 0;
    const inWish = wishlist.includes(product._id);

    const stockClass = product.stock === 0 ? 'stock-out' : product.stock <= 5 ? 'stock-low' : 'stock-in';
    const stockText = product.stock === 0
      ? 'Out of stock'
      : product.stock <= 5
        ? `Low stock — only ${product.stock} left`
        : `In stock (${product.stock} available)`;

    const breakdownHtml = [5, 4, 3, 2, 1].map(star => {
      const cnt = reviewData.breakdown?.[star] || 0;
      const pctBar = reviewData.count ? Math.round((cnt / reviewData.count) * 100) : 0;
      return `<div class="rating-bar-row">
        <span>${star}★</span>
        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${pctBar}%"></div></div>
        <span>${cnt}</span>
      </div>`;
    }).join('');

    const reviewsHtml = reviewData.reviews.length
      ? reviewData.reviews.map(r => {
          const canDelete = currentUser && (currentUser.id === r.user || currentUser._id === r.user || currentUser.role === 'admin');
          return `<div class="review-item">
            <div class="review-header">
              <div><strong>${esc(r.userName)}</strong> <span style="color:#f59e0b;margin-left:0.35rem">${stars(r.rating)}</span></div>
              <div style="display:flex;align-items:center;gap:0.65rem">
                <small style="color:var(--muted)">${new Date(r.createdAt).toLocaleDateString()}</small>
                ${canDelete ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteReview('${esc(r._id)}')">Delete</button>` : ''}
              </div>
            </div>
            ${r.title ? `<div class="review-title">${esc(r.title)}</div>` : ''}
            <div class="review-body">${esc(r.comment)}</div>
          </div>`;
        }).join('')
      : '<p style="color:var(--muted);font-size:0.9rem">No reviews yet. Be the first to share your thoughts!</p>';

    container.innerHTML = `
      <div class="breadcrumbs">
        <a href="#home" onclick="navigate('home'); return false;">Home</a> /
        <a href="#shop" onclick="openShop({ category: '${esc(product.category)}' }); return false;">${esc(product.category)}</a> /
        <span>${esc(product.name)}</span>
      </div>

      <div class="detail-grid">
        <div class="detail-image-box">
          <img src="${esc(product.image || PLACEHOLDER_IMG)}" alt="${esc(product.name)}" onerror="this.src='${PLACEHOLDER_IMG}'" />
        </div>
        <div class="detail-info">
          <span class="product-cat">${esc(product.brand || 'ShopEase')} • ${esc(product.category)}</span>
          <h1>${esc(product.name)}</h1>
          <div class="detail-meta">
            <span style="color:#f59e0b;font-weight:600">${stars(product.avgRating)} <span style="color:var(--muted)">(${reviewData.count} review${reviewData.count === 1 ? '' : 's'})</span></span>
            ${product.sku ? `<span>SKU: ${esc(product.sku)}</span>` : ''}
            ${product.soldCount > 0 ? `<span>${product.soldCount} sold</span>` : ''}
          </div>
          <div class="detail-price">
            <span class="price-current">${money(product.price)}</span>
            ${hasSale ? `<span class="price-compare">${money(product.compareAtPrice)}</span><span class="pill pill-sale">Save ${pct}%</span>` : ''}
          </div>
          <div class="stock-indicator ${stockClass}">${stockText}</div>
          <p class="detail-desc">${esc(product.description || 'Crafted for everyday durability and timeless style.')}</p>

          <div class="detail-actions">
            <div class="qty-stepper">
              <button type="button" onclick="adjustDetailQty(-1)">−</button>
              <span id="detail-qty">1</span>
              <button type="button" onclick="adjustDetailQty(1)">+</button>
            </div>
            <button class="btn btn-accent btn-lg" ${product.stock < 1 ? 'disabled' : ''}
              onclick="addToCart('${esc(product._id)}', detailQty)">
              ${product.stock < 1 ? 'Out of Stock' : 'Add to Cart'}
            </button>
            <button class="btn btn-outline btn-lg" onclick="toggleWishlist('${esc(product._id)}', this, true)">
              ${inWish ? '♥ Saved' : '♡ Wishlist'}
            </button>
          </div>

          <div class="detail-perks">
            <div>🚚 Free standard shipping on orders over $75</div>
            <div>↩️ 30-day free returns &amp; exchanges</div>
            <div>🔒 Secure checkout with buyer protection</div>
          </div>
        </div>
      </div>

      <div class="reviews-panel">
        <div class="reviews-layout">
          <div>
            <h3>Customer Reviews</h3>
            <div class="rating-summary-score" style="margin-top:0.5rem">${reviewData.count ? Number(reviewData.avg).toFixed(1) : '—'}</div>
            <div style="color:#f59e0b;margin:0.25rem 0">${stars(reviewData.avg)}</div>
            <small style="color:var(--muted)">Based on ${reviewData.count} review${reviewData.count === 1 ? '' : 's'}</small>
            <div class="rating-bars">${breakdownHtml}</div>
          </div>
          <div>
            ${token ? `
              <form class="review-form form-grid" onsubmit="submitReview(event)">
                <h4>Write a Review</h4>
                <div class="star-selector" id="detail-star-selector">
                  ${[1, 2, 3, 4, 5].map(n => `<button type="button" onclick="setReviewRating(${n})">★</button>`).join('')}
                </div>
                <input id="rv-title" placeholder="Headline (optional)" />
                <textarea id="rv-comment" placeholder="Share what you liked or disliked..." required></textarea>
                <div><button type="submit" class="btn btn-primary btn-sm">Submit Review</button></div>
              </form>
            ` : `<div class="review-form"><p style="font-size:0.9rem;color:var(--muted)">Please <a href="#auth" style="color:var(--accent);font-weight:600" onclick="navigate('auth'); return false;">sign in</a> to write a review.</p></div>`}
            <div id="detail-reviews-list">${reviewsHtml}</div>
          </div>
        </div>
      </div>
    `;

    // Related products
    const relatedGrid = document.getElementById('related-grid');
    if (relatedGrid) {
      relatedGrid.innerHTML = (related || []).length
        ? related.map(renderProductCard).join('')
        : '<p style="color:var(--muted)">No related products in this category yet.</p>';
    }

    // Recently viewed
    renderRecentlyViewed(product._id);
  } catch (err) {
    container.innerHTML = `<div class="empty-state" style="margin:2rem 0"><div class="empty-icon">⚠️</div><h3>Product unavailable</h3><p>${esc(err.message)}</p><button class="btn btn-primary btn-sm" onclick="openShop()">Back to Shop</button></div>`;
  }
}

function adjustDetailQty(delta) {
  if (!currentDetailProduct) return;
  detailQty = Math.max(1, Math.min(currentDetailProduct.stock || 1, detailQty + delta));
  const el = document.getElementById('detail-qty');
  if (el) el.textContent = detailQty;
}

function setReviewRating(val) {
  selectedRating = val;
  document.querySelectorAll('#detail-star-selector button').forEach((btn, idx) => {
    btn.classList.toggle('active', idx < val);
  });
}

async function submitReview(e) {
  e.preventDefault();
  if (!currentDetailProduct) return;
  if (!selectedRating) return toast('Please choose a star rating.', 'error');
  const title = document.getElementById('rv-title').value.trim();
  const comment = document.getElementById('rv-comment').value.trim();
  try {
    await apiFetch(`/reviews/${currentDetailProduct._id}`, 'POST', { rating: selectedRating, title, comment });
    toast('Thank you! Your review has been posted.', 'success');
    openProductDetail(currentDetailProduct._id);
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteReview(reviewId) {
  if (!confirm('Delete this review?')) return;
  try {
    await apiFetch(`/reviews/${reviewId}`, 'DELETE');
    toast('Review deleted.');
    if (currentDetailProduct) openProductDetail(currentDetailProduct._id);
  } catch (err) { toast(err.message, 'error'); }
}

function recordRecentlyViewed(p) {
  recentlyViewed = recentlyViewed.filter(item => item._id !== p._id);
  recentlyViewed.unshift({
    _id: p._id, name: p.name, category: p.category, price: p.price,
    compareAtPrice: p.compareAtPrice, image: p.image, stock: p.stock,
    avgRating: p.avgRating, reviewCount: p.reviewCount, tags: p.tags || []
  });
  recentlyViewed = recentlyViewed.slice(0, 5);
  localStorage.setItem('recentlyViewed', JSON.stringify(recentlyViewed));
}

function renderRecentlyViewed(excludeId) {
  const list = recentlyViewed.filter(p => p._id !== excludeId).slice(0, 4);
  const sec = document.getElementById('recent-section');
  const grid = document.getElementById('recent-grid');
  if (!sec || !grid) return;
  if (!list.length) { sec.style.display = 'none'; return; }
  cacheProducts(list);
  sec.style.display = '';
  grid.innerHTML = list.map(renderProductCard).join('');
}

// ── Wishlist ─────────────────────────────────────────────────
async function toggleWishlist(productId, btn, isTextBtn = false) {
  const wasIn = wishlist.includes(productId);
  if (token) {
    try {
      const res = await apiFetch(`/auth/wishlist/${productId}`, 'POST');
      wishlist = (res.wishlist || []).map(String);
    } catch (err) {
      return toast(err.message, 'error');
    }
  } else {
    wishlist = wasIn ? wishlist.filter(id => id !== productId) : [...wishlist, productId];
  }
  localStorage.setItem('wishlist', JSON.stringify(wishlist));
  updateBadges();

  const nowIn = !wasIn;
  if (btn) {
    if (isTextBtn) {
      btn.textContent = nowIn ? '♥ Saved' : '♡ Wishlist';
    } else {
      btn.classList.toggle('active', nowIn);
      btn.textContent = nowIn ? '♥' : '♡';
      btn.classList.remove('pop');
      void btn.offsetWidth;
      btn.classList.add('pop');
    }
  }
  toast(nowIn ? 'Saved to wishlist ♥' : 'Removed from wishlist');
}

async function loadWishlistPage() {
  const grid = document.getElementById('wishlist-grid');
  if (!grid) return;
  grid.innerHTML = skeletonCards(4);

  try {
    let items = [];
    if (token) {
      items = await apiFetch('/auth/wishlist');
      wishlist = items.map(p => String(p._id));
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      updateBadges();
    } else {
      const results = await Promise.all(
        wishlist.map(id => apiFetch(`/products/${id}`).then(r => r.product).catch(() => null))
      );
      items = results.filter(Boolean);
    }
    cacheProducts(items);
    if (!items.length) {
      grid.innerHTML = `<div class="empty-state">
        <div class="empty-icon">♡</div>
        <h3>Your wishlist is empty</h3>
        <p>Tap the heart icon on any product to save it for later.</p>
        <button class="btn btn-primary btn-sm" onclick="openShop()">Explore Products</button>
      </div>`;
      return;
    }
    grid.innerHTML = items.map(renderProductCard).join('');
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><h3>Couldn't load wishlist</h3><p>${esc(err.message)}</p></div>`;
  }
}

// ── Cart ─────────────────────────────────────────────────────
function saveCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
  updateBadges();
}

function addToCart(productId, qty = 1) {
  const p = productsById.get(productId);
  if (!p) return toast('Product not found.', 'error');
  if (p.stock < 1) return toast('This item is out of stock.', 'error');

  const existing = cart.find(i => i.productId === productId);
  if (existing) {
    const nextQty = existing.qty + qty;
    if (nextQty > p.stock) return toast(`Only ${p.stock} left in stock.`, 'error');
    existing.qty = nextQty;
    existing.stock = p.stock;
    existing.price = p.price;
  } else {
    cart.push({
      productId: p._id,
      name: p.name,
      image: p.image || '',
      price: p.price,
      stock: p.stock,
      qty: Math.min(qty, p.stock)
    });
  }
  saveCart();
  toast(`${p.name} added to cart`, 'success');
}

function renderCart() {
  const container = document.getElementById('cart-content');
  if (!container) return;
  if (!cart.length) {
    document.getElementById('cart-subtitle').textContent = '0 items in your bag.';
    container.innerHTML = `<div class="empty-state" style="margin-bottom:4rem">
      <div class="empty-icon">🛒</div>
      <h3>Your cart is empty</h3>
      <p>Discover curated products and add your favorites to begin checkout.</p>
      <button class="btn btn-accent" onclick="openShop()">Start Shopping</button>
    </div>`;
    return;
  }

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const pct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const total = subtotal + shipping + tax;

  const totalItems = cart.reduce((s, i) => s + i.qty, 0);
  document.getElementById('cart-subtitle').textContent = `${totalItems} item${totalItems === 1 ? '' : 's'} in your bag.`;

  container.innerHTML = `
    <div class="cart-layout">
      <div class="panel-card">
        <div class="free-ship-banner">
          ${remaining === 0
            ? '🎉 <strong>You unlocked FREE standard shipping!</strong>'
            : `Add <strong>${money(remaining)}</strong> more for <strong>FREE standard shipping</strong>.`}
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        ${cart.map((item, idx) => `
          <div class="cart-item">
            <img src="${esc(item.image || PLACEHOLDER_IMG)}" alt="${esc(item.name)}" onerror="this.src='${PLACEHOLDER_IMG}'" />
            <div>
              <div class="cart-item-title" onclick="openProductDetail('${esc(item.productId)}')">${esc(item.name)}</div>
              <div class="cart-item-meta">${money(item.price)} each ${item.stock ? `• ${item.stock} available` : ''}</div>
              <button class="btn btn-ghost btn-sm" style="color:var(--danger);padding-left:0;margin-top:0.25rem" onclick="removeCartItem(${idx})">Remove</button>
            </div>
            <div class="qty-stepper">
              <button type="button" onclick="changeCartQty(${idx}, -1)">−</button>
              <span>${item.qty}</span>
              <button type="button" onclick="changeCartQty(${idx}, 1)">+</button>
            </div>
            <div class="cart-item-total">${money(item.price * item.qty)}</div>
          </div>`).join('')}
      </div>

      <aside class="panel-card">
        <h3 style="margin-bottom:1rem">Order Summary</h3>
        <div class="summary-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
        <div class="summary-row"><span>Estimated Shipping</span><span>${shipping === 0 ? 'FREE' : money(shipping)}</span></div>
        <div class="summary-row"><span>Estimated Tax (8%)</span><span>${money(tax)}</span></div>
        <div class="summary-total"><span>Total</span><span>${money(total)}</span></div>
        <button class="btn btn-accent btn-lg btn-block" style="margin-top:1.25rem" onclick="navigate('checkout')">Proceed to Checkout →</button>
        <button class="btn btn-outline btn-block btn-sm" style="margin-top:0.65rem" onclick="openShop()">Continue Shopping</button>
      </aside>
    </div>`;
}

function changeCartQty(idx, delta) {
  const item = cart[idx];
  if (!item) return;
  const next = item.qty + delta;
  if (next < 1) {
    cart.splice(idx, 1);
  } else if (item.stock && next > item.stock) {
    return toast(`Max stock available: ${item.stock}`, 'error');
  } else {
    item.qty = next;
  }
  saveCart();
  renderCart();
}

function removeCartItem(idx) {
  cart.splice(idx, 1);
  saveCart();
  renderCart();
}

// ── Checkout ─────────────────────────────────────────────────
function prepareCheckout() {
  if (!cart.length) {
    toast('Your cart is empty.');
    navigate('shop');
    return;
  }
  const addr = currentUser?.address || {};
  document.getElementById('co-name').value = currentUser?.name || '';
  document.getElementById('co-phone').value = currentUser?.phone || '';
  document.getElementById('co-street').value = addr.street || '';
  document.getElementById('co-city').value = addr.city || '';
  document.getElementById('co-state').value = addr.state || '';
  document.getElementById('co-zip').value = addr.zip || '';
  document.getElementById('co-country').value = addr.country || 'United States';
  renderCheckoutSummary();
}

function renderCheckoutSummary() {
  const delivery = document.querySelector('input[name="delivery"]:checked')?.value || 'standard';
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = delivery === 'express'
    ? EXPRESS_SHIPPING_FEE
    : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE);
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const total = subtotal + shipping + tax;

  document.getElementById('checkout-summary').innerHTML = `
    ${cart.map(i => `<div class="summary-row"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}
    <hr style="border:none;border-top:1px solid var(--border);margin:0.75rem 0" />
    <div class="summary-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
    <div class="summary-row"><span>Shipping (${esc(delivery)})</span><span>${shipping === 0 ? 'FREE' : money(shipping)}</span></div>
    <div class="summary-row"><span>Tax (8%)</span><span>${money(tax)}</span></div>
    <div class="summary-total"><span>Total</span><span>${money(total)}</span></div>
  `;
}

async function placeOrder(e) {
  e.preventDefault();
  if (!cart.length) return toast('Your cart is empty.', 'error');
  const btn = document.getElementById('place-order-btn');
  const deliveryMethod = document.querySelector('input[name="delivery"]:checked')?.value || 'standard';
  const paymentMethod = document.querySelector('input[name="payment"]:checked')?.value || 'card_test';
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = deliveryMethod === 'express' ? EXPRESS_SHIPPING_FEE : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE);
  const total = Number((subtotal + shipping + subtotal * TAX_RATE).toFixed(2));

  btn.disabled = true;
  btn.textContent = 'Processing Order...';

  try {
    // Test-mode payment authorization (never transmits card numbers)
    const payRes = await apiFetch('/payment/process', 'POST', {
      method: paymentMethod,
      amount: total
    });

    const order = await apiFetch('/orders', 'POST', {
      items: cart.map(i => ({ productId: i.productId, qty: i.qty })),
      deliveryMethod,
      paymentMethod,
      transactionId: payRes.transactionId || '',
      notes: document.getElementById('co-notes').value.trim(),
      shippingAddress: {
        fullName: document.getElementById('co-name').value.trim(),
        phone: document.getElementById('co-phone').value.trim(),
        street: document.getElementById('co-street').value.trim(),
        city: document.getElementById('co-city').value.trim(),
        state: document.getElementById('co-state').value.trim(),
        zip: document.getElementById('co-zip').value.trim(),
        country: document.getElementById('co-country').value.trim()
      }
    });

    cart = [];
    saveCart();
    document.getElementById('checkout-form').reset();
    toast(`Order ${order.orderNumber} placed successfully! 🎉`, 'success');
    navigate('orders');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirm & Place Order';
  }
}

// ── Orders ───────────────────────────────────────────────────
async function loadMyOrders() {
  const list = document.getElementById('orders-list');
  if (!list) return;
  list.innerHTML = '<div class="skeleton" style="height:160px;margin-bottom:1rem"></div>'.repeat(2);

  try {
    myOrdersCache = await apiFetch('/orders/my');
    if (!myOrdersCache.length) {
      list.innerHTML = `<div class="empty-state">
        <div class="empty-icon">📦</div>
        <h3>No orders yet</h3>
        <p>When you place an order, it will appear here with live tracking status.</p>
        <button class="btn btn-primary btn-sm" onclick="openShop()">Start Shopping</button>
      </div>`;
      return;
    }

    list.innerHTML = myOrdersCache.map(o => {
      const canCancel = ['pending', 'processing'].includes(o.status);
      return `<div class="order-card">
        <div class="order-header">
          <div>
            <strong>${esc(o.orderNumber || `#${o._id.slice(-6).toUpperCase()}`)}</strong>
            <div style="font-size:0.8rem;color:var(--muted)">${new Date(o.createdAt).toLocaleString()} • ${o.items.length} item${o.items.length === 1 ? '' : 's'}</div>
          </div>
          <div style="display:flex;align-items:center;gap:0.5rem">
            <span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span>
            <span class="status-badge status-${esc(o.paymentStatus)}">${esc(o.paymentStatus)}</span>
          </div>
        </div>
        <div style="font-size:0.9rem;color:var(--ink-soft);margin-bottom:0.85rem">
          ${o.items.map(i => `${esc(i.name)} × ${i.qty}`).join(' &nbsp;•&nbsp; ')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem">
          <strong style="font-size:1.1rem;font-family:var(--font-display)">Total: ${money(o.total)}</strong>
          <div style="display:flex;gap:0.5rem">
            <button class="btn btn-outline btn-sm" onclick="openOrderModal('${esc(o._id)}')">View Details</button>
            ${canCancel ? `<button class="btn btn-danger btn-sm" onclick="cancelOrder('${esc(o._id)}')">Cancel Order</button>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
  } catch (err) {
    list.innerHTML = `<div class="empty-state"><h3>Failed to load orders</h3><p>${esc(err.message)}</p></div>`;
  }
}

async function cancelOrder(orderId) {
  if (!confirm('Are you sure you want to cancel this order?')) return;
  try {
    await apiFetch(`/orders/${orderId}/cancel`, 'PUT');
    toast('Order cancelled and stock restored.', 'success');
    loadMyOrders();
  } catch (err) { toast(err.message, 'error'); }
}

async function openOrderModal(orderId) {
  const modal = document.getElementById('order-modal');
  const body = document.getElementById('order-modal-body');
  modal.classList.add('open');
  body.innerHTML = '<div class="skeleton" style="height:240px"></div>';

  try {
    const o = await apiFetch(`/orders/${orderId}`);
    const steps = ['pending', 'processing', 'shipped', 'delivered'];
    const currentIdx = steps.indexOf(o.status);
    const timelineHtml = o.status === 'cancelled'
      ? '<span class="status-badge status-cancelled" style="margin:0.75rem 0">Order Cancelled</span>'
      : `<div class="order-timeline">
          ${steps.map((s, idx) => `<div class="timeline-step ${idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : ''}">${s}</div>`).join('')}
        </div>`;

    body.innerHTML = `
      <h2 style="margin-bottom:0.25rem">${esc(o.orderNumber)}</h2>
      <p style="font-size:0.84rem;color:var(--muted);margin-bottom:0.75rem">Placed on ${new Date(o.createdAt).toLocaleString()}</p>
      ${timelineHtml}
      <div style="margin:1.25rem 0">
        <h4 style="margin-bottom:0.5rem">Items</h4>
        ${o.items.map(i => `<div class="summary-row"><span>${esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join('')}
        <hr style="border:none;border-top:1px solid var(--border);margin:0.65rem 0" />
        <div class="summary-row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
        <div class="summary-row"><span>Shipping (${esc(o.deliveryMethod)})</span><span>${o.shippingFee === 0 ? 'FREE' : money(o.shippingFee)}</span></div>
        <div class="summary-row"><span>Tax</span><span>${money(o.tax)}</span></div>
        <div class="summary-total"><span>Total</span><span>${money(o.total)}</span></div>
      </div>
      <div style="font-size:0.86rem;color:var(--ink-soft);background:var(--bg);padding:1rem;border-radius:var(--radius-sm)">
        <strong>Shipping Address:</strong><br/>
        ${esc(o.shippingAddress?.fullName || '')}<br/>
        ${esc(o.shippingAddress?.street || '')}, ${esc(o.shippingAddress?.city || '')}, ${esc(o.shippingAddress?.state || '')} ${esc(o.shippingAddress?.zip || '')}<br/>
        ${esc(o.shippingAddress?.country || '')}<br/>
        ${o.shippingAddress?.phone ? `📞 ${esc(o.shippingAddress.phone)}` : ''}
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<p style="color:var(--danger)">${esc(err.message)}</p>`;
  }
}

function closeOrderModal() {
  document.getElementById('order-modal')?.classList.remove('open');
}

// ── Auth ─────────────────────────────────────────────────────
function switchAuthTab(mode) {
  document.getElementById('login-form').style.display = mode === 'login' ? '' : 'none';
  document.getElementById('register-form').style.display = mode === 'register' ? '' : 'none';
  document.getElementById('auth-tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('auth-tab-register').classList.toggle('active', mode === 'register');
  document.getElementById('auth-msg').textContent = '';
}

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPwd = input.type === 'password';
  input.type = isPwd ? 'text' : 'password';
  btn.textContent = isPwd ? 'Hide' : 'Show';
}

async function handleLogin(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  msg.textContent = '';
  try {
    const data = await apiFetch('/auth/login', 'POST', {
      email: document.getElementById('l-email').value.trim(),
      password: document.getElementById('l-password').value
    });
    await establishSession(data);
    toast(`Welcome back, ${currentUser.name}!`, 'success');
    if (currentUser.role === 'admin') {
      window.location.href = '/admin';
      return;
    }
    navigate('home');
  } catch (err) { msg.textContent = err.message; }
}

async function handleRegister(e) {
  e.preventDefault();
  const msg = document.getElementById('auth-msg');
  msg.textContent = '';
  try {
    const data = await apiFetch('/auth/register', 'POST', {
      name: document.getElementById('r-name').value.trim(),
      email: document.getElementById('r-email').value.trim(),
      password: document.getElementById('r-password').value
    });
    await establishSession(data);
    toast(`Account created! Welcome, ${currentUser.name}.`, 'success');
    navigate('home');
  } catch (err) { msg.textContent = err.message; }
}

async function establishSession(data) {
  token = data.token;
  currentUser = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(currentUser));

  // Merge any guest wishlist into MongoDB account
  if (wishlist.length) {
    try {
      const synced = await apiFetch('/auth/wishlist-sync', 'POST', { productIds: wishlist });
      wishlist = (synced.wishlist || []).map(String);
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
    } catch {}
  } else if (Array.isArray(currentUser.wishlist)) {
    wishlist = currentUser.wishlist.map(String);
    localStorage.setItem('wishlist', JSON.stringify(wishlist));
  }
  updateNav();
}

// ── Profile ──────────────────────────────────────────────────
async function loadProfile() {
  try {
    const user = await apiFetch('/auth/me');
    currentUser = user;
    localStorage.setItem('user', JSON.stringify(user));

    document.getElementById('profile-avatar').textContent = (user.name || 'U').charAt(0).toUpperCase();
    document.getElementById('profile-display-name').textContent = user.name;
    document.getElementById('profile-display-email').textContent = user.email;
    document.getElementById('profile-role-badge').textContent = user.role;

    document.getElementById('pf-name').value = user.name || '';
    document.getElementById('pf-phone').value = user.phone || '';
    document.getElementById('pf-street').value = user.address?.street || '';
    document.getElementById('pf-city').value = user.address?.city || '';
    document.getElementById('pf-state').value = user.address?.state || '';
    document.getElementById('pf-zip').value = user.address?.zip || '';
    document.getElementById('pf-country').value = user.address?.country || 'United States';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveProfile(e) {
  e.preventDefault();
  try {
    const updated = await apiFetch('/auth/profile', 'PUT', {
      name: document.getElementById('pf-name').value.trim(),
      phone: document.getElementById('pf-phone').value.trim(),
      address: {
        street: document.getElementById('pf-street').value.trim(),
        city: document.getElementById('pf-city').value.trim(),
        state: document.getElementById('pf-state').value.trim(),
        zip: document.getElementById('pf-zip').value.trim(),
        country: document.getElementById('pf-country').value.trim()
      }
    });
    currentUser = updated;
    localStorage.setItem('user', JSON.stringify(updated));
    document.getElementById('profile-display-name').textContent = updated.name;
    toast('Profile saved!', 'success');
  } catch (err) { toast(err.message, 'error'); }
}

async function updatePassword(e) {
  e.preventDefault();
  try {
    await apiFetch('/auth/change-password', 'PUT', {
      currentPassword: document.getElementById('pw-current').value,
      newPassword: document.getElementById('pw-new').value
    });
    document.getElementById('pw-current').value = '';
    document.getElementById('pw-new').value = '';
    toast('Password updated successfully!', 'success');
  } catch (err) { toast(err.message, 'error'); }
}

// ── Newsletter ───────────────────────────────────────────────
async function subscribeNewsletter(e) {
  e.preventDefault();
  const input = document.getElementById('newsletter-email');
  const msg = document.getElementById('newsletter-msg');
  try {
    const res = await apiFetch('/newsletter', 'POST', { email: input.value.trim() });
    msg.style.color = '#86efac';
    msg.textContent = res.message;
    input.value = '';
  } catch (err) {
    msg.style.color = '#fca5a5';
    msg.textContent = err.message;
  }
}

// ── Admin Dashboard ──────────────────────────────────────────
function switchAdminTab(tab) {
  ['overview', 'products', 'categories', 'orders', 'users'].forEach(t => {
    const panel = document.getElementById(`admin-tab-${t}`);
    if (panel) panel.style.display = t === tab ? '' : 'none';
  });
  document.querySelectorAll('.admin-nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.adminTab === tab);
  });

  if (tab === 'overview') loadAdminOverview();
  if (tab === 'products') loadAdminProducts();
  if (tab === 'categories') loadAdminCategories();
  if (tab === 'orders') loadAdminOrders();
  if (tab === 'users') loadAdminUsers();
}

async function loadAdminOverview() {
  try {
    const s = await apiFetch('/admin/stats');
    document.getElementById('admin-kpis').innerHTML = `
      <div class="kpi-card"><span>Total Revenue</span><strong>${money(s.totalRevenue)}</strong><small>Avg order ${money(s.avgOrderValue)}</small></div>
      <div class="kpi-card"><span>Total Orders</span><strong>${s.totalOrders}</strong><small>${s.statusCounts.pending || 0} pending</small></div>
      <div class="kpi-card"><span>Products</span><strong>${s.totalProducts}</strong><small style="color:${s.lowStockProducts || s.outOfStockProducts ? 'var(--warning)' : 'var(--success)'}">${s.lowStockProducts} low • ${s.outOfStockProducts} out</small></div>
      <div class="kpi-card"><span>Registered Users</span><strong>${s.totalUsers}</strong><small>${s.newsletterCount || 0} subscribers</small></div>
    `;

    // 7-day revenue bar chart
    const maxRev = Math.max(10, ...s.revenueTrend.map(d => d.revenue));
    document.getElementById('admin-revenue-chart').innerHTML = s.revenueTrend.map(d => {
      const hPct = Math.max(3, Math.round((d.revenue / maxRev) * 100));
      return `<div class="chart-bar-col">
        <div class="chart-bar-val">${d.revenue > 0 ? `$${Math.round(d.revenue)}` : '$0'}</div>
        <div class="chart-bar" style="height:${hPct}%" title="${d.date}: ${money(d.revenue)} (${d.orders} orders)"></div>
        <div class="chart-bar-lbl">${esc(d.label)}</div>
      </div>`;
    }).join('');

    // Status breakdown
    document.getElementById('admin-status-breakdown').innerHTML = Object.entries(s.statusCounts).map(([st, cnt]) => `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="status-badge status-${esc(st)}">${esc(st)}</span>
        <strong>${cnt}</strong>
      </div>`).join('');

    // Recent orders
    const rOrders = s.recentOrders || [];
    document.getElementById('admin-recent-orders').innerHTML = rOrders.length
      ? `<table class="data-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            ${rOrders.map(o => `<tr>
              <td><strong>${esc(o.orderNumber || o._id.slice(-6))}</strong></td>
              <td>${esc(o.user?.name || 'Deleted User')}</td>
              <td>${new Date(o.createdAt).toLocaleDateString()}</td>
              <td><strong>${money(o.total)}</strong></td>
              <td><span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>`
      : '<p style="color:var(--muted)">No orders yet.</p>';
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadAdminProducts() {
  try {
    await loadCategories();
    const res = await apiFetch('/products?limit=100&includeInactive=true');
    adminProductsCache = res.products || [];
    renderAdminProductsTable();
  } catch (err) { toast(err.message, 'error'); }
}

function renderAdminProductsTable() {
  const q = (document.getElementById('admin-prod-search')?.value || '').trim().toLowerCase();
  const list = q
    ? adminProductsCache.filter(p => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q))
    : adminProductsCache;

  const wrap = document.getElementById('admin-products-table');
  if (!wrap) return;
  wrap.innerHTML = list.length
    ? `<table class="data-table">
        <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Sold</th><th>Actions</th></tr></thead>
        <tbody>
          ${list.map(p => `<tr>
            <td><div style="display:flex;align-items:center;gap:0.7rem">
              <img class="table-thumb" src="${esc(p.image || PLACEHOLDER_IMG)}" alt="" onerror="this.src='${PLACEHOLDER_IMG}'" />
              <div><strong>${esc(p.name)}</strong><div style="font-size:0.75rem;color:var(--muted)">${esc(p.brand || '')}</div></div>
            </div></td>
            <td>${esc(p.category)}</td>
            <td><strong>${money(p.price)}</strong>${p.compareAtPrice ? `<br/><small style="color:var(--muted);text-decoration:line-through">${money(p.compareAtPrice)}</small>` : ''}</td>
            <td><span class="pill ${p.stock === 0 ? 'pill-out' : p.stock <= 5 ? 'pill-low' : 'stock-in'}">${p.stock}</span></td>
            <td>${p.soldCount || 0}</td>
            <td><div style="display:flex;gap:0.4rem">
              <button class="btn btn-outline btn-sm" onclick="editAdminProduct('${esc(p._id)}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="deleteAdminProduct('${esc(p._id)}')">Delete</button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table>`
    : '<p style="color:var(--muted)">No products match your search.</p>';
}

function editAdminProduct(id) {
  const p = adminProductsCache.find(x => x._id === id);
  if (!p) return;
  document.getElementById('admin-prod-form-title').textContent = `Edit Product: ${p.name}`;
  document.getElementById('ap-id').value = p._id;
  document.getElementById('ap-name').value = p.name || '';
  document.getElementById('ap-category').value = p.category || '';
  document.getElementById('ap-brand').value = p.brand || '';
  document.getElementById('ap-sku').value = p.sku || '';
  document.getElementById('ap-price').value = p.price;
  document.getElementById('ap-compare').value = p.compareAtPrice ?? '';
  document.getElementById('ap-stock').value = p.stock;
  document.getElementById('ap-tags').value = (p.tags || []).join(', ');
  document.getElementById('ap-image').value = p.image || '';
  document.getElementById('ap-desc').value = p.description || '';
  document.getElementById('ap-featured').checked = !!p.isFeatured;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetAdminProductForm() {
  document.getElementById('admin-prod-form-title').textContent = 'Add New Product';
  document.getElementById('ap-id').value = '';
  document.getElementById('admin-product-form').reset();
}

async function saveAdminProduct(e) {
  e.preventDefault();
  const id = document.getElementById('ap-id').value;
  const body = {
    name: document.getElementById('ap-name').value.trim(),
    category: document.getElementById('ap-category').value.trim(),
    brand: document.getElementById('ap-brand').value.trim() || 'ShopEase',
    sku: document.getElementById('ap-sku').value.trim(),
    price: parseFloat(document.getElementById('ap-price').value),
    compareAtPrice: document.getElementById('ap-compare').value ? parseFloat(document.getElementById('ap-compare').value) : null,
    stock: parseInt(document.getElementById('ap-stock').value, 10),
    tags: document.getElementById('ap-tags').value,
    image: document.getElementById('ap-image').value.trim(),
    description: document.getElementById('ap-desc').value.trim(),
    isFeatured: document.getElementById('ap-featured').checked
  };
  try {
    await apiFetch(id ? `/products/${id}` : '/products', id ? 'PUT' : 'POST', body);
    toast(id ? 'Product updated!' : 'Product created!', 'success');
    resetAdminProductForm();
    loadAdminProducts();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteAdminProduct(id) {
  if (!confirm('Permanently delete this product?')) return;
  try {
    await apiFetch(`/products/${id}`, 'DELETE');
    toast('Product deleted.');
    loadAdminProducts();
  } catch (err) { toast(err.message, 'error'); }
}

async function loadAdminCategories() {
  try {
    await loadCategories();
    document.getElementById('admin-categories-table').innerHTML = categoriesCache.length
      ? `<table class="data-table">
          <thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Actions</th></tr></thead>
          <tbody>
            ${categoriesCache.map(c => `<tr>
              <td><div style="display:flex;align-items:center;gap:0.65rem">
                <img class="table-thumb" src="${esc(c.image || PLACEHOLDER_IMG)}" alt="" onerror="this.src='${PLACEHOLDER_IMG}'" />
                <strong>${esc(c.name)}</strong>
              </div></td>
              <td><code>${esc(c.slug)}</code></td>
              <td>${c.productCount || 0}</td>
              <td><button class="btn btn-danger btn-sm" onclick="deleteAdminCategory('${esc(c._id)}')">Delete</button></td>
            </tr>`).join('')}
          </tbody>
        </table>`
      : '<p style="color:var(--muted)">No categories created yet.</p>';
  } catch (err) { toast(err.message, 'error'); }
}

async function saveAdminCategory(e) {
  e.preventDefault();
  try {
    await apiFetch('/categories', 'POST', {
      name: document.getElementById('ac-name').value.trim(),
      image: document.getElementById('ac-image').value.trim(),
      description: document.getElementById('ac-desc').value.trim()
    });
    document.getElementById('admin-cat-form').reset();
    toast('Category created!', 'success');
    loadAdminCategories();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteAdminCategory(id) {
  if (!confirm('Delete this category?')) return;
  try {
    await apiFetch(`/categories/${id}`, 'DELETE');
    toast('Category deleted.');
    loadAdminCategories();
  } catch (err) { toast(err.message, 'error'); }
}

async function loadAdminOrders() {
  const status = document.getElementById('admin-order-filter')?.value || '';
  try {
    adminOrdersCache = await apiFetch('/orders' + (status ? `?status=${encodeURIComponent(status)}` : ''));
    document.getElementById('admin-orders-table').innerHTML = adminOrdersCache.length
      ? `<table class="data-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${adminOrdersCache.map(o => `<tr>
              <td><strong>${esc(o.orderNumber || o._id.slice(-6))}</strong><br/><small style="color:var(--muted)">${new Date(o.createdAt).toLocaleDateString()}</small></td>
              <td>${esc(o.user?.name || 'Deleted User')}<br/><small style="color:var(--muted)">${esc(o.user?.email || '')}</small></td>
              <td><strong>${money(o.total)}</strong></td>
              <td><span class="status-badge status-${esc(o.paymentStatus)}">${esc(o.paymentStatus)}</span></td>
              <td>
                <select style="width:auto;min-width:130px;padding:0.35rem 0.6rem" onchange="updateAdminOrderStatus('${esc(o._id)}', this.value)">
                  ${['pending', 'processing', 'shipped', 'delivered', 'cancelled'].map(s =>
                    `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </td>
              <td><button class="btn btn-outline btn-sm" onclick="openOrderModal('${esc(o._id)}')">Details</button></td>
            </tr>`).join('')}
          </tbody>
        </table>`
      : '<p style="color:var(--muted)">No orders found.</p>';
  } catch (err) { toast(err.message, 'error'); }
}

async function updateAdminOrderStatus(orderId, status) {
  try {
    await apiFetch(`/orders/${orderId}/status`, 'PUT', { status });
    toast(`Order updated to ${status}`, 'success');
    loadAdminOrders();
  } catch (err) { toast(err.message, 'error'); }
}

async function loadAdminUsers() {
  try {
    const users = await apiFetch('/admin/users');
    document.getElementById('admin-users-table').innerHTML = `
      <table class="data-table">
        <thead><tr><th>User</th><th>Role</th><th>Orders</th><th>Total Spent</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${users.map(u => `<tr>
            <td><strong>${esc(u.name)}</strong><br/><small style="color:var(--muted)">${esc(u.email)}</small></td>
            <td><span class="status-badge ${u.role === 'admin' ? 'status-processing' : 'status-delivered'}">${esc(u.role)}</span></td>
            <td>${u.orderCount || 0}</td>
            <td><strong>${money(u.totalSpent)}</strong></td>
            <td>${u.isActive ? '<span style="color:var(--success);font-weight:600">Active</span>' : '<span style="color:var(--danger);font-weight:600">Disabled</span>'}</td>
            <td><div style="display:flex;gap:0.4rem">
              <button class="btn btn-outline btn-sm" onclick="toggleUserRole('${esc(u._id)}', '${u.role === 'admin' ? 'user' : 'admin'}')">
                Make ${u.role === 'admin' ? 'User' : 'Admin'}
              </button>
              <button class="btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-primary'}" onclick="toggleUserActive('${esc(u._id)}', ${!u.isActive})">
                ${u.isActive ? 'Disable' : 'Enable'}
              </button>
            </div></td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } catch (err) { toast(err.message, 'error'); }
}

async function toggleUserRole(id, role) {
  try {
    await apiFetch(`/admin/users/${id}`, 'PUT', { role });
    toast('User role updated.', 'success');
    loadAdminUsers();
  } catch (err) { toast(err.message, 'error'); }
}

async function toggleUserActive(id, isActive) {
  try {
    await apiFetch(`/admin/users/${id}`, 'PUT', { isActive });
    toast(isActive ? 'User enabled.' : 'User disabled.', 'success');
    loadAdminUsers();
  } catch (err) { toast(err.message, 'error'); }
}

// ── Scroll-Reveal & Sticky Navbar Polish ─────────────────────
let revealObserver = null;
function initScrollReveal() {
  const targets = document.querySelectorAll(
    '#page-home .trust-item, #page-home .section-header, #page-home .category-card, ' +
    '#page-home .promo-banner, #page-home .testimonial-card, #page-home .newsletter-box, ' +
    '#page-home .product-card'
  );
  if (!('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('is-visible'));
    return;
  }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
  }
  targets.forEach((el, idx) => {
    if (!el.classList.contains('is-visible')) {
      el.classList.add('reveal');
      el.style.setProperty('--reveal-delay', `${(idx % 4) * 0.06}s`);
      revealObserver.observe(el);
    }
  });
}

window.addEventListener('scroll', () => {
  document.querySelector('.navbar')?.classList.toggle('scrolled', window.scrollY > 12);
}, { passive: true });

// ── Init ─────────────────────────────────────────────────────
updateNav();
loadHome().then(initScrollReveal);
