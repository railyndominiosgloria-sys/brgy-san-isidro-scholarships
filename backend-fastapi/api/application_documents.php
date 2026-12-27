<?php
require __DIR__ . '/config.php';

$u = require_login();
$b = body();
$pdo = db();

function document_row($row) {
    unset($row['stored_name'], $row['mime_type']);
    return $row;
}

/* =========================
   VIEW / DOWNLOAD DOCUMENT
========================= */
if (($_GET['action'] ?? '') === 'download' && method() === 'GET') {

    $id = (int)($_GET['id'] ?? 0);

    $q = $pdo->prepare(
        'SELECT d.*, a.user_id, a.status application_status
         FROM application_documents d
         JOIN applications a ON a.id = d.application_id
         WHERE d.id = ?'
    );

    $q->execute([$id]);
    $doc = $q->fetch();

    if (!$doc || empty($doc['stored_name'])) {
        http_response_code(404);
        exit('File not found.');
    }

    if ($u['role'] !== 'admin' &&
        (int)$doc['user_id'] !== (int)$u['id']) {
        http_response_code(403);
        exit('Forbidden.');
    }

    $base = realpath(__DIR__ . '/../uploads/requirements');
    $path = realpath(__DIR__ . '/../uploads/requirements/' . basename($doc['stored_name']));

    if (!$path || !$base ||
        strpos($path, $base . DIRECTORY_SEPARATOR) !== 0 ||
        !is_file($path)) {
        http_response_code(404);
        exit('File not found.');
    }

    $mime = $doc['mime_type'] ?: 'application/octet-stream';

    header('Content-Type: ' . $mime);

    $original = basename($doc['original_name'] ?: 'requirement');

    $inline = (($_GET['view'] ?? '') === '1') &&
        in_array($mime, [
            'application/pdf',
            'image/jpeg',
            'image/png'
        ], true);

    header(
        'Content-Disposition: ' .
        ($inline ? 'inline' : 'attachment') .
        '; filename="' . rawurlencode($original) . '"'
    );

    header('Content-Length: ' . filesize($path));

    readfile($path);
    exit;
}

/* =========================
   LIST REQUIREMENTS
========================= */
if (method() === 'GET') {

    $applicationId = (int)($_GET['application_id'] ?? 0);

    $q = $pdo->prepare(
        'SELECT user_id FROM applications WHERE id = ?'
    );

    $q->execute([$applicationId]);
    $application = $q->fetch();

    if (!$application) {
        out(['error' => 'Application not found.'], 404);
    }

    if ($u['role'] !== 'admin' &&
        (int)$application['user_id'] !== (int)$u['id']) {
        out(['error' => 'Access denied.'], 403);
    }

    $q = $pdo->prepare(
        'SELECT id, application_id, requirement_name,
                original_name, status, admin_note, uploaded_at
         FROM application_documents
         WHERE application_id = ?
         ORDER BY id'
    );

    $q->execute([$applicationId]);

    out(['items' => $q->fetchAll()]);
}

/* =========================
   UPLOAD / REPLACE DOCUMENT
========================= */
if (method() === 'POST') {

    if ($u['role'] !== 'student') {
        out(['error' => 'Students only.'], 403);
    }

    check_csrf();

    $id = (int)($_POST['document_id'] ?? 0);

    $q = $pdo->prepare(
        'SELECT d.*, a.user_id, a.status application_status
         FROM application_documents d
         JOIN applications a ON a.id = d.application_id
         WHERE d.id = ?'
    );

    $q->execute([$id]);
    $doc = $q->fetch();

    if (!$doc || (int)$doc['user_id'] !== (int)$u['id']) {
        out(['error' => 'Requirement not found.'], 404);
    }

    if (($doc['application_status'] ?? '') === 'Approved') out(['error' => 'Approved applications are locked.'], 403);
    if (($doc['status'] ?? '') === 'Verified') out(['error' => 'This document is already verified and cannot be replaced. Contact the scholarship office if a correction is needed.'], 403);

    if (!isset($_FILES['document']) ||
        $_FILES['document']['error'] !== UPLOAD_ERR_OK) {
        out(['error' => 'Choose a file to upload.'], 422);
    }

    $file = $_FILES['document'];

    if ($file['size'] > 5 * 1024 * 1024) {
        out(['error' => 'Maximum file size is 5 MB.'], 422);
    }

    $extension = strtolower(
        pathinfo($file['name'], PATHINFO_EXTENSION)
    );

    $allowed = ['pdf', 'jpg', 'jpeg', 'png'];

    if (!in_array($extension, $allowed, true)) {
        out([
            'error' => 'Only PDF, JPG, JPEG, and PNG files are allowed.'
        ], 422);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);

    $allowedMime = [
        'pdf'  => 'application/pdf',
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png'  => 'image/png'
    ];

    if (($allowedMime[$extension] ?? '') !== $mime) {
        out([
            'error' => 'The uploaded file type does not match its extension.'
        ], 422);
    }

    $directory = __DIR__ . '/../uploads/requirements';

    if (!is_dir($directory) &&
        !mkdir($directory, 0750, true)) {
        out(['error' => 'Upload folder is not available.'], 500);
    }

    $stored = bin2hex(random_bytes(18)) . '.' . $extension;

    $newPath = $directory . '/' . $stored;

    if (!move_uploaded_file($file['tmp_name'], $newPath)) {
        out(['error' => 'Could not save uploaded file.'], 500);
    }

    /* Delete old file after successful upload */
    if (!empty($doc['stored_name'])) {
        $oldPath = $directory . '/' . basename($doc['stored_name']);

        if (is_file($oldPath)) {
            @unlink($oldPath);
        }
    }

    /* Update same requirement record */
    $q = $pdo->prepare(
        "UPDATE application_documents
         SET stored_name = ?,
             original_name = ?,
             mime_type = ?,
             status = 'Pending',
             admin_note = NULL,
             uploaded_at = NOW()
         WHERE id = ?"
    );

    $q->execute([
        $stored,
        basename($file['name']),
        $mime,
        $id
    ]);

    out([
        'ok' => true,
        'message' => 'Document uploaded and waiting for verification.'
    ]);
}

/* =========================
   DELETE UPLOADED FILE
========================= */
if (method() === 'DELETE') {

    if ($u['role'] !== 'student') {
        out(['error' => 'Students only.'], 403);
    }

    check_csrf();

    $id = (int)($b['document_id'] ?? $b['id'] ?? 0);

    $q = $pdo->prepare(
        'SELECT d.*, a.user_id, a.status application_status
         FROM application_documents d
         JOIN applications a ON a.id = d.application_id
         WHERE d.id = ?'
    );

    $q->execute([$id]);
    $doc = $q->fetch();

    if (!$doc || (int)$doc['user_id'] !== (int)$u['id']) {
        out(['error' => 'Requirement not found.'], 404);
    }

    if (($doc['application_status'] ?? '') === 'Approved') out(['error' => 'Approved applications are locked.'], 403);
    if (($doc['status'] ?? '') === 'Verified') out(['error' => 'Verified documents cannot be deleted.'], 403);

    $directory = __DIR__ . '/../uploads/requirements';

    /* Delete physical uploaded file */
    if (!empty($doc['stored_name'])) {

        $oldPath = $directory . '/' . basename($doc['stored_name']);

        if (is_file($oldPath)) {
            @unlink($oldPath);
        }
    }

    /* Keep application and requirement record */
    $q = $pdo->prepare(
        "UPDATE application_documents
         SET stored_name = NULL,
             original_name = NULL,
             mime_type = NULL,
             status = 'Pending',
             admin_note = NULL,
             uploaded_at = NULL
         WHERE id = ?"
    );

    $q->execute([$id]);

    out([
        'ok' => true,
        'message' => 'File deleted. You can upload a replacement.'
    ]);
}

/* =========================
   ADMIN VERIFY / REJECT
========================= */
if (method() === 'PUT') {

    require_admin();
    check_csrf();

    $id = (int)($b['id'] ?? 0);
    $status = $b['status'] ?? '';

    if (!$id ||
        !in_array($status, ['Verified', 'Rejected'], true)) {
        out(['error' => 'Invalid document status.'], 422);
    }

    $q = $pdo->prepare(
        'SELECT stored_name FROM application_documents WHERE id = ?'
    );

    $q->execute([$id]);
    $doc = $q->fetch();

    if (!$doc || empty($doc['stored_name'])) {
        out(['error' => 'Student has not uploaded this document yet.'], 422);
    }
    $note = clean($b['admin_note'] ?? '');
    if ($status === 'Rejected' && $note === '') out(['error' => 'Add a reason when rejecting a document.'], 422);

    $q = $pdo->prepare(
        'UPDATE application_documents
         SET status = ?, admin_note = ?
         WHERE id = ?'
    );

    $q->execute([
        $status,
        $note,
        $id
    ]);

    out(['ok' => true]);
}

out(['error' => 'Method not allowed.'], 405);