<?php
// 1. استدعاء الملف بالمسار الصح واسم الملف الصح
include '../db.php'; 

try {
    // 2. استخدام متغير $pdo وبما إنه PDO فالاستعلام مختلف شوية
    $sql = "SELECT username, balance, xp FROM users ORDER BY xp DESC LIMIT 10";
    $stmt = $pdo->query($sql);
    
    // 3. جلب البيانات كـ Array
    $leaderboard = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // 4. إرسال البيانات
    header('Content-Type: application/json');
    echo json_encode($leaderboard);

} catch (PDOException $e) {
    // في حالة وجود خطأ في الاستعلام
    echo json_encode(["error" => $e->getMessage()]);
}
?>