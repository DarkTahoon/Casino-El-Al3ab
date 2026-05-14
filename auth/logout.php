<?php
// بدء الـ Session عشان نقدر نوصلها
session_start();

// تفريغ كل متغيرات الـ Session
session_unset();

// تدمير الـ Session بالكامل
session_destroy();

// إرجاع رد بصيغة JSON عشان الـ JavaScript يفهمه
header('Content-Type: application/json');
echo json_encode(['success' => true, 'message' => 'Logged out successfully']);
?>