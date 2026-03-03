/* =====================================================
   LeaseFlow — app.js  v3.0
   ===================================================== */
'use strict';

const API = 'api/index.php';
const $ = id => document.getElementById(id);

function fmt(n) {
  return '₱' + parseFloat(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}
function timeAgo(ts) {
  const diff = Math.floor((Date.now() - new Date(ts)) / 1000);
  if (diff < 60)    return `${diff}s ago`;
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function showLoading() { $('loadingOverlay').classList.remove('hidden'); }
function hideLoading() { $('loadingOverlay').classList.add('hidden'); }

function toast(msg, type = 'info') {
  const icons = {
    success: '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>',
    error:   '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>',
    warning: '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>',
    info:    '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/></svg>',
  };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type]||icons.info}</span><span class="toast-text">${msg}</span><button class="toast-close" onclick="this.parentElement.remove()">✕</button>`;
  $('toastContainer').appendChild(el);
  setTimeout(() => { el.classList.add('toast-out'); setTimeout(() => el.remove(), 300); }, 4000);
}

async function api(action, params = {}, method = 'GET', body = null) {
  const qs   = new URLSearchParams({ action, ...params }).toString();
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API}?${qs}`, opts);
  return res.json();
}

/* ── AUTH ─────────────────────────────────────────── */
async function checkAuth() {
  const d = await api('check_auth');
  if (!d.authenticated) { showLogin(); return; }
  if (d.type === 'admin') { showAdmin(d.name); loadDashboard(); }
  else { showTenantPortal(); loadTenantPortal(); }
}
function showLogin() {
  $('loginPage').classList.remove('hidden');
  $('adminPortal').classList.add('hidden');
  $('tenantPortal').classList.add('hidden');
}
function showAdmin(name) {
  $('loginPage').classList.add('hidden');
  $('adminPortal').classList.remove('hidden');
  $('tenantPortal').classList.add('hidden');
  const n = name || 'Administrator';
  $('sbUserName').textContent    = n;
  $('sbUserInitial').textContent = n.charAt(0).toUpperCase();
}
function showTenantPortal() {
  $('loginPage').classList.add('hidden');
  $('adminPortal').classList.add('hidden');
  $('tenantPortal').classList.remove('hidden');
}
async function logout() {
  await api('logout', {}, 'POST');
  showLogin();
  toast('Logged out successfully.', 'info');
}

$('tenantLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  showLoading();
  const d = await api('login', {}, 'POST', { type: 'tenant', room: $('tRoom').value.trim(), name: $('tName').value.trim() });
  hideLoading();
  if (d.success) { showTenantPortal(); loadTenantPortal(); }
  else toast(d.message || 'Login failed.', 'error');
});

$('adminLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  showLoading();
  const d = await api('login', {}, 'POST', { type: 'admin', username: $('aUser').value.trim(), password: $('aPass').value });
  hideLoading();
  if (d.success) { showAdmin(d.name); loadDashboard(); }
  else toast(d.message || 'Login failed.', 'error');
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.login-form').forEach(f => f.classList.remove('active'));
    btn.classList.add('active');
    $(btn.dataset.tab + 'LoginForm').classList.add('active');
  });
});

/* ── TENANT PORTAL ────────────────────────────────── */
async function loadTenantPortal() {
  showLoading();
  const d = await api('get_tenant_portal');
  hideLoading();
  if (!d.success) { toast('Failed to load portal.', 'error'); return; }
  const t = d.tenant;
  $('tHeroName').innerHTML   = `<em>${t.name}</em>`;
  $('tHeroRoom').textContent = t.room;
  $('tNavName').textContent  = t.name;
  $('tBalance').textContent  = fmt(t.balance);
  $('tRent').textContent     = fmt(t.rent);
  $('tDue').textContent      = t.next_due_date || '—';
  $('tMoveIn').textContent   = fmtDate(t.move_in_date);
  $('tContact').textContent  = t.contact || '—';
  const sl  = t.status_label;
  const cls = sl === 'Paid' ? 'bc-badge-paid' : sl === 'Overdue' ? 'bc-badge-overdue' : 'bc-badge-unpaid';
  $('tStatusBadge').innerHTML = `<span class="badge ${cls}">${sl}</span>`;
  const ac   = $('tAlertCard');
  const days = parseInt(t.days_until_due);
  ac.classList.remove('hidden');
  if (parseFloat(t.balance) > 0) {
    if (days < 0) {
      ac.className = 'alert-card overdue';
      ac.querySelector('.alert-card-title').textContent = 'Payment Overdue!';
      ac.querySelector('.alert-card-msg').textContent   = `Your balance of ${fmt(t.balance)} is ${Math.abs(days)} day(s) overdue.`;
    } else if (days <= 3) {
      ac.className = 'alert-card warning';
      ac.querySelector('.alert-card-title').textContent = 'Payment Due Soon';
      ac.querySelector('.alert-card-msg').textContent   = `Due in ${days} day(s) — ${t.next_due_date}. Balance: ${fmt(t.balance)}.`;
    } else {
      ac.className = 'alert-card ok';
      ac.querySelector('.alert-card-title').textContent = 'Balance Pending';
      ac.querySelector('.alert-card-msg').textContent   = `Next due: ${t.next_due_date} (${days} days). Balance: ${fmt(t.balance)}.`;
    }
  } else {
    ac.className = 'alert-card ok';
    ac.querySelector('.alert-card-title').textContent = 'All Paid Up!';
    ac.querySelector('.alert-card-msg').textContent   = `No outstanding balance. Next due: ${t.next_due_date}.`;
  }
  const hist = $('tPayHistory');
  if (!d.payments || !d.payments.length) {
    hist.innerHTML = `<div class="empty-state"><svg viewBox="0 0 20 20" fill="currentColor" style="width:40px;height:40px"><path fill-rule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/></svg>No payment records yet.</div>`;
  } else {
    hist.innerHTML = d.payments.map(p => `
      <div class="pay-hist-item">
        <div><div class="phi-amount">${fmt(p.amount)}</div><div class="phi-date">${fmtDate(p.payment_date)}</div></div>
        <div style="text-align:right">
          <div class="phi-method">${p.method}</div>
          <div class="phi-src">${p.recorded_by === 'tenant' ? 'Self-paid' : 'Admin'}</div>
          ${p.notes ? `<div style="font-size:.75rem;color:var(--ink-4);margin-top:2px">${p.notes}</div>` : ''}
        </div>
      </div>`).join('');
  }
}

$('tenantPayForm').addEventListener('submit', async e => {
  e.preventDefault();
  showLoading();
  const d = await api('tenant_payment', {}, 'POST', { amount: $('tPayAmount').value, method: $('tPayMethod').value, notes: $('tPayNotes').value });
  hideLoading();
  if (d.success) { toast('Payment submitted!', 'success'); $('tPayAmount').value = ''; $('tPayNotes').value = ''; loadTenantPortal(); }
  else toast(d.message || 'Payment failed.', 'error');
});

/* ── ADMIN NAVIGATION ─────────────────────────────── */
const pageTitles = { dashboard: 'Dashboard', tenants: 'Tenants', payments: 'Payments', reports: 'Reports' };

function goPage(page) {
  document.querySelectorAll('.admin-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  $(`${page}Page`).classList.add('active');
  document.querySelector(`.nav-item[data-page="${page}"]`).classList.add('active');
  $('pageTitle').textContent = pageTitles[page] || page;
  $('topbarSearch').style.display = page === 'tenants' ? '' : 'none';
  if (page === 'dashboard') loadDashboard();
  if (page === 'tenants')   loadTenants();
  if (page === 'payments')  loadPayments();
  if (page === 'reports')   loadReports();
  $('sidebar').classList.remove('open');
  $('sidebarOverlay').classList.remove('show');
}

document.querySelectorAll('.nav-item[data-page]').forEach(btn => btn.addEventListener('click', () => goPage(btn.dataset.page)));
$('mobMenuBtn').addEventListener('click', () => { $('sidebar').classList.toggle('open'); $('sidebarOverlay').classList.toggle('show'); });
$('sidebarOverlay').addEventListener('click', () => { $('sidebar').classList.remove('open'); $('sidebarOverlay').classList.remove('show'); });

/* ── DASHBOARD ────────────────────────────────────── */
async function loadDashboard() {
  showLoading();
  const d = await api('get_dashboard');
  hideLoading();
  if (!d.success) return;
  const s = d.stats;
  $('sTotalTenants').textContent = s.total || 0;
  $('sNewMonth').textContent     = `+${s.new_this_month || 0} this month`;
  const total = parseInt(s.total) || 0;
  const paid  = parseInt(s.paid)  || 0;
  const pct   = total > 0 ? Math.round(paid / total * 100) : 0;
  $('sPaidCount').textContent   = paid;
  $('sOccupancy').textContent   = `${pct}% paid this cycle`;
  $('sMonthly').innerHTML       = fmt(s.monthly_income);
  $('sUnpaid').innerHTML        = fmt(s.total_unpaid);
  $('sUnpaidCount').textContent = `${parseInt(s.unpaid) || 0} pending`;
  $('tenantNavCount').textContent = s.total || 0;
  d.overdue && d.overdue.length > 0 ? $('bellDot').classList.remove('hidden') : $('bellDot').classList.add('hidden');

  const tbody = $('recentTenantsTbody');
  if (!d.recent || !d.recent.length) {
    tbody.innerHTML = `<tr><td colspan="3" class="empty-cell">No tenants yet.</td></tr>`;
  } else {
    tbody.innerHTML = d.recent.map(t => {
      const sl = t.status_label;
      const bc = sl === 'Paid' ? 'badge-paid' : sl === 'Overdue' ? 'badge-overdue' : 'badge-unpaid';
      return `<tr><td><div style="font-weight:600">${t.name}</div></td><td><span style="background:var(--accent-bg);color:var(--accent);padding:2px 10px;border-radius:20px;font-size:.78rem;font-weight:700">Room ${t.room}</span></td><td><span class="badge ${bc}">${sl}</span></td></tr>`;
    }).join('');
  }

  const alertsWrap = $('alertsWrap');
  const alerts = [
    ...(d.overdue  || []).map(t => ({ ...t, atype: 'overdue' })),
    ...(d.upcoming || []).map(t => ({ ...t, atype: 'upcoming' })),
  ];
  if (!alerts.length) {
    alertsWrap.innerHTML = `<div class="empty-state"><svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>No alerts — all up to date!</div>`;
  } else {
    alertsWrap.innerHTML = alerts.map(t => {
      const isOver = t.atype === 'overdue';
      const sub    = isOver ? `Overdue by ${Math.abs(t.days)} day(s) · ${fmt(t.balance)}` : `Due in ${t.days} day(s) · ${fmt(t.balance)}`;
      return `<div class="alert-list-item"><div class="ali-dot ${isOver ? 'red' : 'amber'}"></div><div><div class="ali-name">${t.name} <span style="font-size:.75rem;color:var(--ink-3)">· Room ${t.room}</span></div><div class="ali-sub">${sub}</div></div></div>`;
    }).join('');
  }

  const actWrap = $('activityWrap');
  if (!d.activity || !d.activity.length) {
    actWrap.innerHTML = `<div class="empty-state"><svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clip-rule="evenodd"/></svg>No recent activity yet.</div>`;
  } else {
    const iconMap = {
      payment:        `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4z"/><path fill-rule="evenodd" d="M18 9H2v5a2 2 0 002 2h12a2 2 0 002-2V9zM4 13a1 1 0 011-1h1a1 1 0 110 2H5a1 1 0 01-1-1zm5-1a1 1 0 100 2h1a1 1 0 100-2H9z" clip-rule="evenodd"/></svg>`,
      tenant_added:   `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"/></svg>`,
      tenant_updated: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>`,
      tenant_deleted: `<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`,
      login:          `<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 3a1 1 0 011 1v12a1 1 0 11-2 0V4a1 1 0 011-1zm7.707 3.293a1 1 0 010 1.414L9.414 9H17a1 1 0 110 2H9.414l1.293 1.293a1 1 0 01-1.414 1.414l-3-3a1 1 0 010-1.414l3-3a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>`,
      billing:        `<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd"/></svg>`,
    };
    const colorMap = { payment:'var(--green)', tenant_added:'var(--accent)', tenant_updated:'var(--amber)', tenant_deleted:'var(--red)', login:'var(--ink-3)', billing:'var(--blue)' };
    const labelMap = { payment:'Payment Received', tenant_added:'Tenant Added', tenant_updated:'Tenant Updated', tenant_deleted:'Tenant Removed', login:'Admin Login', billing:'Monthly Billing' };
    actWrap.innerHTML = d.activity.map(a => {
      const icon  = iconMap[a.type]  || iconMap.login;
      const color = colorMap[a.type] || 'var(--accent)';
      const label = labelMap[a.type] || a.type;
      const amtHtml = a.amount ? `<span style="font-weight:700;color:var(--green);margin-left:6px">${fmt(a.amount)}</span>` : '';
      return `<div class="activity-item"><div class="act-icon" style="background:${color}18;color:${color}">${icon}</div><div class="act-text"><span style="font-weight:600;color:var(--ink)">${label}</span><span style="color:var(--ink-3)"> — ${a.description}</span>${amtHtml}</div><div class="act-time">${timeAgo(a.created_at)}</div></div>`;
    }).join('');
  }
}
$('alertBell').addEventListener('click', () => goPage('reports'));

/* ── TENANTS ──────────────────────────────────────── */
let allTenants = [];

async function loadTenants() {
  showLoading();
  const p = {
    search:   $('searchInput')?.value.trim() || '',
    filter:   $('statusFilter')?.value || 'all',
    sort:     $('sortFilter')?.value   || 'name',
    min_rent: $('fMinRent')?.value     || '0',
    max_rent: $('fMaxRent')?.value     || '0',
    due_from: $('fDueFrom')?.value     || '0',
    due_to:   $('fDueTo')?.value       || '0',
  };
  const d = await api('get_tenants', p);
  hideLoading();
  if (!d.success) { toast('Failed to load tenants.', 'error'); return; }
  allTenants = d.tenants || [];
  $('tenantResultCount').textContent = `${d.total} tenant(s)`;
  $('tenantNavCount').textContent    = d.total;
  const grid = $('tenantsGrid');
  if (!allTenants.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"/></svg>No tenants found.</div>`;
    return;
  }
  grid.innerHTML = allTenants.map(renderTenantCard).join('');
}

function renderTenantCard(t) {
  const sl     = t.status_label;
  const days   = parseInt(t.days_until_due);
  const isOver = sl === 'Overdue';
  const isUp   = !isOver && days >= 0 && days <= 3 && parseFloat(t.balance) > 0;
  const cls    = 'tenant-card' + (isOver ? ' is-overdue' : isUp ? ' is-upcoming' : '');
  const alertHtml = isOver
    ? `<div class="tc-alert red"><svg viewBox="0 0 20 20" fill="currentColor" style="width:13px;height:13px"><path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>Overdue by ${Math.abs(days)} day(s)</div>`
    : isUp
    ? `<div class="tc-alert amber"><svg viewBox="0 0 20 20" fill="currentColor" style="width:13px;height:13px"><path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd"/></svg>Due in ${days} day(s)</div>`
    : '';
  const bc = sl === 'Paid' ? 'badge-paid' : sl === 'Overdue' ? 'badge-overdue' : 'badge-unpaid';
  return `<div class="${cls}">
    <div class="tc-top">
      <div><div class="tc-name">${t.name}</div><div class="tc-contact">${t.contact || 'No contact'}</div></div>
      <span class="tc-room-pill">Room ${t.room}</span>
    </div>
    ${alertHtml}
    <div class="tc-meta">
      <div><div class="mi-lbl">Monthly Rent</div><div class="mi-val">${fmt(t.rent)}</div></div>
      <div><div class="mi-lbl">Balance</div><div class="mi-val" style="color:${parseFloat(t.balance)>0?'var(--red)':'var(--green)'}">${fmt(t.balance)}</div></div>
      <div><div class="mi-lbl">Due Day</div><div class="mi-val">Day ${t.due_day}</div></div>
      <div><div class="mi-lbl">Next Due</div><div class="mi-val" style="font-size:.82rem">${t.next_due_date}</div></div>
    </div>
    <div class="tc-actions">
      <span class="badge ${bc}">${sl}</span>
      <button class="btn btn-outline btn-sm" onclick="openTenantModal(${t.id})">Edit</button>
      <button class="btn btn-success btn-sm" onclick="openPaymentModal(${t.id})">Pay</button>
      <button class="btn btn-danger btn-sm" onclick="deleteTenant(${t.id},'${t.name.replace(/'/g,"\\'")}')">Remove</button>
    </div>
  </div>`;
}

let searchDebounce;
$('searchInput').addEventListener('input', () => { clearTimeout(searchDebounce); searchDebounce = setTimeout(loadTenants, 350); });
$('statusFilter').addEventListener('change', loadTenants);
$('sortFilter').addEventListener('change', loadTenants);
$('advFilterBtn').addEventListener('click', () => $('advFilterPanel').classList.toggle('hidden'));
$('applyAdvFilters').addEventListener('click', loadTenants);
$('clearAdvFilters').addEventListener('click', () => { ['fMinRent','fMaxRent','fDueFrom','fDueTo'].forEach(id => $(id).value = ''); loadTenants(); });

function openTenantModal(id = null) {
  $('tenantModal').classList.remove('hidden');
  const sel = $('tFormDueDay');
  sel.innerHTML = '<option value="">Select day</option>' + Array.from({length:28}, (_,i) => `<option value="${i+1}">${i+1}</option>`).join('');
  if (id) {
    const t = allTenants.find(x => x.id == id);
    $('tenantModalTitle').textContent = 'Edit Tenant';
    $('tFormSubmit').textContent      = 'Update Tenant';
    if (t) { $('tFormId').value=t.id; $('tFormName').value=t.name; $('tFormRoom').value=t.room; $('tFormContact').value=t.contact||''; $('tFormEmail').value=t.email||''; $('tFormRent').value=t.rent; $('tFormDueDay').value=t.due_day; $('tFormMoveIn').value=t.move_in_date; $('tFormNotes').value=t.notes||''; }
  } else {
    $('tenantModalTitle').textContent = 'Add Tenant';
    $('tFormSubmit').textContent      = 'Add Tenant';
    ['tFormId','tFormName','tFormRoom','tFormContact','tFormEmail','tFormRent','tFormNotes'].forEach(id => $(id).value = '');
    $('tFormDueDay').value = '';
    $('tFormMoveIn').value = new Date().toISOString().split('T')[0];
  }
}
function closeTenantModal() { $('tenantModal').classList.add('hidden'); }

$('tenantForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id   = $('tFormId').value;
  const body = { name:$('tFormName').value, room:$('tFormRoom').value, contact:$('tFormContact').value, email:$('tFormEmail').value, rent:$('tFormRent').value, due_day:$('tFormDueDay').value, move_in_date:$('tFormMoveIn').value, notes:$('tFormNotes').value };
  if (id) body.id = id;
  showLoading();
  const d = await api(id ? 'update_tenant' : 'add_tenant', {}, 'POST', body);
  hideLoading();
  if (d.success) { toast(d.message, 'success'); closeTenantModal(); loadTenants(); loadDashboard(); }
  else toast(d.message || 'Failed.', 'error');
});

async function deleteTenant(id, name) {
  if (!confirm(`Remove tenant "${name}"? This cannot be undone.`)) return;
  showLoading();
  const d = await api('delete_tenant', { id });
  hideLoading();
  if (d.success) { toast(d.message, 'success'); loadTenants(); loadDashboard(); }
  else toast(d.error || 'Failed.', 'error');
}

/* ── PAYMENTS ─────────────────────────────────────── */
async function loadPayments() {
  showLoading();
  // ✅ Now sends search param alongside month filter
  const d = await api('get_payments', {
    month:  $('monthFilter').value.trim()    || '',
    search: $('paySearchInput')?.value.trim() || '',
  });
  hideLoading();
  if (!d.success) { toast('Failed to load payments.', 'error'); return; }
  const { payments, totals } = d;
  $('payTotalAmount').innerHTML  = fmt(totals.amount);
  $('payTotalCount').textContent = totals.count;
  $('payMethodSummary').innerHTML = Object.entries(totals.by_method || {}).map(([m, v]) => `<span class="method-chip">${m}: <strong>${fmt(v)}</strong></span>`).join('');
  const tbody = $('paymentsTbody');
  if (!payments || !payments.length) { tbody.innerHTML = `<tr><td colspan="8" class="empty-cell">No records found.</td></tr>`; return; }
  tbody.innerHTML = payments.map(p => {
    const days = p.days_until_due;
    let dbadge = '';
    if (days !== null && parseFloat(p.current_balance) > 0) {
      const dc = days < 0 ? 'overdue' : days <= 3 ? 'soon' : 'ok';
      const dl = days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `${days}d left`;
      dbadge = `<span class="deadline-badge ${dc}">${dl}</span>`;
    }
    return `<tr>
      <td>${fmtDate(p.payment_date)}</td>
      <td><strong>${p.tenant_name}</strong></td>
      <td>${p.room}</td>
      <td style="font-weight:700;color:var(--green)">${fmt(p.amount)}</td>
      <td>${p.method}</td>
      <td><div class="deadline-cell">${dbadge}<span class="deadline-date">${p.next_due_date||''}</span></div></td>
      <td><span class="phi-src">${p.recorded_by === 'tenant' ? 'Tenant' : 'Admin'}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="viewReceipt(${p.id})">Receipt</button></td>
    </tr>`;
  }).join('');
}

// ✅ Listeners for both month filter and payment search
$('monthFilter').addEventListener('change', loadPayments);
let paySearchDebounce;
$('paySearchInput').addEventListener('input', () => {
  clearTimeout(paySearchDebounce);
  paySearchDebounce = setTimeout(loadPayments, 350);
});

async function openPaymentModal(tid = null) {
  $('paymentModal').classList.remove('hidden');
  $('pDate').value = new Date().toISOString().split('T')[0];
  $('pAmount').value = ''; $('pNotes').value = '';
  showLoading();
  const d = await api('get_tenants', { filter: 'unpaid' });
  hideLoading();
  const sel = $('pTenantSelect');
  sel.innerHTML = '<option value="">— Select tenant —</option>' + (d.tenants || []).map(t => `<option value="${t.id}" data-balance="${t.balance}" data-room="${t.room}" data-name="${t.name}" data-due="${t.next_due_date}">${t.name} (Room ${t.room}) — ${fmt(t.balance)}</option>`).join('');
  if (tid) { sel.value = tid; updatePaymentInfo(); } else $('pInfoBox').style.display = 'none';
}
function closePaymentModal() { $('paymentModal').classList.add('hidden'); }
function updatePaymentInfo() {
  const opt = $('pTenantSelect').options[$('pTenantSelect').selectedIndex];
  if (!opt || !opt.value) { $('pInfoBox').style.display = 'none'; return; }
  $('pInfoBox').style.display = '';
  $('pInfoName').textContent    = opt.dataset.name;
  $('pInfoRoom').textContent    = 'Room ' + opt.dataset.room;
  $('pInfoBalance').textContent = fmt(opt.dataset.balance);
  $('pInfoDue').textContent     = opt.dataset.due || '—';
}
$('pTenantSelect').addEventListener('change', updatePaymentInfo);

$('paymentForm').addEventListener('submit', async e => {
  e.preventDefault();
  const tid = $('pTenantSelect').value;
  if (!tid) { toast('Please select a tenant.', 'warning'); return; }
  showLoading();
  const d = await api('add_payment', {}, 'POST', { tenant_id:tid, amount:$('pAmount').value, payment_date:$('pDate').value, method:$('pMethod').value, notes:$('pNotes').value });
  hideLoading();
  if (d.success) { toast(d.message, 'success'); closePaymentModal(); loadPayments(); loadDashboard(); }
  else toast(d.message || 'Failed.', 'error');
});

async function viewReceipt(id) {
  showLoading();
  const d = await api('get_receipt', { id });
  hideLoading();
  if (!d.success) { toast('Receipt not found.', 'error'); return; }
  const p = d.payment;
  const win = window.open('', '_blank', 'width=480,height=620');
  win.document.write(`<!DOCTYPE html><html><head><title>Receipt #${p.id}</title>
  <style>body{font-family:'Segoe UI',sans-serif;padding:40px;max-width:420px;margin:auto}h2{color:#1d4ed8;margin-bottom:4px}.sub{color:#6b7280;font-size:.82rem;margin-bottom:20px}table{width:100%;border-collapse:collapse}td{padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:.9rem}.val{text-align:right;font-weight:600}.big{color:#1d4ed8;font-size:1.1rem}.foot{margin-top:24px;text-align:center;color:#9ca3af;font-size:.78rem}</style></head>
  <body><h2>&#8369; Payment Receipt</h2><div class="sub">LeaseFlow · ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})}</div>
  <table>
    <tr><td>Receipt #</td><td class="val">#${p.id}</td></tr>
    <tr><td>Tenant</td><td class="val">${p.tenant_name}</td></tr>
    <tr><td>Room</td><td class="val">Room ${p.room}</td></tr>
    <tr><td>Date</td><td class="val">${fmtDate(p.payment_date)}</td></tr>
    <tr><td>Method</td><td class="val">${p.method}</td></tr>
    <tr><td>Amount Paid</td><td class="val big">${fmt(p.amount)}</td></tr>
    <tr><td>Remaining Balance</td><td class="val">${fmt(p.current_balance)}</td></tr>
    ${p.notes ? `<tr><td>Notes</td><td class="val">${p.notes}</td></tr>` : ''}
  </table>
  <div class="foot">Thank you for your payment!</div>
  <script>window.print();<\/script></body></html>`);
}

async function runMonthlyBilling() {
  if (!confirm("Run monthly billing? This adds one month's rent to all active tenants.")) return;
  showLoading();
  const d = await api('run_monthly_billing', {}, 'POST');
  hideLoading();
  if (d.success) { toast(d.message, 'success'); loadTenants(); loadDashboard(); }
  else toast(d.message || 'Billing failed.', 'error');
}

function exportCSV() {
  const rows = [['Date','Tenant','Room','Amount','Method','Source']];
  document.querySelectorAll('#paymentsTbody tr').forEach(tr => {
    const tds = tr.querySelectorAll('td');
    if (tds.length < 7) return;
    rows.push([tds[0],tds[1],tds[2],tds[3],tds[4],tds[6]].map(td => td.textContent.trim()));
  });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([rows.map(r=>r.map(c=>`"${c}"`).join(',')).join('\n')],{type:'text/csv'})),
    download: `leaseflow-${new Date().toISOString().split('T')[0]}.csv`
  });
  a.click();
}

/* ── REPORTS ──────────────────────────────────────── */
async function loadReports() {
  showLoading();
  const d = await api('get_reports');
  hideLoading();
  if (!d.success) { toast('Failed to load reports.', 'error'); return; }
  const f    = d.financial;
  const exp  = parseFloat(f.expected)  || 0;
  const coll = parseFloat(f.collected) || 0;
  const pend = parseFloat(f.pending)   || 0;
  const rate = exp > 0 ? Math.round(coll / exp * 100) : 0;
  $('rExpected').innerHTML  = fmt(exp);
  $('rCollected').innerHTML = fmt(coll);
  $('rPending').innerHTML   = fmt(pend);
  $('rRate').textContent    = `${rate}%`;
  const o = d.occupancy;
  $('rPaidCount').textContent    = o.paid;
  $('rUnpaidCount').textContent  = o.unpaid;
  $('rOverdueCount').textContent = o.overdue;

  const maxM = Math.max(...(d.by_method||[]).map(m => parseFloat(m.total)), 1);
  $('methodsWrap').innerHTML = (d.by_method||[]).map(m => {
    const pct = Math.round(parseFloat(m.total) / maxM * 100);
    return `<div class="method-row"><div class="method-name">${m.method}</div><div class="method-bar-wrap"><div class="method-bar-fill" style="width:${pct}%"></div></div><div class="method-total">${fmt(m.total)}</div></div>`;
  }).join('') || '<div style="padding:16px 18px;color:var(--ink-4);font-size:.875rem">No data yet.</div>';

  const maxT = Math.max(...(d.top_tenants||[]).map(t => parseFloat(t.total_paid)), 1);
  $('topTenantsWrap').innerHTML = (d.top_tenants||[]).map((t, i) => {
    const pct = Math.round(parseFloat(t.total_paid) / maxT * 100);
    return `<div class="top-tenant"><div class="tt-rank">#${i+1}</div><div class="tt-info"><div class="tt-name">${t.name} <span class="tt-room-tag">Room ${t.room}</span></div><div class="tt-bar-wrap"><div class="tt-bar" style="width:${pct}%"></div></div></div><div class="tt-right"><div class="tt-total">${fmt(t.total_paid)}</div><div class="tt-count">${t.payment_count} payment(s)</div></div></div>`;
  }).join('') || '<div style="padding:16px 18px;color:var(--ink-4)">No data yet.</div>';

  const months = [...(d.by_month||[])].reverse();
  const maxBar = Math.max(...months.map(m => parseFloat(m.total)), 1);
  $('monthlyChartWrap').innerHTML = months.length
    ? `<div class="bar-chart">${months.map(m => { const h = Math.max(Math.round(parseFloat(m.total)/maxBar*100),3); return `<div class="bar-col"><div class="bar-val">${fmt(m.total).replace('₱','')}</div><div class="bar-fill" style="height:${h}px"></div><div class="bar-lbl">${m.month}</div></div>`; }).join('')}</div>`
    : '<div style="padding:16px;color:var(--ink-4)">No payment data yet.</div>';

  const yoyData = d.yoy.data || [];
  const maxYoy  = Math.max(...yoyData.flatMap(r => [parseFloat(r.cy), parseFloat(r.ly)]), 1);
  const MONTHS  = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  $('yoyChartWrap').innerHTML = `
    <div class="yoy-legend"><span><span class="yoy-dot" style="background:var(--accent)"></span>${d.yoy.cy}</span><span><span class="yoy-dot" style="background:#cbd5e1"></span>${d.yoy.ly}</span></div>
    <div class="yoy-chart">${yoyData.map((r,i) => { const cy=Math.max(Math.round(parseFloat(r.cy)/maxYoy*80),2); const ly=Math.max(Math.round(parseFloat(r.ly)/maxYoy*80),2); return `<div class="yoy-col"><div class="yoy-bars"><div class="yoy-bar ly" style="height:${ly}px"></div><div class="yoy-bar cy" style="height:${cy}px"></div></div><div class="yoy-lbl">${MONTHS[i]}</div></div>`; }).join('')}</div>`;
}

function exportReportPDF() { toast('Opening print dialog...', 'info'); setTimeout(() => window.print(), 300); }

/* ── INIT ─────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  $('topbarSearch').style.display = 'none';
  checkAuth();
});