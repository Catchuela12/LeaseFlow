
CREATE DATABASE IF NOT EXISTS leaseflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE leaseflow;

CREATE TABLE IF NOT EXISTS admins (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  username   VARCHAR(50)  UNIQUE NOT NULL,
  password   VARCHAR(255) NOT NULL,
  full_name  VARCHAR(100) NOT NULL DEFAULT 'Administrator',
  email      VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenants (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(100)  NOT NULL,
  room         VARCHAR(20)   NOT NULL,
  contact      VARCHAR(30),
  email        VARCHAR(100),
  rent         DECIMAL(10,2) NOT NULL,
  due_day      TINYINT       NOT NULL DEFAULT 1,
  move_in_date DATE          NOT NULL,
  balance      DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  notes        TEXT,
  status       ENUM('active','inactive') DEFAULT 'active',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payments (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id    INT           NOT NULL,
  tenant_name  VARCHAR(100)  NOT NULL,
  room         VARCHAR(20)   NOT NULL,
  amount       DECIMAL(10,2) NOT NULL,
  payment_date DATE          NOT NULL,
  method       ENUM('Cash','Bank Transfer','GCash','PayMaya','Check','Other') DEFAULT 'Cash',
  notes        TEXT,
  recorded_by  ENUM('tenant','admin') DEFAULT 'admin',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS activity_log (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  type        ENUM('payment','tenant_added','tenant_updated','tenant_deleted','login','billing') NOT NULL,
  description TEXT NOT NULL,
  tenant_id   INT,
  amount      DECIMAL(10,2),
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS billing_log (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  billing_month   VARCHAR(7) NOT NULL,
  tenants_billed  INT        NOT NULL DEFAULT 0,
  run_by          VARCHAR(100),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Default admin (password: admin123)
-- Hash generated with: password_hash('admin123', PASSWORD_BCRYPT, ['cost'=>10])
INSERT INTO admins (username, password, full_name, email)
VALUES ('admin','$2y$10$TKh8H1.PfQx37YgCzwiKb.KjNyWgaHb9cbcoQgdIVFlYg7B77UdFm','Property Manager','admin@leaseflow.com')
ON DUPLICATE KEY UPDATE password='$2y$10$TKh8H1.PfQx37YgCzwiKb.KjNyWgaHb9cbcoQgdIVFlYg7B77UdFm';

-- Sample tenants
INSERT IGNORE INTO tenants (name,room,contact,email,rent,due_day,move_in_date,balance,notes) VALUES
('Maria Santos',    '101','09171234567','maria@email.com',8000, 5,'2024-01-01',8000,'Long-term tenant'),
('Jose Reyes',      '102','09281234567','jose@email.com', 7500,10,'2024-02-15',   0,''),
('Ana Cruz',        '103','09391234567','ana@email.com',  9000, 1,'2023-11-01',9000,'Prefers GCash'),
('Pedro Dela Cruz', '201','09461234567','',               6500,15,'2024-03-01',6500,''),
('Lita Gomez',      '202','09571234567','lita@email.com', 8500,20,'2024-01-20',   0,'Has parking slot');

-- Sample payments
INSERT IGNORE INTO payments (tenant_id,tenant_name,room,amount,payment_date,method,notes,recorded_by) VALUES
(1,'Maria Santos',   '101',8000,'2024-01-05','Cash',         'January', 'admin'),
(1,'Maria Santos',   '101',8000,'2024-02-05','GCash',        'February','admin'),
(1,'Maria Santos',   '101',8000,'2024-03-05','GCash',        'March',   'admin'),
(2,'Jose Reyes',     '102',7500,'2024-01-10','Bank Transfer','January', 'admin'),
(2,'Jose Reyes',     '102',7500,'2024-02-10','Bank Transfer','February','admin'),
(2,'Jose Reyes',     '102',7500,'2024-03-10','Cash',         'March',   'admin'),
(3,'Ana Cruz',       '103',9000,'2024-01-01','GCash',        'January', 'admin'),
(3,'Ana Cruz',       '103',9000,'2024-02-01','GCash',        'February','admin'),
(4,'Pedro Dela Cruz','201',6500,'2024-01-15','Cash',         'January', 'admin'),
(4,'Pedro Dela Cruz','201',6500,'2024-02-15','Cash',         'February','admin'),
(5,'Lita Gomez',     '202',8500,'2024-01-20','PayMaya',      'January', 'admin'),
(5,'Lita Gomez',     '202',8500,'2024-02-20','PayMaya',      'February','admin'),
(5,'Lita Gomez',     '202',8500,'2024-03-20','PayMaya',      'March',   'admin');