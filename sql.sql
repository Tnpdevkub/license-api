CREATE TABLE `server_licenses` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `server_ip` VARCHAR(50) NOT NULL,
  `resource_name` VARCHAR(100) NOT NULL,
  `customer_discord_id` VARCHAR(50),
  `status` ENUM('active', 'banned') DEFAULT 'active',
  `note` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  -- ป้องกันการลงทะเบียน IP ซ้ำกับ Resource เดิม
  UNIQUE KEY `ip_res` (`server_ip`, `resource_name`)
);

-- ตัวอย่าง: อนุญาตให้ IP 1.2.3.4 ใช้สคริปต์ชื่อ my_script
INSERT INTO `server_licenses` (server_ip, resource_name, customer_discord_id) 
VALUES ('1.2.3.4', 'my_script', '1234567890');