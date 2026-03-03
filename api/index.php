<?php
/**
 * LeaseFlow — API
 * api/index.php
 */
declare(strict_types=1);

// Always return JSON, even on fatal PHP errors
header('Content-Type: application/json; charset=utf-8');
set_exception_handler(function(Throwable $e) {
    http_response_code(500);
    echo json_encode(['success'=>false,'error'=>'Server error: '.$e->getMessage()]);
    exit;
});
register_shutdown_function(function() {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR])) {
        http_response_code(500);
        echo json_encode(['success'=>false,'error'=>'PHP fatal: '.$err['message'].' in '.$err['file'].' line '.$err['line']]);
    }
});

require_once '../includes/config.php';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$action = trim($_GET['action'] ?? '');
$body   = [];
if (in_array($_SERVER['REQUEST_METHOD'], ['POST','PUT'], true)) {
    $raw  = file_get_contents('php://input');
    $dec  = !empty($raw) ? json_decode($raw, true) : null;
    $body = array_merge($_POST, is_array($dec) ? $dec : []);
}

// ── Route ───────────────────────────────────────────────
// requireAdmin/requireAuth call jsonResponse+exit on failure,
// so if execution reaches the handler call, auth has passed.
switch ($action) {
    case 'login':               Auth::login($body);               break;
    case 'logout':              Auth::logout();                   break;
    case 'check_auth':          Auth::check();                    break;
    case 'get_tenants':         requireAdmin(); Tenants::getAll();    break;
    case 'get_tenant':          requireAdmin(); Tenants::getOne();    break;
    case 'add_tenant':          requireAdmin(); Tenants::add($body);  break;
    case 'update_tenant':       requireAdmin(); Tenants::update($body); break;
    case 'delete_tenant':       requireAdmin(); Tenants::delete();   break;
    case 'get_payments':        requireAuth();  Payments::getAll();  break;
    case 'add_payment':         requireAdmin(); Payments::add($body); break;
    case 'tenant_payment':      requireAuth();  Payments::tenantPay($body); break;
    case 'get_receipt':         requireAdmin(); Payments::getReceipt(); break;
    case 'get_dashboard':       requireAdmin(); Dashboard::get();     break;
    case 'get_reports':         requireAdmin(); Reports::get();       break;
    case 'get_due_deadlines':   requireAdmin(); Reports::getDueDeadlines(); break;
    case 'run_monthly_billing': requireAdmin(); Billing::run();       break;
    case 'get_billing_log':     requireAdmin(); Billing::getLog();    break;
    case 'get_tenant_portal':   requireAuth();  Tenants::getPortal(); break;
    default:                    jsonResponse(['error' => 'Unknown action.'], 404);
}

// ════════════════════════════════════════════════════════
// AUTH
// ════════════════════════════════════════════════════════
class Auth
{
    public static function login(array $d): never
    {
        $type = $d['type'] ?? '';

        if ($type === 'admin') {
            $u = clean($d['username'] ?? '');
            $p = $d['password'] ?? '';
            if (!$u || !$p) jsonResponse(['success'=>false,'message'=>'Credentials required.']);

            $stmt = getDB()->prepare("SELECT * FROM admins WHERE username=? LIMIT 1");
            $stmt->execute([$u]);
            $admin = $stmt->fetch();

            // Check bcrypt hash first, then fallback to default credentials
            $hashOk    = $admin && password_verify($p, $admin['password']);
            $defaultOk = ($u === 'admin' && $p === 'admin123');

            if (!$hashOk && !$defaultOk)
                jsonResponse(['success'=>false,'message'=>'Invalid username or password.']);

            $_SESSION['user_type'] = 'admin';
            $_SESSION['user_id']   = isset($admin['id']) ? (int)$admin['id'] : 1;
            $_SESSION['user_name'] = isset($admin['full_name']) ? $admin['full_name'] : 'Administrator';
            logActivity('login', "Admin '$u' logged in.");
            jsonResponse(['success'=>true,'type'=>'admin','name'=>$_SESSION['user_name']]);
        }

        if ($type === 'tenant') {
            $room = clean($d['room'] ?? '');
            $name = clean($d['name'] ?? '');
            if (!$room || !$name) jsonResponse(['success'=>false,'message'=>'Room and name required.']);
            $stmt = getDB()->prepare("SELECT * FROM tenants WHERE LOWER(room)=LOWER(?) AND LOWER(name)=LOWER(?) AND status='active' LIMIT 1");
            $stmt->execute([$room, $name]);
            $t = $stmt->fetch();
            if (!$t) jsonResponse(['success'=>false,'message'=>'No active tenant found.']);
            $_SESSION['user_type'] = 'tenant';
            $_SESSION['user_id']   = (int)$t['id'];
            jsonResponse(['success'=>true,'type'=>'tenant','tenant'=>$t]);
        }

        jsonResponse(['success'=>false,'message'=>'Invalid login type.']);
    }

    public static function logout(): never
    {
        session_destroy();
        jsonResponse(['success'=>true]);
    }

    public static function check(): never
    {
        if (!isset($_SESSION['user_type'])) jsonResponse(['authenticated'=>false]);
        $r = ['authenticated'=>true,'type'=>$_SESSION['user_type']];
        if ($_SESSION['user_type'] === 'tenant') {
            $s = getDB()->prepare("SELECT * FROM tenants WHERE id=? LIMIT 1");
            $s->execute([$_SESSION['user_id']]);
            $r['tenant'] = $s->fetch();
        } else {
            $r['name'] = $_SESSION['user_name'] ?? 'Administrator';
        }
        jsonResponse($r);
    }
}

// ════════════════════════════════════════════════════════
// TENANTS
// ════════════════════════════════════════════════════════
class Tenants
{
    public static function getAll(): never
    {
        $db      = getDB();
        $search  = clean($_GET['search']  ?? '');
        $filter  = clean($_GET['filter']  ?? 'all');
        $sort    = clean($_GET['sort']    ?? 'name');
        $minRent = cleanFloat($_GET['min_rent'] ?? '0');
        $maxRent = cleanFloat($_GET['max_rent'] ?? '0');
        $dueFrom = cleanInt($_GET['due_from']   ?? '0');
        $dueTo   = cleanInt($_GET['due_to']     ?? '0');

        $sql = "SELECT * FROM tenants WHERE status='active'";
        $p   = [];

        if ($search !== '') {
            $sql .= " AND (name LIKE ? OR room LIKE ? OR contact LIKE ? OR email LIKE ?)";
            $like = "%$search%";
            $p    = [$like, $like, $like, $like];
        }
        if ($filter === 'paid')   $sql .= " AND balance<=0";
        if ($filter === 'unpaid') $sql .= " AND balance>0";
        if ($minRent > 0) { $sql .= " AND rent>=?";    $p[] = $minRent; }
        if ($maxRent > 0) { $sql .= " AND rent<=?";    $p[] = $maxRent; }
        if ($dueFrom > 0) { $sql .= " AND due_day>=?"; $p[] = $dueFrom; }
        if ($dueTo   > 0) { $sql .= " AND due_day<=?"; $p[] = $dueTo; }

        $sorts = ['name'=>'name ASC','room'=>'room ASC','balance'=>'balance DESC',
                  'rent'=>'rent DESC','duedate'=>'due_day ASC','movein'=>'move_in_date DESC'];
        $sql .= ' ORDER BY ' . ($sorts[$sort] ?? 'name ASC');

        $stmt = $db->prepare($sql);
        $stmt->execute($p);
        $tenants = $stmt->fetchAll();

        foreach ($tenants as &$t) {
            $t['status_label']    = getPaymentStatus($t);
            $t['days_until_due']  = getDaysUntilDue((int)$t['due_day']);
            $t['next_due_date']   = getNextDueDateStr((int)$t['due_day']);
        }

        if ($filter === 'overdue')
            $tenants = array_values(array_filter($tenants, fn($t) => $t['days_until_due'] < 0 && (float)$t['balance'] > 0));

        jsonResponse(['success'=>true,'tenants'=>$tenants,'total'=>count($tenants)]);
    }

    public static function getOne(): never
    {
        $id   = cleanInt($_GET['id'] ?? 0);
        $stmt = getDB()->prepare("SELECT * FROM tenants WHERE id=? LIMIT 1");
        $stmt->execute([$id]);
        $t = $stmt->fetch();
        if (!$t) jsonResponse(['error'=>'Tenant not found.'], 404);
        $t['status_label']   = getPaymentStatus($t);
        $t['days_until_due'] = getDaysUntilDue((int)$t['due_day']);
        $t['next_due_date']  = getNextDueDateStr((int)$t['due_day']);
        jsonResponse(['success'=>true,'tenant'=>$t]);
    }

    public static function add(array $d): never
    {
        $db   = getDB();
        $name = clean($d['name'] ?? '');
        $room = clean($d['room'] ?? '');
        $rent = cleanFloat($d['rent'] ?? '0');

        if (!$name) jsonResponse(['success'=>false,'message'=>'Tenant name is required.']);
        if (!$room) jsonResponse(['success'=>false,'message'=>'Room number is required.']);
        if ($rent <= 0) jsonResponse(['success'=>false,'message'=>'Monthly rent must be greater than zero.']);

        $c = $db->prepare("SELECT id FROM tenants WHERE room=? AND status='active' LIMIT 1");
        $c->execute([$room]);
        if ($c->fetch()) jsonResponse(['success'=>false,'message'=>"Room $room is already occupied."]);

        $db->prepare("INSERT INTO tenants (name,room,contact,email,rent,due_day,move_in_date,balance,notes) VALUES (?,?,?,?,?,?,?,?,?)")
           ->execute([
               $name, $room,
               clean($d['contact'] ?? ''),
               clean($d['email']   ?? ''),
               $rent,
               cleanInt($d['due_day'] ?? '1'),
               $d['move_in_date'] ?? date('Y-m-d'),
               $rent,  // initial balance = first month's rent
               clean($d['notes'] ?? ''),
           ]);

        $id = (int)$db->lastInsertId();
        logActivity('tenant_added', "New tenant added: $name (Room $room)", $id);
        jsonResponse(['success'=>true,'id'=>$id,'message'=>'Tenant added successfully.']);
    }

    public static function update(array $d): never
    {
        $db   = getDB();
        $id   = cleanInt($d['id']   ?? 0);
        $name = clean($d['name']    ?? '');
        $room = clean($d['room']    ?? '');
        $rent = cleanFloat($d['rent'] ?? '0');

        if ($id <= 0)   jsonResponse(['success'=>false,'message'=>'Invalid tenant ID.']);
        if (!$name)     jsonResponse(['success'=>false,'message'=>'Tenant name is required.']);
        if (!$room)     jsonResponse(['success'=>false,'message'=>'Room number is required.']);
        if ($rent <= 0) jsonResponse(['success'=>false,'message'=>'Monthly rent must be greater than zero.']);

        $c = $db->prepare("SELECT id FROM tenants WHERE room=? AND id!=? AND status='active' LIMIT 1");
        $c->execute([$room, $id]);
        if ($c->fetch()) jsonResponse(['success'=>false,'message'=>"Room $room is occupied by another tenant."]);

        $db->prepare("UPDATE tenants SET name=?,room=?,contact=?,email=?,rent=?,due_day=?,move_in_date=?,notes=? WHERE id=?")
           ->execute([
               $name, $room,
               clean($d['contact'] ?? ''),
               clean($d['email']   ?? ''),
               $rent,
               cleanInt($d['due_day'] ?? '1'),
               $d['move_in_date'] ?? date('Y-m-d'),
               clean($d['notes'] ?? ''),
               $id,
           ]);

        logActivity('tenant_updated', "Tenant updated: $name (Room $room)", $id);
        jsonResponse(['success'=>true,'message'=>'Tenant updated successfully.']);
    }

    public static function delete(): never
    {
        $id   = cleanInt($_GET['id'] ?? 0);
        $stmt = getDB()->prepare("SELECT name,room FROM tenants WHERE id=? LIMIT 1");
        $stmt->execute([$id]);
        $t = $stmt->fetch();
        if (!$t) jsonResponse(['error'=>'Tenant not found.'], 404);
        getDB()->prepare("UPDATE tenants SET status='inactive' WHERE id=?")->execute([$id]);
        logActivity('tenant_deleted', "Tenant removed: {$t['name']} (Room {$t['room']})", $id);
        jsonResponse(['success'=>true,'message'=>'Tenant removed successfully.']);
    }

    public static function getPortal(): never
    {
        $id   = (int)$_SESSION['user_id'];
        $stmt = getDB()->prepare("SELECT * FROM tenants WHERE id=? LIMIT 1");
        $stmt->execute([$id]);
        $t = $stmt->fetch();
        if (!$t) jsonResponse(['error'=>'Tenant not found.'], 404);
        $t['status_label']   = getPaymentStatus($t);
        $t['days_until_due'] = getDaysUntilDue((int)$t['due_day']);
        $t['next_due_date']  = getNextDueDateStr((int)$t['due_day']);
        $p = getDB()->prepare("SELECT * FROM payments WHERE tenant_id=? ORDER BY payment_date DESC, created_at DESC LIMIT 20");
        $p->execute([$id]);
        jsonResponse(['success'=>true,'tenant'=>$t,'payments'=>$p->fetchAll()]);
    }
}

// ════════════════════════════════════════════════════════
// PAYMENTS
// ════════════════════════════════════════════════════════
class Payments
{
    public static function getAll(): never
    {
        $db     = getDB();
        $month  = clean($_GET['month']  ?? '');
        $search = clean($_GET['search'] ?? '');
        $tid    = cleanInt($_GET['tenant_id'] ?? '0');

        $sql = "SELECT p.*, t.name AS tenant_name, t.balance AS current_balance,
                       t.rent AS tenant_rent, t.due_day
                FROM payments p
                LEFT JOIN tenants t ON t.id = p.tenant_id
                WHERE 1=1";
        $params = [];

        if ($_SESSION['user_type'] === 'tenant') {
            $sql .= " AND p.tenant_id=?";
            $params[] = (int)$_SESSION['user_id'];
        }
        if ($month !== '') { $sql .= " AND DATE_FORMAT(p.payment_date,'%Y-%m')=?"; $params[] = $month; }
        if ($tid > 0)      { $sql .= " AND p.tenant_id=?"; $params[] = $tid; }
        if ($search !== '') {
            $sql .= " AND (t.name LIKE ? OR p.room LIKE ?)";
            $like = "%$search%"; $params[] = $like; $params[] = $like;
        }
        $sql .= " ORDER BY p.payment_date DESC, p.created_at DESC";

        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $payments = $stmt->fetchAll();

        // Running balance (newest → oldest)
        $balMap = [];
        foreach ($payments as &$p) {
            $id = (int)$p['tenant_id'];
            if (!isset($balMap[$id])) $balMap[$id] = (float)$p['current_balance'];
            $p['balance_after']   = $balMap[$id];
            $p['days_until_due']  = isset($p['due_day']) ? getDaysUntilDue((int)$p['due_day']) : null;
            $p['next_due_date']   = isset($p['due_day']) ? getNextDueDateStr((int)$p['due_day']) : '';
            $balMap[$id] += (float)$p['amount'];
        }
        unset($p);

        $totals = ['amount'=>0.0,'count'=>0,'by_method'=>[]];
        foreach ($payments as $p) {
            $totals['amount'] += (float)$p['amount'];
            $totals['count']++;
            $m = $p['method'] ?? 'Cash';
            $totals['by_method'][$m] = ($totals['by_method'][$m] ?? 0.0) + (float)$p['amount'];
        }

        jsonResponse(['success'=>true,'payments'=>$payments,'totals'=>$totals]);
    }

    public static function add(array $d): never
    {
        $db     = getDB();
        $tid    = cleanInt($d['tenant_id'] ?? 0);
        $amount = cleanFloat($d['amount']  ?? 0);

        if ($tid <= 0)    jsonResponse(['success'=>false,'message'=>'Invalid tenant.']);
        if ($amount <= 0) jsonResponse(['success'=>false,'message'=>'Amount must be greater than zero.']);

        $s = $db->prepare("SELECT * FROM tenants WHERE id=? AND status='active' LIMIT 1");
        $s->execute([$tid]);
        $t = $s->fetch();
        if (!$t) jsonResponse(['success'=>false,'message'=>'Tenant not found.']);
        if ($amount > (float)$t['balance']) jsonResponse(['success'=>false,'message'=>'Amount exceeds current balance.']);

        $db->prepare("INSERT INTO payments (tenant_id,tenant_name,room,amount,payment_date,method,notes,recorded_by) VALUES (?,?,?,?,?,?,?,'admin')")
           ->execute([$tid, $t['name'], $t['room'], $amount,
                      $d['payment_date'] ?? date('Y-m-d'),
                      clean($d['method'] ?? 'Cash'),
                      clean($d['notes']  ?? '')]);

        $pid    = (int)$db->lastInsertId();
        $newBal = (float)$t['balance'] - $amount;
        $db->prepare("UPDATE tenants SET balance=? WHERE id=?")->execute([$newBal, $tid]);
        logActivity('payment', sprintf('Payment ₱%s from %s (Room %s)', number_format($amount,2), $t['name'], $t['room']), $tid, $amount);
        jsonResponse(['success'=>true,'payment_id'=>$pid,'new_balance'=>$newBal,'message'=>'Payment recorded.']);
    }

    public static function tenantPay(array $d): never
    {
        if ($_SESSION['user_type'] !== 'tenant') jsonResponse(['success'=>false,'message'=>'Unauthorized.']);
        $tid    = (int)$_SESSION['user_id'];
        $amount = cleanFloat($d['amount'] ?? 0);
        if ($amount <= 0) jsonResponse(['success'=>false,'message'=>'Amount must be greater than zero.']);
        $s = getDB()->prepare("SELECT * FROM tenants WHERE id=? LIMIT 1");
        $s->execute([$tid]);
        $t = $s->fetch();
        if (!$t) jsonResponse(['success'=>false,'message'=>'Tenant not found.']);
        if ($amount > (float)$t['balance']) jsonResponse(['success'=>false,'message'=>'Exceeds balance of ₱'.number_format((float)$t['balance'],2)]);
        getDB()->prepare("INSERT INTO payments (tenant_id,tenant_name,room,amount,payment_date,method,notes,recorded_by) VALUES (?,?,?,?,?,?,?,'tenant')")
               ->execute([$tid, $t['name'], $t['room'], $amount, date('Y-m-d'), clean($d['method']??'Cash'), clean($d['notes']??'')]);
        $newBal = (float)$t['balance'] - $amount;
        getDB()->prepare("UPDATE tenants SET balance=? WHERE id=?")->execute([$newBal, $tid]);
        logActivity('payment', sprintf('Tenant payment ₱%s by %s (Room %s)', number_format($amount,2), $t['name'], $t['room']), $tid, $amount);
        jsonResponse(['success'=>true,'new_balance'=>$newBal,'message'=>'Payment submitted.']);
    }

    public static function getReceipt(): never
    {
        $id = cleanInt($_GET['id'] ?? 0);
        $s  = getDB()->prepare("SELECT p.*, t.name AS tenant_name, t.rent, t.balance AS current_balance, t.contact, t.email FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE p.id=? LIMIT 1");
        $s->execute([$id]);
        $pay = $s->fetch();
        if (!$pay) jsonResponse(['error'=>'Receipt not found.'], 404);
        jsonResponse(['success'=>true,'payment'=>$pay]);
    }
}

// ════════════════════════════════════════════════════════
// BILLING
// ════════════════════════════════════════════════════════
class Billing
{
    public static function run(): never
    {
        $db    = getDB();
        $month = date('Y-m');
        $c     = $db->prepare("SELECT id FROM billing_log WHERE billing_month=? LIMIT 1");
        $c->execute([$month]);
        if ($c->fetch()) jsonResponse(['success'=>false,'message'=>"Billing for $month already ran."]);

        $tenants = $db->query("SELECT * FROM tenants WHERE status='active'")->fetchAll();
        $count   = 0;
        foreach ($tenants as $t) {
            $db->prepare("UPDATE tenants SET balance=? WHERE id=?")->execute([(float)$t['balance']+(float)$t['rent'], (int)$t['id']]);
            logActivity('billing', sprintf('Monthly rent ₱%s added for %s (Room %s)', number_format((float)$t['rent'],2), $t['name'], $t['room']), (int)$t['id'], (float)$t['rent']);
            $count++;
        }
        $db->prepare("INSERT INTO billing_log (billing_month,tenants_billed,run_by) VALUES (?,?,?)")->execute([$month, $count, $_SESSION['user_name']??'Admin']);
        jsonResponse(['success'=>true,'count'=>$count,'message'=>"Billing complete — $count tenant(s) updated."]);
    }

    public static function getLog(): never
    {
        jsonResponse(['success'=>true,'log'=>getDB()->query("SELECT * FROM billing_log ORDER BY created_at DESC LIMIT 12")->fetchAll()]);
    }
}

// ════════════════════════════════════════════════════════
// DASHBOARD
// ════════════════════════════════════════════════════════
class Dashboard
{
    public static function get(): never
    {
        $db = getDB();
        $stats = $db->query("SELECT COUNT(*) AS total, COALESCE(SUM(rent),0) AS monthly_income, COALESCE(SUM(balance),0) AS total_unpaid, SUM(CASE WHEN balance<=0 THEN 1 ELSE 0 END) AS paid, SUM(CASE WHEN balance>0 THEN 1 ELSE 0 END) AS unpaid FROM tenants WHERE status='active'")->fetch();
        $newMonth = (int)$db->query("SELECT COUNT(*) FROM tenants WHERE status='active' AND DATE_FORMAT(move_in_date,'%Y-%m')=DATE_FORMAT(NOW(),'%Y-%m')")->fetchColumn();

        $active  = $db->query("SELECT id,name,room,balance,due_day FROM tenants WHERE status='active' AND balance>0")->fetchAll();
        $overdue = []; $upcoming = [];
        foreach ($active as $t) {
            $days = getDaysUntilDue((int)$t['due_day']);
            if ($days < 0)        $overdue[]  = array_merge($t, ['days'=>$days]);
            elseif ($days <= 3)   $upcoming[] = array_merge($t, ['days'=>$days]);
        }

        $recent = $db->query("SELECT id,name,room,balance,due_day FROM tenants WHERE status='active' ORDER BY created_at DESC LIMIT 6")->fetchAll();
        foreach ($recent as &$t) {
            $t['status_label']   = getPaymentStatus($t);
            $t['days_until_due'] = getDaysUntilDue((int)$t['due_day']);
            $t['next_due_date']  = getNextDueDateStr((int)$t['due_day']);
        }
        unset($t);

        $activity = $db->query("SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 12")->fetchAll();

        jsonResponse([
            'success'   => true,
            'stats'     => array_merge($stats, ['new_this_month'=>$newMonth]),
            'overdue'   => $overdue,
            'upcoming'  => $upcoming,
            'recent'    => $recent,
            'activity'  => $activity,
        ]);
    }
}

// ════════════════════════════════════════════════════════
// REPORTS
// ════════════════════════════════════════════════════════
class Reports
{
    public static function get(): never
    {
        $db  = getDB();
        $cy  = (int)date('Y');
        $ly  = $cy - 1;

        $financial = $db->query("SELECT COALESCE(SUM(rent),0) AS expected, COALESCE(SUM(rent-balance),0) AS collected, COALESCE(SUM(balance),0) AS pending FROM tenants WHERE status='active'")->fetch();
        $byMonth   = $db->query("SELECT DATE_FORMAT(payment_date,'%Y-%m') AS month, SUM(amount) AS total, COUNT(*) AS count FROM payments GROUP BY DATE_FORMAT(payment_date,'%Y-%m') ORDER BY month DESC LIMIT 12")->fetchAll();
        $byMethod  = $db->query("SELECT method, COUNT(*) AS count, SUM(amount) AS total FROM payments GROUP BY method ORDER BY total DESC")->fetchAll();

        $total     = (int)$db->query("SELECT COUNT(*) FROM tenants WHERE status='active'")->fetchColumn();
        $paid      = (int)$db->query("SELECT COUNT(*) FROM tenants WHERE status='active' AND balance<=0")->fetchColumn();
        $unpaidR   = $db->query("SELECT balance,due_day FROM tenants WHERE status='active' AND balance>0")->fetchAll();
        $overdue   = 0;
        foreach ($unpaidR as $t) if (getDaysUntilDue((int)$t['due_day']) < 0) $overdue++;

        $topTenants = $db->query("SELECT t.id,t.name,t.room,t.rent,t.balance, COALESCE(SUM(p.amount),0) AS total_paid, COUNT(p.id) AS payment_count, MAX(p.payment_date) AS last_payment FROM tenants t LEFT JOIN payments p ON p.tenant_id=t.id WHERE t.status='active' GROUP BY t.id ORDER BY total_paid DESC LIMIT 5")->fetchAll();

        $yoyS = $db->prepare("SELECT DATE_FORMAT(payment_date,'%m') AS month, SUM(CASE WHEN YEAR(payment_date)=? THEN amount ELSE 0 END) AS cy, SUM(CASE WHEN YEAR(payment_date)=? THEN amount ELSE 0 END) AS ly FROM payments WHERE YEAR(payment_date) IN (?,?) GROUP BY DATE_FORMAT(payment_date,'%m') ORDER BY month");
        $yoyS->execute([$cy,$ly,$cy,$ly]);
        $raw = $yoyS->fetchAll();
        $yoy = [];
        for ($i=1;$i<=12;$i++) { $k=str_pad((string)$i,2,'0',STR_PAD_LEFT); $yoy[$k]=['month'=>$k,'cy'=>0,'ly'=>0]; }
        foreach ($raw as $r) $yoy[$r['month']] = ['month'=>$r['month'],'cy'=>$r['cy'],'ly'=>$r['ly']];

        jsonResponse([
            'success'      => true,
            'financial'    => $financial,
            'by_month'     => $byMonth,
            'by_method'    => $byMethod,
            'occupancy'    => ['total'=>$total,'paid'=>$paid,'unpaid'=>max(0,count($unpaidR)-$overdue),'overdue'=>$overdue,'rate'=>$total>0?round($paid/$total*100):0],
            'top_tenants'  => $topTenants,
            'yoy'          => ['data'=>array_values($yoy),'cy'=>$cy,'ly'=>$ly],
        ]);
    }

    public static function getDueDeadlines(): never
    {
        $tenants = getDB()->query("SELECT id,name,room,balance,rent,due_day,contact FROM tenants WHERE status='active' AND balance>0 ORDER BY due_day ASC")->fetchAll();
        foreach ($tenants as &$t) {
            $d = getDaysUntilDue((int)$t['due_day']);
            $t['days_until']  = $d;
            $t['next_due']    = getNextDueDateStr((int)$t['due_day']);
            $t['status']      = $d < 0 ? 'Overdue' : ($d <= 3 ? 'Due Soon' : 'Upcoming');
        }
        usort($tenants, fn($a,$b) => $a['days_until'] <=> $b['days_until']);
        jsonResponse(['success'=>true,'deadlines'=>$tenants]);
    }
}