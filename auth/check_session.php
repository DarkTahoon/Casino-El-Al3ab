<?php
session_start();
header('Content-Type: application/json');
require_once '../db.php'; // اتأكد من المسار صح لملف db.php

$response = [
    'isLoggedIn' => false,
    'user' => null
];

if (isset($_SESSION['user_id'])) {
    try {
        // بنجيب أحدث بيانات من الداتابيز عشان لو الرصيد اتغير في لعبة تانية
        $stmt = $pdo->prepare('SELECT username, balance, xp FROM users WHERE id = ?');
        $stmt->execute([$_SESSION['user_id']]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user) {
            $response['isLoggedIn'] = true;
            $response['user'] = $user;
        }
    } catch (PDOException $e) {
        // لو حصل مشكلة بنسيب isLoggedIn بـ false
    }
}

echo json_encode($response);
?>