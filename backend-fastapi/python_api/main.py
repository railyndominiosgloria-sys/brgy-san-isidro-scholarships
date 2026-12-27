"""Python REST API for Brgy. San Isidro Scholarships Management System.
Run from this directory: uvicorn main:app --reload --host 127.0.0.1 --port 8000
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
import os, re, secrets, shutil, uuid, json, zipfile, io

import jwt
import mysql.connector
from mysql.connector import IntegrityError
from fastapi import FastAPI, Depends, HTTPException, Header, UploadFile, File, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from dotenv import load_dotenv

load_dotenv()
BASE = Path(__file__).resolve().parent
UPLOAD_DIR = Path(os.getenv('UPLOAD_DIR', str(BASE.parent / 'uploads' / 'requirements'))).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
SECRET = os.getenv('JWT_SECRET', '')
if len(SECRET) < 32:
    # Development fallback only. Set a private random JWT_SECRET in .env before use.
    SECRET = 'DEV-ONLY-change-this-secret-before-deployment-' + secrets.token_hex(16)
ALGORITHM = 'HS256'
TOKEN_MINUTES = int(os.getenv('ACCESS_TOKEN_MINUTES', '60'))
pwd = CryptContext(schemes=['bcrypt'], deprecated='auto')

app = FastAPI(title='Brgy. San Isidro Scholarships API', version='1.0.0', description='REST API with JWT bearer authentication and role/ownership authorization.')
origins = [x.strip() for x in os.getenv('CORS_ORIGINS', 'http://localhost,http://127.0.0.1').split(',') if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False, allow_methods=['*'], allow_headers=['*'])


def db():
    return mysql.connector.connect(host=os.getenv('DB_HOST','127.0.0.1'), port=int(os.getenv('DB_PORT','3306')), user=os.getenv('DB_USER','root'), password=os.getenv('DB_PASSWORD',''), database=os.getenv('DB_NAME','brgy_san_isidro_scholarships'), charset='utf8mb4')


def query(sql, params=(), one=False, commit=False):
    conn = db(); cur = conn.cursor(dictionary=True)
    try:
        cur.execute(sql, params)
        data = cur.fetchone() if one else cur.fetchall()
        if commit: conn.commit()
        return data, cur.lastrowid, cur.rowcount
    finally:
        cur.close(); conn.close()


def clean_user(row):
    if not row: return None
    row.pop('password_hash', None)
    return row


def token_for(user):
    now = datetime.now(timezone.utc)
    return jwt.encode({'sub': str(user['id']), 'role': user['role'], 'iat': now, 'exp': now + timedelta(minutes=TOKEN_MINUTES)}, SECRET, algorithm=ALGORITHM)


def current_user(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith('bearer '):
        raise HTTPException(401, 'Authentication token is required.')
    token = authorization.split(' ',1)[1].strip()
    try:
        payload = jwt.decode(token, SECRET, algorithms=[ALGORITHM])
        user, _, _ = query('SELECT id,name,email,student_no,course,gender,role,verification_status FROM users WHERE id=%s', (int(payload['sub']),), one=True)
        if not user: raise HTTPException(401, 'Account no longer exists.')
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, 'Authentication token has expired.')
    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise HTTPException(401, 'Invalid authentication token.')


def admin(user=Depends(current_user)):
    if user['role'] != 'admin': raise HTTPException(403, 'Admin role is required for this operation.')
    return user


def student(user=Depends(current_user)):
    if user['role'] != 'student': raise HTTPException(403, 'Student role is required for this operation.')
    return user


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    student_no: str = ''
    course: str = ''
    gender: str = 'Not specified'

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ScholarshipIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    eligibility: str | None = None
    requirements: str | None = None
    amount: Decimal = Decimal('0')
    status: str = 'Open'
    deadline: str | None = None

class ApplicationIn(BaseModel):
    scholarship_id: int = Field(gt=0)
    message: str = ''

class ApplicationUpdate(BaseModel):
    status: str
    admin_note: str = ''

class StudentApplicationUpdate(BaseModel):
    message: str = Field(min_length=10, max_length=1000)

class ApplicantUpdate(BaseModel):
    verification_status: str
    verification_note: str = ''

class AnnouncementIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = 'General'
    content: str = ''
    status: str = 'Draft'

class UserUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    student_no: str = ''
    course: str = ''
    role: str | None = None


@app.get('/api/health')
def health():
    try:
        query('SELECT 1', one=True)
        return {'status':'ok','database':'connected'}
    except Exception:
        raise HTTPException(503, 'API is running but the database is unavailable.')

@app.post('/api/auth/register', status_code=201)
def register(data: RegisterIn):
    try:
        _, uid, _ = query('INSERT INTO users(name,email,student_no,course,gender,password_hash,role) VALUES(%s,%s,%s,%s,%s,%s,%s)', (data.name.strip(), data.email.lower(), data.student_no.strip(), data.course.strip(), data.gender if data.gender in ['Male','Female'] else 'Not specified', pwd.hash(data.password), 'student'), commit=True)
        return {'ok':True,'id':uid,'message':'Account created. You can now log in.'}
    except IntegrityError:
        raise HTTPException(409, 'Email is already registered.')

@app.post('/api/auth/login')
def login(data: LoginIn):
    user, _, _ = query('SELECT id,name,email,student_no,course,password_hash,role,verification_status FROM users WHERE email=%s', (data.email.lower(),), one=True)
    if not user or not pwd.verify(data.password, user['password_hash']): raise HTTPException(401, 'Incorrect email or password.')
    clean_user(user)
    return {'access_token':token_for(user),'token_type':'bearer','expires_in':TOKEN_MINUTES*60,'user':user}

@app.get('/api/auth/me')
def me(user=Depends(current_user)): return {'user':user}

@app.post('/api/auth/logout')
def logout(user=Depends(current_user)): return {'ok':True,'message':'Client token cleared. JWT expires automatically.'}

@app.get('/api/public/scholarships')
def public_scholarships():
    # Public homepage endpoint: expose only currently open scholarship opportunities.
    rows, _, _ = query(
        "SELECT id,title,description,eligibility,requirements,amount,status,deadline "
        "FROM scholarships WHERE status='Open' AND (deadline IS NULL OR deadline='' OR deadline>=CURDATE()) "
        "ORDER BY deadline IS NULL, deadline ASC, created_at DESC"
    )
    return {'items': rows}


@app.get('/api/scholarships')
def list_scholarships(user=Depends(current_user)):
    if user['role']=='admin': rows,_,_=query('SELECT * FROM scholarships ORDER BY created_at DESC')
    else: rows,_,_=query("SELECT * FROM scholarships WHERE status='Open' ORDER BY created_at DESC")
    return {'items':rows}

@app.post('/api/scholarships', status_code=201)
def create_scholarship(data: ScholarshipIn, user=Depends(admin)):
    if data.status not in ['Open','Closed','Draft']: raise HTTPException(422,'Invalid scholarship status.')
    _, sid, _ = query('INSERT INTO scholarships(title,description,eligibility,requirements,amount,status,deadline) VALUES(%s,%s,%s,%s,%s,%s,%s)', (data.title.strip(),data.description,data.eligibility,data.requirements,data.amount,data.status,data.deadline or None), commit=True)
    return {'ok':True,'id':sid}

@app.put('/api/scholarships/{sid}')
def update_scholarship(sid:int, data:ScholarshipIn, user=Depends(admin)):
    if data.status not in ['Open','Closed','Draft']: raise HTTPException(422,'Invalid scholarship status.')
    _,_,n=query('UPDATE scholarships SET title=%s,description=%s,eligibility=%s,requirements=%s,amount=%s,status=%s,deadline=%s WHERE id=%s',(data.title.strip(),data.description,data.eligibility,data.requirements,data.amount,data.status,data.deadline or None,sid),commit=True)
    if not n: raise HTTPException(404,'Scholarship not found.')
    return {'ok':True}

@app.delete('/api/scholarships/{sid}')
def delete_scholarship(sid:int,user=Depends(admin)):
    try:
        _,_,n=query('DELETE FROM scholarships WHERE id=%s',(sid,),commit=True)
        if not n: raise HTTPException(404,'Scholarship not found.')
        return {'ok':True}
    except IntegrityError: raise HTTPException(409,'Scholarship has existing applications and cannot be deleted.')

@app.get('/api/applications')
def list_applications(mine:bool=Query(False), user=Depends(current_user)):
    if user['role']=='admin':
        rows,_,_=query("SELECT a.id,a.user_id,a.scholarship_id,a.status,a.message,a.admin_note,a.created_at,u.name,u.email,u.student_no,u.course,u.gender,u.verification_status applicant_verification_status,s.title scholarship FROM applications a JOIN users u ON u.id=a.user_id JOIN scholarships s ON s.id=a.scholarship_id ORDER BY a.created_at DESC")
    else:
        if not mine: raise HTTPException(403,'Students may only view their own applications. Use mine=true.')
        rows,_,_=query('SELECT a.id,a.status,a.message,a.admin_note,a.created_at,s.title scholarship FROM applications a JOIN scholarships s ON s.id=a.scholarship_id WHERE a.user_id=%s ORDER BY a.created_at DESC',(user['id'],))
    return {'items':rows}

@app.post('/api/applications',status_code=201)
def create_application(data:ApplicationIn,user=Depends(student)):
    scholarship,_,_=query("SELECT id,requirements FROM scholarships WHERE id=%s AND status='Open'",(data.scholarship_id,),one=True)
    if not scholarship: raise HTTPException(422,'Scholarship is not open.')
    exists,_,_=query('SELECT id FROM applications WHERE user_id=%s AND scholarship_id=%s',(user['id'],data.scholarship_id),one=True)
    if exists: raise HTTPException(409,'You already applied to this scholarship.')
    conn=db(); cur=conn.cursor()
    try:
        cur.execute('INSERT INTO applications(user_id,scholarship_id,message) VALUES(%s,%s,%s)',(user['id'],data.scholarship_id,data.message.strip()))
        aid=cur.lastrowid
        reqs=re.split(r'[\r\n,;]+', scholarship.get('requirements') or '')
        for item in reqs:
            if item.strip(): cur.execute('INSERT INTO application_documents(application_id,requirement_name) VALUES(%s,%s)',(aid,item.strip()))
        conn.commit(); return {'ok':True,'id':aid}
    except IntegrityError:
        conn.rollback(); raise HTTPException(409,'You already applied to this scholarship.')
    finally: cur.close(); conn.close()

@app.put('/api/applications/{aid}')
def update_application(
    aid: int,
    data: ApplicationUpdate | StudentApplicationUpdate,
    user=Depends(current_user)
):
    # STUDENT: update their own Pending application message only
    if user['role'] == 'student':
        if not isinstance(data, StudentApplicationUpdate):
            raise HTTPException(
                403,
                'Students may only update their application message.'
            )

        application, _, _ = query(
            'SELECT id FROM applications '
            'WHERE id=%s AND user_id=%s AND status=%s',
            (aid, user['id'], 'Pending'),
            one=True
        )

        if not application:
            raise HTTPException(
                404,
                'Pending application not found or you do not own it.'
            )

        query(
            'UPDATE applications SET message=%s WHERE id=%s',
            (data.message.strip(), aid),
            commit=True
        )

        return {
            'ok': True,
            'message': 'Application message updated successfully.'
        }

    # ADMIN: update application status and admin note
    if user['role'] != 'admin':
        raise HTTPException(403, 'Access denied.')

    if not isinstance(data, ApplicationUpdate):
        raise HTTPException(
            422,
            'Admin must provide an application status.'
        )

    if data.status not in ['Pending', 'Under Review', 'Approved', 'Rejected']:
        raise HTTPException(422, 'Invalid application status.')

    if data.status == 'Approved':
        row, _, _ = query(
            'SELECT u.verification_status '
            'FROM applications a '
            'JOIN users u ON u.id=a.user_id '
            'WHERE a.id=%s',
            (aid,),
            one=True
        )

        if not row:
            raise HTTPException(404, 'Application not found.')

        if row['verification_status'] != 'Verified':
            raise HTTPException(
                422,
                'Cannot approve: verify applicant identity first.'
            )

        docs, _, _ = query(
            "SELECT COUNT(*) total, "
            "SUM(status='Verified' AND stored_name IS NOT NULL "
            "AND stored_name<>'') verified "
            "FROM application_documents WHERE application_id=%s",
            (aid,),
            one=True
        )

        if not docs['total']:
            raise HTTPException(
                422,
                'Cannot approve: no mandatory requirements are configured.'
            )

        if int(docs['verified'] or 0) != int(docs['total']):
            raise HTTPException(
                422,
                'Cannot approve: verify every required document first.'
            )

    application, _, _ = query(
        'SELECT id FROM applications WHERE id=%s',
        (aid,),
        one=True
    )

    if not application:
        raise HTTPException(404, 'Application not found.')

    query(
        'UPDATE applications SET status=%s, admin_note=%s WHERE id=%s',
        (data.status, data.admin_note.strip(), aid),
        commit=True
    )

    return {'ok': True, 'message': 'Application updated successfully.'}

@app.delete('/api/applications/{aid}')
def delete_application(aid: int, user=Depends(current_user)):

    application, _, _ = query(
        'SELECT id, user_id, status FROM applications WHERE id=%s',
        (aid,),
        one=True
    )

    if not application:
        raise HTTPException(404, 'Application not found.')

    # STUDENT: own Pending applications only
    if user['role'] == 'student':
        if int(application['user_id']) != int(user['id']):
            raise HTTPException(404, 'Application not found.')

        if application['status'] != 'Pending':
            raise HTTPException(
                403,
                'Only Pending applications can be deleted.'
            )

    # Only admins and students are allowed
    elif user['role'] != 'admin':
        raise HTTPException(403, 'Access denied.')

    # Get uploaded document filenames before deleting the application
    rows, _, _ = query(
        'SELECT stored_name FROM application_documents WHERE application_id=%s',
        (aid,)
    )

    query(
        'DELETE FROM applications WHERE id=%s',
        (aid,),
        commit=True
    )

    # Remove uploaded files from the requirements folder
    for row in rows:
        if row.get('stored_name'):
            p = (UPLOAD_DIR / Path(row['stored_name']).name).resolve()

            if p.parent == UPLOAD_DIR and p.exists():
                p.unlink()

    return {
        'ok': True,
        'message': 'Application deleted successfully.'
    }

@app.get('/api/applicants')
def applicants(user=Depends(admin)):
    rows,_,_=query("SELECT u.id,u.name,u.email,u.student_no,u.course,u.gender,u.created_at,u.verification_status,u.verification_note,u.verified_at,COUNT(DISTINCT a.id) application_count FROM users u LEFT JOIN applications a ON a.user_id=u.id WHERE u.role='student' GROUP BY u.id ORDER BY u.created_at DESC")
    return {'items':rows}

@app.put('/api/applicants/{uid}/verification')
def verify_applicant(uid:int,data:ApplicantUpdate,user=Depends(admin)):
    if data.verification_status not in ['Pending','Verified','Rejected']: raise HTTPException(422,'Invalid verification status.')
    if data.verification_status=='Rejected' and not data.verification_note.strip(): raise HTTPException(422,'A reason is required when rejecting an applicant.')
    _,_,n=query("UPDATE users SET verification_status=%s,verification_note=%s,verified_at=IF(%s='Verified',NOW(),NULL) WHERE id=%s AND role='student'",(data.verification_status,data.verification_note.strip(),data.verification_status,uid),commit=True)
    if not n:
        found,_,_=query("SELECT id FROM users WHERE id=%s AND role='student'",(uid,),one=True)
        if not found: raise HTTPException(404,'Applicant not found.')
    return {'ok':True}

@app.get('/api/applications/{aid}/documents')
def documents(aid:int,user=Depends(current_user)):
    approw,_,_=query('SELECT user_id FROM applications WHERE id=%s',(aid,),one=True)
    if not approw: raise HTTPException(404,'Application not found.')
    if user['role']!='admin' and int(approw['user_id'])!=int(user['id']): raise HTTPException(403,'You cannot access another student’s documents.')
    rows,_,_=query('SELECT id,application_id,requirement_name,original_name,status,admin_note,uploaded_at FROM application_documents WHERE application_id=%s ORDER BY id',(aid,))
    return {'items':rows}

@app.post('/api/documents/{docid}/upload')
async def upload_document(docid:int,document:UploadFile=File(...),user=Depends(student)):
    doc,_,_=query('SELECT d.*,a.user_id,a.status application_status FROM application_documents d JOIN applications a ON a.id=d.application_id WHERE d.id=%s',(docid,),one=True)
    if not doc or int(doc['user_id'])!=int(user['id']): raise HTTPException(404,'Requirement not found.')
    if doc['application_status']=='Approved' or doc['status']=='Verified': raise HTTPException(403,'Approved applications and verified documents are locked.')
    ext=Path(document.filename or '').suffix.lower(); allowed={'.pdf':'application/pdf','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png'}
    if ext not in allowed: raise HTTPException(422,'Only PDF, JPG, JPEG, and PNG files are allowed.')
    content=await document.read(5*1024*1024+1)
    if len(content)>5*1024*1024: raise HTTPException(422,'Maximum file size is 5 MB.')
    # Validate file signatures without trusting the client-provided MIME type.
    if ext == '.pdf': mime = 'application/pdf' if content.startswith(b'%PDF-') else 'invalid'
    elif ext in ['.jpg', '.jpeg']: mime = 'image/jpeg' if content.startswith(b'\xff\xd8\xff') else 'invalid'
    else: mime = 'image/png' if content.startswith(b'\x89PNG\r\n\x1a\n') else 'invalid'
    if mime!=allowed[ext]: raise HTTPException(422,'File content does not match its extension.')
    stored=uuid.uuid4().hex+ext; target=UPLOAD_DIR/stored; target.write_bytes(content)
    if doc.get('stored_name'):
        old=(UPLOAD_DIR/Path(doc['stored_name']).name).resolve()
        if old.parent==UPLOAD_DIR and old.exists(): old.unlink()
    query("UPDATE application_documents SET stored_name=%s,original_name=%s,mime_type=%s,status='Pending',admin_note=NULL,uploaded_at=NOW() WHERE id=%s",(stored,Path(document.filename).name,mime,docid),commit=True)
    return {'ok':True,'message':'Document uploaded and awaiting verification.'}

@app.delete('/api/documents/{docid}')
def delete_document(docid:int,user=Depends(student)):
    doc,_,_=query('SELECT d.*,a.user_id,a.status application_status FROM application_documents d JOIN applications a ON a.id=d.application_id WHERE d.id=%s',(docid,),one=True)
    if not doc or int(doc['user_id'])!=int(user['id']): raise HTTPException(404,'Requirement not found.')
    if doc['application_status']=='Approved' or doc['status']=='Verified': raise HTTPException(403,'Approved applications and verified documents are locked.')
    if doc.get('stored_name'):
        p=(UPLOAD_DIR/Path(doc['stored_name']).name).resolve()
        if p.parent==UPLOAD_DIR and p.exists(): p.unlink()
    query("UPDATE application_documents SET stored_name=NULL,original_name=NULL,mime_type=NULL,status='Missing',admin_note=NULL,uploaded_at=NULL WHERE id=%s",(docid,),commit=True)
    return {'ok':True}

@app.put('/api/documents/{docid}/review')
def review_document(docid:int,status:str=Form(...),admin_note:str=Form(''),user=Depends(admin)):
    if status not in ['Verified','Rejected']: raise HTTPException(422,'Document status must be Verified or Rejected.')
    if status=='Rejected' and not admin_note.strip(): raise HTTPException(422,'A rejection reason is required.')
    _,_,n=query('UPDATE application_documents SET status=%s,admin_note=%s WHERE id=%s AND stored_name IS NOT NULL',(status,admin_note.strip(),docid),commit=True)
    if not n: raise HTTPException(404,'Uploaded document not found.')
    return {'ok':True}

@app.get('/api/documents/{docid}/download')
def download_document(docid:int,user=Depends(current_user)):
    doc,_,_=query('SELECT d.stored_name,d.original_name,a.user_id FROM application_documents d JOIN applications a ON a.id=d.application_id WHERE d.id=%s',(docid,),one=True)
    if not doc: raise HTTPException(404,'Document not found.')
    if user['role']!='admin' and int(doc['user_id'])!=int(user['id']): raise HTTPException(403,'Access denied.')
    path=(UPLOAD_DIR/Path(doc['stored_name']).name).resolve()
    if path.parent!=UPLOAD_DIR or not path.is_file(): raise HTTPException(404,'Stored file not found.')
    return FileResponse(path,filename=doc['original_name'] or path.name)

@app.get('/api/announcements')
def announcements(user=Depends(current_user)):
    if user['role']=='admin': rows,_,_=query('SELECT * FROM announcements ORDER BY created_at DESC')
    else: rows,_,_=query("SELECT * FROM announcements WHERE status='Published' ORDER BY created_at DESC")
    return {'items':rows}

@app.post('/api/announcements',status_code=201)
def add_announcement(data:AnnouncementIn,user=Depends(admin)):
    if data.status not in ['Draft','Published']: raise HTTPException(422,'Invalid announcement status.')
    _,rid,_=query('INSERT INTO announcements(title,category,content,status) VALUES(%s,%s,%s,%s)',(data.title,data.category,data.content,data.status),commit=True)
    return {'ok':True,'id':rid}

@app.put('/api/announcements/{rid}')
def edit_announcement(rid:int,data:AnnouncementIn,user=Depends(admin)):
    if data.status not in ['Draft','Published']: raise HTTPException(422,'Invalid announcement status.')
    _,_,n=query('UPDATE announcements SET title=%s,category=%s,content=%s,status=%s WHERE id=%s',(data.title,data.category,data.content,data.status,rid),commit=True)
    if not n: raise HTTPException(404,'Announcement not found.')
    return {'ok':True}

@app.delete('/api/announcements/{rid}')
def remove_announcement(rid:int,user=Depends(admin)):
    _,_,n=query('DELETE FROM announcements WHERE id=%s',(rid,),commit=True)
    if not n: raise HTTPException(404,'Announcement not found.')
    return {'ok':True}

@app.get('/api/users')
def users(user=Depends(admin)):
    rows,_,_=query('SELECT id,name,email,student_no,course,role,created_at FROM users ORDER BY created_at DESC')
    return {'items':rows}

@app.post('/api/users',status_code=201)
def add_user(data:dict,user=Depends(admin)):
    try:
        role=data.get('role','student')
        if role not in ['student','admin']: raise HTTPException(422,'Invalid role.')
        if len(data.get('password',''))<8: raise HTTPException(422,'Password must contain at least 8 characters.')
        _,uid,_=query('INSERT INTO users(name,email,student_no,course,gender,password_hash,role) VALUES(%s,%s,%s,%s,%s,%s,%s)',(data.get('name','').strip(),data.get('email','').lower(),data.get('student_no',''),data.get('course',''),data.get('gender','Not specified'),pwd.hash(data['password']),role),commit=True)
        return {'ok':True,'id':uid}
    except IntegrityError: raise HTTPException(409,'Email already exists.')

@app.put('/api/users/{uid}')
def edit_user(uid:int,data:UserUpdate,user=Depends(current_user)):
    if user['role']!='admin' and uid!=int(user['id']): raise HTTPException(403,'You may only update your own profile.')
    if user['role']=='admin' and data.role not in [None,'student','admin']: raise HTTPException(422,'Invalid role.')
    if user['role']=='admin' and data.role:
        query('UPDATE users SET name=%s,email=%s,student_no=%s,course=%s,role=%s WHERE id=%s',(data.name,data.email.lower(),data.student_no,data.course,data.role,uid),commit=True)
    else:
        query('UPDATE users SET name=%s,email=%s,student_no=%s,course=%s WHERE id=%s',(data.name,data.email.lower(),data.student_no,data.course,uid),commit=True)
    return {'ok':True}

@app.delete('/api/users/{uid}')
def remove_user(uid:int,user=Depends(admin)):
    if uid==int(user['id']): raise HTTPException(422,'You cannot delete your own account.')
    _,_,n=query('DELETE FROM users WHERE id=%s',(uid,),commit=True)
    if not n: raise HTTPException(404,'User not found.')
    return {'ok':True}


# Admin analytics, settings, and portable backup/restore
@app.get('/api/admin/analytics')
def admin_analytics(period: str = Query('weekly', pattern='^(weekly|monthly|yearly)$'), user=Depends(admin)):
    if period == 'weekly':
        labels = [f'Week {i}' for i in range(1, 9)]
        # Aggregate application records into ISO week buckets.
        rows,_,_ = query("SELECT YEARWEEK(a.created_at,1) bucket, COUNT(*) total, SUM(a.status='Approved') approved, SUM(a.status='Rejected') rejected, SUM(a.status='Pending' OR a.status='Under Review') pending, SUM(u.gender='Male') male, SUM(u.gender='Female') female FROM applications a JOIN users u ON u.id=a.user_id WHERE a.created_at >= DATE_SUB(CURDATE(), INTERVAL 8 WEEK) GROUP BY YEARWEEK(a.created_at,1) ORDER BY bucket")
        labels = [str(r['bucket']) for r in rows]
    elif period == 'monthly':
        rows,_,_ = query("SELECT DATE_FORMAT(a.created_at,'%Y-%m') bucket, COUNT(*) total, SUM(a.status='Approved') approved, SUM(a.status='Rejected') rejected, SUM(a.status IN ('Pending','Under Review')) pending, SUM(u.gender='Male') male, SUM(u.gender='Female') female FROM applications a JOIN users u ON u.id=a.user_id WHERE a.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH) GROUP BY DATE_FORMAT(a.created_at,'%Y-%m') ORDER BY bucket")
        labels = [r['bucket'] for r in rows]
    else:
        rows,_,_ = query("SELECT YEAR(a.created_at) bucket, COUNT(*) total, SUM(a.status='Approved') approved, SUM(a.status='Rejected') rejected, SUM(a.status IN ('Pending','Under Review')) pending, SUM(u.gender='Male') male, SUM(u.gender='Female') female FROM applications a JOIN users u ON u.id=a.user_id GROUP BY YEAR(a.created_at) ORDER BY bucket")
        labels = [str(r['bucket']) for r in rows]
    # Gender cards count distinct applicants (not repeated applications by the same student).
    if period == 'weekly': gender_where = 'a.created_at >= DATE_SUB(CURDATE(), INTERVAL 8 WEEK)'
    elif period == 'monthly': gender_where = 'a.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)'
    else: gender_where = '1=1'
    gender_row,_,_ = query(f"SELECT COUNT(DISTINCT CASE WHEN u.gender='Male' THEN u.id END) male, COUNT(DISTINCT CASE WHEN u.gender='Female' THEN u.id END) female FROM applications a JOIN users u ON u.id=a.user_id WHERE {gender_where}", one=True)
    return {'period':period,'labels':labels,'series':rows,'gender':{'male':int(gender_row.get('male') or 0),'female':int(gender_row.get('female') or 0)},'totals':{'applications':sum(int(r.get('total') or 0) for r in rows),'approved':sum(int(r.get('approved') or 0) for r in rows),'rejected':sum(int(r.get('rejected') or 0) for r in rows),'pending':sum(int(r.get('pending') or 0) for r in rows)}}

BACKUP_TABLES = ['users','scholarships','applications','application_documents','announcements']
@app.get('/api/admin/backup')
def create_backup(user=Depends(admin)):
    conn = db(); cur = conn.cursor(dictionary=True)
    try:
        payload = {'format':'brgy-san-isidro-backup-v1','created_at':datetime.now().isoformat(),'tables':{}}
        for table in BACKUP_TABLES:
            cur.execute(f'SELECT * FROM `{table}`')
            payload['tables'][table] = cur.fetchall()
        buf = io.BytesIO()
        with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
            z.writestr('backup.json', json.dumps(payload, default=str, ensure_ascii=False))
            upload_root = BASE.parent / 'uploads'
            if upload_root.exists():
                for item in upload_root.rglob('*'):
                    if item.is_file(): z.write(item, 'uploads/' + item.relative_to(upload_root).as_posix())
        buf.seek(0)
        from fastapi.responses import StreamingResponse
        filename = 'brgy_san_isidro_backup_' + datetime.now().strftime('%Y%m%d_%H%M%S') + '.zip'
        return StreamingResponse(buf, media_type='application/zip', headers={'Content-Disposition':f'attachment; filename="{filename}"'})
    finally:
        cur.close(); conn.close()

@app.post('/api/admin/restore')
def restore_backup(file: UploadFile = File(...), user=Depends(admin)):
    if not file.filename.lower().endswith('.zip'):
        raise HTTPException(400,'Please select a ZIP backup created by this system.')
    raw = file.file.read(100 * 1024 * 1024 + 1)
    if len(raw) > 100 * 1024 * 1024: raise HTTPException(413,'Backup file is larger than 100 MB.')
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if 'backup.json' not in z.namelist(): raise ValueError('Missing backup.json')
            payload = json.loads(z.read('backup.json'))
            if payload.get('format') != 'brgy-san-isidro-backup-v1': raise ValueError('Unsupported backup format')
            tables = payload.get('tables',{})
            if any(t not in BACKUP_TABLES for t in tables): raise ValueError('Unexpected database table')
            conn=db(); cur=conn.cursor()
            try:
                cur.execute('SET FOREIGN_KEY_CHECKS=0')
                for table in reversed(BACKUP_TABLES): cur.execute(f'DELETE FROM `{table}`')
                for table in BACKUP_TABLES:
                    records=tables.get(table,[])
                    for record in records:
                        if not isinstance(record,dict): raise ValueError('Invalid backup row')
                        cols=list(record.keys())
                        if not cols: continue
                        marks=','.join(['%s']*len(cols))
                        cur.execute(f"INSERT INTO `{table}` ({','.join('`'+c+'`' for c in cols)}) VALUES ({marks})", [record[c] for c in cols])
                cur.execute('SET FOREIGN_KEY_CHECKS=1'); conn.commit()
            except Exception:
                conn.rollback()
                try: cur.execute('SET FOREIGN_KEY_CHECKS=1')
                except Exception: pass
                raise
            finally: cur.close(); conn.close()
            # Restore uploaded requirement/profile files after DB transaction succeeds.
            upload_root=BASE.parent/'uploads'
            for name in z.namelist():
                if name.startswith('uploads/') and '..' not in Path(name).parts:
                    target=(upload_root / Path(name).relative_to('uploads')).resolve()
                    if upload_root.resolve() not in target.parents and target != upload_root.resolve():
                        raise ValueError('Invalid upload path in backup')
                    target.parent.mkdir(parents=True,exist_ok=True)
                    target.write_bytes(z.read(name))
        return {'ok':True,'message':'Backup restored successfully. Current database records were replaced by the selected backup.'}
    except HTTPException: raise
    except Exception as exc: raise HTTPException(400,'Restore failed: invalid backup or database error.') from exc
