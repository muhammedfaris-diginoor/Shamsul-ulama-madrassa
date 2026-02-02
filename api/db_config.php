<?php
// Hostinger Database Configuration
$servername = "localhost";
$username = "u446787902_Shamsul_ulama"; // Hostinger Username from screenshot
$password = "YourPassword123!"; // IMPORTANT: Change this to the password you set in Hostinger
$dbname = "u446787902_Shamsul_ulama"; // Hostinger Database Name from screenshot

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");

$conn = new mysqli($servername, $username, $password, $dbname);

if ($conn->connect_error) {
    die(json_encode(["status" => "error", "message" => "Connection failed: " . $conn->connect_error]));
}
?>