<?php require __DIR__.'/config.php'; $b=body(); $action=$b['action']??$_GET['action']??'';
if($action==='me'){out(['user'=>$_SESSION['user']??null,'csrf'=>csrf()]);}
if($action==='register' && method()==='POST'){ $name=clean($b['name']??'');$email=strtolower(clean($b['email']??''));$pass=$b['password']??''; if(!$name||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($pass)<8)out(['error'=>'Enter a valid name/email and password (8+ characters).'],422);try{$q=db()->prepare('INSERT INTO users(name,email,student_no,course,password_hash,role) VALUES(?,?,?,?,?,?)');$q->execute([$name,$email,clean($b['student_no']??''),clean($b['course']??''),password_hash($pass,PASSWORD_DEFAULT),'student']);out(['ok'=>true]);}catch(PDOException $e){out(['error'=>'Email already registered or database error.'],409);}}
if($action==='login' && method()==='POST'){ $email=strtolower(clean($b['email']??''));$q=db()->prepare('SELECT id,name,email,student_no,course,password_hash,role FROM users WHERE email=?');$q->execute([$email]);$u=$q->fetch();if(!$u||!password_verify($b['password']??'', $u['password_hash']))out(['error'=>'Incorrect email or password.'],401);unset($u['password_hash']);session_regenerate_id(true);$_SESSION['user']=$u;$_SESSION['csrf']=bin2hex(random_bytes(32));out(['ok'=>true,'user'=>$u,'csrf'=>csrf()]);}if ($action === 'logout' && method() === 'POST') {
    check_csrf();

    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }

    session_destroy();

    out(['ok' => true, 'message' => 'Successfully logged out.']);
}if($action==='logout' && method()==='POST'){check_csrf();$_SESSION=[];session_destroy();out(['ok'=>true]);}
if($action==='forgot' && method()==='POST'){ $email=clean($b['email']??'');out(['ok'=>true,'message'=>'Request received. Contact your scholarship administrator for account recovery.']); }
out(['error'=>'Invalid auth action.'],400);
