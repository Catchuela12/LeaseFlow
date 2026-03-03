# RentPro v2 — Rental Management System
**PHP + MySQL + Vanilla JS**

## Quick Setup

### 1. Requirements
- PHP 7.4+ with PDO & PDO_MySQL
- MySQL 5.7+ or MariaDB 10.3+
- Web server: Apache / Nginx (or `php -S localhost:8000`)

### 2. Database Setup
```sql
-- Import the schema:
mysql -u root -p < database.sql
```
Or paste `database.sql` into phpMyAdmin.

### 3. Configure Database
Edit `includes/config.php`:
```php
define('DB_HOST', 'localhost');
define('DB_USER', 'your_db_user');
define('DB_PASS', 'your_db_password');
define('DB_NAME', 'rentpro');
```

### 4. Deploy Files
Upload all files to your web root or `public_html/rentpro/`.

### 5. Set Permissions
```bash
chmod 755 -R rentpro/
chmod 644 rentpro/includes/config.php
```

### 6. Access the App
Open `http://your-domain.com/rentpro/` in your browser.

---

## Default Login
| Role  | Username | Password  |
|-------|----------|-----------|
| Admin | `admin`  | `admin123`|

> ⚠️ **Change the admin password immediately in production!**

---

## File Structure
```
rentpro/
├── index.html          ← Main SPA frontend
├── database.sql        ← DB schema + sample data
├── css/
│   └── style.css       ← All styles
├── js/
│   └── app.js          ← Frontend JS (API calls, rendering)
├── api/
│   └── index.php       ← REST API (all endpoints)
└── includes/
    └── config.php      ← DB config, helpers, session
```

---

## API Endpoints (api/index.php?action=...)

| Action              | Method | Auth     | Description              |
|---------------------|--------|----------|--------------------------|
| `login`             | POST   | Public   | Admin or tenant login    |
| `logout`            | POST   | Any      | Destroy session          |
| `check_auth`        | GET    | Public   | Check session status     |
| `get_tenants`       | GET    | Admin    | List all tenants         |
| `add_tenant`        | POST   | Admin    | Create new tenant        |
| `update_tenant`     | POST   | Admin    | Edit tenant              |
| `delete_tenant`     | GET    | Admin    | Soft-delete tenant       |
| `get_payments`      | GET    | Auth     | Payment history          |
| `add_payment`       | POST   | Admin    | Record payment           |
| `tenant_payment`    | POST   | Tenant   | Tenant self-reports pay  |
| `get_dashboard`     | GET    | Admin    | Dashboard stats + alerts |
| `get_reports`       | GET    | Admin    | Financial reports        |
| `get_tenant_portal` | GET    | Tenant   | Tenant portal data       |

---

## Features
- ✅ Dual login: Admin & Tenant portals
- ✅ Full tenant CRUD
- ✅ Payment recording (admin + tenant self-report)
- ✅ Overdue / upcoming payment alerts
- ✅ Dashboard with live stats
- ✅ Financial reports with bar charts
- ✅ CSV export
- ✅ Activity log
- ✅ Mobile responsive
- ✅ Session-based authentication

---

## Production Checklist
- [ ] Change `DB_PASS` in `config.php`
- [ ] Change admin password in the database
- [ ] Set `error_reporting(0)` in `config.php`
- [ ] Enable HTTPS
- [ ] Move `includes/config.php` outside web root
- [ ] Set up regular MySQL backups