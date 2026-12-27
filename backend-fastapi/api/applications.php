<?php
require __DIR__ . '/config.php';
$b = body();

if (method() === 'GET') {
    $u = require_login();
    if ($u['role'] === 'admin') {
        $sql = "SELECT a.id,a.user_id,a.scholarship_id,a.status,a.message,a.admin_note,a.created_at,
                       u.name,u.email,u.student_no,u.course,u.verification_status applicant_verification_status,s.title scholarship
                FROM applications a
                JOIN users u ON u.id=a.user_id
                JOIN scholarships s ON s.id=a.scholarship_id
                ORDER BY a.created_at DESC";
        out(['items' => db()->query($sql)->fetchAll()]);
    }
    if (($_GET['mine'] ?? '') !== '1') out(['error' => 'Use mine=1 to view your applications.'], 403);
    $q = db()->prepare("SELECT a.id,a.status,a.message,a.admin_note,a.created_at,s.title scholarship
                        FROM applications a JOIN scholarships s ON s.id=a.scholarship_id
                        WHERE a.user_id=? ORDER BY a.created_at DESC");
    $q->execute([$u['id']]);
    out(['items' => $q->fetchAll()]);
}

if (method() === 'POST') {
    $u = require_login();
    if ($u['role'] !== 'student') out(['error' => 'Students only.'], 403);
    check_csrf();
    $sid = (int)($b['scholarship_id'] ?? 0);
    $q = db()->prepare("SELECT id,requirements FROM scholarships WHERE id=? AND status='Open'");
    $q->execute([$sid]);
    $scholarship = $q->fetch();
    if (!$scholarship) out(['error' => 'Scholarship is not open.'], 422);
    $q = db()->prepare('SELECT id FROM applications WHERE user_id=? AND scholarship_id=?');
    $q->execute([$u['id'], $sid]);
    if ($q->fetch()) out(['error' => 'You already applied to this scholarship.'], 409);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $q = $pdo->prepare('INSERT INTO applications(user_id,scholarship_id,message) VALUES(?,?,?)');
        $q->execute([$u['id'], $sid, clean($b['message'] ?? '')]);
        $applicationId = (int)$pdo->lastInsertId();
        $requirements = preg_split('/[\r\n,;]+/', (string)($scholarship['requirements'] ?? ''));
        $insert = $pdo->prepare('INSERT INTO application_documents(application_id,requirement_name) VALUES(?,?)');
        foreach ($requirements as $requirement) {
            $requirement = trim($requirement);
            if ($requirement !== '') $insert->execute([$applicationId, $requirement]);
        }
        $pdo->commit();
        out(['ok' => true, 'id' => $applicationId]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        out(['error' => 'Could not submit application. Please try again.'], 500);
    }
}

if (method() === 'PUT') {
    require_admin();
    check_csrf();
    $id = (int)($b['id'] ?? 0);
    $status = $b['status'] ?? 'Pending';
    if (!$id || !in_array($status, ['Pending','Under Review','Approved','Rejected'], true)) out(['error' => 'Invalid application or status.'], 422);
    if ($status === 'Approved') {
        $q = db()->prepare('SELECT u.verification_status FROM applications a JOIN users u ON u.id=a.user_id WHERE a.id=?');
        $q->execute([$id]); $verification = $q->fetchColumn();
        if ($verification !== 'Verified') out(['error' => 'Cannot approve: verify the applicant identity first.'], 422);
        $q = db()->prepare('SELECT COUNT(*) FROM application_documents WHERE application_id=?');
        $q->execute([$id]); $total = (int)$q->fetchColumn();
        if ($total < 1) out(['error' => 'Cannot approve: this scholarship has no configured mandatory requirements. Add requirements first.'], 422);
        $q = db()->prepare("SELECT COUNT(*) FROM application_documents WHERE application_id=? AND (status<>'Verified' OR stored_name IS NULL OR stored_name='')");
        $q->execute([$id]);
        if ((int)$q->fetchColumn() > 0) out(['error' => 'Cannot approve: verify every required document first.'], 422);
    }
    $q = db()->prepare('UPDATE applications SET status=?,admin_note=? WHERE id=?');
    $q->execute([$status, clean($b['admin_note'] ?? ''), $id]);
    out(['ok' => true]);
}

if (method() === 'DELETE') {
    require_admin();
    check_csrf();
    $id = (int)($b['id'] ?? 0);
    $q=db()->prepare('SELECT stored_name FROM application_documents WHERE application_id=?'); $q->execute([$id]);
    $directory=__DIR__.'/../uploads/requirements';
    foreach($q->fetchAll() as $file){ if(!empty($file['stored_name'])){ $path=$directory.'/'.basename($file['stored_name']); if(is_file($path)) @unlink($path); } }
    db()->prepare('DELETE FROM applications WHERE id=?')->execute([$id]);
    out(['ok' => true]);
}
out(['error' => 'Method not allowed.'], 405);
