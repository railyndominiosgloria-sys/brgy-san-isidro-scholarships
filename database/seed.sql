USE brgy_san_isidro_scholarships;

-- Sanitized demonstration data only. No real student records or passwords.
INSERT INTO scholarships (title, description, eligibility, requirements, amount, status, deadline)
SELECT 'Sample Municipal Scholarship',
       'Demonstration scholarship record. Replace with an authorized program.',
       'For testing only; replace with official eligibility criteria.',
       'Certificate of Registration, Transcript of Records, Barangay Clearance',
       5000.00, 'Open', '2027-03-31'
WHERE NOT EXISTS (SELECT 1 FROM scholarships WHERE title='Sample Municipal Scholarship');

INSERT INTO announcements (title, category, content, status)
SELECT 'System Test Announcement', 'General',
       'This is sanitized sample content for testing the announcements module.', 'Published'
WHERE NOT EXISTS (SELECT 1 FROM announcements WHERE title='System Test Announcement');

-- Register an account through /api/auth/register, then promote only the designated
-- test administrator manually in phpMyAdmin:
-- UPDATE users SET role='admin' WHERE email='admin-test@example.test';
