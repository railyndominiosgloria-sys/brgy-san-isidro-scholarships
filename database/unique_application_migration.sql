-- Run only after checking that there are no duplicate user_id + scholarship_id pairs.
-- Check duplicates first:
-- SELECT user_id, scholarship_id, COUNT(*) AS copies
-- FROM applications GROUP BY user_id, scholarship_id HAVING COUNT(*) > 1;
-- Resolve any returned duplicates manually before running the ALTER statement.
ALTER TABLE applications
  ADD UNIQUE KEY uq_user_scholarship (user_id, scholarship_id);
