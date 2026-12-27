
<?php
require __DIR__ . '/config.php';

$b = body();
$httpMethod = method();

// GET: Admin can view all scholarships.
// Student can view only open scholarships.
if ($httpMethod === 'GET') {
    $u = require_login();

    if ($u['role'] === 'admin') {
        $items = db()->query(
            'SELECT * FROM scholarships ORDER BY created_at DESC'
        )->fetchAll();
    } else {
        $items = db()->query(
            "SELECT * FROM scholarships
             WHERE status = 'Open'
             ORDER BY created_at DESC"
        )->fetchAll();
    }

    out(['items' => $items]);
}

// POST: Admin only - create scholarship.
if ($httpMethod === 'POST') {
    require_admin();
    check_csrf();

    $vals = [];

    foreach ([
        'title',
        'description',
        'eligibility',
        'requirements',
        'amount',
        'status',
        'deadline'
    ] as $field) {
        $vals[$field] = $b[$field] ?? null;
    }

    if (empty($vals['title'])) {
        out(['error' => 'Scholarship title is required.'], 422);
    }

    $cols = implode(',', array_keys($vals));
    $marks = implode(',', array_fill(0, count($vals), '?'));

    $q = db()->prepare(
        'INSERT INTO scholarships (' . $cols . ')
         VALUES (' . $marks . ')'
    );

    $q->execute(array_values($vals));

    out([
        'ok' => true,
        'id' => db()->lastInsertId()
    ]);
}

// PUT: Admin only - update scholarship.
if ($httpMethod === 'PUT') {
    require_admin();
    check_csrf();

    $id = (int)($b['id'] ?? 0);
    $vals = [];

    foreach ([
        'title',
        'description',
        'eligibility',
        'requirements',
        'amount',
        'status',
        'deadline'
    ] as $field) {
        if (array_key_exists($field, $b)) {
            $vals[$field] = $b[$field];
        }
    }

    if (!$id || !$vals) {
        out(['error' => 'ID and fields required.'], 422);
    }

    $set = implode(
        ',',
        array_map(
            fn($field) => $field . '=?',
            array_keys($vals)
        )
    );

    $q = db()->prepare(
        'UPDATE scholarships SET ' . $set . ' WHERE id=?'
    );

    $q->execute([...array_values($vals), $id]);

    out(['ok' => true]);
}

// DELETE: Admin only - delete scholarship.
if ($httpMethod === 'DELETE') {
    require_admin();
    check_csrf();

    $id = (int)($b['id'] ?? 0);

    if (!$id) {
        out(['error' => 'Invalid scholarship ID.'], 422);
    }

    try {
        db()->prepare(
            'DELETE FROM scholarships WHERE id=?'
        )->execute([$id]);

        out(['ok' => true]);

    } catch (PDOException $e) {
        out([
            'error' => 'This scholarship is linked to existing applications.'
        ], 409);
    }
}

out(['error' => 'Method not allowed.'], 405);
