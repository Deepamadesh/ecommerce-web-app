/* ═══════════════════════════════════════════════════════════
   ShopEase — Standalone Admin Portal
   ═══════════════════════════════════════════════════════════ */
'use strict';

const API = (() => {
  if (window.location.protocol === 'file:') return 'http://localhost:5000/api';
  if (window.location.port === '5000') return `${window.location.origin}/api`;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'http://localhost:5000/api';
  }
  return `${window.location.origin}/api`;
})();

const PLACEHOLDER_IMG = 'https://placehold.co/600x450/f3f1ed/64748b?text=ShopEase';

let token = localStorage.getItem('token') || null;
let currentUser = safeJSON(localStorage.getItem('user'), null);
let categoriesCache = [];
let adminProductsCache = [];
let adminOrdersCache = [];
let toastTimer = null;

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
    throw new Error('Cannot reach backend API.');
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : { message: await res.text() };

  if (res.status === 401 && token && !path.includes('/auth/login')) {
    adminLogout(false);
    toast('Session expired. Please sign in again.', 'error');
  }
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

let currentAdminTab = 'overview';

const TAB_META = {
  overview: { title: 'Dashboard Overview', subtitle: 'Store performance, sales trend, and live order status.' },
  products: { title: 'Products & Inventory', subtitle: 'Create, edit, price, and monitor stock across your catalog.' },
  categories: { title: 'Categories', subtitle: 'Organize storefront departments and product groupings.' },
  orders: { title: 'Order Management', subtitle: 'Review receipts, track fulfillment, and update order status.' },
  users: { title: 'Registered Users', subtitle: 'Manage customer accounts, roles, and access status.' }
};

// ── Auth Gate ────────────────────────────────────────────────
function showLoginScreen(message = '') {
  document.getElementById('admin-login-screen').style.display = 'grid';
  document.getElementById('admin-app').style.display = 'none';
  document.getElementById('admin-auth-msg').textContent = message;
}

function showDashboard() {
  document.getElementById('admin-login-screen').style.display = 'none';
  document.getElementById('admin-app').style.display = 'grid';
  const name = currentUser?.name || currentUser?.email || 'Administrator';
  document.getElementById('admin-user-name').textContent = name;
  const avatarEl = document.getElementById('admin-user-avatar');
  if (avatarEl) avatarEl.textContent = name.charAt(0).toUpperCase();
  switchAdminTab('overview');
}

function refreshCurrentAdminTab() {
  switchAdminTab(currentAdminTab);
}

function toggleAdminPwd(btn) {
  const input = document.getElementById('al-password');
  const isPwd = input.type === 'password';
  input.type = isPwd ? 'text' : 'password';
  btn.textContent = isPwd ? 'Hide' : 'Show';
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const msg = document.getElementById('admin-auth-msg');
  const btn = document.getElementById('al-submit');
  msg.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Signing in...';

  try {
    const data = await apiFetch('/auth/login', 'POST', {
      email: document.getElementById('al-email').value.trim(),
      password: document.getElementById('al-password').value
    });
    if (data.user?.role !== 'admin') {
      msg.textContent = 'Access denied. This account does not have administrator privileges.';
      return;
    }
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));
    toast(`Welcome back, ${currentUser.name}!`, 'success');
    showDashboard();
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In to Admin';
  }
}

function adminLogout(showToast = true) {
  token = null;
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (showToast) toast('Signed out of Admin Portal.');
  showLoginScreen();
}

async function verifySession() {
  if (!token) { showLoginScreen(); return; }
  try {
    const me = await apiFetch('/auth/me');
    if (me.role !== 'admin') {
      showLoginScreen('Your current signed-in account is not an admin. Please sign in with an admin account.');
      return;
    }
    currentUser = me;
    localStorage.setItem('user', JSON.stringify(me));
    showDashboard();
  } catch {
    showLoginScreen();
  }
}

// ── Tabs ─────────────────────────────────────────────────────
function switchAdminTab(tab) {
  currentAdminTab = tab;
  const meta = TAB_META[tab] || TAB_META.overview;
  const titleEl = document.getElementById('adm-page-title');
  const subEl = document.getElementById('adm-page-subtitle');
  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.subtitle;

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

// ── Overview ─────────────────────────────────────────────────
async function loadAdminOverview() {
  try {
    const s = await apiFetch('/admin/stats');
    document.getElementById('admin-kpis').innerHTML = `
      <div class="kpi-card"><span>Total Revenue</span><strong>${money(s.totalRevenue)}</strong><small>Avg order ${money(s.avgOrderValue)}</small></div>
      <div class="kpi-card"><span>Total Orders</span><strong>${s.totalOrders}</strong><small>${s.statusCounts.pending || 0} pending</small></div>
      <div class="kpi-card"><span>Products</span><strong>${s.totalProducts}</strong><small style="color:${s.lowStockProducts || s.outOfStockProducts ? 'var(--warning)' : 'var(--success)'}">${s.lowStockProducts} low • ${s.outOfStockProducts} out</small></div>
      <div class="kpi-card"><span>Registered Users</span><strong>${s.totalUsers}</strong><small>${s.newsletterCount || 0} subscribers</small></div>
    `;

    const maxRev = Math.max(10, ...s.revenueTrend.map(d => d.revenue));
    document.getElementById('admin-revenue-chart').innerHTML = s.revenueTrend.map(d => {
      const hPct = Math.max(3, Math.round((d.revenue / maxRev) * 100));
      return `<div class="chart-bar-col">
        <div class="chart-bar-val">${d.revenue > 0 ? `$${Math.round(d.revenue)}` : '$0'}</div>
        <div class="chart-bar" style="height:${hPct}%" title="${d.date}: ${money(d.revenue)} (${d.orders} orders)"></div>
        <div class="chart-bar-lbl">${esc(d.label)}</div>
      </div>`;
    }).join('');

    document.getElementById('admin-status-breakdown').innerHTML = Object.entries(s.statusCounts).map(([st, cnt]) => `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="status-badge status-${esc(st)}">${esc(st)}</span>
        <strong>${cnt}</strong>
      </div>`).join('');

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

// ── Categories ───────────────────────────────────────────────
async function loadCategories() {
  categoriesCache = await apiFetch('/categories');
  const datalist = document.getElementById('cat-datalist');
  if (datalist) {
    datalist.innerHTML = categoriesCache.map(c => `<option value="${esc(c.name)}"></option>`).join('');
  }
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

// ── Products ─────────────────────────────────────────────────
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

  document.getElementById('admin-products-table').innerHTML = list.length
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

// ── Orders ───────────────────────────────────────────────────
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

async function openOrderModal(orderId) {
  const modal = document.getElementById('order-modal');
  const body = document.getElementById('order-modal-body');
  modal.classList.add('open');
  body.innerHTML = '<div class="skeleton" style="height:220px"></div>';
  try {
    const o = await apiFetch(`/orders/${orderId}`);
    body.innerHTML = `
      <h2 style="margin-bottom:0.25rem">${esc(o.orderNumber)}</h2>
      <p style="font-size:0.84rem;color:var(--muted);margin-bottom:1rem">Placed ${new Date(o.createdAt).toLocaleString()} • <span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span></p>
      <div style="margin-bottom:1.25rem">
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
        ${esc(o.shippingAddress?.country || '')}
        ${o.shippingAddress?.phone ? `<br/>📞 ${esc(o.shippingAddress.phone)}` : ''}
      </div>`;
  } catch (err) {
    body.innerHTML = `<p style="color:var(--danger)">${esc(err.message)}</p>`;
  }
}

function closeOrderModal() {
  document.getElementById('order-modal')?.classList.remove('open');
}

// ── Users ────────────────────────────────────────────────────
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

// ── Init ─────────────────────────────────────────────────────
verifySession();
