<?php
require __DIR__ . '/config.php';
$admin = require_admin();
if (method() === 'GET') {
    $sql = "SELECT u.id,u.name,u.email,u.student_no,u.course,u.created_at,
                   u.verification_status,u.verification_note,u.verified_at,
                   COUNT(DISTINCT a.id) AS application_count
            FROM users u LEFT JOIN applications a ON a.user_id=u.id
            WHERE u.role='student'
            GROUP BY u.id ORDER BY u.created_at DESC";
    out(['items'=>db()->query($sql)->fetchAll()]);
}
if (method() === 'PUT') {
    $b = body(); check_csrf();
    $id = (int)($b['id'] ?? 0);
    $status = $b['verification_status'] ?? '';
    $note = clean($b['verification_note'] ?? '');
    if (!$id || !in_array($status,['Pending','Verified','Rejected'],true)) out(['error'=>'Invalid applicant or verification status.'],422);
    if ($status === 'Rejected' && $note === '') out(['error'=>'Add a reason when rejecting applicant verification.'],422);
    $q=db()->prepare("UPDATE users SET verification_status=?,verification_note=?,verified_at=IF(?='Verified',NOW(),NULL) WHERE id=? AND role='student'");
    $q->execute([$status,$note,$status,$id]);
    if (!$q->rowCount()) {
        $check=db()->prepare("SELECT id FROM users WHERE id=? AND role='student'"); $check->execute([$id]);
        if (!$check->fetch()) out(['error'=>'Applicant not found.'],404);
    }
    out(['ok'=>true,'message'=>'Applicant verification updated.']);
}
out(['error'=>'Method not allowed.'],405);
