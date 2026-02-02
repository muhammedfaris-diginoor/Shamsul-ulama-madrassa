<?php
include 'db_config.php';

header("Access-Control-Allow-Methods: POST");

$data = json_decode(file_get_contents("php://input"), true);

if (isset($data['json_data'])) {
    $json = $conn->real_escape_string(json_encode($data['json_data']));
    $key = 'normalbox_db_v1';

    // Update existing record
    $sql = "UPDATE app_data SET json_data = '$json', updated_at = NOW() WHERE key_name = '$key'";

    if ($conn->query($sql) === TRUE) {
        echo json_encode(["status" => "success", "message" => "Data saved successfully"]);
    } else {
        echo json_encode(["status" => "error", "message" => "Error saving data: " . $conn->error]);
    }
} else {
    echo json_encode(["status" => "error", "message" => "No data provided"]);
}

$conn->close();
?>