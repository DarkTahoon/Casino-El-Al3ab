<?php
// بنحدد إن الرد بتاعنا هيكون بصيغة JSON
header('Content-Type: application/json');

// بنستدعي ملف الاتصال بقاعدة البيانات (لاحظ إننا رجعنا خطوة لورا ../ عشان نوصل للروت)
require_once '../db.php';

// بنتأكد إن الطلب جاي عن طريق الـ POST
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    
    // بنستقبل البيانات وننضفها من المسافات الزيادة
    $username = trim($_POST['username'] ?? '');
    $password = $_POST['password'] ?? '';
    $confirm_password = $_POST['confirm_password'] ?? '';

    // 1. التأكد إن الحقول مش فاضية
    if (empty($username) || empty($password) || empty($confirm_password)) {
        echo json_encode(['success' => false, 'message' => 'Please fill in all fields.']);
        exit;
    }

    // 2. التأكد إن الباسوردين متطابقين
    if ($password !== $confirm_password) {
        echo json_encode(['success' => false, 'message' => 'Passwords do not match.']);
        exit;
    }

    try {
        // 3. التأكد إن اسم المستخدم مش موجود قبل كده (استخدام Prepared Statements للحماية من الـ SQL Injection)
        $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
        $stmt->execute([$username]);
        
        if ($stmt->fetch()) {
            echo json_encode(['success' => false, 'message' => 'Username is already taken. Choose another one.']);
            exit;
        }

        // 4. تشفير الباسورد بأقوى خوارزمية متاحة في PHP
        $hashed_password = password_hash($password, PASSWORD_DEFAULT);

        // 5. إدخال اليوزر الجديد في الداتابيز
        $insertStmt = $pdo->prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
        
        if ($insertStmt->execute([$username, $hashed_password])) {
            echo json_encode(['success' => true, 'message' => 'Account created successfully!']);
        } else {
            echo json_encode(['success' => false, 'message' => 'Database error. Could not create account.']);
        }

    } catch (PDOException $e) {
        // لو حصلت أي مشكلة في الداتابيز نرجع رسالة خطأ
        echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
    }

} else {
    echo json_encode(['success' => false, 'message' => 'Invalid request method.']);
}
?>