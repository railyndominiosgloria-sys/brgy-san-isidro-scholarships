
<?php
require __DIR__ . '/config.php';

out([
    'logged_in' => !empty($_SESSION['user']),
    'user' => $_SESSION['user'] ?? null
]);
