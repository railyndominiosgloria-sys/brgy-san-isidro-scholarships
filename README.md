## SYSTEM VIDEO LINK
https://drive.google.com/file/d/17_c6g-LHeQJoZK5kk03xivtKuCUi17Gf/view?usp=sharing


# Brgy. San Isidro Scholarships Management System

Scholarship portal with student/admin frontend, MySQL persistence, applicant identity verification, per-document review, and a Python FastAPI REST API using JWT bearer authentication. The original PHP API files are retained as a legacy reference/fallback; the updated frontend JavaScript is configured to call the Python API.

## Project contents

- `index.html`, `login.html`, `register.html`, `forgot-password.html`: public pages
- `student/`: student dashboard, scholarships, apply, applications, profile, notifications
- `admin/`: admin dashboard, applicants, scholarships, applications, announcements, users, reports
- `assets/`: CSS, JavaScript, images, logo
- `api/`: legacy PHP API retained for reference/fallback
- `python_api/`: active Python FastAPI backend, JWT authentication, dependencies, environment template
- `database.sql`: clean MySQL schema including applicant verification, required documents, and duplicate-application constraint
- `database/seed.sql`: sanitized demonstration scholarship and announcement records
- `database/unique_application_migration.sql`: optional migration for an existing database (check duplicates first)
- `docs/`: API documentation, system design/ERD, instructor approval note template
- `postman/`: Postman collection
- `tests/`: test log template


## Requirements

- Windows 10/11 (or Linux/macOS)
- XAMPP with Apache and MySQL/MariaDB
- Python 3.10 or later (3.11 recommended)
- pip
- Postman (for API tests)
- Modern browser

## Database setup (clean installation)

1. Start MySQL in XAMPP.
2. Open phpMyAdmin at `http://localhost/phpmyadmin`.
3. Import `database.sql`. It creates `brgy_san_isidro_scholarships` and all core tables.
4. Optionally import `database/seed.sql` for sanitized demo scholarship/announcement records.
5. Copy the project folder to `C:\xampp\htdocs\brgy_san_isidro_scholarships`.
6. Do not import `database_upgrade_verification.sql` on a clean install: applicant verification columns are already included in the updated `database.sql`.

### Existing database upgrade

Back up the database first. If your existing `users` table does not yet have `verification_status`, `verification_note`, and `verified_at`, apply `database_upgrade_verification.sql`. If `application_documents` is absent, apply `database_requirements_update.sql`. Before applying `database/unique_application_migration.sql`, run the duplicate-check query included in that file and resolve any duplicates. Do not run an `ALTER TABLE` twice.

## Python API setup

Open Command Prompt in `python_api`:

```bat
cd C:\xampp\htdocs\brgy_san_isidro_scholarships\python_api
py -m venv .venv
.venv\Scripts\activate
py -m pip install -r requirements.txt
copy .env.example .env
```

Edit `.env` with your local MySQL credentials. For local XAMPP root with blank password, `DB_USER=root` and `DB_PASSWORD=` may be used only on a local development machine. For safer evaluation, create a dedicated MySQL user with access only to this database. Replace `JWT_SECRET` with a long random secret (at least 32 characters); never commit the real `.env` file.

Start the API:

```bat
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Check `http://127.0.0.1:8000/api/health`. Swagger UI: `http://127.0.0.1:8000/docs`.

## Start the frontend

1. Keep Apache and MySQL running in XAMPP.
2. Keep the Python API running on port `8000` in a separate Command Prompt.
3. Open `http://localhost/brgy_san_isidro_scholarships/`.
4. The updated `assets/js/app.js` sends API requests to `http://127.0.0.1:8000/api/` and stores the JWT in browser local storage.
5. If you serve the frontend from a different origin/port, add that exact origin to `CORS_ORIGINS` in `.env` and restart the API.

## Create test accounts

1. Register a student through the registration page or `POST /api/auth/register`.
2. To create an evaluation admin account, register a separate test account first.
3. In phpMyAdmin, promote only that designated test account:

```sql
UPDATE users SET role='admin' WHERE email='admin-test@example.test';
```

4. Log in again to receive a token containing the updated role.
5. Never include a real password or live JWT in the submission. Put placeholder values in exported Postman variables.

No default admin password is embedded in this project.

## Ports and URLs

| Service | Default |
|---|---|
| Apache frontend | `http://localhost:80` |
| MySQL | `127.0.0.1:3306` |
| Python REST API | `http://127.0.0.1:8000` |
| Swagger UI | `http://127.0.0.1:8000/docs` |
| OpenAPI JSON | `http://127.0.0.1:8000/openapi.json` |

## API and security

See `docs/API_DOCUMENTATION.md`. Authentication uses short-lived JWT bearer tokens. Passwords are bcrypt-hashed. Role and ownership checks are enforced server-side. Student applications are unique per scholarship; approval requires verified applicant identity and every required document to be uploaded and verified. Uploads are limited to PDF/JPG/JPEG/PNG, 5 MB, and checked against file signatures.

## Postman tests

1. Import `postman/Brgy_San_Isidro_Scholarships.postman_collection.json`.
2. Set collection variables locally. Register and login with a synthetic test student. The login request saves `studentToken` automatically.
3. Obtain a separate admin token from the designated test admin login and set `adminToken` locally.
4. Run the positive and negative cases. Record actual response status/body and MySQL checks in `tests/TEST_LOG_TEMPLATE.md`.
5. Do not report a test as PASS until you execute it against the running API and database.

## Troubleshooting

- `API connection failed`: confirm Uvicorn is running on port 8000 and the frontend uses the correct URL.
- `503` from `/api/health`: check MySQL service, DB host/port/name, username, and password in `.env`.
- `401`: log in again; the JWT may be missing, invalid, or expired.
- `403`: confirm the account role and ownership; do not bypass the backend check.
- `409`: inspect duplicate email/application or a scholarship still linked to applications.
- `422`: inspect the validation detail returned by the API; correct the request data.
- CORS error: add the exact frontend origin to `CORS_ORIGINS` and restart Uvicorn.
- Upload failure: check the file is PDF/JPG/JPEG/PNG, at most 5 MB, and the upload folder is writable.
- MySQL unique-index migration failure: inspect and resolve duplicate `(user_id, scholarship_id)` pairs before retrying.

## Evaluation deliverables

- Source code: this project folder
- Database: `database.sql`, `database/seed.sql`, migration scripts
- Setup guide: this README
- API documentation: `docs/API_DOCUMENTATION.md` and live Swagger/OpenAPI
- Postman: `postman/Brgy_San_Isidro_Scholarships.postman_collection.json`
- System design: `docs/SYSTEM_DESIGN.md` (Mermaid architecture and ERD)
- Testing/security: `tests/TEST_LOG_TEMPLATE.md` (must be completed from actual tests)
- Individual contribution: create one completed copy of `contributions/CONTRIBUTION_STATEMENT_TEMPLATE.md` per partner
- Backend approval: complete `docs/BACKEND_APPROVAL_NOTE_TEMPLATE.md` only after consulting Mr. Lorie Castardo

## Important submission notes

- This package includes the Python API and frontend wiring, but the API has not been live-tested against your own XAMPP/MySQL instance in this environment. Run all test cases before marking them passed.
- Instructor approval and individual contribution details require truthful input from the instructor and each student; they cannot be generated or assumed.
- For public deployment, configure HTTPS, a production secret manager, database least-privilege access, rate limiting, audit logging, backups, privacy notice/consent, and secure operational monitoring.


## Homepage scholarship listing and printable admin reports

The public homepage now includes an **Available Scholarships** navigation link and section. It reads from the public `GET /api/public/scholarships` endpoint, which returns only Open scholarship records whose deadline has not passed (or has no deadline). Keep the Python API running on port 8000 while using the local frontend.

The Admin > Reports page now supports printable:
- All Applicants
- Approved, Rejected, Under Review, and Pending application lists
- Verified, Unverified, and Rejected applicant-verification lists
- Scholarship Summary by program

Each printout includes the Municipality of San Isidro and system header, report title, date/time generated, record count, applicant/program details, prepared-by and noted-by signature lines, and a system footer. Printing opens a separate browser print window; allow pop-ups for the local site.


## Admin Analytics, Gender Statistics, Backup and Restore

1. Back up your current database before changing the schema.
2. In phpMyAdmin, select the active database configured in `python_api/.env` (normally `brgy_san_isidro_scholarships`) and import `database/gender_analytics_migration.sql`. Run this migration only once. Existing users default to `Not specified`; edit the users table if you have verified gender information.
3. New student registrations include a gender field. The Admin Dashboard provides weekly, monthly, and yearly application trends with Male (red) and Female (orange) count buttons.
4. Open Admin > Settings to create a ZIP backup or restore a ZIP previously created by this system. Backups include the supported database tables and files in `uploads/`. Restore replaces current records, so download a current backup first.
5. Backup and restore endpoints are admin-only. Keep downloaded ZIP backups private because they contain personal data.
