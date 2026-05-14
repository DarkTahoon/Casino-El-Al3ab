<?php
// تفعيل السشن عشان نفضل فاكرين اليوزر في كل الصفحات
session_start();
header('Content-Type: application/json');

require_once '../db.php';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username'] ?? '');
    $password = $_POST['password'] ?? '';

    if (empty($username) || empty($password)) {
        echo json_encode(['success' => false, 'message' => 'Please enter both username and password.']);
        exit;
    }

    try {
        // البحث عن اليوزر في الداتابيز
        $stmt = $pdo->prepare('SELECT id, username, password_hash, balance, xp FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        // التأكد من وجود اليوزر وصحة الباسورد المشفر
        if ($user && password_verify($password, $user['password_hash'])) {
            
            // تخزين بيانات اليوزر في الـ Session
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['username'] = $user['username'];
            
            echo json_encode([
                'success' => true, 
                'message' => 'Welcome back, ' . $user['username'] . '!',
                'user' => [
                    'username' => $user['username'],
                    'balance' => $user['balance'],
                    'xp' => $user['xp']
                ]
            ]);
        } else {
            echo json_encode(['success' => false, 'message' => 'Invalid username or password.']);
        }

    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
    }
} else {
    echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
}
?>