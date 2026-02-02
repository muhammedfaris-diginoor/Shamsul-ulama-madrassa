CREATE DATABASE IF NOT EXISTS u446787902_Shamsul_ulama;
USE u446787902_Shamsul_ulama;

CREATE TABLE IF NOT EXISTS app_data (
    id INT AUTO_INCREMENT PRIMARY KEY,
    key_name VARCHAR(50) UNIQUE NOT NULL,
    json_data LONGTEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Initialize default row
INSERT IGNORE INTO app_data (key_name, json_data) VALUES ('normalbox_db_v1', '{}');
