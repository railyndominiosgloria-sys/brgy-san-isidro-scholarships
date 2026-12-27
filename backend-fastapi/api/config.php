<?php
// Database connection and common API helpers. Set credentials for your hosting environment.
const DB_HOST = 'localhost';
const DB_NAME = 'brgy_san_isidro_scholarships';
const DB_USER = 'root';
const DB_PASS = '';
header('Content-Type: application/json; charset=utf-8');
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_start();
}
function db() {
    static $pdo;
    if (!$pdo) {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER,
            DB_PASS,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
    }
    return $pdo;
}
function out($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function body() {
    $v = json_decode(file_get_contents('php://input'), true);
    return is_array($v) ? $v : $_POST;
}
function require_login() {
    if (empty($_SESSION['user'])) out(['error' => 'Please log in.'], 401);
    return $_SESSION['user'];
}
function require_admin() {
    $u = require_login();
    if ($u['role'] !== 'admin') out(['error' => 'Admin access required.'], 403);
    return $u;
}
function method() { return $_SERVER['REQUEST_METHOD']; }
function clean($v) { return trim((string)$v); }
function csrf() {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function check_csrf() {
    $h = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!$h || !hash_equals($_SESSION['csrf'] ?? '', $h)) out(['error' => 'Security token invalid. Refresh and try again.'], 403);
}

