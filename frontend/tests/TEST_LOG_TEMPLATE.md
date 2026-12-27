# Testing and Security Test Log

**Project:** Brgy. San Isidro Scholarships Management System  
**Build/version:** ____________________  
**Date tested:** ____________________  
**Tester(s):** ____________________  
**Environment:** Windows / XAMPP / MySQL / Python version: ____________________

> Fill Actual Result, Pass/Fail, and Evidence only after running the test. A screenshot alone does not prove the request worked; retain Postman response status/body and verify database changes where specified.

| ID | Test / input | Expected result | Actual result | Pass/Fail | Evidence |
|---|---|---|---|---|---|
| TC-01 | Register valid student via Python API | 201; account saved in MySQL | To be recorded | NOT RUN | |
| TC-02 | Login with valid credentials | 200; bearer token returned; frontend sends token | To be recorded | NOT RUN | |
| TC-03 | Protected GET without token | 401; no protected data | To be recorded | NOT RUN | |
| TC-04 | Invalid or expired token | 401; rejected before protected work | To be recorded | NOT RUN | |
| TC-05 | Student calls admin-only operation | 403; no transaction | To be recorded | NOT RUN | |
| TC-06 | Student requests another user's resource ID | 403 or 404; no foreign data | To be recorded | NOT RUN | |
| TC-07 | Invalid data entered through frontend | Helpful field-level message; no request/record if invalid | To be recorded | NOT RUN | |
| TC-08 | Bypass frontend validation and send invalid API body | 422/400; database unchanged | To be recorded | NOT RUN | |
| TC-09 | Register duplicate email / apply twice | 409; no duplicate row | To be recorded | NOT RUN | |
| TC-10 | Submit scholarship application | 201; application and required-document rows saved in MySQL | To be recorded | NOT RUN | |
| TC-11 | Stop Python API while frontend is open | Clear connection error; no false success or internal trace | To be recorded | NOT RUN | |

## Corrected defect record (required)

| Field | Record |
|---|---|
| Defect ID | DEF-01 |
| Original behavior | To be filled with a defect actually reproduced |
| Root cause | To be determined |
| Correction made | To be filled with the actual code change |
| Retest performed | Date and tester |
| Retest result | Pass/Fail |
| Evidence | Screenshot, request/response, commit or code diff |

## MySQL verification evidence

Record the SQL query used and the returned row(s), with private student data masked. Example for checking an application:

```sql
SELECT id, user_id, scholarship_id, status, created_at
FROM applications
ORDER BY id DESC LIMIT 5;
```

## Sign-off

Student 1: ____________________  Date: __________  
Student 2: ____________________  Date: __________
