const API='http://127.0.0.1:8000/api/';
function apiRoot(){return API;}
function mapApiRequest(file, opts={}) {
    const method=(opts.method||'GET').toUpperCase();
    const url=new URL(file, 'http://local.invalid/');
    const name=url.pathname.split('/').pop();
    let body=opts.body;
    let data={};
    if(typeof body==='string'){try{data=JSON.parse(body)}catch(_){}}
    const params=url.searchParams;
    if(name==='auth.php'){
        const action=params.get('action')||data.action||'me';
        if(action==='me') return {url:API+'auth/me',body:undefined};
        if(action==='login') return {url:API+'auth/login',body:JSON.stringify({email:data.email,password:data.password})};
        if(action==='register') return {url:API+'auth/register',body:JSON.stringify(data)};
        if(action==='logout') return {url:API+'auth/logout',body:undefined};
        if(action==='forgot') throw new Error('Password recovery is not configured. Contact the scholarship administrator.');
    }
    if(name==='analytics' || name==='backup' || name==='restore') return {url:API+url.pathname.replace(/^\//,'')+(params.toString()?'?'+params.toString():''),body};
    const simple={ 'scholarships.php':'scholarships','applications.php':'applications','applicants.php':'applicants','announcements.php':'announcements','users.php':'users' };
    if(name==='application_documents.php'){
        if(method==='GET') return {url:API+'applications/'+encodeURIComponent(params.get('application_id'))+'/documents',body:undefined};
        if(method==='POST') return {url:API+'documents/'+encodeURIComponent(body instanceof FormData ? body.get('document_id') : data.document_id)+'/upload',body};
        if(method==='PUT') return {url:API+'documents/'+encodeURIComponent(data.id)+'/review',body:new URLSearchParams({status:data.status,admin_note:data.admin_note||''})};
        if(method==='DELETE') return {url:API+'documents/'+encodeURIComponent(data.id),body:undefined};
    }
    const resource=simple[name];
    if(!resource) throw new Error('Unsupported API request: '+file);
    if(name==='applications.php' && method==='GET' && params.get('mine')==='1') return {url:API+'applications?mine=true',body:undefined};
    if(name==='applicants.php' && method==='PUT') return {url:API+'applicants/'+encodeURIComponent(data.id)+'/verification',body:JSON.stringify({verification_status:data.verification_status,verification_note:data.verification_note||''})};
    if(method==='PUT' || method==='DELETE'){
        const id=data.id;
        if(!id) throw new Error('Record ID is required.');
        delete data.id;
        if(name==='applications.php') return {url:API+'applications/'+encodeURIComponent(id),body:method==='PUT'?JSON.stringify(data):undefined};
        if(name==='scholarships.php'||name==='announcements.php'||name==='users.php') return {url:API+resource+'/'+encodeURIComponent(id),body:method==='PUT'?JSON.stringify(data):undefined};
    }
    if(name==='users.php' && method==='PUT') return {url:API+'users/'+encodeURIComponent(data.id),body:JSON.stringify(data)};
    return {url:API+resource+(params.toString()?'?'+params.toString():''),body};
}
async function call(file,opts={}){
    const mapped=mapApiRequest(file,opts);
    const headers={...(opts.headers||{})};
    const token=localStorage.getItem('scholarship_access_token');
    if(token) headers.Authorization='Bearer '+token;
    if(!(mapped.body instanceof FormData) && !(mapped.body instanceof URLSearchParams) && mapped.body!==undefined) headers['Content-Type']='application/json';
    const res=await fetch(mapped.url,{...opts,body:mapped.body,headers});
    const data=await res.json().catch(()=>({error:'Invalid server response'}));
    if(!res.ok) throw new Error(data.detail||data.error||'Request failed');
    return data;
}
const $=s=>document.querySelector(s);
function message(text,good=false){const el=$('#form-message');if(el){el.textContent=text;el.className='message '+(good?'success':'error');}}

const loginForm=$('#login-form');
if(loginForm)loginForm.onsubmit=async e=>{e.preventDefault();const f=new FormData(loginForm);try{let d=await call('auth.php',{method:'POST',body:JSON.stringify({action:'login',email:f.get('email'),password:f.get('password')})});localStorage.setItem('scholarship_access_token',d.access_token);location.href=d.user.role==='admin'?'admin/dashboard.html':'student/dashboard.html';}catch(err){message(err.message)}};

const registerForm=$('#register-form');
if(registerForm)registerForm.onsubmit=async e=>{e.preventDefault();const f=new FormData(registerForm);if(f.get('password')!==f.get('confirm_password'))return message('Passwords do not match.');try{await call('auth.php',{method:'POST',body:JSON.stringify({action:'register',name:f.get('name'),email:f.get('email'),student_no:f.get('student_no'),course:f.get('course'),gender:f.get('gender')||'Not specified',password:f.get('password')})});message('Account created. You can now log in.',true);registerForm.reset();}catch(err){message(err.message)}};

const forgot=$('#forgot-form');
if(forgot)forgot.onsubmit=async e=>{e.preventDefault();const f=new FormData(forgot);try{let d=await call('auth.php',{method:'POST',body:JSON.stringify({action:'forgot',email:f.get('email')})});message(d.message,true)}catch(err){message(err.message)}};

(async () => {
    const isAdminPage = location.pathname.includes('/admin/');
    const isStudentPage = location.pathname.includes('/student/');
    if (!isAdminPage && !isStudentPage) return;

    try {
        const m = await call('auth.php?action=me', { method: 'GET' });
        const user = m.user;

        if (!user) {
            location.href = '../login.html';
            return;
        }

        if (isAdminPage && user.role !== 'admin') {
            location.href = '../login.html';
            return;
        }

        if (isStudentPage && user.role !== 'student') {
            location.href = '../login.html';
            return;
        }

        loadPage(user);
    } catch (e) {
        console.error(e);
    }
})();

function shell(role,title,active){
    let links=role==='admin'
        ?[['dashboard','Dashboard','dashboard.html'],['applicants','Applicants','applicants.html'],['scholarships','Scholarships','scholarships.html'],['applications','Applications','applications.html'],['announcements','Announcements','announcements.html'],['users','Users','users.html'],['reports','Reports','reports.html'],['settings','Settings','settings.html']]
        :[['dashboard','Dashboard','dashboard.html'],['scholarships','Scholarships','scholarships.html'],['apply','Apply','apply.html'],['my-applications','My Applications','my-applications.html'],['profile','Profile','profile.html'],['notifications','Notifications','notifications.html']];

    return `<div class="app-layout">
        <aside class="sidebar">
            <a class="brand" href="dashboard.html">
                <img src="../assets/logo/logo.png"
     alt="San Isidro Logo"
     style="width:48px;height:48px;object-fit:contain;border-radius:10px;">
                <span>MUNICIPALITY OF SAN ISIDRO<small>Brgy Scholarship Management System </small></span>
            </a>
            <nav>${links.map(x=>`<a class="nav-link ${active===x[0]?'active':''}" href="${x[2]}">${x[1]}</a>`).join('')}</nav>
            <button id="logout" class="btn btn-outline full">Sign out</button>
        </aside>
        <main class="app-main">
            <header class="app-top">
                <div>
                    <p class="eyebrow">${role==='admin'?'ADMINISTRATION':'STUDENT PORTAL'}</p>
                    <h1>${title}</h1>
                </div>
                <div class="user-chip">
                    <div class="avatar">SI</div>
                    <div><strong id="user-name">User</strong><small id="user-role">${role}</small></div>
                </div>
            </header>
            <div id="page-content"></div>
        </main>
    </div>`;
}

function loadPage(user) {
    window.currentUser = user;

    const path = location.pathname.split('/').pop().replace('.html', '');
    const role = location.pathname.includes('/admin/') ? 'admin' : 'student';

    const titleMap = {
        dashboard: role === 'admin' ? 'Admin Dashboard' : 'Student Dashboard',
        scholarships: 'Scholarships',
        apply: 'Apply for Scholarship',
        'my-applications': 'My Applications',
        profile: 'My Profile',
        notifications: 'Notifications',
        applicants: 'Applicants',
        applications: 'Applications',
        announcements: 'Announcements',
        users: 'User Management',
        reports: 'Reports',
        settings: 'Settings'
    };

    document.body.innerHTML = shell(role, titleMap[path] || 'Portal', path);

    const nameElement = document.querySelector('#user-name');
    const roleElement = document.querySelector('#user-role');

    if (nameElement) nameElement.textContent = user.name || 'User';
    if (roleElement) roleElement.textContent = user.role || role;

    const logoutButton = document.querySelector('#logout');

    if (logoutButton) {
        logoutButton.onclick = async function (event) {
            event.preventDefault();
            if (logoutButton.disabled) return;

            if (!confirm('Are you sure you want to sign out?')) return;

            logoutButton.disabled = true;
            logoutButton.textContent = 'Signing out...';

            try {
                await call('auth.php', {
                    method: 'POST',
                    body: JSON.stringify({ action: 'logout' })
                });

                window.currentUser = null;
                localStorage.removeItem('scholarship_access_token');
                window.csrfToken = '';
                window.location.replace('../login.html');

            } catch (error) {
                alert('Logout failed: ' + error.message);
                logoutButton.disabled = false;
                logoutButton.textContent = 'Sign out';
            }
        };
    }

    const content = document.querySelector('#page-content');
    if (!content) return;

    if (path === 'dashboard') {
        renderDashboard(content, role);
    } else if (path === 'scholarships') {
        renderScholarships(content, role);
    } else if (path === 'apply') {
        renderApply(content);
    } else if (path === 'applicants' && role === 'admin') {
        renderApplicants(content);
    } else if (path === 'my-applications' || path === 'applications') {
        renderApplications(content, role, path);
    } else if (path === 'announcements') {
        renderAnnouncements(content, role);
    } else if (path === 'users') {
        renderUsers(content);
    } else if (path === 'reports') {
        renderReports(content);
    } else if (path === 'settings') {
        renderSettings(content);
    } else if (path === 'profile') {
        renderProfile(content, user);
    } else if (path === 'notifications') {
        renderNotifications(content);
    }
}

function table(items,cols,actions=''){
    return `<div class="table-wrap"><table>
        <thead><tr>${cols.map(c=>`<th>${c[1]}</th>`).join('')}${actions?'<th>Actions</th>':''}</tr></thead>
        <tbody>
        ${items.map(it=>`<tr>${cols.map(c=>`<td>${esc(it[c[0]]??'')}</td>`).join('')}${actions?`<td class="actions">${actions.replaceAll('{id}',it.id)}</td>`:''}</tr>`).join('')||`<tr><td colspan="${cols.length+(actions?1:0)}" class="empty">No records yet.</td></tr>`}
        </tbody>
    </table></div>`;
}

function esc(v){
    return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function renderDashboard(el,role){
    try{
        if(role==='admin'){
            let [s,a,u]=await Promise.all([call('scholarships.php'),call('applications.php'),call('users.php')]);
            el.innerHTML=`<div class="stats-grid">
                <div class="stat"><span>Scholarships</span><strong>${s.items.length}</strong></div>
                <div class="stat"><span>Applications</span><strong>${a.items.length}</strong></div>
                <div class="stat"><span>Pending applications</span><strong>${a.items.filter(x=>x.status==='Pending'||x.status==='Under Review').length}</strong></div>
                <div class="stat"><span>Student accounts</span><strong>${u.items.filter(x=>x.role==='student').length}</strong></div>
            </div>
            <section class="panel analytics-panel"><div class="panel-heading"><div><h2>Applicant Analytics</h2><p>Application activity over time</p></div><select id="analytics-period" class="form-select" style="max-width:150px"><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>
              <div class="gender-toggles"><button type="button" id="male-toggle" class="gender-chip male" aria-pressed="false">Male <strong id="male-count">0</strong></button><button type="button" id="female-toggle" class="gender-chip female" aria-pressed="false">Female <strong id="female-count">0</strong></button></div>
              <div id="gender-detail" class="gender-detail" hidden></div><div style="height:320px;position:relative"><canvas id="applications-line-chart" aria-label="Applications line graph"></canvas></div><p id="analytics-error" class="message" aria-live="polite"></p></section>
            <div class="panel"><h2>Recent applications</h2>${table(a.items.slice(0,8),[['name','Applicant'],['scholarship','Scholarship'],['status','Status'],['created_at','Submitted']])}</div>`;
            setupApplicantAnalytics(el);
        }else{
            let a=await call('applications.php?mine=1');
            el.innerHTML=`<div class="welcome-card">
                <h2>Welcome to your scholarship portal</h2>
                <p>Browse available scholarships, apply, and monitor your application status.</p>
                <a class="btn" href="scholarships.html">Browse scholarships</a>
            </div>
            <div class="stats-grid">
                <div class="stat"><span>My applications</span><strong>${a.items.length}</strong></div>
                <div class="stat"><span>Approved</span><strong>${a.items.filter(x=>x.status==='Approved').length}</strong></div>
                <div class="stat"><span>Pending</span><strong>${a.items.filter(x=>x.status==='Pending').length}</strong></div>
            </div>
            <div class="panel"><h2>Latest applications</h2>${table(a.items.slice(0,5),[['scholarship','Scholarship'],['status','Status'],['created_at','Submitted']])}</div>`;
        }
    }catch(e){
        el.innerHTML=`<div class="message error">${esc(e.message)}</div>`;
    }
}

async function renderScholarships(el, role) {
    try {
        const response = await call('scholarships.php');
        const items = Array.isArray(response.items) ? response.items : [];

        if (role === 'admin') {
            el.innerHTML = `
                <div class="panel">
                    <div class="panel-heading">
                        <h2>Scholarship programs</h2>
                        <button type="button" class="btn" id="add">+ Add Scholarship</button>
                    </div>
                    ${table(
                        items,
                        [
                            ['title', 'Title'],
                            ['amount', 'Amount'],
                            ['status', 'Status'],
                            ['deadline', 'Deadline']
                        ],
                        '<button type="button" class="small-btn edit" data-id="{id}">Edit</button> <button type="button" class="small-btn danger delete" data-id="{id}">Delete</button>'
                    )}
                </div>
            `;
        } else {
            el.innerHTML = `
                <div class="card-grid">
                    ${items.filter(s => s.status === 'Open').map(s => `
                        <article class="scholar-card">
                            <span class="tag">OPEN</span>
                            <h2>${esc(s.title)}</h2>
                            <p>${esc(s.description || 'Scholarship program')}</p>
                            ${s.eligibility ? `<p><b>Eligibility:</b> ${esc(s.eligibility)}</p>` : ''}
                            ${s.requirements ? `<p><b>Requirements:</b> ${esc(s.requirements)}</p>` : ''}
                            <p>
                                <b>Grant:</b> ₱${esc(s.amount)}
                                <br>
                                <b>Deadline:</b> ${esc(s.deadline || 'Not specified')}
                            </p>
                            <a class="btn" href="apply.html?scholarship=${encodeURIComponent(s.id)}">Apply now</a>
                        </article>
                    `).join('') || '<p>No open scholarship programs currently.</p>'}
                </div>
            `;
        }

        if (role === 'admin') {
            bindCrud(
                el,
                'scholarships.php',
                ['title', 'description', 'eligibility', 'requirements', 'amount', 'status', 'deadline'],
                items
            );
        }
    } catch (error) {
        el.innerHTML = `<div class="message error">${esc(error.message)}</div>`;
    }
}

function bindCrud(el, endpoint, fields, items) {
    const addButton = el.querySelector('#add');

    if (addButton) {
        addButton.addEventListener('click', function (event) {
            event.preventDefault();
            editModal(null, fields, endpoint);
        });
    }

    el.querySelectorAll('.edit').forEach(button => {
        button.addEventListener('click', function () {
            const item = items.find(record => String(record.id) === String(button.dataset.id));
            if (item) editModal(item, fields, endpoint);
        });
    });

    el.querySelectorAll('.delete').forEach(button => {
        button.addEventListener('click', async function () {
            if (!confirm('Delete this record permanently?')) return;

            try {
                await call(endpoint, {
                    method: 'DELETE',
                    body: JSON.stringify({ id: button.dataset.id })
                });

                if (endpoint === 'scholarships.php') {
                    await renderScholarships(el, 'admin');
                } else {
                    loadPage(window.currentUser);
                }
            } catch (error) {
                alert('Delete failed: ' + error.message);
            }
        });
    });
}

function editModal(item, fields, endpoint) {
    document.querySelectorAll('.scholarship-edit-overlay').forEach(oldModal => oldModal.remove());

    const modal = document.createElement('div');
    modal.className = 'modal-back scholarship-edit-overlay';
    modal.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:999999',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:20px',
        'background:rgba(0,0,0,.7)',
        'overflow-y:auto'
    ].join(';');

    function makeField(field) {
        const label = field.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
        const value = esc(item && item[field] != null ? item[field] : '');
        const required = ['title', 'name', 'email'].includes(field) ? 'required' : '';
        const commonStyle = 'display:block;width:100%;box-sizing:border-box;padding:11px;margin-top:6px;border:1px solid #ccc;border-radius:6px;';

        if (['description', 'eligibility', 'requirements', 'content', 'admin_note', 'message'].includes(field)) {
            return `<label style="display:block;margin:0 0 14px;">${label}<textarea name="${field}" rows="3" style="${commonStyle}">${value}</textarea></label>`;
        }

        if (field === 'deadline') {
            return `<label style="display:block;margin:0 0 14px;">${label}<input type="date" name="${field}" value="${value}" style="${commonStyle}"></label>`;
        }

        if (field === 'amount') {
            return `<label style="display:block;margin:0 0 14px;">${label}<input type="number" name="${field}" min="0" step="0.01" value="${value}" required style="${commonStyle}"></label>`;
        }

        if (field === 'role') {
            return `<label style="display:block;margin:0 0 14px;">${label}
                <select name="${field}" style="${commonStyle}">
                    <option value="student" ${item && item[field] === 'student' ? 'selected' : ''}>Student</option>
                    <option value="admin" ${item && item[field] === 'admin' ? 'selected' : ''}>Admin</option>
                </select>
            </label>`;
        }

        if (field === 'status') {
            const options = endpoint === 'applications.php'
                ? ['Pending', 'Under Review', 'Approved', 'Rejected']
                : endpoint === 'announcements.php'
                    ? ['Draft', 'Published']
                    : ['Open', 'Closed', 'Draft'];

            return `<label style="display:block;margin:0 0 14px;">${label}
                <select name="${field}" style="${commonStyle}">
                    ${options.map(option => `<option value="${option}" ${item && item[field] === option ? 'selected' : ''}>${option}</option>`).join('')}
                </select>
            </label>`;
        }

        return `<label style="display:block;margin:0 0 14px;">${label}<input name="${field}" value="${value}" ${required} style="${commonStyle}"></label>`;
    }

    modal.innerHTML = `
        <form class="scholarship-modal-card" style="display:block; visibility:visible; opacity:1; position:relative; z-index:1000000;
            background:#fff;
            color:#222;
            width:100%;
            max-width:560px;
            max-height:90vh;
            overflow-y:auto;
            padding:25px;
            border-radius:12px;
            box-sizing:border-box;
            box-shadow:0 15px 50px rgba(0,0,0,.25);
        ">
            <button type="button" class="close" aria-label="Close" style="
                float:right;
                border:0;
                background:transparent;
                font-size:28px;
                cursor:pointer;
            ">×</button>

            <h2 style="margin:0 0 20px;">${item ? 'Edit record' : (endpoint === 'scholarships.php' ? 'Add New Scholarship' : 'Add new record')}</h2>

            ${fields.map(makeField).join('')}

            ${endpoint === 'users.php' && !item ? `
                <label style="display:block;margin:0 0 14px;">
                    Temporary password
                    <input name="password" type="password" minlength="8" required style="${'display:block;width:100%;box-sizing:border-box;padding:11px;margin-top:6px;border:1px solid #ccc;border-radius:6px;'}">
                </label>
            ` : ''}

            <div class="form-error" role="alert" style="color:#b00020;margin:10px 0;"></div>

            <button type="submit" class="btn full" style="width:100%;">Save</button>
        </form>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.close').addEventListener('click', () => modal.remove());

    modal.addEventListener('click', event => {
        if (event.target === modal) modal.remove();
    });

    modal.querySelector('form').addEventListener('submit', async event => {
        event.preventDefault();

        const form = event.currentTarget;
        const saveButton = form.querySelector('button[type="submit"]');
        const errorBox = form.querySelector('.form-error');
        const data = Object.fromEntries(new FormData(form));

        if (endpoint === 'scholarships.php') {
            data.amount = Number(data.amount || 0);
        }

        if (item) data.id = item.id;

        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
        errorBox.textContent = '';

        try {
            await call(endpoint, {
                method: item ? 'PUT' : 'POST',
                body: JSON.stringify(data)
            });

            modal.remove();

            if (endpoint === 'scholarships.php') {
                await renderScholarships(document.querySelector('#page-content'), 'admin');
            } else {
                loadPage(window.currentUser);
            }

            alert(item ? 'Record updated successfully.' : 'Record added successfully.');
        } catch (error) {
            errorBox.textContent = error.message || 'Unable to save the record.';
            saveButton.disabled = false;
            saveButton.textContent = 'Save';
        }
    });
}

async function renderApplicants(el){
    try{
        const d=await call('applicants.php');
        el.innerHTML=`<div class="panel">
          <div class="panel-heading"><div><h2>Applicant Verification</h2><p>Verify each student's identity and barangay residency. Only verified applicants can receive final scholarship approval.</p></div></div>
          <div class="table-wrap"><table><thead><tr><th>Applicant</th><th>Student No.</th><th>Course</th><th>Applications</th><th>Verification</th><th>Action</th></tr></thead><tbody>
          ${(d.items||[]).map(x=>`<tr><td><strong>${esc(x.name)}</strong><br><small>${esc(x.email)}</small></td><td>${esc(x.student_no||'—')}</td><td>${esc(x.course||'—')}</td><td>${esc(x.application_count)}</td><td><span class="tag">${esc(x.verification_status||'Unverified')}</span>${x.verification_note?`<br><small>${esc(x.verification_note)}</small>`:''}</td><td><button class="small-btn verify-applicant" data-id="${x.id}">Review / Verify</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">No student applicants found.</td></tr>'}
          </tbody></table></div></div>`;
        el.querySelectorAll('.verify-applicant').forEach(btn=>btn.onclick=()=>{
            const item=d.items.find(x=>String(x.id)===btn.dataset.id);
            const status=prompt('Applicant verification status: type Pending, Verified, or Rejected',item.verification_status==='Unverified'?'Pending':item.verification_status);
            if(!status)return;
            const normalized=status.trim().toLowerCase();
            const map={pending:'Pending',verified:'Verified',rejected:'Rejected'};
            if(!map[normalized]){alert('Enter Pending, Verified, or Rejected only.');return;}
            const note=prompt('Admin remarks (required when rejecting):',item.verification_note||'');
            if(note===null)return;
            call('applicants.php',{method:'PUT',body:JSON.stringify({id:item.id,verification_status:map[normalized],verification_note:note})}).then(()=>renderApplicants(el)).catch(e=>alert(e.message));
        });
    }catch(e){el.innerHTML=`<div class="message error">${esc(e.message)}<br><small>Make sure database_upgrade_verification.sql has been imported in phpMyAdmin.</small></div>`;}
}


async function renderApplications(el, role, path) {
    try {
        const d = await call(
            path === 'my-applications'
                ? 'applications.php?mine=1'
                : 'applications.php'
        );

        const items = d.items || [];

        if (role === 'admin') {
            el.innerHTML = `
                <div class="panel">
                    <h2>Application records</h2>
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Applicant</th>
                                    <th>Email</th>
                                    <th>Scholarship</th>
                                    <th>Status</th>
                                    <th>Submitted</th>
                                    <th>Documents</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${items.map(x => `
                                    <tr>
                                        <td>${esc(x.name)}</td>
                                        <td>${esc(x.email)}</td>
                                        <td>${esc(x.scholarship)}</td>
                                        <td>${esc(x.status)}</td>
                                        <td>${esc(x.created_at)}</td>
                                        <td>
                                            <button class="small-btn docs" data-id="${x.id}">
                                                Review documents
                                            </button>
                                        </td>
                                        <td>
                                            <button class="small-btn edit" data-id="${x.id}">Update</button>
                                            <button class="small-btn danger delete" data-id="${x.id}">Delete</button>
                                        </td>
                                    </tr>
                                `).join('') || '<tr><td colspan="7">No records yet.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            el.querySelectorAll('.docs').forEach(b => {
                b.onclick = () => showApplicationDocuments(Number(b.dataset.id), true, el);
            });

            el.querySelectorAll('.edit').forEach(b => {
                b.onclick = () => {
                    const item = items.find(x => String(x.id) === b.dataset.id);
                    if (item) editModal(item, ['status', 'admin_note'], 'applications.php');
                };
            });

            el.querySelectorAll('.delete').forEach(b => {
                b.onclick = async () => {
                    if (!confirm('Delete this application and its uploaded documents?')) return;

                    try {
                        await call('applications.php', {
                            method: 'DELETE',
                            body: JSON.stringify({ id: b.dataset.id })
                        });
                        await renderApplications(el, role, path);
                    } catch (e) {
                        alert('Delete failed: ' + e.message);
                    }
                };
            });

        } else {
            el.innerHTML = `
                <div class="panel">
                    <h2>My application history</h2>
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Scholarship</th>
                                    <th>Status</th>
                                    <th>Submitted</th>
                                    <th>Requirements</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${items.map(x => `
                                    <tr>
                                        <td>${esc(x.scholarship)}</td>
                                        <td>${esc(x.status)}</td>
                                        <td>${esc(x.created_at)}</td>
                                        <td>
                                            <button class="small-btn docs" data-id="${x.id}">
                                                Upload / View documents
                                            </button>
                                        </td>
                                        <td>
                                            ${x.status === 'Pending' ? `
                                                <button class="small-btn edit" data-id="${x.id}">Update</button>
                                                <button class="small-btn danger delete" data-id="${x.id}">Delete</button>
                                            ` : '<small>Locked</small>'}
                                        </td>
                                    </tr>
                                `).join('') || '<tr><td colspan="5">No applications yet.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            el.querySelectorAll('.docs').forEach(b => {
                b.onclick = () => showApplicationDocuments(Number(b.dataset.id), false, el);
            });

            el.querySelectorAll('.edit').forEach(b => {
                b.onclick = () => {
                    const item = items.find(x => String(x.id) === b.dataset.id);
                    if (item && item.status === 'Pending') {
                        editModal(item, ['message'], 'applications.php');
                    }
                };
            });

            el.querySelectorAll('.delete').forEach(b => {
                b.onclick = async () => {
                    if (!confirm('Are you sure you want to delete your application?')) return;

                    try {
                        await call('applications.php', {
                            method: 'DELETE',
                            body: JSON.stringify({ id: b.dataset.id })
                        });

                        alert('Application deleted.');
                        await renderApplications(el, role, path);
                    } catch (e) {
                        alert('Delete failed: ' + e.message);
                    }
                };
            });
        }

    } catch (e) {
        el.innerHTML = `<div class="message error">${esc(e.message)}</div>`;
    }
}





async function showApplicationDocuments(applicationId, isAdmin, returnElement) {
    try {
        const d = await call(
            `application_documents.php?application_id=${applicationId}`
        );

        const old = document.querySelector('.documents-overlay');
        if (old) old.remove();

        const modal = document.createElement('div');
        modal.className = 'documents-overlay';

        modal.style.cssText = `
            position:fixed;
            inset:0;
            z-index:9999999;
            display:flex;
            align-items:center;
            justify-content:center;
            padding:20px;
            background:rgba(0,0,0,0.75);
            overflow-y:auto;
        `;

        modal.innerHTML = `
            <div class="documents-dialog" style="
                background:#ffffff;
                color:#222222;
                width:100%;
                max-width:760px;
                max-height:90vh;
                overflow-y:auto;
                padding:25px;
                border-radius:14px;
                box-sizing:border-box;
                box-shadow:0 15px 50px rgba(0,0,0,0.35);
            ">
                <button type="button" class="close-documents" style="
                    float:right;
                    border:0;
                    background:#eeeeee;
                    color:#222;
                    width:35px;
                    height:35px;
                    border-radius:50%;
                    font-size:23px;
                    cursor:pointer;
                ">×</button>

                <h2 style="margin:0 0 12px;">Required Documents</h2>

                <p style="color:#555;">
                    ${isAdmin
                        ? 'Review the documents submitted by the student.'
                        : 'Upload, replace, or delete your requirements. Accepted formats: PDF, JPG, JPEG, PNG. Maximum 5 MB per file.'}
                </p>

                <div class="document-list">
                    ${(d.items || []).map(doc => `
                        <div style="
                            background:#f7f9fc;
                            border:1px solid #ddd;
                            padding:16px;
                            margin:12px 0;
                            border-radius:10px;
                            color:#222;
                        ">
                            <strong style="font-size:16px;">
                                ${esc(doc.requirement_name)}
                            </strong>

                            <p style="margin:8px 0;color:#444;">
                                Status:
                                <b>${esc(doc.status || 'Pending')}</b>
                            </p>

                            ${doc.original_name ? `
                                <p style="color:#333;margin:8px 0;">
                                    Uploaded File:
                                    <b>${esc(doc.original_name)}</b>
                                </p>

                                <div style="
                                    display:flex;
                                    gap:10px;
                                    flex-wrap:wrap;
                                    margin-top:12px;
                                ">
                                    <button type="button" data-doc-download="${doc.id}"
                                        style="
                                            background:#2563eb;
                                            color:white;
                                            padding:10px 16px;
                                            border-radius:6px;
                                            text-decoration:none;
                                        ">
                                        View Document
                                    </button>

                                    <button type="button" data-doc-download="${doc.id}"
                                        style="
                                            background:#198754;
                                            color:white;
                                            padding:10px 16px;
                                            border-radius:6px;
                                            text-decoration:none;
                                        ">
                                        Download
                                    </button>

                                    ${(!isAdmin && doc.status !== 'Verified') ? `
                                        <button type="button"
                                            class="delete-doc"
                                            data-id="${doc.id}"
                                            style="
                                                background:#dc3545;
                                                color:white;
                                                border:0;
                                                padding:10px 16px;
                                                border-radius:6px;
                                                cursor:pointer;
                                            ">
                                            Delete File
                                        </button>
                                    ` : ''}
                                </div>
                            ` : `
                                <p style="color:#777;">
                                    No file uploaded yet.
                                </p>
                            `}

                          

                          

                            ${(isAdmin && doc.original_name && doc.status !== 'Verified') ? `
                                <div style="margin-top:14px;">
                                    <label style="display:block;font-weight:bold;margin-bottom:6px;">Review note (required when rejecting)</label>
                                    <textarea class="document-admin-note" data-id="${doc.id}" rows="2" style="width:100%;padding:9px;border:1px solid #bbb;border-radius:6px;" placeholder="Enter correction reason if rejecting"></textarea>
                                    <div style="display:flex;gap:8px;margin-top:9px;flex-wrap:wrap;">
                                        <button type="button" class="review-document" data-id="${doc.id}" data-status="Verified" style="background:#198754;color:white;border:0;padding:9px 14px;border-radius:6px;cursor:pointer;">Verify Document</button>
                                        <button type="button" class="review-document" data-id="${doc.id}" data-status="Rejected" style="background:#dc3545;color:white;border:0;padding:9px 14px;border-radius:6px;cursor:pointer;">Reject Document</button>
                                    </div>
                                </div>
                            ` : ''}

                            ${(!isAdmin && doc.status !== 'Verified') ? `
                                <form class="upload-doc-form"
                                    data-id="${doc.id}"
                                    style="margin-top:15px;">

                                    <label style="
                                        display:block;
                                        font-weight:bold;
                                        margin-bottom:8px;
                                    ">
                                        ${doc.original_name
                                            ? 'Replace uploaded file'
                                            : 'Upload requirement'}
                                    </label>

                                    <input type="file"
                                        name="document"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        required
                                        style="
                                            display:block;
                                            width:100%;
                                            margin-bottom:12px;
                                        ">

                                    <button type="submit"
                                        style="
                                            background:#174ea6;
                                            color:white;
                                            border:0;
                                            padding:10px 18px;
                                            border-radius:6px;
                                            cursor:pointer;
                                        ">
                                        ${doc.original_name
                                            ? 'Replace Document'
                                            : 'Upload Document'}
                                    </button>

                                    <small class="upload-result"
                                        style="display:block;margin-top:8px;">
                                    </small>
                                </form>
                            ` : ''}
                        </div>
                    `).join('') || `
                        <p style="color:#333;">
                            No document requirements were set for this scholarship.
                        </p>
                    `}
                </div>

                <button type="button" class="close-documents-bottom"
                    style="
                        background:#555;
                        color:white;
                        border:0;
                        padding:11px 25px;
                        border-radius:6px;
                        cursor:pointer;
                        margin-top:12px;
                    ">
                    Close
                </button>
            </div>
        `;

        document.body.appendChild(modal);
        modal.querySelectorAll('[data-doc-download]').forEach(button=>button.addEventListener('click',async()=>{
            try{
                const token=localStorage.getItem('scholarship_access_token')||'';
                const response=await fetch(API+'documents/'+encodeURIComponent(button.dataset.docDownload)+'/download',{headers:{Authorization:'Bearer '+token}});
                if(!response.ok) throw new Error('Could not download document.');
                const blob=await response.blob(); const objectUrl=URL.createObjectURL(blob);
                const a=document.createElement('a'); a.href=objectUrl; a.download='application-document'; a.click(); URL.revokeObjectURL(objectUrl);
            }catch(err){alert(err.message);}
        }));

        const closeModal = () => modal.remove();

        modal.querySelector('.close-documents').onclick = closeModal;
        modal.querySelector('.close-documents-bottom').onclick = closeModal;

        modal.onclick = e => {
            if (e.target === modal) closeModal();
        };

        if (isAdmin) {
            modal.querySelectorAll('.review-document').forEach(button => {
                button.onclick = async () => {
                    const id=Number(button.dataset.id);
                    const status=button.dataset.status;
                    const note=modal.querySelector(`.document-admin-note[data-id="${id}"]`)?.value.trim()||'';
                    if(status==='Rejected' && !note){alert('Please enter a rejection reason so the student knows what to correct.');return;}
                    button.disabled=true;
                    try{
                        await call('application_documents.php',{method:'PUT',body:JSON.stringify({id,status,admin_note:note})});
                        alert(`Document marked ${status}.`);
                        modal.remove();
                        await showApplicationDocuments(applicationId,true,returnElement);
                    }catch(err){alert(err.message);button.disabled=false;}
                };
            });
        }

        // UPLOAD / REPLACE FILE
        if (!isAdmin) {
            modal.querySelectorAll('.upload-doc-form').forEach(form => {
                form.onsubmit = async e => {
                    e.preventDefault();

                    const result = form.querySelector('.upload-result');
                    const button = form.querySelector('button[type="submit"]');
                    const fileInput = form.querySelector('input[type="file"]');

                    if (!fileInput.files.length) {
                        result.textContent = 'Please select a file first.';
                        result.style.color = '#dc3545';
                        return;
                    }

                    const fd = new FormData(form);
                    fd.append('document_id', form.dataset.id);

                    button.disabled = true;
                    button.textContent = 'Uploading...';

                    try {
                        const data = await call('application_documents.php', {method:'POST', body:fd});

                        alert(data.message || 'Document uploaded successfully.');

                        modal.remove();

                        await showApplicationDocuments(
                            applicationId,
                            false,
                            returnElement
                        );

                    } catch (err) {
                        result.textContent = err.message;
                        result.style.color = '#dc3545';

                        button.disabled = false;
                        button.textContent = fileInput.files.length
                            ? 'Try Again'
                            : 'Upload Document';
                    }
                };
            });

            // DELETE UPLOADED FILE
            modal.querySelectorAll('.delete-doc').forEach(button => {
                button.onclick = async () => {
                    const documentId = button.dataset.id;

                    if (!confirm(
                        'Are you sure you want to delete this uploaded file? You can upload a replacement afterward.'
                    )) {
                        return;
                    }

                    button.disabled = true;
                    button.textContent = 'Deleting...';

                    try {
                        await call('application_documents.php', {
                            method: 'DELETE',
                            body: JSON.stringify({
                                id: documentId
                            })
                        });

                        alert('Uploaded file deleted successfully.');

                        modal.remove();

                        await showApplicationDocuments(
                            applicationId,
                            false,
                            returnElement
                        );

                    } catch (err) {
                        alert('Delete failed: ' + err.message);

                        button.disabled = false;
                        button.textContent = 'Delete File';
                    }
                };
            });
        }

    } catch (e) {
        alert('Unable to load documents: ' + e.message);
    }
}




async function renderApply(el) {
    try {
        const s = await call('scholarships.php');
        const open = s.items.filter(x => x.status === 'Open');

        if (!open.length) {
            el.innerHTML = `
                <div class="panel">
                    <h2>Scholarship application</h2>
                    <p>No open scholarship programs currently.</p>
                </div>`;
            return;
        }

        el.innerHTML = `
            <div class="panel">
                <h2>Scholarship application</h2>

                <form id="apply-form">
                    <label>
                        Scholarship program
                        <select name="scholarship_id" required>
                            ${open.map(x =>
                                `<option value="${x.id}">${esc(x.title)}</option>`
                            ).join('')}
                        </select>
                    </label>

                    <div id="scholarship-requirements"
                         class="panel"
                         style="padding:14px;background:#f7fafc;">
                    </div>

                    <label>
                        Message / additional details
                        <textarea
                            name="message"
                            rows="4"
                            required
                            minlength="10"
                            maxlength="1000"
                            placeholder="Enter your application message...">
                        </textarea>
                    </label>

                    <button class="btn" type="submit">
                        Submit application
                    </button>

                    <div id="form-message" class="message"></div>
                </form>
            </div>`;

        const form = $('#apply-form');
        const select = form.querySelector('[name=scholarship_id]');

        const preview = () => {
            const scholarship = open.find(
                x => String(x.id) === select.value
            );

            const req = (scholarship?.requirements || '')
                .split(/[\r\n,;]+/)
                .map(x => x.trim())
                .filter(Boolean);

            $('#scholarship-requirements').innerHTML = `
                <h3 style="font-size:16px;">Required documents</h3>
                ${req.length
                    ? `<ul>${req.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
                    : '<p>No specific documents listed. Please check with the scholarship office.</p>'}
            `;
        };

        const wanted = new URLSearchParams(location.search).get('scholarship');

        if (wanted && open.some(x => String(x.id) === wanted)) {
            select.value = wanted;
        }

        preview();
        select.onchange = preview;

        form.onsubmit = async e => {
            e.preventDefault();

            const messageField = form.querySelector('[name=message]');
            const msg = messageField.value.trim();
            const messageBox = $('#form-message');

            if (!select.value) {
                messageBox.textContent = 'Please select a scholarship.';
                messageBox.className = 'message error';
                return;
            }

            if (!msg) {
                messageBox.textContent = 'Please enter your application message.';
                messageBox.className = 'message error';
                messageField.focus();
                return;
            }

            if (msg.length < 10) {
                messageBox.textContent = 'Your message must contain at least 10 characters.';
                messageBox.className = 'message error';
                messageField.focus();
                return;
            }

            if (msg.length > 1000) {
                messageBox.textContent = 'Your message must not exceed 1000 characters.';
                messageBox.className = 'message error';
                messageField.focus();
                return;
            }

            const button = form.querySelector('button[type="submit"]');
            button.disabled = true;

            try {
                const result = await call('applications.php', {
                    method: 'POST',
                    body: JSON.stringify({
                        scholarship_id: Number(select.value),
                        message: msg
                    })
                });

                messageBox.textContent =
                    'Application submitted. Please upload all required documents below.';
                messageBox.className = 'message success';

                await showApplicationDocuments(
                    Number(result.id),
                    false,
                    el
                );

            } catch (err) {
                messageBox.textContent = err.message;
                messageBox.className = 'message error';
            } finally {
                button.disabled = false;
            }
        };

    } catch (e) {
        el.innerHTML = `
            <div class="message error">${esc(e.message)}</div>`;
    }
}

async function renderAnnouncements(el,role){
    try{
        let d=await call('announcements.php');

        if(role==='admin'){
            el.innerHTML=`<div class="panel">
                <div class="panel-heading">
                    <h2>Manage announcements</h2>
                    <button class="btn" id="add">+ New announcement</button>
                </div>
                ${table(d.items,[['title','Title'],['category','Category'],['status','Status'],['created_at','Created']],'<button class="small-btn edit" data-id="{id}">Edit</button> <button class="small-btn danger delete" data-id="{id}">Delete</button>')}
            </div>`;
        }else{
            el.innerHTML=`<div class="card-grid">
                ${d.items.filter(x=>x.status==='Published').map(x=>`<article class="feature"><span class="tag">${esc(x.category)}</span><h3>${esc(x.title)}</h3><p>${esc(x.content)}</p><small>${esc(x.created_at)}</small></article>`).join('')||'<p>No announcements posted.</p>'}
            </div>`;
        }

        if(role==='admin')bindCrud(el,'announcements.php',['title','category','content','status'],d.items);
    }catch(e){
        el.innerHTML=`<div class="message error">${esc(e.message)}</div>`;
    }
}

async function renderUsers(el){
    try{
        let d=await call('users.php');
        el.innerHTML=`<div class="panel">
            <div class="panel-heading">
                <h2>Accounts</h2>
                <button class="btn" id="add">+ Add user</button>
            </div>
            ${table(d.items,[['name','Name'],['email','Email'],['student_no','Student no.'],['course','Course'],['role','Role']],'<button class="small-btn edit" data-id="{id}">Edit</button> <button class="small-btn danger delete" data-id="{id}">Delete</button>')}
        </div>`;
        bindCrud(el,'users.php',['name','email','student_no','course','role'],d.items);
    }catch(e){
        el.innerHTML=`<div class="message error">${esc(e.message)}</div>`;
    }
}

async function renderReports(el){
    try{
        const [s,a,u,p]=await Promise.all([call('scholarships.php'),call('applications.php'),call('users.php'),call('applicants.php')]);
        const applications=a.items||[], scholarships=s.items||[], users=u.items||[], applicants=p.items||[];
        const stats=[
            ['Scholarship programs',scholarships.length],
            ['Total applications',applications.length],
            ['Approved',applications.filter(x=>x.status==='Approved').length],
            ['Rejected',applications.filter(x=>x.status==='Rejected').length],
            ['Under Review',applications.filter(x=>x.status==='Under Review').length],
            ['Student accounts',users.filter(x=>x.role==='student').length]
        ];
        el.innerHTML=`
            <div class="stats-grid">${stats.map(x=>`<div class="stat"><span>${x[0]}</span><strong>${x[1]}</strong></div>`).join('')}</div>
            <div class="panel">
                <div class="panel-heading"><div><h2>Printable Reports</h2><p>Select a report to preview the records and print an official office copy.</p></div></div>
                <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:18px 0;">
                    <label style="min-width:260px;flex:1;">Report type
                        <select id="report-type" style="display:block;width:100%;padding:11px;border:1px solid #ccc;border-radius:8px;margin-top:6px;">
                            <option>All Applicants</option><option>Approved List</option><option>Rejected List</option>
                            <option>Under Review List</option><option>Pending List</option>
                            <option>Verified Applicants</option><option>Unverified Applicants</option>
                            <option>Rejected Verification</option><option>Scholarship Summary</option>
                        </select>
                    </label>
                    <button type="button" class="btn" id="print-selected-report">Print Report</button>
                </div>
                <div id="report-preview"></div>
            </div>`;
        const select=el.querySelector('#report-type'), preview=el.querySelector('#report-preview');
        const getRows=type=>{
            if(type==='Scholarship Summary') return scholarships.map(sc=>{
                const list=applications.filter(x=>String(x.scholarship_id)===String(sc.id));
                return {scholarship:sc.title,total:list.length,approved:list.filter(x=>x.status==='Approved').length,under_review:list.filter(x=>x.status==='Under Review').length,pending:list.filter(x=>x.status==='Pending').length,rejected:list.filter(x=>x.status==='Rejected').length};
            });
            if(type==='All Applicants') return applications;
            if(type==='Approved List') return applications.filter(x=>x.status==='Approved');
            if(type==='Rejected List') return applications.filter(x=>x.status==='Rejected');
            if(type==='Under Review List') return applications.filter(x=>x.status==='Under Review');
            if(type==='Pending List') return applications.filter(x=>x.status==='Pending');
            if(type==='Verified Applicants') return applicants.filter(x=>x.verification_status==='Verified');
            if(type==='Unverified Applicants') return applicants.filter(x=>!x.verification_status||['Unverified','Pending'].includes(x.verification_status));
            if(type==='Rejected Verification') return applicants.filter(x=>x.verification_status==='Rejected');
            return [];
        };
        const cols=type=>type==='Scholarship Summary'
            ? [['scholarship','Scholarship Program'],['total','Total Applicants'],['approved','Approved'],['under_review','Under Review'],['pending','Pending'],['rejected','Rejected']]
            : ['Verified Applicants','Unverified Applicants','Rejected Verification'].includes(type)
                ? [['name','Applicant Name'],['student_no','Student Number'],['course','Course'],['email','Email'],['verification_status','Verification Status'],['application_count','Applications']]
                : [['name','Applicant Name'],['student_no','Student Number'],['course','Course'],['scholarship','Scholarship'],['status','Application Status'],['created_at','Date Submitted']];
        const previewReport=()=>{
            const type=select.value, rows=getRows(type), fields=cols(type);
            preview.innerHTML=`<div style="display:flex;justify-content:space-between;margin:10px 0;"><b>${esc(type)}</b><span>Total records: <b>${rows.length}</b></span></div>
                <div class="table-wrap"><table><thead><tr>${fields.map(c=>`<th>${c[1]}</th>`).join('')}</tr></thead><tbody>
                ${rows.map(row=>`<tr>${fields.map(c=>`<td>${esc(row[c[0]]??'—')}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${fields.length}" class="empty">No records found for this report.</td></tr>`}
                </tbody></table></div>`;
        };
        select.addEventListener('change',previewReport); previewReport();
        el.querySelector('#print-selected-report').addEventListener('click',()=>{
            const type=select.value, rows=getRows(type), fields=cols(type), now=new Date();
            const printed=now.toLocaleString('en-PH',{dateStyle:'long',timeStyle:'short'});
            const dateOnly=now.toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'});
            const safe=v=>String(v??'—').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
            const tr=rows.map(row=>`<tr>${fields.map(c=>`<td>${safe(row[c[0]])}</td>`).join('')}</tr>`).join('');
            const win=window.open('','_blank','width=1100,height=800');
            if(!win){alert('Please allow pop-ups to print the report.');return;}
            win.document.open();
            win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safe(type)} - Brgy. San Isidro Scholarships</title>
            <style>
                @page{size:landscape;margin:15mm 13mm 18mm}*{box-sizing:border-box}
                body{font-family:Arial,Helvetica,sans-serif;color:#222;font-size:10px;margin:0;padding-bottom:35px}
                .letterhead{text-align:center;border-bottom:3px double #333;padding-bottom:10px;margin-bottom:17px}
                .letterhead h1{font-size:17px;margin:0 0 4px}.letterhead h2{font-size:13px;margin:0 0 4px}
                .letterhead p{margin:2px;font-size:10px}.report-title{text-align:center;margin:16px 0}
                .report-title h2{font-size:15px;text-transform:uppercase;margin:0 0 5px}
                .meta{display:flex;justify-content:space-between;margin:12px 0}
                table{width:100%;border-collapse:collapse;margin-top:10px}
                th,td{border:1px solid #555;padding:7px 6px;text-align:left;vertical-align:top}
                th{background:#e9edf2!important;font-weight:bold;print-color-adjust:exact}
                .total{text-align:right;font-weight:bold;margin-top:10px}
                .signatures{display:flex;justify-content:space-between;margin-top:45px;gap:40px}
                .sign{width:42%;text-align:center}.sign span{display:block;border-top:1px solid #333;padding-top:5px;margin-top:28px}
                footer{position:fixed;bottom:-10mm;left:0;right:0;border-top:1px solid #999;padding-top:5px;font-size:9px;display:flex;justify-content:space-between}
            </style></head><body>
            <header class="letterhead"><h1>MUNICIPALITY OF SAN ISIDRO</h1><h2>BRGY. SAN ISIDRO SCHOLARSHIPS MANAGEMENT SYSTEM</h2><p>OFFICIAL SCHOLARSHIP APPLICATION REPORT</p></header>
            <section class="report-title"><h2>${safe(type)}</h2><p>Consolidated scholarship application records</p></section>
            <div class="meta"><span><b>Date generated:</b> ${safe(dateOnly)}</span><span><b>Date and time printed:</b> ${safe(printed)}</span></div>
            <table><thead><tr>${fields.map(c=>`<th>${safe(c[1])}</th>`).join('')}</tr></thead><tbody>${tr||`<tr><td colspan="${fields.length}" style="text-align:center">No records found.</td></tr>`}</tbody></table>
            <p class="total">TOTAL RECORDS: ${rows.length}</p>
            <div class="signatures"><div class="sign"><span>Prepared by / Admin</span></div><div class="sign"><span>Noted by / Authorized Official</span></div></div>
            <footer><span>Brgy. San Isidro Scholarships Management System</span><span>Printed: ${safe(printed)} · Page numbering provided by print settings</span></footer>
            <script>window.onload=function(){window.focus();window.print();};<\/script></body></html>`);
            win.document.close();
        });
    }catch(e){el.innerHTML=`<div class="message error">${esc(e.message)}</div>`;}
}

function renderProfile(el,user){
    el.innerHTML=`<div class="panel">
        <h2>Profile information</h2>
        <form id="profile-form">
            <label>Full name<input name="name" value="${esc(user.name)}" required></label>
            <label>Email<input name="email" value="${esc(user.email)}" type="email" required></label>
            <label>Student number<input name="student_no" value="${esc(user.student_no||'')}"></label>
            <label>Course<input name="course" value="${esc(user.course||'')}"></label>
            <button class="btn">Save profile</button>
            <div id="form-message" class="message"></div>
        </form>
    </div>`;

    $('#profile-form').onsubmit=async e=>{
        e.preventDefault();
        let f=new FormData(e.target);
        try{
            await call('users.php',{method:'PUT',body:JSON.stringify({id:user.id,name:f.get('name'),email:f.get('email'),student_no:f.get('student_no'),course:f.get('course')})});
            message('Profile updated. Log out and back in to refresh account details.',true);
        }catch(err){
            message(err.message);
        }
    };
}

function renderNotifications(el){
    el.innerHTML=`<div class="panel">
        <h2>Notifications</h2>
        <p>Application status and announcements are shown in their respective sections. Check <a href="my-applications.html">My Applications</a> for updates.</p>
    </div>`;
}

async function setupApplicantAnalytics(root){
 const period=root.querySelector('#analytics-period'), maleBtn=root.querySelector('#male-toggle'), femaleBtn=root.querySelector('#female-toggle');
 let chart=null, data=null;
 async function load(){
  const err=root.querySelector('#analytics-error'); err.textContent='Loading analytics…';
  try{
   data=await call('admin/analytics?period='+period.value);
   root.querySelector('#male-count').textContent=data.gender.male;
   root.querySelector('#female-count').textContent=data.gender.female;
   const labels=data.series.map(x=>String(x.bucket));
   const values=data.series.map(x=>Number(x.total||0));
   if(chart) chart.destroy();
   if(typeof Chart==='undefined'){err.textContent='Chart library did not load. Check your internet connection.';return;}
   chart=new Chart(root.querySelector('#applications-line-chart'),{type:'line',data:{labels,datasets:[{label:'Applicants / Applications',data:values,borderColor:'#2563eb',backgroundColor:'rgba(37,99,235,.12)',fill:true,tension:.3,pointRadius:4}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true}},scales:{y:{beginAtZero:true,ticks:{precision:0}}}}});
   err.textContent='';
  }catch(e){err.textContent=e.message;}
 }
 period.addEventListener('change',load);
 maleBtn.addEventListener('click',()=>{const d=root.querySelector('#gender-detail');d.hidden=false;d.textContent='Male applicants in selected period: '+(data?.gender?.male??0);maleBtn.setAttribute('aria-pressed','true');femaleBtn.setAttribute('aria-pressed','false');});
 femaleBtn.addEventListener('click',()=>{const d=root.querySelector('#gender-detail');d.hidden=false;d.textContent='Female applicants in selected period: '+(data?.gender?.female??0);femaleBtn.setAttribute('aria-pressed','false');maleBtn.setAttribute('aria-pressed','false');});
 await load();
}

function renderSettings(el){
 el.innerHTML=`<div class="panel"><h2>System Settings</h2><p>Manage a secure copy of your scholarship database and uploaded documents.</p><div class="settings-actions"><section class="setting-card"><h3>Backup</h3><p>Download a ZIP containing database records and uploaded requirement files.</p><button class="btn" id="create-system-backup">Create & Download Backup</button><p id="backup-message" class="message" aria-live="polite"></p></section><section class="setting-card"><h3>Restore</h3><p>Restore a ZIP backup previously created by this system. This replaces the current database records.</p><label for="restore-backup-file">Select backup ZIP</label><input type="file" id="restore-backup-file" accept=".zip,application/zip" class="form-control"><button class="btn btn-danger" id="restore-system-backup" style="margin-top:12px">Restore Backup</button><p id="restore-message" class="message" aria-live="polite"></p></section></div><div class="message error" style="margin-top:16px">Warning: Restore replaces current database records. Create and download a fresh backup first.</div></div>`;
 const b=el.querySelector('#create-system-backup'), r=el.querySelector('#restore-system-backup');
 b.onclick=async()=>{const m=el.querySelector('#backup-message');b.disabled=true;m.textContent='Preparing backup…';try{const res=await fetch(API+'admin/backup',{headers:{Authorization:'Bearer '+localStorage.getItem('scholarship_access_token')}});if(!res.ok){const x=await res.json().catch(()=>({}));throw new Error(x.detail||'Backup failed.');}const blob=await res.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='brgy_san_isidro_backup.zip';a.click();URL.revokeObjectURL(url);m.textContent='Backup downloaded successfully.';m.className='message success';}catch(e){m.textContent=e.message;m.className='message error';}finally{b.disabled=false;}};
 r.onclick=async()=>{const file=el.querySelector('#restore-backup-file').files[0],m=el.querySelector('#restore-message');if(!file){m.textContent='Please select a backup ZIP file.';return;}if(!confirm('WARNING: This will replace the current database records with the selected backup. Continue?'))return;if(!confirm('Final confirmation: Have you downloaded a backup of the current system?'))return;r.disabled=true;m.textContent='Restoring backup…';try{const fd=new FormData();fd.append('file',file);const res=await fetch(API+'admin/restore',{method:'POST',headers:{Authorization:'Bearer '+localStorage.getItem('scholarship_access_token')},body:fd});const d=await res.json();if(!res.ok)throw new Error(d.detail||'Restore failed.');m.textContent=d.message||'Restore completed.';m.className='message success';}catch(e){m.textContent=e.message;m.className='message error';}finally{r.disabled=false;}};
}
