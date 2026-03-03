<?php
/**
 * LeaseFlow — Configuration
 * includes/config.php
 */
declare(strict_types=1);

define('APP_NAME',        'LeaseFlow');
define('APP_VERSION',     '3.0');
define('SESSION_LIFETIME', 28800);
define('DB_HOST',         'localhost');
define('DB_USER',         'root');
define('DB_PASS',         'DOSSLANGSAKALAM');
define('DB_NAME',         'leaseflow');
define('DB_CHARSET',      'utf8mb4');

ini_set('display_errors', '0');
error_reporting(E_ALL);
date_default_timezone_set('Asia/Manila');

if (session_status() === PHP_SESSION_NONE) {
    session_start([
        'cookie_lifetime' => SESSION_LIFETIME,
        'cookie_httponly' => true,
        'cookie_samesite' => 'Lax',
        'use_strict_mode' => true,
    ]);
}

function getDB(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException) {
        http_response_code(500);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Database unavailable.']);
        exit;
    }
    return $pdo;
}

function jsonResponse(array $data, int $code = 200): never {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function requireAdmin(): void {
    if (!isset($_SESSION['user_type']) || $_SESSION['user_type'] !== 'admin' || empty($_SESSION['user_id']))
        jsonResponse(['error' => 'Unauthorized.'], 401);
}

function requireAuth(): void {
    if (!isset($_SESSION['user_type']) || empty($_SESSION['user_id']))
        jsonResponse(['error' => 'Authentication required.'], 401);
}

function clean(string $v): string {
    return htmlspecialchars(strip_tags(trim($v)), ENT_QUOTES, 'UTF-8');
}
function cleanInt(mixed $v): int    { return (int) $v; }
function cleanFloat(mixed $v): float { return (float) $v; }

function logActivity(string $type, string $desc, ?int $tid = null, ?float $amt = null): void {
    try {
        getDB()->prepare("INSERT INTO activity_log (type,description,tenant_id,amount) VALUES (?,?,?,?)")
               ->execute([$type, $desc, $tid, $amt]);
    } catch (Throwable) {}
}

function getPaymentStatus(array $t): string {
    if ((float)$t['balance'] <= 0) return 'Paid';
    return getDaysUntilDue((int)$t['due_day']) < 0 ? 'Overdue' : 'Unpaid';
}

function getDaysUntilDue(int $dueDay): int {
    $today = new DateTime();
    $y = (int)$today->format('Y');
    $m = (int)$today->format('n');
    $d = (int)$today->format('j');
    if ($d > $dueDay) { $m++; if ($m > 12) { $m = 1; $y++; } }
    $last   = (int)(new DateTime("$y-$m-01"))->format('t');
    $dueDay = min($dueDay, $last);
    $due    = new DateTime("$y-$m-$dueDay");
    $diff   = (int)$today->diff($due)->days;
    return $due < $today ? -$diff : $diff;
}

function getNextDueDateStr(int $dueDay): string {
    $today = new DateTime();
    $y = (int)$today->format('Y');
    $m = (int)$today->format('n');
    $d = (int)$today->format('j');
    if ($d > $dueDay) { $m++; if ($m > 12) { $m = 1; $y++; } }
    $last   = (int)(new DateTime("$y-$m-01"))->format('t');
    $dueDay = min($dueDay, $last);
    return (new DateTime("$y-$m-$dueDay"))->format('M j, Y');
}