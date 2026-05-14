<?php
session_start();
header('Content-Type: application/json');
require_once '../db.php'; // المسار ده صح لأن db.php بره فولدر auth مباشرة

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'User not logged in.']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $userId = $_SESSION['user_id'];
    $change = isset($_POST['change']) ? (int)$_POST['change'] : 0;
    $xpGain = isset($_POST['xp']) ? (int)$_POST['xp'] : 0;

    try {
        $pdo->beginTransaction();

        // تحديث الرصيد والـ XP مع التأكد إن الرصيد ميوصلش للسالب
        $stmt = $pdo->prepare('UPDATE users SET balance = balance + ?, xp = xp + ? WHERE id = ? AND (balance + ?) >= 0');
        $stmt->execute([$change, $xpGain, $userId, $change]);

        if ($stmt->rowCount() > 0) {
            $stmt = $pdo->prepare('SELECT balance, xp FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $updatedData = $stmt->fetch(PDO::FETCH_ASSOC);

            $pdo->commit();
            echo json_encode([
                'success' => true,
                'newBalance' => $updatedData['balance'],
                'newXP' => $updatedData['xp']
            ]);
        } else {
            $pdo->rollBack();
            echo json_encode(['success' => false, 'message' => 'Insufficient funds or update failed.']);
        }
    } catch (PDOException $e) {
        $pdo->rollBack();
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
}
?>