USE brgy_san_isidro_scholarships;
ALTER TABLE users ADD COLUMN gender VARCHAR(20) NOT NULL DEFAULT 'Not specified' AFTER course;
