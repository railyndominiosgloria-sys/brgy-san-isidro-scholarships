# System Design

## Architecture and data flow

```mermaid
flowchart LR
  S[Student Browser] -->|HTTPS / JSON + Bearer JWT| F[Frontend HTML CSS JavaScript]
  A[Admin Browser] -->|HTTPS / JSON + Bearer JWT| F
  F -->|REST API requests| API[Python FastAPI]
  API -->|Parameterized SQL| DB[(MySQL Database)]
  API -->|Validated document files| FS[(Private uploads/requirements)]
  API -->|OpenAPI schema| DOCS[Swagger UI / OpenAPI]
```

## Entity relationship diagram

```mermaid
erDiagram
  USERS ||--o{ APPLICATIONS : submits
  SCHOLARSHIPS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o{ APPLICATION_DOCUMENTS : requires
  USERS {
    int id PK
    varchar name
    varchar email UK
    varchar student_no
    varchar course
    varchar password_hash
    enum role
    enum verification_status
    text verification_note
    timestamp verified_at
  }
  SCHOLARSHIPS {
    int id PK
    varchar title
    text description
    text eligibility
    text requirements
    decimal amount
    enum status
    date deadline
  }
  APPLICATIONS {
    int id PK
    int user_id FK
    int scholarship_id FK
    enum status
    text message
    text admin_note
    timestamp created_at
    timestamp updated_at
  }
  APPLICATION_DOCUMENTS {
    int id PK
    int application_id FK
    varchar requirement_name
    varchar stored_name
    varchar original_name
    varchar mime_type
    enum status
    text admin_note
    timestamp uploaded_at
  }
  ANNOUNCEMENTS {
    int id PK
    varchar title
    varchar category
    text content
    enum status
    timestamp created_at
  }
```

## Key business rules

1. A user has one role: `student` or `admin`.
2. Students see only open scholarships and their own applications.
3. A student may apply only once per scholarship; the clean SQL schema enforces `(user_id, scholarship_id)` uniqueness.
4. Every requirement text entry creates an `application_documents` row when an application is submitted.
5. An application can be approved only after the applicant identity and all required uploaded documents are verified.
6. A verified document and an approved application are locked against student replacement/deletion.
7. Uploaded documents are stored under a non-public upload directory and served only after owner/admin authorization.
