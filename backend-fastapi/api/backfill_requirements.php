
<?php
require __DIR__ . '/config.php';

$u = require_admin();
if (method() !== 'POST') {
    out(['error' => 'Use POST to run this migration helper.'], 405);
}
check_csrf();

$pdo = db();

$sql = "SELECT a.id AS application_id, s.requirements
        FROM applications a
        JOIN scholarships s ON s.id = a.scholarship_id";
$rows = $pdo->query($sql)->fetchAll();

$inserted = 0;

$check = $pdo->prepare(
    "SELECT id FROM application_documents
     WHERE application_id = ? AND requirement_name = ?"
);

$insert = $pdo->prepare(
    "INSERT INTO application_documents
     (application_id, requirement_name)
     VALUES (?, ?)"
);

foreach ($rows as $row) {
    $requirements = preg_split(
        '/[\r\n,;]+/',
        (string)($row['requirements'] ?? '')
    );

    foreach ($requirements as $requirement) {
        $requirement = trim($requirement);

        if ($requirement === '') continue;

        $check->execute([
            $row['application_id'],
            $requirement
        ]);

        if (!$check->fetch()) {
            $insert->execute([
                $row['application_id'],
                $requirement
            ]);
            $inserted++;
        }
    }
}

out([
    'ok' => true,
    'message' => 'Requirements successfully added.',
    'records_added' => $inserted
]);
