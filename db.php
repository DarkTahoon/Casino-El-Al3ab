
<?php
// إعدادات الاتصال بقاعدة البيانات
$host = 'localhost';

$db_name = 'casino_elal3ab'; // اسم الداتابيز اللي لسة عاملينها
$username = 'root'; // اليوزر الافتراضي لـ XAMPP
$password = ''; // الباسورد الافتراضي بيبقى فاضي في XAMPP

try {
    // إنشاء الاتصال
    $pdo = new PDO("mysql:host=$host;dbname=$db_name;charset=utf8", $username, $password);
    
    // تفعيل خاصية إظهار الأخطاء عشان لو في مشكلة تظهرلنا بوضوح
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // سطر للاختبار: ممكن تفك الكومنت عنه عشان تتأكد إن الاتصال شغال
    //echo "Connected successfully to Database!"; 

} catch(PDOException $e) {
    // لو حصلت مشكلة في الاتصال، هيقفل ويطلعلك رسالة الغلط
    die("Connection failed: " . $e->getMessage());
}
?>