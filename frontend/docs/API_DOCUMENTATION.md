# API Documentation — Brgy. San Isidro Scholarships

Base URL: `http://127.0.0.1:8000/api`  
Interactive OpenAPI/Swagger UI: `http://127.0.0.1:8000/docs`  
OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

All protected endpoints require `Authorization: Bearer <access_token>`. Tokens expire after `ACCESS_TOKEN_MINUTES` (default 60). The server returns 401 for missing, invalid, or expired tokens and 403 when the authenticated role/ownership policy forbids the operation. JSON errors use FastAPI's `detail` field.

## Endpoints

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | API and MySQL health |
| POST | `/api/auth/register` | Public | Register a student |
| POST | `/api/auth/login` | Public | Login and receive JWT |
| GET | `/api/auth/me` | Authenticated | Current account |
| POST | `/api/auth/logout` | Authenticated | Logout acknowledgement; client discards token |
| GET | `/api/scholarships` | Student/Admin | Open scholarships for students; all for admin |
| POST | `/api/scholarships` | Admin | Create scholarship |
| PUT | `/api/scholarships/{id}` | Admin | Replace scholarship fields |
| DELETE | `/api/scholarships/{id}` | Admin | Delete if no application references it |
| GET | `/api/applications?mine=true` | Student | Own applications |
| GET | `/api/applications` | Admin | All applications |
| POST | `/api/applications` | Student | Submit one application per scholarship |
| PUT | `/api/applications/{id}` | Admin | Update status/admin note; approval gates enforced |
| DELETE | `/api/applications/{id}` | Admin | Delete application and stored files |
| GET | `/api/applicants` | Admin | Applicant list and identity status |
| PUT | `/api/applicants/{id}/verification` | Admin | Verify/reject applicant identity |
| GET | `/api/applications/{id}/documents` | Owner/Admin | List required documents |
| POST | `/api/documents/{id}/upload` | Document owner | Upload/replace PDF/JPG/JPEG/PNG, max 5 MB |
| DELETE | `/api/documents/{id}` | Document owner | Delete unverified file |
| PUT | `/api/documents/{id}/review` | Admin | Verify/reject uploaded document |
| GET | `/api/documents/{id}/download` | Owner/Admin | Download a stored document |
| GET | `/api/announcements` | Student/Admin | Published announcements for student; all for admin |
| POST | `/api/announcements` | Admin | Create announcement |
| PUT | `/api/announcements/{id}` | Admin | Update announcement |
| DELETE | `/api/announcements/{id}` | Admin | Delete announcement |
| GET | `/api/users` | Admin | List accounts |
| POST | `/api/users` | Admin | Create account |
| PUT | `/api/users/{id}` | Self/Admin | Update own profile; admin may manage role |
| DELETE | `/api/users/{id}` | Admin | Delete another account |

## Example requests and responses

### Register

`POST /api/auth/register`

```json
{
  "name": "Sample Student",
  "email": "student@example.test",
  "password": "ExamplePass123",
  "student_no": "SI-TEST-001",
  "course": "BS Information Technology"
}
```

Success (201): `{"ok":true,"id":123,"message":"Account created. You can now log in."}`. Duplicate email: 409.

### Login

`POST /api/auth/login`

```json
{"email":"student@example.test","password":"ExamplePass123"}
```

Success (200):

```json
{"access_token":"<JWT>","token_type":"bearer","expires_in":3600,"user":{"id":123,"name":"Sample Student","email":"student@example.test","role":"student"}}
```

### Submit application

`POST /api/applications` with bearer token:

```json
{"scholarship_id":1,"message":"I would like to apply."}
```

Success (201): `{"ok":true,"id":456}`. Duplicate application: 409. Closed/missing scholarship: 422.

### Update application

`PUT /api/applications/456` (admin token):

```json
{"status":"Under Review","admin_note":"Initial review completed."}
```

Allowed status values: `Pending`, `Under Review`, `Approved`, `Rejected`. Approval is rejected with 422 unless applicant identity is verified and every required document is uploaded and verified.

## Authentication and authorization

- Passwords are stored as bcrypt hashes; plaintext passwords are never returned.
- JWT includes subject, role, issued-at, and expiry claims and is signed with `JWT_SECRET`.
- Role checks are performed on the server, not trusted from the frontend.
- Students can only view/upload/delete their own application documents and update their own profile.
- Admin-only operations return 403 for student tokens.
- Never commit `.env`, real credentials, access tokens, or real student records.

## Compatibility note

The existing PHP endpoints are retained as a legacy reference. The updated frontend JavaScript targets the Python API at `http://127.0.0.1:8000/api`. Run the Python API and serve the frontend from XAMPP/Apache or another local static web server. Document preview/download is performed with an authenticated fetch request.
