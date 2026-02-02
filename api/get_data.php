<?php
include 'db_config.php';

header("Access-Control-Allow-Methods: GET");

$key = 'normalbox_db_v1';
$sql = "SELECT json_data FROM app_data WHERE key_name = '$key'";
$result = $conn->query($sql);

if ($result->num_rows > 0) {
    $row = $result->fetch_assoc();
    // Return just the raw JSON object, not wrapped
    echo $row['json_data'];
} else {
    echo json_encode(["institutions" => [], "students" => [], "classes" => [], "subjects" => [], "exams" => [], "results" => [], "events" => []]);
}

$conn->close();
?>