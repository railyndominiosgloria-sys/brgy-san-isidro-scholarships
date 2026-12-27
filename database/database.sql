CREATE DATABASE IF NOT EXISTS brgy_san_isidro_scholarships_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE brgy_san_isidro_scholarships_test;

CREATE TABLE IF NOT EXISTS users(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(160) NOT NULL,email VARCHAR(190) NOT NULL UNIQUE,student_no VARCHAR(80) DEFAULT '',course VARCHAR(160) DEFAULT '',password_hash VARCHAR(255) NOT NULL,role ENUM('student','admin') NOT NULL DEFAULT 'student',verification_status ENUM('Unverified','Pending','Verified','Rejected') NOT NULL DEFAULT 'Unverified',verification_note TEXT NULL,verified_at TIMESTAMP NULL DEFAULT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scholarships(id INT AUTO_INCREMENT PRIMARY KEY,title VARCHAR(200) NOT NULL,description TEXT,eligibility TEXT,requirements TEXT,amount DECIMAL(12,2) DEFAULT 0,status ENUM('Open','Closed','Draft') NOT NULL DEFAULT 'Open',deadline DATE NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,scholarship_id INT NOT NULL,status ENUM('Pending','Under Review','Approved','Rejected') NOT NULL DEFAULT 'Pending',message TEXT,admin_note TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,CONSTRAINT fk_app_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,CONSTRAINT fk_app_scholarship FOREIGN KEY(scholarship_id) REFERENCES scholarships(id) ON DELETE RESTRICT,UNIQUE KEY uq_user_scholarship (user_id, scholarship_id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements(id INT AUTO_INCREMENT PRIMARY KEY,title VARCHAR(200) NOT NULL,category VARCHAR(100) DEFAULT 'General',content TEXT,status ENUM('Draft','Published') DEFAULT 'Draft',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;


USE brgy_san_isidro_scholarships_test;

CREATE TABLE IF NOT EXISTS application_documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT NOT NULL,
    requirement_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) DEFAULT NULL,
    original_name VARCHAR(255) DEFAULT NULL,
    mime_type VARCHAR(100) DEFAULT NULL,
    status ENUM('Missing','Pending','Verified','Rejected') NOT NULL DEFAULT 'Missing',
    admin_note TEXT,
    uploaded_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_document_application FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    INDEX idx_application_documents_application (application_id)
) ENGINE=InnoDB;
