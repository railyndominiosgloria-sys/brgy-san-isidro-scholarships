USE brgy_san_isidro_scholarships;

-- Run this once in phpMyAdmin after selecting the project database.
ALTER TABLE users
  ADD COLUMN verification_status ENUM('Unverified','Pending','Verified','Rejected') NOT NULL DEFAULT 'Unverified',
  ADD COLUMN verification_note TEXT NULL,
  ADD COLUMN verified_at DATETIME NULL;

-- Useful indexes for applicant and document review screens.
ALTER TABLE application_documents ADD INDEX idx_document_status (status);
ALTER TABLE applications ADD INDEX idx_application_status (status);
