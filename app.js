// --- GLOBAL CONFIGURATION ---
const firebaseConfig = {
    apiKey: "AIzaSyCiVve7XlkzaXCnCu9kwiVjmC5nWcvho4Q",
    authDomain: "exam-results-18338.firebaseapp.com",
    databaseURL: "https://exam-results-18338-default-rtdb.firebaseio.com",
    projectId: "exam-results-18338",
    storageBucket: "exam-results-18338.firebasestorage.app",
    messagingSenderId: "118756670253",
    appId: "1:118756670253:web:924468d84f2f18cbca31a4",
    measurementId: "G-WY7QZD3YD8"
};

// INITIALIZE FIREBASE
let dbCloud = null;
try {
    firebase.initializeApp(firebaseConfig);
    dbCloud = firebase.database();
    console.log("Firebase initialized successfully");
} catch (e) {
    console.error("Firebase Init Error:", e);
    alert("Database Connection Failed. See Console.");
}
// --- GLOBAL CONFIGURATION ---
const DB_KEY = 'normalbox_db_v1';
const SESSION_KEY = 'normalbox_session_v1';
const PROCESS_DELAY = 300;
const INST_ID = 'default_inst_001'; // Single Institution ID

// --- CUSTOM CALENDAR HELPER ---
// --- CUSTOM CALENDAR HELPER ---
function initDatePickers() {
    if (typeof flatpickr !== 'undefined') {
        // 1. GENERIC DATE (Standard)
        flatpickr("input[type=date], .custom-picker", {
            dateFormat: "Y-m-d",
            altInput: true,
            altFormat: "F j, Y",
            disableMobile: true,
            theme: "material_blue"
        });

        // 2. D.O.B. PICKER (Birth Date Specifics)
        flatpickr(".dob-picker", {
            dateFormat: "Y-m-d",
            altInput: true,
            altFormat: "F j, Y",
            disableMobile: true,
            theme: "material_blue",
            maxDate: "today",
            minDate: "1900-01-01",
            yearSelectorType: 'dropdown' // If supported, else standard year scroll
        });

        // 3. TIME PICKERS
        flatpickr("input[type=time], .custom-time-picker", {
            enableTime: true,
            noCalendar: true,
            dateFormat: "H:i",
            altInput: true,
            altFormat: "h:i K",
            disableMobile: true,
            theme: "material_blue",
            time_24hr: false
        });
    }
}

let currentUser = null;
let currentEditType = null;
let currentEditId = null;
let currentResultId = null;
let cropper = null;
let currentProfileImageData = null;

// --- UI HELPERS ---
function setButtonLoading(btnId, isLoading) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (isLoading) {
        if (!btn.dataset.originalText) btn.dataset.originalText = btn.innerHTML;
        btn.classList.add('btn-loading');
        btn.innerHTML = `<span class="spinner"></span>`;
    } else {
        btn.classList.remove('btn-loading');
        btn.innerHTML = btn.dataset.originalText || 'Submit';
    }
}

function showToast(msg, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `toast-enter mb-3 p-4 rounded-lg shadow-lg text-white font-semibold flex items-center gap-3 ${type === 'success' ? 'bg-green-600' : 'bg-red-600'}`;
    div.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i> ${msg}`;
    container.appendChild(div);
    setTimeout(() => div.classList.add('toast-enter-active'), 10);
    setTimeout(() => div.remove(), 3500);
}

function safeSetText(id, text) {
    const el = document.getElementById(id);
    if (el) el.innerText = text;
}

function closeModal() {
    const m1 = document.getElementById('modal-overlay'); if (m1) m1.classList.add('hidden');
    const m2 = document.getElementById('modal-cropper'); if (m2) m2.classList.add('hidden');
}

// --- DATABASE & SESSION ---
function getDB() {
    const db = localStorage.getItem(DB_KEY);
    // Initialize with all required arrays
    let data = db ? JSON.parse(db) : { institutions: [], classes: [], subjects: [], students: [], exams: [], results: [] };

    // ENSURE SINGLE INSTITUTION EXISTS AND HAS CORRECT CREDENTIALS
    let defaultInst = data.institutions.find(i => i.id === INST_ID);
    if (!defaultInst) {
        defaultInst = {
            id: INST_ID,
            name: 'Shamsul ulama madrassa',
            isActive: true,
            authMethod: 'dob',
            address: 'REg no. 10954 chelembrapadam, pottammal'
        };
        data.institutions.push(defaultInst);
    }

    // Always enforce config credentials
    defaultInst.email = DEFAULT_INST_EMAIL;
    defaultInst.pass = DEFAULT_INST_PASS;

    if (!data.institutions) data.institutions = []; // Fallback safety
    if (!data.students) data.students = [];
    if (!data.results) data.results = [];
    if (!data.classes) data.classes = [];
    if (!data.subjects) data.subjects = [];
    if (!data.exams) data.exams = [];
    if (!data.events) data.events = [];

    return data;
}

function saveDB(data) {
    // 1. SAVE TO LOCAL STORAGE (Instant)
    try {
        localStorage.setItem(DB_KEY, JSON.stringify(data));
    } catch (e) {
        showToast("Local Storage Full!", "error");
    }

    // 2. SAVE TO SERVER (MySQL)
    fetch('api/save_data.php', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ json_data: data })
    })
        .then(response => response.json())
        .then(result => {
            if (result.status === 'success') {
                console.log("Data saved to MySQL");
            } else {
                console.error("MySQL Save Error:", result.message);
                showToast("Sync Error: " + result.message, "error");
            }
        })
        .catch(error => {
            console.error("Network Error:", error);
        });
}

function generateId() { return '_' + Math.random().toString(36).substr(2, 9); }

function saveSession(user, role) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ id: user.id, role, timestamp: Date.now() }));
}

// --- SIDEBAR LOGIC ---
function toggleSidebar(sidebarId, overlayId) {
    const sidebar = document.getElementById(sidebarId);
    const overlay = document.getElementById(overlayId);
    if (!sidebar || !overlay) return;

    if (sidebar.classList.contains('-translate-x-full')) {
        // Open
        sidebar.classList.remove('-translate-x-full');
        overlay.classList.remove('hidden');
    } else {
        // Close
        sidebar.classList.add('-translate-x-full');
        overlay.classList.add('hidden');
    }
}

function closeSidebar(sidebarId, overlayId) {
    const sidebar = document.getElementById(sidebarId);
    const overlay = document.getElementById(overlayId);
    if (sidebar) sidebar.classList.add('-translate-x-full');
    if (overlay) overlay.classList.add('hidden');
}

function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = 'index.html'; // Redirect to landing
}

function restoreSession() {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (!session) return;

    const db = getDB();

    if (session.role === 'inst') {
        // Always check against INST_ID for single mode safety, though session.id should match
        const user = db.institutions.find(u => u.id === session.id);
        if (user && user.isActive !== false) {
            currentUser = user;
            showLogin('inst');
            document.getElementById('view-login').classList.add('hidden');
            document.getElementById('view-inst').classList.remove('hidden');
            showInstTab('home');
        } else { clearSession(); }
    } else if (session.role === 'student') {
        const user = db.students.find(u => u.id === session.id);
        if (user) {
            const inst = db.institutions.find(i => i.id === user.institutionId);
            currentUser = { ...user, role: 'student', instName: inst ? inst.name : 'Unknown' };
            showLogin('student');
            document.getElementById('view-login').classList.add('hidden');
            document.getElementById('view-student').classList.remove('hidden');
            updateStudentSidebar();
            showStudentTab('results');
        } else { clearSession(); }
    }
}

// --- PAGE INITIALIZATION ---
// Removed urlParams logic as we are single institution now
const isOwnerPage = window.location.pathname.includes('owner.html'); // Should be irrelevant but keeping for safety

window.onload = () => {
    // 1. FAST INIT: Load from LocalStorage immediately
    initializeAppState();

    // 2. FETCH FROM MYSQL: Sync latest data from server
    fetch('api/get_data.php')
        .then(response => response.json())
        .then(data => {
            if (data && (data.institutions || data.students)) {
                console.log("Loaded data from MySQL");
                localStorage.setItem(DB_KEY, JSON.stringify(data));
                // Optional: Refresh UI if data changed significantly? 
                // For now, we assume user is sole editor or accepts eventual consistency.
                // To force refresh: initializeAppState(); 
            }
        })
        .catch(err => console.error("MySQL Fetch Error:", err));
};

function initializeAppState() {
    const db = getDB();

    // Auto-init DB to ensure default inst exists
    if (db.institutions.length === 0) getDB();

    restoreSession();

    if (!isOwnerPage) {
        // Set Authentication Method Text based on Default Institution
        checkInstAuthMethod();

        // Set Dates
        safeSetText('current-date-display', new Date().toLocaleDateString());
        safeSetText('student-date-display', new Date().toLocaleDateString());
    }
    initDatePickers();
};

// --- NAVIGATION ---
function showLogin(role) {
    document.getElementById('view-landing').classList.add('hidden');
    document.getElementById('view-login').classList.remove('hidden');
    ['inst', 'student'].forEach(r => {
        const el = document.getElementById(`login-form-${r}`);
        if (el) el.classList.add('hidden');
    });
    document.getElementById(`login-form-${role}`).classList.remove('hidden');
    if (role === 'student') setTimeout(initDatePickers, 50); // Ensure calendar hooks up
}

function goBackToLanding() {
    document.getElementById('view-login').classList.add('hidden');
    document.getElementById('view-landing').classList.remove('hidden');
}

function toggleRegister(role) {
    // Disabled registration for single institution mode
    showToast("Registration is disabled.", "error");
}

function updateSidebarActive(tabName) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    const btn = document.getElementById(`nav-${tabName}`) || document.getElementById(`st-nav-${tabName}`);
    if (btn) btn.classList.add('active');
}

function updateStudentSidebar() {
    const db = getDB();
    const s = db.students.find(stu => stu.id === currentUser.id);
    if (!s) return;
    safeSetText('st-sidebar-name', s.name);
    safeSetText('st-sidebar-adm', `ADM: ${s.admissionNo}`);
    safeSetText('st-institution-name', currentUser.instName);

    const container = document.getElementById('sidebar-avatar-container');
    if (container) {
        container.innerHTML = s.profileImage
            ? `<img src="${s.profileImage}" class="w-full h-full object-cover">`
            : `<i class="fas fa-user"></i>`;
    }
}

// --- DYNAMIC LOGIN UI ---
function checkInstAuthMethod() {
    const db = getDB();
    const inst = db.institutions.find(i => i.id === INST_ID);
    if (!inst) return;

    const label = document.getElementById('lbl-student-cred');
    let input = document.getElementById('student-cred');

    if (inst.authMethod === 'password') {
        label.innerText = 'Password';
        // Clone to strip Flatpickr listeners if any
        const clone = input.cloneNode(true);
        clone.type = 'password';
        clone.classList.remove('dob-picker', 'flatpickr-input', 'active');
        clone.placeholder = 'Enter Password';
        clone.value = ''; // Clear value
        input.parentNode.replaceChild(clone, input);
    } else {
        label.innerText = 'Date of Birth';
        // Clone to ensure fresh start
        const clone = input.cloneNode(true);
        clone.type = 'text';
        clone.classList.add('dob-picker');
        clone.placeholder = 'Select Date of Birth';
        clone.value = ''; // Clear value
        input.parentNode.replaceChild(clone, input);
        setTimeout(initDatePickers, 50);
    }
}

// --- AUTH HANDLERS ---
function handleInstLogin(e) {
    e.preventDefault();
    setButtonLoading('btn-inst-login', true);

    // Use requestAnimationFrame to allow UI to update loading state before blocking
    requestAnimationFrame(() => {
        try {
            const email = document.getElementById('inst-email').value;
            const pass = document.getElementById('inst-pass').value;

            const user = getDB().institutions.find(i => i.email === email && i.pass === pass);
            if (user) {
                if (user.isActive === false) {
                    showToast('Account Deactivated', 'error');
                } else {
                    currentUser = user;
                    saveSession(user, 'inst');
                    document.getElementById('view-login').classList.add('hidden');
                    document.getElementById('view-inst').classList.remove('hidden');
                    showInstTab('home');
                }
            } else {
                showToast('Invalid Credentials', 'error');
            }
        } catch (err) {
            console.error(err);
            showToast('Login Error: ' + err.message, 'error');
        } finally {
            setButtonLoading('btn-inst-login', false);
        }
    });
}

function handleStudentLogin(e) {
    e.preventDefault();
    setButtonLoading('btn-student-login', true);

    requestAnimationFrame(() => {
        try {
            // Hardcoded Institution ID for Single Inst Mode
            const instId = INST_ID;
            const adm = document.getElementById('student-adm').value;
            const cred = document.getElementById('student-cred').value;

            // No need to check if instId exists as it is hardcoded
            const db = getDB();
            const inst = db.institutions.find(i => i.id === instId);
            const user = db.students.find(s => s.institutionId === instId && s.admissionNo === adm);

            let authorized = false;
            if (user) {
                if (inst.authMethod === 'password') {
                    // Default password is admission number if not set
                    const pwd = user.password || user.admissionNo;
                    if (cred === pwd) authorized = true;
                } else {
                    if (user.dob === cred) authorized = true;
                }
            }

            if (authorized) {
                currentUser = { ...user, role: 'student', instName: inst.name };
                saveSession(user, 'student');
                document.getElementById('view-login').classList.add('hidden');
                document.getElementById('view-student').classList.remove('hidden');
                updateStudentSidebar();
                showStudentTab('results');
            } else {
                showToast('Student Not Found or Wrong Credentials', 'error');
            }
        } catch (err) {
            console.error(err);
            showToast('Login Error: ' + err.message, 'error');
        } finally {
            setButtonLoading('btn-student-login', false);
        }
    });
}

// ... (Previous code remains unchanged)

// --- STUDENT DASHBOARD ENHANCED ---
function showStudentTab(tabName) {
    const content = document.getElementById('student-content-area');
    const title = document.getElementById('st-page-title');
    const db = getDB();
    updateSidebarActive(tabName);
    closeSidebar('student-sidebar', 'student-overlay'); // Auto close on mobile

    if (tabName === 'results') {
        if (title) title.innerText = 'Dashboard Overview';

        const myResults = db.results.filter(r => r.studentId === currentUser.id);
        const totalExams = myResults.length;

        // UPDATED: Removed Passed Count and Avg Percentage Cards
        let html = `
            <div class="mb-8 fade-in">
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 max-w-sm">
                    <div class="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl"><i class="fas fa-book-open"></i></div>
                    <div><p class="text-xs text-gray-400 font-bold uppercase tracking-wider">Exams Taken</p><p class="text-2xl font-black text-gray-800">${totalExams}</p></div>
                </div>
            </div>
            
            <h3 class="font-bold text-gray-800 mb-4 text-lg flex items-center gap-2"><i class="fas fa-history text-emerald-500"></i> Recent Results</h3>
        `;

        if (myResults.length === 0) {
            html += `
            <div class="bg-white p-12 rounded-2xl shadow-sm border border-gray-100 text-center text-gray-500 fade-in">
                <div class="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300 text-3xl"><i class="fas fa-box-open"></i></div>
                <h4 class="text-lg font-bold text-gray-700">No results found</h4>
                <p class="text-sm">Your exam results will appear here once published by the institution.</p>
            </div>`;
        } else {
            html += `<div class="grid gap-5 md:grid-cols-2 lg:grid-cols-2 fade-in">`;

            myResults.reverse().forEach(res => {
                const exam = db.exams.find(e => e.id === res.examId) || { name: 'Unknown Exam' };
                const isPass = res.status === 'PASS';

                // UPDATED: Removed Status Badge and Score/Percentage Text
                html += `
                <div class="bg-white rounded-2xl p-0 shadow-sm border border-gray-100 hover:shadow-md transition group overflow-hidden relative">
                    <div class="absolute top-0 left-0 w-1.5 h-full ${isPass ? 'bg-emerald-500' : 'bg-red-500'}"></div>
                    <div class="p-6">
                        <div class="flex justify-between items-start mb-2">
                            <div>
                                <h4 class="font-bold text-lg text-gray-800 group-hover:text-emerald-600 transition">${exam.name}</h4>
                                <p class="text-xs text-gray-400 font-medium mt-1">ID: ${res.id.substr(0, 8)}</p>
                            </div>
                        </div>
                        
                        <div class="flex items-center justify-end mt-4 pt-4 border-t border-gray-50">
                            <button onclick="viewMarksheet('${res.id}')" class="px-5 py-2.5 rounded-xl bg-indigo-900 text-white font-bold text-sm hover:bg-emerald-600 transition shadow-lg shadow-gray-200 flex items-center gap-2">
                                Marksheet <i class="fas fa-arrow-right"></i>
                            </button>
                        </div>
                    </div>
                </div>`;
            });
            html += `</div>`;
        }
        content.innerHTML = html;

    } else if (tabName === 'certificates') {
        // ... (Keep existing Certificates logic)
        if (title) title.innerText = 'My Certificates';
        const myResults = db.results.filter(r => r.studentId === currentUser.id && r.status === 'PASS');
        let html = `<div class="bg-indigo-600 text-white p-6 rounded-2xl shadow-lg mb-8 bg-gradient-to-r from-emerald-600 to-indigo-900 relative overflow-hidden"><div class="absolute right-0 top-0 opacity-10 transform translate-x-10 -translate-y-10"><i class="fas fa-certificate text-9xl"></i></div><h3 class="font-bold text-2xl mb-1 relative z-10">Achievements</h3><p class="text-indigo-100 text-sm relative z-10">Official certificates for passed examinations.</p></div>`;
        if (myResults.length === 0) {
            html += `<div class="bg-white p-12 rounded-2xl shadow-sm border border-gray-100 text-center text-gray-500"><i class="fas fa-award text-4xl mb-3 text-gray-300"></i><p>No certificates earned yet.</p></div>`;
        } else {
            html += `<div class="grid gap-4 md:grid-cols-2 fade-in">`;
            myResults.forEach(res => {
                const exam = db.exams.find(e => e.id === res.examId) || { name: 'Unknown' };
                html += `<div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group hover:border-yellow-400 transition cursor-pointer" onclick="viewCertificate('${res.id}')"><div class="w-16 h-16 bg-yellow-50 text-yellow-600 rounded-lg flex items-center justify-center text-2xl border border-yellow-100 shadow-inner group-hover:scale-110 transition"><i class="fas fa-trophy"></i></div><div class="flex-1"><h4 class="font-bold text-gray-800 group-hover:text-yellow-700 transition">${exam.name}</h4><p class="text-xs text-gray-400 mt-1">Tap to view certificate</p></div><button class="w-10 h-10 rounded-full bg-gray-50 text-gray-400 hover:bg-yellow-500 hover:text-white transition flex items-center justify-center"><i class="fas fa-chevron-right"></i></button></div>`;
            });
            html += `</div>`;
        }
        content.innerHTML = html;

    } else if (tabName === 'profile') {
        // ... (Keep existing Profile logic)
        if (title) title.innerText = 'My Profile';
        const s = db.students.find(stu => stu.id === currentUser.id);
        const photoHTML = s.profileImage ? `<img src="${s.profileImage}" class="w-full h-full object-cover rounded-xl" id="pf-img-preview">` : `<div class="w-full h-full bg-gray-50 flex items-center justify-center text-gray-300 rounded-xl" id="pf-img-preview"><i class="fas fa-user text-3xl"></i></div>`;
        content.innerHTML = `<div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden fade-in"><div class="h-32 bg-gradient-to-r from-emerald-600 to-indigo-900"></div><div class="px-8 pb-8"><div class="relative flex justify-between items-end -mt-12 mb-8"><div class="w-24 h-24 bg-white p-1 rounded-2xl shadow-lg cursor-pointer" onclick="document.getElementById('pf-img-file').click()">${photoHTML}<div class="absolute bottom-0 right-0 bg-emerald-600 text-white w-8 h-8 rounded-full flex items-center justify-center border-2 border-white text-xs hover:bg-emerald-700 transition"><i class="fas fa-camera"></i></div></div><input type="file" id="pf-img-file" accept="image/*" class="hidden" onchange="handleProfileImageSelect(this)"><button onclick="saveStudentProfile()" id="btn-save-profile" class="bg-indigo-600 text-white px-6 py-2.5 rounded-xl hover:bg-indigo-700 font-bold shadow-lg shadow-indigo-200 transition">Save Changes</button></div><div class="grid grid-cols-1 md:grid-cols-2 gap-6"><div class="col-span-1 md:col-span-2"><h4 class="font-bold text-gray-800 border-b pb-2 mb-2">Personal Details</h4></div><div><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Father's Name</label><input id="pf-father" value="${s.fatherName || ''}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-100 outline-none transition"></div><div><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Mother's Name</label><input id="pf-mother" value="${s.motherName || ''}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-100 outline-none transition"></div><div><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Mobile</label><input id="pf-mobile" value="${s.mobile || ''}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-100 outline-none transition"></div><div><label class="block text-xs font-bold text-gray-400 uppercase mb-1">ID Marks</label><input id="pf-idmark" value="${s.idMark || ''}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-100 outline-none transition"></div><div class="col-span-1 md:col-span-2"><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Address</label><textarea id="pf-address" rows="3" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-emerald-100 outline-none transition">${s.address || ''}</textarea></div></div></div></div>`;
    } else if (tabName === 'security') {
        // ... (Keep existing Security logic)
        if (title) title.innerText = 'Security Settings';
        content.innerHTML = `<div class="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 max-w-xl fade-in"><h4 class="font-bold text-gray-800 border-b pb-4 mb-6">Login Credentials</h4><div class="mb-6"><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Admission Number (Login ID)</label><input id="sec-adm" value="${currentUser.admissionNo}" disabled class="w-full p-3 bg-gray-100 border border-gray-200 rounded-xl text-gray-500 cursor-not-allowed"><p class="text-xs text-gray-400 mt-2"><i class="fas fa-info-circle"></i> Cannot be changed manually.</p></div><div class="mb-8"><label class="block text-xs font-bold text-gray-400 uppercase mb-1">Date of Birth (Password)</label><input id="sec-dob" type="text" value="${currentUser.dob}" class="dob-picker w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-purple-100 outline-none transition" placeholder="Select Date"></div><button onclick="saveStudentSecurity()" id="btn-save-sec" class="w-full bg-red-50 text-red-600 border border-red-100 hover:bg-red-600 hover:text-white px-6 py-3 rounded-xl font-bold transition">Update Credentials</button></div>`;
    }
    initDatePickers();
}

// ... (Rest of the file remains unchanged)

async function handleInstRegister(e) {
    e.preventDefault();

    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const pass = document.getElementById('reg-pass').value;

    if (!name || !email || !pass) return showToast("Please fill all fields", "error");

    setButtonLoading('btn-inst-reg', true);

    // Use async logic instead of setTimeout for better reliability
    setTimeout(async () => {
        try {
            const db = getDB();

            // 1. Check if email exists
            if (db.institutions.find(i => i.email === email)) {
                setButtonLoading('btn-inst-reg', false);
                return showToast('Email already registered', 'error');
            }

            // 2. Create new institution
            const newInst = {
                id: generateId(),
                name: name,
                email: email,
                pass: pass,
                isActive: true,
                authMethod: 'dob'
            };

            db.institutions.push(newInst);

            // 3. Save to Cloud (Wait for it to finish)
            await saveDB(db);

            showToast('Registration Successful!');
            toggleRegister('inst');

        } catch (error) {
            console.error(error);
            showToast("Error saving to cloud: " + error.message, "error");
        } finally {
            // 4. Always stop loading, even if there is an error
            setButtonLoading('btn-inst-reg', false);
        }
    }, 100);
}

function logout() { clearSession(); }

// --- CROPPER & IMAGES ---
function handleProfileImageSelect(input) {
    const file = input.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function (e) {
            const img = document.getElementById('cropper-img');
            img.src = e.target.result;
            document.getElementById('modal-cropper').classList.remove('hidden');
            if (cropper) cropper.destroy();
            cropper = new Cropper(img, { aspectRatio: 1, viewMode: 1, autoCropArea: 1 });
        };
        reader.readAsDataURL(file);
    }
    input.value = "";
}

function cropAndSave() {
    if (!cropper) return;
    // Optimize image size
    const canvas = cropper.getCroppedCanvas({ width: 300, height: 300 });
    currentProfileImageData = canvas.toDataURL('image/jpeg', 0.7);

    const preview = document.getElementById('pf-img-preview');
    if (preview) {
        // Dynamic element replacement
        const newImg = document.createElement('img');
        newImg.src = currentProfileImageData;
        newImg.className = "w-full h-full object-cover rounded";
        newImg.id = "pf-img-preview";
        preview.replaceWith(newImg);
    }

    document.getElementById('modal-cropper').classList.add('hidden');
    cropper.destroy(); cropper = null;
}

// --- SAVE STUDENT PROFILE (FIXED) ---
function saveStudentProfile() {
    setButtonLoading('btn-save-profile', true);
    setTimeout(() => {
        const db = getDB();
        const idx = db.students.findIndex(s => s.id === currentUser.id);
        if (idx > -1) {
            db.students[idx].fatherName = document.getElementById('pf-father').value;
            db.students[idx].motherName = document.getElementById('pf-mother').value;
            db.students[idx].mobile = document.getElementById('pf-mobile').value;
            db.students[idx].idMark = document.getElementById('pf-idmark').value;
            db.students[idx].address = document.getElementById('pf-address').value;

            if (currentProfileImageData) {
                db.students[idx].profileImage = currentProfileImageData;
            }

            saveDB(db);
            currentUser = db.students[idx]; // Update session user

            updateStudentSidebar();
            showToast('Profile Updated Successfully');
        } else {
            showToast('Session Error', 'error');
        }
        setButtonLoading('btn-save-profile', false);
    }, 500);
}

// --- OWNER LOGIC ---
function handleOwnerLogin(e) {
    e.preventDefault(); setButtonLoading('btn-owner-login', true);
    setTimeout(() => {
        if (document.getElementById('owner-id').value === OWNER_CRED.id && document.getElementById('owner-pass').value === OWNER_CRED.pass) {
            saveSession({ id: 'owner' }, 'owner');
            document.getElementById('view-owner-login').classList.add('hidden');
            document.getElementById('view-owner-dash').classList.remove('hidden');
            renderOwnerStats();
        } else { showToast('Invalid', 'error'); }
        setButtonLoading('btn-owner-login', false);
    }, PROCESS_DELAY);
}
function logoutOwner() { clearSession(); }
function renderOwnerStats() {
    const db = getDB();
    document.getElementById('owner-page-title').innerText = "System Overview";
    document.getElementById('owner-content-area').innerHTML = `<div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8"><div class="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-lg"><div class="text-4xl font-bold text-blue-400 mb-1">${db.institutions.length}</div><div class="text-gray-400 text-xs uppercase">Institutions</div></div><div class="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-lg"><div class="text-4xl font-bold text-green-400 mb-1">${db.institutions.filter(i => i.isActive !== false).length}</div><div class="text-gray-400 text-xs uppercase">Active</div></div><div class="bg-gray-800 p-6 rounded-xl border border-gray-700 shadow-lg"><div class="text-4xl font-bold text-purple-400 mb-1">${db.students.length}</div><div class="text-gray-400 text-xs uppercase">Students</div></div></div>`;
}
function renderOwnerInstList() {
    const db = getDB(); document.getElementById('owner-page-title').innerText = "Manage Institutions";
    let html = `<div class="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-lg"><table class="w-full text-sm text-left text-gray-300"><thead class="bg-gray-900 text-gray-400 uppercase text-xs"><tr><th class="p-4">Name</th><th class="p-4">Email</th><th class="p-4">Status</th><th class="p-4 text-right">Action</th></tr></thead><tbody class="divide-y divide-gray-700">`;
    db.institutions.forEach(inst => {
        const isActive = inst.isActive !== false;
        const btn = isActive ? `<button onclick="toggleInstStatus('${inst.id}', false)" class="bg-red-600 text-white px-3 py-1 rounded text-xs">Deactivate</button>` : `<button onclick="toggleInstStatus('${inst.id}', true)" class="bg-green-600 text-white px-3 py-1 rounded text-xs">Activate</button>`;
        html += `<tr class="hover:bg-gray-750"><td class="p-4 font-bold text-white">${inst.name}</td><td class="p-4">${inst.email}</td><td class="p-4">${isActive ? 'Active' : 'Inactive'}</td><td class="p-4 text-right">${btn}<button onclick="deleteInstitutionAccount('${inst.id}')" class="bg-gray-700 text-white px-3 py-1 rounded text-xs ml-2"><i class="fas fa-trash"></i></button></td></tr>`;
    });
    document.getElementById('owner-content-area').innerHTML = html + '</tbody></table></div>';
}
function toggleInstStatus(id, status) { const db = getDB(); const inst = db.institutions.find(i => i.id === id); if (inst) { inst.isActive = status; saveDB(db); renderOwnerInstList(); } }
function deleteInstitutionAccount(instId = null) { if (!confirm('Delete?')) return; const db = getDB(); const targetId = instId || currentUser.id; db.results = db.results.filter(r => db.exams.find(e => e.id === r.examId)?.institutionId !== targetId); db.exams = db.exams.filter(e => e.institutionId !== targetId); db.students = db.students.filter(s => s.institutionId !== targetId); db.classes = db.classes.filter(c => c.institutionId !== targetId); db.institutions = db.institutions.filter(i => i.id !== targetId); saveDB(db); if (instId) renderOwnerInstList(); else { clearSession(); alert("Deleted"); } }

// --- INSTITUTION DASHBOARD ---
function showInstTab(tabName) {
    try {
        const content = document.getElementById('inst-content-area');
        const db = getDB();
        safeSetText('inst-page-title', tabName.charAt(0).toUpperCase() + tabName.slice(1));
        updateSidebarActive(tabName);
        closeSidebar('inst-sidebar', 'inst-overlay'); // Auto close on mobile

        if (tabName === 'home') {
            const myClasses = db.classes.filter(c => c.institutionId === currentUser.id);
            const myStudents = db.students.filter(s => s.institutionId === currentUser.id);
            const myExams = db.exams.filter(e => e.institutionId === currentUser.id);
            const myResults = db.results.filter(r => myExams.find(e => e.id === r.examId));

            // 1. Stats Data
            const stats = [
                { label: 'Total Classes', count: myClasses.length, icon: 'fa-chalkboard', color: 'text-blue-600', bg: 'bg-blue-50', link: 'classes' },
                { label: 'Total Students', count: myStudents.length, icon: 'fa-user-graduate', color: 'text-purple-600', bg: 'bg-purple-50', link: 'students' },
                { label: 'Total Exams', count: myExams.length, icon: 'fa-file-alt', color: 'text-green-600', bg: 'bg-green-50', link: 'exams' },
                { label: 'Published Results', count: myResults.length, icon: 'fa-chart-line', color: 'text-orange-600', bg: 'bg-orange-50', link: 'publish' }
            ];

            // 2. Recent Students HTML
            let recentStudentsHTML = myStudents.slice(-5).reverse().map(s => {
                const clsName = myClasses.find(c => c.id === s.classId)?.name || 'Unknown';
                const initials = s.name.split(' ').map(n => n[0]).join('').substr(0, 2).toUpperCase();
                const colorClass = ['bg-blue-100 text-blue-600', 'bg-purple-100 text-purple-600', 'bg-green-100 text-green-600', 'bg-orange-100 text-orange-600'][Math.floor(Math.random() * 4)];
                return `
            <div class="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-lg transition">
                <div class="w-10 h-10 rounded-full ${colorClass} flex items-center justify-center font-bold text-xs">${initials}</div>
                <div>
                    <h4 class="text-sm font-bold text-gray-800">${s.name}</h4>
                    <p class="text-xs text-gray-500">${clsName} • Adm: ${s.admissionNo}</p>
                </div>
            </div>`;
            }).join('') || '<div class="p-4 text-center text-gray-400 text-sm">No recent students</div>';

            // 3. Recent Exams HTML
            let recentExamsHTML = myExams.slice(-5).reverse().map(e => {
                const resCount = db.results.filter(r => r.examId === e.id).length;
                return `
            <div class="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-lg transition">
                <div class="w-10 h-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center"><i class="fas fa-file-alt"></i></div>
                <div>
                    <h4 class="text-sm font-bold text-gray-800">${e.name}</h4>
                    <p class="text-xs text-gray-500">${resCount} results published</p>
                </div>
            </div>`;
            }).join('') || '<div class="p-4 text-center text-gray-400 text-sm">No recent exams</div>';

            // 4. Class Distribution HTML
            let classDistHTML = myClasses.map(c => {
                const count = myStudents.filter(s => s.classId === c.id).length;
                const percentage = myStudents.length ? (count / myStudents.length) * 100 : 0;
                return `
            <div class="mb-3">
                <div class="flex justify-between text-xs font-bold text-gray-600 mb-1"><span>${c.name}</span><span>${count}</span></div>
                <div class="w-full bg-gray-100 rounded-full h-2">
                    <div class="bg-indigo-500 h-2 rounded-full" style="width: ${percentage}%"></div>
                </div>
            </div>`;
            }).join('') || '<div class="p-4 text-center text-gray-400 text-sm">No classes yet</div>';

            // --- DASHBOARD TEMPLATE ---
            content.innerHTML = `
        <div class="fade-in space-y-8">
            <!-- 1. Welcome Banner -->
            <div class="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-6 md:p-10 text-white shadow-xl relative overflow-hidden">
                <div class="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full transform translate-x-1/2 -translate-y-1/2"></div>
                <div class="absolute bottom-0 right-20 w-32 h-32 bg-white opacity-10 rounded-full transform translate-y-1/2"></div>
                <div class="relative z-10">
                    <div class="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center mb-4 text-2xl"><i class="fas fa-hand-sparkles"></i></div>
                    <h2 class="text-3xl font-black mb-2">Welcome back!</h2>
                    <p class="text-blue-100 font-medium text-lg opacity-90">${currentUser.name}</p>
                    <p class="text-xs bg-white/20 inline-block px-3 py-1 rounded-full mt-4 backdrop-blur-md border border-white/10">Manage your institution's exams and results seamlessly.</p>
                </div>
            </div>

            <!-- 2. Stats Grid -->
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                ${stats.map(s => `
                <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition cursor-pointer" onclick="showInstTab('${s.link}')">
                    <div class="flex justify-between items-start mb-3">
                        <div class="${s.bg} ${s.color} w-10 h-10 rounded-lg flex items-center justify-center"><i class="fas ${s.icon}"></i></div>
                        <span class="text-xs font-bold text-gray-400 hover:text-indigo-600 transition">View All</span>
                    </div>
                    <h3 class="text-2xl font-black text-gray-800">${s.count}</h3>
                    <p class="text-xs text-gray-500 font-bold uppercase tracking-wide mt-1">${s.label}</p>
                </div>`).join('')}
            </div>

            <!-- 3. Quick Actions -->
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
                <button onclick="showInstTab('classes')" class="p-4 rounded-xl bg-blue-50 text-blue-700 font-bold flex items-center justify-center gap-3 hover:bg-blue-100 transition border border-blue-100 group">
                    <div class="w-8 h-8 bg-blue-200 text-blue-700 rounded-full flex items-center justify-center group-hover:scale-110 transition"><i class="fas fa-plus"></i></div> Add Class
                </button>
                <button onclick="showInstTab('students')" class="p-4 rounded-xl bg-purple-50 text-purple-700 font-bold flex items-center justify-center gap-3 hover:bg-purple-100 transition border border-purple-100 group">
                    <div class="w-8 h-8 bg-purple-200 text-purple-700 rounded-full flex items-center justify-center group-hover:scale-110 transition"><i class="fas fa-user-plus"></i></div> Add Student
                </button>
                <button onclick="showInstTab('exams')" class="p-4 rounded-xl bg-green-50 text-green-700 font-bold flex items-center justify-center gap-3 hover:bg-green-100 transition border border-green-100 group">
                    <div class="w-8 h-8 bg-green-200 text-green-700 rounded-full flex items-center justify-center group-hover:scale-110 transition"><i class="fas fa-edit"></i></div> Create Exam
                </button>
                <button onclick="showInstTab('publish')" class="p-4 rounded-xl bg-orange-50 text-orange-700 font-bold flex items-center justify-center gap-3 hover:bg-orange-100 transition border border-orange-100 group">
                    <div class="w-8 h-8 bg-orange-200 text-orange-700 rounded-full flex items-center justify-center group-hover:scale-110 transition"><i class="fas fa-paper-plane"></i></div> Publish Result
                </button>
                 <button onclick="showInstTab('calendar')" class="p-4 rounded-xl bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center gap-3 hover:bg-indigo-100 transition border border-indigo-100 group">
                    <div class="w-8 h-8 bg-indigo-200 text-indigo-700 rounded-full flex items-center justify-center group-hover:scale-110 transition"><i class="fas fa-calendar-alt"></i></div> Calendar
                </button>
            </div>

            <!-- 4. Data Sections -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <!-- Recent Students -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="font-bold text-gray-800 flex items-center gap-2"><i class="fas fa-users text-purple-500"></i> Recent Students</h3>
                        <button onclick="showInstTab('students')" class="text-xs font-bold text-indigo-600 hover:underline">View All</button>
                    </div>
                    <div class="space-y-2">
                        ${recentStudentsHTML}
                    </div>
                </div>

                <!-- Recent Exams -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div class="flex justify-between items-center mb-4">
                        <h3 class="font-bold text-gray-800 flex items-center gap-2"><i class="fas fa-clipboard-list text-green-500"></i> Recent Exams</h3>
                         <button onclick="showInstTab('exams')" class="text-xs font-bold text-indigo-600 hover:underline">View All</button>
                    </div>
                    <div class="space-y-2">
                         ${recentExamsHTML}
                    </div>
                </div>

                <!-- Class Distribution -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                     <h3 class="font-bold text-gray-800 mb-4 flex items-center gap-2"><i class="fas fa-chart-pie text-blue-500"></i> Students by Class</h3>
                     <div class="space-y-4">
                        ${classDistHTML}
                     </div>
                </div>
            </div>
        </div>`;
        } else if (tabName === 'classes') {
            let html = `
        <div class="fade-in max-w-5xl mx-auto">
            <div class="flex flex-col md:flex-row justify-between items-end mb-8 gap-4">
                <div>
                    <h2 class="text-3xl font-black text-gray-800">Class Management</h2>
                    <p class="text-gray-500 mt-1">Create and manage classes and attendance days.</p>
                </div>
                <div class="bg-white p-2 rounded-xl shadow-sm border border-gray-100 flex gap-2 w-full md:w-auto">
                    <input id="new-class-name" placeholder="Class Name (e.g. Class 5)" class="border-none bg-transparent px-3 py-2 outline-none text-sm font-bold text-gray-700 w-full md:w-48">
                    <input id="new-class-att" type="number" placeholder="Days" class="border-l border-gray-200 bg-transparent px-3 py-2 outline-none text-sm font-bold text-gray-700 w-20">
                    <button onclick="addClass()" class="bg-blue-600 text-white w-10 h-10 rounded-lg hover:bg-blue-700 transition shadow-md flex items-center justify-center"><i class="fas fa-plus"></i></button>
                </div>
            </div>

             <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        `;

            const classes = db.classes.filter(c => c.institutionId === currentUser.id).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

            if (classes.length === 0) {
                html += `<div class="col-span-full py-12 text-center text-gray-400 bg-white rounded-2xl border border-dashed border-gray-200"><i class="fas fa-chalkboard text-4xl mb-3 opacity-20"></i><p>No classes added yet.</p></div>`;
            } else {
                classes.forEach(c => {
                    const sCount = db.students.filter(s => s.classId === c.id).length;
                    html += `
                 <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition group relative overflow-hidden">
                    <div class="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition"><i class="fas fa-chalkboard text-6xl text-blue-600"></i></div>
                    <div class="relative z-10">
                        <div class="flex justify-between items-start mb-4">
                            <div class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold shadow-sm">${c.name.match(/\d+/) || c.name[0]}</div>
                            <div class="flex gap-1">
                                <button onclick="openEditModal('class', '${c.id}')" class="w-8 h-8 rounded-lg bg-gray-50 text-gray-400 hover:bg-yellow-50 hover:text-yellow-600 transition flex items-center justify-center"><i class="fas fa-pen text-xs"></i></button>
                                <button onclick="deleteItem('class', '${c.id}')" class="w-8 h-8 rounded-lg bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-600 transition flex items-center justify-center"><i class="fas fa-trash text-xs"></i></button>
                            </div>
                        </div>
                        <h3 class="text-xl font-bold text-gray-800 mb-1">${c.name}</h3>
                        <div class="flex items-center gap-4 text-xs font-bold text-gray-400 uppercase tracking-wide mb-6">
                            <span><i class="fas fa-user-graduate"></i> ${sCount} Students</span>
                            <span><i class="fas fa-calendar-check"></i> ${c.totalAttendance} Days</span>
                        </div>
                        <button onclick="manageSubjects('${c.id}')" class="btn-manage-sub w-full py-2.5 rounded-xl bg-blue-50 text-blue-600 font-bold text-sm hover:bg-blue-600 hover:text-white transition flex items-center justify-center gap-2">
                             Manage Subjects <i class="fas fa-arrow-right"></i>
                        </button>
                    </div>
                 </div>`;
                });
            }
            content.innerHTML = html + '</div></div>';

        } else if (tabName === 'students') {
            const myClasses = db.classes.filter(c => c.institutionId === currentUser.id).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
            const myStudents = db.students.filter(s => s.institutionId === currentUser.id);
            let classOptions = `<option value="">Select Class</option>` + myClasses.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
            let filterOptions = `<option value="">All Classes</option>` + myClasses.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

            let html = `
        <div class="fade-in max-w-7xl mx-auto space-y-6">
            <!-- 1. Banner -->
            <div class="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl p-8 text-white shadow-xl flex items-center justify-between relative overflow-hidden">
                <div class="absolute inset-0 bg-white/5 opacity-50 pattern-grid"></div>
                <div class="relative z-10 flex items-center gap-6">
                    <div class="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl backdrop-blur-sm shadow-inner"><i class="fas fa-user-graduate"></i></div>
                    <div>
                        <h2 class="text-3xl font-black mb-1">Students</h2>
                        <p class="text-purple-100 font-medium">Manage student records and information</p>
                    </div>
                </div>
                <div class="relative z-10 hidden md:flex gap-4">
                     <div class="bg-white/10 backdrop-blur-md rounded-xl p-3 text-center min-w-[100px] border border-white/10">
                        <div class="text-2xl font-bold">${myStudents.length}</div>
                        <div class="text-xs uppercase opacity-80">Total Students</div>
                     </div>
                     <div class="bg-white/10 backdrop-blur-md rounded-xl p-3 text-center min-w-[100px] border border-white/10">
                        <div class="text-2xl font-bold">${myClasses.length}</div>
                        <div class="text-xs uppercase opacity-80">Classes</div>
                     </div>
                </div>
            </div>

            <!-- 2. Action Cards Grid -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                <!-- Add Student Form -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <div class="flex items-center gap-2 mb-6 border-b border-gray-100 pb-4">
                        <i class="fas fa-user-plus text-blue-500"></i>
                        <h3 class="font-bold text-gray-800">Add New Student</h3>
                    </div>
                    
                    <div class="space-y-4">
                        <!-- Name -->
                        <div class="relative">
                            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><i class="fas fa-user"></i></span>
                            <input id="st-name" placeholder="Full Name" class="w-full pl-10 p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                        </div>

                        <!-- Adm & Mobile -->
                        <div class="grid grid-cols-2 gap-4">
                            <div class="relative">
                                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><i class="fas fa-id-card"></i></span>
                                <input id="st-adm" placeholder="Adm No" class="w-full pl-10 p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                            </div>
                            <div class="relative">
                                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><i class="fas fa-phone"></i></span>
                                <input id="st-mobile" placeholder="Mobile" class="w-full pl-10 p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                            </div>
                        </div>

                        <!-- Father's Name -->
                         <div class="relative">
                            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><i class="fas fa-male"></i></span>
                            <input id="st-father" placeholder="Father's Name" class="w-full pl-10 p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                        </div>

                         <!-- DOB & Class -->
                        <div class="grid grid-cols-2 gap-4">
                            <div class="relative">
                                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><i class="fas fa-calendar-alt"></i></span>
                                <input id="st-dob" type="text" placeholder="Select DOB" class="dob-picker w-full pl-10 p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700 text-gray-500">
                            </div>
                            <div class="relative">
                                <select id="st-class" class="w-full p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700 appearance-none cursor-pointer">${classOptions}</select>
                                <i class="fas fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"></i>
                            </div>
                        </div>

                        <button onclick="addStudent()" id="btn-add-st" class="w-full py-3 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition mt-2 flex items-center justify-center gap-2"><i class="fas fa-plus"></i> Add Student</button>
                    </div>
                </div>

                <!-- Bulk Import -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                    <div class="flex items-center gap-2 mb-6 border-b border-gray-100 pb-4">
                        <i class="fas fa-file-excel text-green-500"></i>
                        <h3 class="font-bold text-gray-800">Bulk Import</h3>
                        <span class="text-xs text-gray-400 ml-auto">(Cols: Name, Adm, DOB, Mobile)</span>
                    </div>

                    <div class="flex-1 flex flex-col gap-4">
                         <div class="relative">
                            <select id="bulk-st-class" class="w-full p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-green-100 transition text-sm font-bold text-gray-700 appearance-none cursor-pointer">${classOptions}</select>
                            <i class="fas fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"></i>
                        </div>
                        
                        <div class="flex-1 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:bg-green-50/30 transition relative group flex flex-col items-center justify-center p-8 text-center cursor-pointer">
                            <input type="file" id="bulk-st-file" accept=".xlsx, .xls, .csv" class="absolute inset-0 opacity-0 cursor-pointer z-10 w-full h-full">
                            <div class="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-2xl mb-3 group-hover:scale-110 transition"><i class="fas fa-cloud-upload-alt"></i></div>
                            <h4 class="font-bold text-gray-700">Click to upload or drag file</h4>
                            <p class="text-xs text-gray-400 mt-1">XLSX, XLS, CSV supported</p>
                        </div>

                        <button onclick="processBulkStudentUpload()" class="w-full py-3 bg-green-600 text-white rounded-xl font-bold shadow-lg shadow-green-200 hover:bg-green-700 transition flex items-center justify-center gap-2"><i class="fas fa-file-import"></i> Import Students</button>
                    </div>
                </div>
            </div>

            <!-- 3. Directory & Table -->
             <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col min-h-[500px]">
                <!-- Toolbar -->
                <div class="p-4 border-b border-gray-100 flex flex-col md:flex-row gap-4 justify-between items-center bg-gray-50/50">
                    <div class="flex items-center gap-2">
                        <i class="fas fa-list text-gray-400"></i>
                         <h3 class="font-bold text-gray-700">Student Directory</h3>
                         <span class="bg-gray-200 text-gray-600 text-xs px-2 py-0.5 rounded-full font-bold">${myStudents.length}</span>
                    </div>

                    <div class="flex w-full md:w-auto gap-3">
                         <div class="relative flex-1 md:w-64">
                            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                            <input type="text" id="search-student" onkeyup="filterTable('search-student', 'table-students')" placeholder="Search..." class="w-full pl-8 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-purple-100 font-medium">
                        </div>
                        <select id="filter-class" onchange="filterStudents()" class="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-600 outline-none cursor-pointer hover:bg-gray-50 transition w-32">${filterOptions}</select>
                        
                        <div class="flex gap-1">
                            <button onclick="downloadStudents('pdf')" class="w-9 h-9 rounded-lg bg-red-100 text-red-500 hover:bg-red-500 hover:text-white transition flex items-center justify-center shadow-sm"><i class="fas fa-file-pdf"></i></button>
                            <button onclick="downloadStudents('excel')" class="w-9 h-9 rounded-lg bg-green-100 text-green-600 hover:bg-green-600 hover:text-white transition flex items-center justify-center shadow-sm"><i class="fas fa-file-excel"></i></button>
                            <button onclick="deleteSelectedStudents()" class="w-9 h-9 rounded-lg bg-gray-100 text-gray-400 hover:bg-red-500 hover:text-white transition flex items-center justify-center shadow-sm"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                </div>

                <!-- Table Container -->
                <div class="overflow-x-auto flex-1 bg-white">
                    <table id="table-students" class="w-full text-left border-collapse">
                        <thead class="bg-gray-50/50 text-gray-500 text-xs uppercase font-bold tracking-wider">
                            <tr>
                                <th class="p-4 border-b border-gray-100 w-10 text-center"><input type="checkbox" id="select-all-students" onclick="toggleSelectAll()" class="w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"></th>
                                <th class="p-4 border-b border-gray-100">Student Info</th>
                                <th class="p-4 border-b border-gray-100 hidden md:table-cell">Adm No</th>
                                <th class="p-4 border-b border-gray-100 hidden md:table-cell">Full Name</th>
                                <th class="p-4 border-b border-gray-100">Class</th>
                                <th class="p-4 border-b border-gray-100 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody id="student-tbody" class="divide-y divide-gray-50 text-sm"></tbody>
                    </table>
                </div>
            </div>

            <!-- Add Student Modal (No longer needed on page logic but keeping hidden structure if referenced by JS - Actually, the form is now ON PAGE, not modal) -->
            <!-- Removing Modal HTML to prevent ID duplicate conflicts with the on-page form -->
        </div>`;
            content.innerHTML = html;
            filterStudents();



        } else if (tabName === 'exams') {
            const myExams = db.exams.filter(e => e.institutionId === currentUser.id);

            let html = `
        <div class="fade-in max-w-4xl mx-auto">
             <div class="flex flex-col md:flex-row justify-between items-end mb-8 gap-4">
                <div>
                    <h2 class="text-3xl font-black text-gray-800">Exam Management</h2>
                    <p class="text-gray-500 mt-1">Create exams and manage results.</p>
                </div>
                 <div class="bg-white p-2 rounded-xl shadow-sm border border-gray-100 flex gap-2 w-full md:w-auto">
                    <input id="new-exam-name" placeholder="Exam Name (e.g. Final 2024)" class="border-none bg-transparent px-3 py-2 outline-none text-sm font-bold text-gray-700 w-full md:w-64">
                    <button onclick="addExam()" class="bg-green-600 text-white w-10 h-10 rounded-lg hover:bg-green-700 transition shadow-md flex items-center justify-center"><i class="fas fa-plus"></i></button>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-4">
        `;

            if (myExams.length === 0) {
                html += `<div class="py-12 text-center text-gray-400 bg-white rounded-2xl border border-dashed border-gray-200"><i class="fas fa-file-alt text-4xl mb-3 opacity-20"></i><p>No exams created yet.</p></div>`;
            } else {
                myExams.forEach(e => {
                    const resCount = db.results.filter(r => r.examId === e.id).length;
                    html += `
                 <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition flex items-center justify-between group">
                    <div class="flex items-center gap-4">
                        <div class="w-14 h-14 rounded-2xl bg-green-50 text-green-600 flex items-center justify-center text-2xl"><i class="fas fa-file-contract"></i></div>
                        <div>
                            <h3 class="text-lg font-bold text-gray-800 group-hover:text-green-600 transition">${e.name}</h3>
                            <p class="text-xs text-gray-400 font-bold uppercase tracking-wide mt-0.5">${resCount} Results Published</p>
                        </div>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="openEditModal('exam', '${e.id}')" class="w-10 h-10 rounded-xl bg-gray-50 text-gray-400 hover:bg-yellow-50 hover:text-yellow-600 transition flex items-center justify-center"><i class="fas fa-pen"></i></button>
                        <button onclick="deleteItem('exam', '${e.id}')" class="w-10 h-10 rounded-xl bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-600 transition flex items-center justify-center"><i class="fas fa-trash"></i></button>
                    </div>
                 </div>`;
                });
            }

            content.innerHTML = html + '</div></div>';

        } else if (tabName === 'publish') {
            const myExams = db.exams.filter(e => e.institutionId === currentUser.id).map(e => `<option value="${e.id}">${e.name}</option>`).join('');
            const myClasses = db.classes.filter(c => c.institutionId === currentUser.id).map(c => `<option value="${c.id}">${c.name}</option>`).join('');

            content.innerHTML = `
         <div class="fade-in max-w-7xl mx-auto space-y-6">
            <!-- 1. Banner -->
            <div class="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-8 text-white shadow-xl flex items-center gap-6 relative overflow-hidden">
                <div class="absolute right-0 top-0 w-64 h-64 bg-white/10 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
                <div class="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl backdrop-blur-sm shadow-inner"><i class="fas fa-poll-h"></i></div>
                <div class="relative z-10">
                    <h2 class="text-3xl font-black mb-1">Publish Results</h2>
                    <p class="text-indigo-100 font-medium">Enter marks, calculate grades, and publish student results.</p>
                </div>
            </div>

            <!-- 2. Controls & Context -->
            <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
                     <div>
                        <h3 class="text-lg font-bold text-gray-800 flex items-center gap-2"><i class="fas fa-filter text-indigo-500"></i> Select Context</h3>
                        <p class="text-sm text-gray-500">Choose an exam and class to load the marks sheet.</p>
                    </div>
                    <div class="flex gap-2 w-full lg:w-auto">
                        <button onclick="downloadResults('pdf')" class="flex-1 lg:flex-none py-2.5 px-5 rounded-xl bg-red-50 text-red-600 font-bold hover:bg-red-600 hover:text-white transition flex items-center justify-center gap-2"><i class="fas fa-file-pdf"></i> <span class="hidden sm:inline">PDF</span></button>
                        <button onclick="downloadResults('excel')" class="flex-1 lg:flex-none py-2.5 px-5 rounded-xl bg-green-50 text-green-600 font-bold hover:bg-green-600 hover:text-white transition flex items-center justify-center gap-2"><i class="fas fa-file-excel"></i> <span class="hidden sm:inline">Excel</span></button>
                        <button onclick="publishResults()" class="flex-1 lg:flex-none py-2.5 px-6 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition shadow-lg shadow-indigo-200 flex items-center justify-center gap-2"><i class="fas fa-paper-plane"></i> Publish</button>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div class="md:col-span-4">
                        <label class="block text-xs font-bold text-gray-400 uppercase mb-1.5"><i class="fas fa-file-alt"></i> Exam</label>
                        <div class="relative">
                            <select id="pub-exam" class="w-full p-3 pl-4 bg-white rounded-xl border border-gray-200 outline-none font-bold text-gray-700 appearance-none focus:ring-2 focus:ring-indigo-100 transition cursor-pointer">${myExams ? `<option value="">Select Exam</option>` + myExams : `<option value="">No Exams Created</option>`}</select>
                            <i class="fas fa-chevron-down absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 pointer-events-none"></i>
                        </div>
                    </div>
                     <div class="md:col-span-4">
                        <label class="block text-xs font-bold text-gray-400 uppercase mb-1.5"><i class="fas fa-users"></i> Class</label>
                         <div class="relative">
                            <select id="pub-class" class="w-full p-3 pl-4 bg-white rounded-xl border border-gray-200 outline-none font-bold text-gray-700 appearance-none focus:ring-2 focus:ring-indigo-100 transition cursor-pointer">${myClasses ? `<option value="">Select Class</option>` + myClasses : `<option value="">No Classes Found</option>`}</select>
                             <i class="fas fa-chevron-down absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 pointer-events-none"></i>
                        </div>
                    </div>
                    <div class="md:col-span-4">
                        <button onclick="loadPublishTable()" class="w-full py-3 bg-purple-600 text-white rounded-xl font-bold shadow-md hover:bg-purple-700 transition flex items-center justify-center gap-2"><i class="fas fa-table"></i> Load Marks Sheet</button>
                    </div>
                </div>
            </div>

            <!-- 3. Marks Sheet Container -->
            <div id="publish-table-container" class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden min-h-[400px] relative">
                <div class="absolute inset-0 flex items-center justify-center text-gray-300 flex-col">
                    <div class="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4 text-3xl"><i class="fas fa-layer-group"></i></div>
                    <p class="font-bold text-sm">Select an exam and class to view the marks sheet.</p>
                </div>
            </div>
         </div>`;

        } else if (tabName === 'calendar') {
            renderCalendarModule(content);
        } else if (tabName === 'profile') {
            const link = `${window.location.origin}${window.location.pathname}?id=${currentUser.id}`;
            const inst = currentUser;
            const logo = inst.profileImage ? `<img src="${inst.profileImage}" class="w-20 h-20 rounded-full object-cover border mx-auto">` : `<div class="w-20 h-20 bg-gray-200 rounded-full mx-auto flex items-center justify-center text-2xl text-gray-400"><i class="fas fa-university"></i></div>`;
            const currentMethod = inst.authMethod || 'dob';

            content.innerHTML = `
         <div class="bg-white p-4 md:p-8 rounded-xl shadow mb-6 fade-in">
            <h3 class="font-bold mb-6 text-lg text-gray-800">Institution Profile</h3>
            ${logo}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Name</label>
                    <input id="set-name" value="${inst.name}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-100 outline-none transition">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Logo</label>
                    <input type="file" id="set-img-file" accept="image/*" class="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Email</label>
                    <input id="set-email" value="${inst.email}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-100 outline-none transition">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Password</label>
                    <input id="set-pass" type="text" value="${inst.pass}" class="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-100 outline-none transition">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Principal Signature</label>
                    <input type="file" id="set-sig-file" accept="image/*" class="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Certificate Template</label>
                    <input type="file" id="set-cert-file" accept="image/*" class="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm">
                </div>
                <div class="col-span-1 md:col-span-2 p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                    <label class="block text-xs font-bold text-indigo-600 uppercase mb-2">Student Login Method</label>
                    <select id="set-auth-method" class="w-full p-3 border border-indigo-200 rounded-lg bg-white outline-none focus:ring-2 focus:ring-indigo-200">
                        <option value="dob" ${currentMethod === 'dob' ? 'selected' : ''}>Date of Birth (Default)</option>
                        <option value="password" ${currentMethod === 'password' ? 'selected' : ''}>Password (Default: Adm No)</option>
                    </select>
                </div>
            </div>
            <div class="mt-8 flex flex-col md:flex-row justify-between items-center gap-4">
                <button id="btn-save-settings" onclick="saveInstSettings()" class="w-full md:w-auto btn-master btn-primary py-3 px-8 rounded-xl font-bold shadow-lg shadow-indigo-200 transition">Save Changes</button>
            </div>
            <div class="mt-8 border-t border-gray-100 pt-6 text-center md:text-left">
                <button onclick="deleteInstitutionAccount()" class="text-red-500 text-sm font-bold hover:text-red-700 transition flex items-center gap-2 justify-center md:justify-start"><i class="fas fa-trash-alt"></i> Delete Account</button>
            </div>
         </div>
         
         <div class="bg-white p-6 rounded-xl shadow mb-8">
            <h3 class="font-bold mb-4 text-gray-800">Student Portal Link</h3>
            <div class="bg-gray-50 p-4 rounded-xl border border-gray-200 flex flex-col md:flex-row justify-between items-center gap-4">
                <code class="text-xs md:text-sm text-indigo-600 break-all bg-white p-2 rounded border border-gray-100 w-full md:w-auto">${link}</code>
                <button onclick="navigator.clipboard.writeText('${link}');showToast('Copied!')" class="w-full md:w-auto text-gray-600 font-bold bg-white border border-gray-200 hover:bg-gray-50 px-4 py-2 rounded-lg shadow-sm transition whitespace-nowrap"><i class="fas fa-copy"></i> Copy Link</button>
            </div>
         </div>`;

        }
    } catch (e) {
        console.error("Dashboard Error:", e);
        showToast("Dashboard Error: " + e.message, "error");
        document.getElementById('inst-content-area').innerHTML = `<div class="p-8 text-center"><h3 class="text-red-500 font-bold">Dashboard Error</h3><p class="text-sm text-gray-500">${e.message}</p><button onclick="location.reload()" class="mt-4 bg-blue-600 text-white px-4 py-2 rounded">Reload</button></div>`;
    }
}

// --- HELPERS ---
function filterTable(inputId, tableId) { const input = document.getElementById(inputId); const filter = input.value.toUpperCase(); const table = document.getElementById(tableId); if (!table) return; const tr = table.getElementsByTagName("tr"); for (let i = 1; i < tr.length; i++) { let visible = false; const tds = tr[i].getElementsByTagName("td"); for (let j = 0; j < tds.length; j++) { if (tds[j] && tds[j].textContent.toUpperCase().indexOf(filter) > -1) { visible = true; break; } } tr[i].style.display = visible ? "" : "none"; } }
function processBulkStudentUpload() { const fileInput = document.getElementById('bulk-st-file'); const classId = document.getElementById('bulk-st-class').value; if (!classId) return showToast('Select Class', 'error'); if (!fileInput.files.length) return showToast('Select File', 'error'); const file = fileInput.files[0]; const reader = new FileReader(); reader.onload = function (e) { const data = new Uint8Array(e.target.result); const workbook = XLSX.read(data, { type: 'array' }); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 }); if (rows.length < 2) return showToast('Invalid File', 'error'); const db = getDB(); let added = 0; for (let i = 1; i < rows.length; i++) { const row = rows[i]; if (!row || row.length < 2) continue; if (db.students.some(s => s.institutionId === currentUser.id && s.admissionNo == row[1])) continue; db.students.push({ id: generateId(), institutionId: currentUser.id, classId: classId, name: String(row[0]), admissionNo: String(row[1]), dob: String(row[2]), mobile: String(row[3] || '') }); added++; } saveDB(db); showToast(`Imported ${added} students.`); filterStudents(); }; reader.readAsArrayBuffer(file); }
function toggleSelectAll() { const master = document.getElementById('select-all-students'); const cbs = document.querySelectorAll('.student-select-cb'); cbs.forEach(cb => cb.checked = master.checked); }
function deleteSelectedStudents() { const selected = Array.from(document.querySelectorAll('.student-select-cb:checked')).map(cb => cb.value); if (selected.length === 0) return showToast('No students selected', 'error'); if (!confirm(`Delete ${selected.length} students?`)) return; const db = getDB(); db.students = db.students.filter(s => !selected.includes(s.id)); db.results = db.results.filter(r => !selected.includes(r.studentId)); saveDB(db); showToast('Students Deleted'); filterStudents(); }
// --- ADD STUDENT (FIXED) ---
function addStudent() {
    const nameInput = document.getElementById('st-name');
    const admInput = document.getElementById('st-adm');
    const dobInput = document.getElementById('st-dob');
    const classInput = document.getElementById('st-class');
    const mobileInput = document.getElementById('st-mobile');
    const fatherInput = document.getElementById('st-father');

    const name = nameInput ? nameInput.value.trim() : '';
    const adm = admInput ? admInput.value.trim() : '';
    const dob = dobInput ? dobInput.value : '';
    const classId = classInput ? classInput.value : '';
    const mobile = mobileInput ? mobileInput.value.trim() : '';
    const fatherName = fatherInput ? fatherInput.value.trim() : '';

    if (!name || !adm) return showToast('Name and Admission No. are required', 'error');
    if (!classId) return showToast('Please select a class', 'error');

    // Authorization Check
    if (currentUser.authMethod !== 'password' && !dob) return showToast('Date of Birth is required for login', 'error');

    setButtonLoading('btn-add-st', true);

    // Removed setTimeout to perform operation synchronously for reliability
    try {
        const db = getDB();

        // Check for duplicate Admission No
        if (db.students.some(s => s.institutionId === currentUser.id && s.admissionNo === adm)) {
            setButtonLoading('btn-add-st', false);
            return showToast(`Admission No ${adm} already exists!`, 'error');
        }

        const newStudent = {
            id: generateId(),
            institutionId: currentUser.id,
            classId,
            name,
            admissionNo: adm,
            dob: dob || '',
            mobile,
            fatherName: fatherName || '',
            password: adm // Default password is admission number
        };

        db.students.push(newStudent);
        saveDB(db);

        // Verification: Check if write succeeded
        const verifyDB = getDB();
        if (!verifyDB.students.find(s => s.id === newStudent.id)) {
            throw new Error("Write verification failed");
        }

        // Success Feedback
        showToast('Student Added Successfully!');

        // Remember the selected class for filter preference
        localStorage.setItem('last_filter_class', classId);

        // Close Modal if it exists (by reloading tab content it will be hidden/reset)
        // Refresh View immediately
        showInstTab('students');

    } catch (e) {
        console.error("Add Student Error:", e);
        showToast("Failed to add student: " + e.message, "error");
    } finally {
        if (document.getElementById('btn-add-st')) setButtonLoading('btn-add-st', false);
    }
}

function filterStudents() {
    console.log("Rendering Student List...");
    const filterSelect = document.getElementById('filter-class');

    // Attempt to restore last filter if available and matches current content
    if (filterSelect && !filterSelect.value && localStorage.getItem('last_filter_class')) {
        const lastClass = localStorage.getItem('last_filter_class');
        // Only set if the option actually exists (prevents filter lock on deleted classes)
        if (filterSelect.querySelector(`option[value="${lastClass}"]`)) {
            filterSelect.value = lastClass;
        }
    }

    const filterClassId = filterSelect ? filterSelect.value : '';
    const db = getDB();

    // Debugging: Log data to console
    console.log(`Total Students in DB: ${db.students.length}`);
    console.log(`Current Institution ID: ${currentUser.id}`);

    // Get all students for this institution
    let students = db.students.filter(s => s.institutionId === currentUser.id);
    console.log(`Students for this Inst: ${students.length}`);

    // Apply Class Filter
    if (filterClassId) {
        students = students.filter(s => s.classId === filterClassId);
    }

    // Sort: Class Name then Admission No
    students.sort((a, b) => {
        const cA = db.classes.find(c => c.id === a.classId)?.name || '';
        const cB = db.classes.find(c => c.id === b.classId)?.name || '';
        return cA.localeCompare(cB, undefined, { numeric: true }) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true });
    });

    const tbody = document.getElementById('student-tbody');
    if (!tbody) {
        console.error("Error: Student Table Body (student-tbody) not found in DOM.");
        return;
    }

    // Reset Master Checkbox
    const master = document.getElementById('select-all-students');
    if (master) master.checked = false;

    if (students.length === 0) {
        tbody.innerHTML = `
        <tr>
            <td colspan="6" class="p-12 text-center text-gray-400">
                <div class="flex flex-col items-center">
                    <i class="fas fa-user-slash text-4xl mb-3 opacity-20"></i>
                    <p>No students found.${filterClassId ? ' Try clearing the class filter.' : ''}</p>
                </div>
            </td>
        </tr>`;
        return;
    }

    // Performance Update: Build HTML string first
    let rowsHTML = '';
    students.forEach(s => {
        const cName = db.classes.find(c => c.id === s.classId)?.name || '-';
        const avatar = s.profileImage ? `<img src="${s.profileImage}" class="w-10 h-10 rounded-full object-cover border border-gray-200">` : `<div class="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-500 text-sm font-bold border border-indigo-100">${s.name.charAt(0)}</div>`;

        rowsHTML += `
        <tr class="border-b border-gray-50 hover:bg-gray-50 transition group">
            <td class="p-4 text-center">
                <input type="checkbox" class="student-select-cb w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer" value="${s.id}">
            </td>
            <td class="p-4">
               <div class="flex items-center gap-3">
                   ${avatar}
                   <div class="md:hidden">
                       <p class="font-bold text-gray-800 text-sm">${s.name}</p>
                       <p class="text-xs text-gray-500">${s.admissionNo}</p>
                   </div>
               </div>
            </td>
            <td class="p-4 font-mono text-gray-600 font-medium text-sm hidden md:table-cell">${s.admissionNo}</td>
            <td class="p-4 font-bold text-gray-800 hidden md:table-cell">${s.name}</td>
            <td class="p-4">
                <span class="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg text-xs font-bold border border-indigo-100 inline-block min-w-[60px] text-center">
                    ${cName}
                </span>
            </td>
            <td class="p-4 text-right">
                <div class="flex justify-end gap-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition">
                    <button onclick="openEditModal('student', '${s.id}')" class="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-yellow-100 hover:text-yellow-600 transition flex items-center justify-center" title="Edit">
                        <i class="fas fa-pen text-xs"></i>
                    </button>
                    <button onclick="deleteItem('student', '${s.id}')" class="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-red-100 hover:text-red-600 transition flex items-center justify-center" title="Delete">
                        <i class="fas fa-trash text-xs"></i>
                    </button>
                </div>
            </td>
        </tr>`;
    });

    tbody.innerHTML = rowsHTML;
    console.log("Student List Rendered Successfully.");
}
function downloadStudents(format) { const db = getDB(); const filterClassId = document.getElementById('filter-class').value; let students = db.students.filter(s => s.institutionId === currentUser.id); if (filterClassId) students = students.filter(s => s.classId === filterClassId); students.sort((a, b) => { const cA = db.classes.find(c => c.id === a.classId)?.name || ''; const cB = db.classes.find(c => c.id === b.classId)?.name || ''; return cA.localeCompare(cB) || a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }); }); const data = students.map(s => ({ "Admission": s.admissionNo, "Name": s.name, "Class": db.classes.find(c => c.id === s.classId)?.name || "-", "DOB": s.dob, "Mobile": s.mobile })); if (format === 'excel') { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "Students"); XLSX.writeFile(wb, "Student_List.xlsx"); } else { const { jsPDF } = window.jspdf; const doc = new jsPDF(); doc.text("Student List", 14, 15); doc.autoTable({ head: [Object.keys(data[0])], body: data.map(Object.values), startY: 20 }); doc.save("Student_List.pdf"); } }
function downloadResults(format) {
    const table = document.querySelector('#publish-table-container table');
    if (!table) return showToast('Load a sheet first', 'error');
    const headers = [];
    table.querySelectorAll('thead th').forEach(th => headers.push(th.innerText.trim()));
    const data = [];
    table.querySelectorAll('tbody tr').forEach(row => {
        const rowData = [];
        const cells = row.querySelectorAll('td');
        rowData.push(cells[0].innerText.replace(/\n/g, ' ').trim());
        for (let i = 1; i < cells.length - 3; i++) { const input = cells[i].querySelector('input'); rowData.push(input ? input.value : ''); }
        const lastInput = cells[cells.length - 3].querySelector('input'); rowData.push(lastInput ? lastInput.value : '');
        data.push(rowData);
    });
    if (format === 'excel') { const ws = XLSX.utils.aoa_to_sheet([headers, ...data]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Results"); XLSX.writeFile(wb, "Result_Sheet.xlsx"); }
    else { const { jsPDF } = window.jspdf; const doc = new jsPDF('l', 'mm', 'a4'); doc.text("Result Sheet", 14, 15); doc.autoTable({ head: [headers], body: data, startY: 20 }); doc.save("Result_Sheet.pdf"); }
}
function downloadMarksTemplate(classId) { try { const db = getDB(); const cls = db.classes.find(c => c.id === classId); const students = db.students.filter(s => s.classId === classId); const subjects = db.subjects.filter(s => s.classId === classId); if (students.length === 0) return showToast("No students", "error"); const headers = ["Admission No", "Name", ...subjects.map(s => s.name), "Attendance"]; const data = students.map(s => { let row = { "Admission No": s.admissionNo, "Name": s.name }; subjects.forEach(sub => { row[sub.name] = ""; }); row["Attendance"] = ""; return row; }); const wb = XLSX.utils.book_new(); const ws = XLSX.utils.json_to_sheet(data, { header: headers }); XLSX.utils.book_append_sheet(wb, ws, "Marks"); XLSX.writeFile(wb, `Marks_Template_${cls.name}.xlsx`); } catch (e) { console.error(e); showToast("Export error", "error"); } }
function processMarksUpload(input, classId) {
    try {
        const file = input.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            // Use Array of Arrays for robustness
            const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
            const db = getDB();
            const subjects = db.subjects.filter(s => s.classId === classId);
            let updatedCount = 0;

            // Row 0 is header, start loop from 1
            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                if (!row || row.length < 2) continue;
                // Column 0 is Adm No in Template
                const admNo = row[0];
                const student = db.students.find(s => s.classId === classId && s.admissionNo == admNo);

                if (student) {
                    updatedCount++;
                    // Subjects start from Col 2
                    subjects.forEach((sub, idx) => {
                        const val = row[2 + idx];
                        if (val !== undefined) {
                            const inputEl = document.querySelector(`input[data-student="${student.id}"][data-subject="${sub.id}"]`);
                            if (inputEl) {
                                inputEl.value = val;
                                validateAndColor(inputEl, sub.passMarks);
                            }
                        }
                    });
                    // Attendance is after subjects
                    const attVal = row[2 + subjects.length];
                    if (attVal !== undefined) {
                        const attInput = document.querySelector(`input.input-att[data-student="${student.id}"]`);
                        if (attInput) attInput.value = attVal;
                    }
                    calculateRowTotal(student.id);
                }
            }
            showToast(`Populated ${updatedCount} students`);
            input.value = "";
        };
        reader.readAsArrayBuffer(file);
    } catch (e) { console.error(e); showToast("Import error", "error"); }
}

// --- ACTIONS ---
function previewImage(input) { if (input.files && input.files[0]) { const reader = new FileReader(); reader.onload = function (e) { document.getElementById('settings-logo-preview').innerHTML = `<img src="${e.target.result}" class="w-full h-full object-cover">`; }; reader.readAsDataURL(input.files[0]); } }
// --- SAVE INSTITUTION SETTINGS (FIXED) ---
function saveInstSettings() {
    const name = document.getElementById('set-name').value;
    const email = document.getElementById('set-email').value;
    const pass = document.getElementById('set-pass').value;
    const authMethod = document.getElementById('set-auth-method').value;

    const logoInput = document.getElementById('set-img-file');
    const sigInput = document.getElementById('set-sig-file');
    const certInput = document.getElementById('set-cert-file');

    if (!name || !email || !pass) return showToast('Fields empty', 'error');

    setButtonLoading('btn-save-settings', true);

    const db = getDB();
    const idx = db.institutions.findIndex(i => i.id === currentUser.id);

    if (idx > -1) {
        db.institutions[idx].name = name;
        db.institutions[idx].email = email;
        db.institutions[idx].pass = pass;
        db.institutions[idx].authMethod = authMethod;

        // Use Helper
        const readFile = (file) => new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.readAsDataURL(file);
        });

        const promises = [];
        if (logoInput.files[0]) promises.push(readFile(logoInput.files[0]).then(d => db.institutions[idx].profileImage = d));
        if (sigInput.files[0]) promises.push(readFile(sigInput.files[0]).then(d => db.institutions[idx].signatureImage = d));
        if (certInput.files[0]) promises.push(readFile(certInput.files[0]).then(d => db.institutions[idx].certTemplate = d));

        Promise.all(promises).then(() => {
            saveDB(db);
            currentUser = db.institutions[idx];
            saveSession(currentUser, 'inst');
            showToast('Saved');
            showInstTab('profile');
            setButtonLoading('btn-save-settings', false);
        }).catch(err => {
            console.error(err);
            showToast("Error saving images", "error");
            setButtonLoading('btn-save-settings', false);
        });
    }
}

function addClass() { const name = document.getElementById('new-class-name').value; const att = document.getElementById('new-class-att').value; if (!name) return; const db = getDB(); db.classes.push({ id: generateId(), institutionId: currentUser.id, name, totalAttendance: att }); saveDB(db); showToast('Added'); showInstTab('classes'); }
function manageSubjects(classId) {
    try {
        console.log("Opening Subject Manager for Class ID:", classId);
        const db = getDB();
        const cls = db.classes.find(c => c.id === classId);
        if (!cls) {
            console.error("Class not found:", classId);
            return showInstTab('classes');
        }

        const subjects = db.subjects.filter(s => s.classId === classId);
        const lf = localStorage.getItem('last_full_marks') || '50';
        const lp = localStorage.getItem('last_pass_marks') || '18';

        // Common Subjects Data
        const commonSubjects = ['Hifz', 'Thafsir', 'Fiqh', 'Thareekh', 'Nahv', 'Lisaan', 'Thajveed', 'Aqaaid', 'Dua', 'Dikr', 'Hadees', 'Akhlaq'];

        let html = `
    <div class="fade-in max-w-5xl mx-auto space-y-6">
        <!-- Banner -->
        <div class="bg-gradient-to-r from-blue-700 to-cyan-600 rounded-2xl p-8 text-white shadow-xl flex items-center justify-between relative overflow-hidden">
            <div class="absolute inset-0 bg-white/10 pattern-grid opacity-30"></div>
            <div class="relative z-10">
                <div class="flex items-center gap-4 mb-2">
                    <button onclick="showInstTab('classes')" class="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition backdrop-blur-sm"><i class="fas fa-arrow-left"></i></button>
                    <span class="bg-white/20 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-sm">Subject Management</span>
                </div>
                <h2 class="text-3xl font-black">${cls.name}</h2>
                <p class="text-blue-100 font-medium">Manage subjects and marking schemes.</p>
            </div>
            <div class="hidden md:flex relative z-10 w-20 h-20 bg-white/20 rounded-2xl items-center justify-center text-4xl backdrop-blur-sm shadow-inner">
                <i class="fas fa-book"></i>
            </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <!-- Add Subject Form -->
            <div class="md:col-span-1 space-y-6">
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 sticky top-4">
                    <h3 class="font-bold text-gray-800 mb-4 flex items-center gap-2"><i class="fas fa-plus-circle text-blue-600"></i> Add Subject</h3>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-xs font-bold text-gray-400 uppercase mb-1">Subject Name</label>
                            <input id="sub-name" placeholder="e.g. Mathematics" class="w-full p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <label class="block text-xs font-bold text-gray-400 uppercase mb-1">Full Marks</label>
                                <input id="sub-full" type="number" value="${lf}" placeholder="100" class="w-full p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-gray-400 uppercase mb-1">Pass Marks</label>
                                <input id="sub-pass" type="number" value="${lp}" placeholder="40" class="w-full p-3 bg-gray-50 rounded-xl border border-gray-200 outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition text-sm font-bold text-gray-700">
                            </div>
                        </div>
                        <button onclick="addSubject('${classId}')" class="w-full py-3 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition flex items-center justify-center gap-2">
                            <i class="fas fa-save"></i> Save Subject
                        </button>
                    </div>

                    <!-- Quick Add Section -->
                    <div class="mt-6 pt-6 border-t border-gray-100">
                        <label class="block text-xs font-bold text-gray-400 uppercase mb-3">Quick Add (Click to add)</label>
                        <div class="flex flex-wrap gap-2">
                            ${commonSubjects.map(sub =>
            `<button onclick="quickAddSubject('${classId}', '${sub}')" class="px-3 py-1.5 bg-gray-50 text-gray-600 text-xs font-bold rounded-lg border border-gray-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition">${sub}</button>`
        ).join('')}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Subject List -->
            <div class="md:col-span-2 space-y-4">
                <h3 class="font-bold text-gray-800 flex items-center gap-2"><i class="fas fa-list-ul text-gray-400"></i> Existing Subjects (${subjects.length})</h3>
                ${subjects.length === 0 ?
                `<div class="bg-white p-12 rounded-2xl shadow-sm border border-gray-100 text-center text-gray-400 border-dashed">
                        <i class="fas fa-book-open text-4xl mb-3 opacity-20"></i>
                        <p>No subjects added yet.</p>
                        <p class="text-xs mt-2">Use the form or click a quick add button.</p>
                    </div>` :
                subjects.map(s => `
                    <div class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center group hover:shadow-md transition">
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xl">${s.name.charAt(0)}</div>
                            <div>
                                <h4 class="font-bold text-gray-800 text-lg">${s.name}</h4>
                                <div class="flex items-center gap-3 text-xs font-bold text-gray-400 uppercase tracking-wide">
                                    <span class="bg-green-50 text-green-600 px-2 py-0.5 rounded">Full: ${s.fullMarks}</span>
                                    <span class="bg-red-50 text-red-500 px-2 py-0.5 rounded">Pass: ${s.passMarks}</span>
                                </div>
                            </div>
                        </div>
                        <div class="flex gap-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition">
                            <button onclick="openEditModal('subject', '${s.id}')" class="w-10 h-10 rounded-xl bg-gray-50 text-gray-400 hover:bg-yellow-50 hover:text-yellow-600 transition flex items-center justify-center"><i class="fas fa-pen"></i></button>
                            <button onclick="deleteItem('subject', '${s.id}')" class="w-10 h-10 rounded-xl bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-600 transition flex items-center justify-center"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>`).join('')
            }
            </div>
        </div>
    </div>`;

        document.getElementById('inst-content-area').innerHTML = html;
        initDatePickers(); // Re-init
    } catch (e) {
        console.error("Dashboard Rendering Error:", e);
        document.getElementById('inst-content-area').innerHTML = `
        <div class="p-12 text-center">
            <h3 class="text-xl font-bold text-red-600">Something went wrong</h3>
            <p class="text-gray-500 mb-4">The dashboard could not be loaded.</p>
            <code class="block bg-gray-100 p-2 rounded text-xs mb-4 text-left overflow-auto max-h-32">${e.message}</code>
            <button onclick="location.reload()" class="px-4 py-2 bg-blue-600 text-white rounded-lg">Reload Page</button>
        </div>`;
    } finally {
        // GUARANTEED INIT FOR ALL TABS
        setTimeout(initDatePickers, 100);
    }
}

// --- CALENDAR MODULE ---
let calendarInstance = null;
let currentCalendarDate = new Date().toISOString().split('T')[0];

function renderCalendarModule(container) {
    const db = getDB();
    const events = db.events || [];

    container.innerHTML = `
    <div class="fade-in max-w-6xl mx-auto space-y-6">
        <!-- Banner -->
        <div class="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl p-8 text-white shadow-xl flex items-center gap-6 relative overflow-hidden">
            <div class="absolute right-0 top-0 w-64 h-64 bg-white/10 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
            <div class="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl backdrop-blur-sm shadow-inner"><i class="fas fa-calendar-alt"></i></div>
            <div class="relative z-10">
                <h2 class="text-3xl font-black mb-1">Academic Calendar</h2>
                <p class="text-blue-100 font-medium">Manage events, holidays, and schedules.</p>
            </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <!-- Left: Visual Calendar -->
            <div class="lg:col-span-1">
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-full">
                    <div id="inline-calendar"></div>
                </div>
            </div>

            <!-- Right: Events List & Add -->
            <div class="lg:col-span-2 space-y-6">
                <!-- Selected Date Header -->
                <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center">
                    <div>
                        <p class="text-xs font-bold text-gray-400 uppercase tracking-wide">Selected Date</p>
                        <h3 id="cal-selected-date" class="text-2xl font-black text-gray-800">Today</h3>
                    </div>
                    <button onclick="document.getElementById('add-event-form').classList.toggle('hidden')" class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition shadow-sm font-bold text-xl"><i class="fas fa-plus"></i></button>
                </div>

                <!-- Add Event Form (Hidden by default) -->
                <div id="add-event-form" class="hidden bg-gray-50 p-6 rounded-2xl border border-gray-200 space-y-4 fade-in">
                    <h4 class="font-bold text-gray-700">Add New Event</h4>
                    <input id="evt-title" placeholder="Event Title (e.g. Annual Sports)" class="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-100 font-bold text-gray-700">
                    <div class="flex gap-4">
                        <select id="evt-type" class="w-1/2 p-3 bg-white border border-gray-200 rounded-xl outline-none font-bold text-gray-600 cursor-pointer">
                            <option value="holiday">Holiday</option>
                            <option value="exam">Exam</option>
                            <option value="meeting">Meeting</option>
                            <option value="other">Other</option>
                        </select>
                        <button onclick="addCalendarEvent()" class="w-1/2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition shadow-lg">Add Event</button>
                    </div>
                </div>

                <!-- Events List -->
                <div id="cal-events-list" class="space-y-3">
                    <!-- Events injected here -->
                </div>
            </div>
        </div>
    </div>`;

    // Init Flatpickr Inline
    setTimeout(() => {
        calendarInstance = flatpickr("#inline-calendar", {
            inline: true,
            dateFormat: "Y-m-d",
            theme: "material_blue",
            defaultDate: currentCalendarDate,
            onChange: function (selectedDates, dateStr, instance) {
                currentCalendarDate = dateStr;
                renderCalendarEvents(dateStr);
            }
        });
        renderCalendarEvents(currentCalendarDate);
    }, 50);
}

function renderCalendarEvents(dateStr) {
    const db = getDB();
    const dateObj = new Date(dateStr);
    const formattedDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    safeSetText('cal-selected-date', formattedDate);

    const events = (db.events || []).filter(e => e.date === dateStr);
    const container = document.getElementById('cal-events-list');

    if (events.length === 0) {
        container.innerHTML = `
        <div class="bg-white p-12 rounded-2xl border border-dashed border-gray-200 text-center">
            <div class="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3 text-gray-300 text-2xl"><i class="far fa-calendar"></i></div>
            <p class="text-gray-400 font-bold text-sm">No events planned for this day.</p>
        </div>`;
    } else {
        container.innerHTML = events.map(evt => {
            let color = 'bg-gray-100 text-gray-600';
            if (evt.type === 'holiday') color = 'bg-red-50 text-red-600';
            if (evt.type === 'exam') color = 'bg-purple-50 text-purple-600';
            if (evt.type === 'meeting') color = 'bg-blue-50 text-blue-600';

            return `
            <div class="bg-white p-4 rounded-xl border border-gray-100 flex justify-between items-center group hover:shadow-md transition">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 rounded-xl ${color} flex items-center justify-center text-lg"><i class="fas fa-bookmark"></i></div>
                    <div>
                        <h4 class="font-bold text-gray-800">${evt.title}</h4>
                        <p class="text-xs font-bold uppercase text-gray-400 tracking-wider">${evt.type}</p>
                    </div>
                </div>
                <button onclick="deleteCalendarEvent('${evt.id}')" class="w-8 h-8 rounded-lg text-gray-300 hover:bg-red-50 hover:text-red-500 transition"><i class="fas fa-trash"></i></button>
            </div>`;
        }).join('');
    }
}

function addCalendarEvent() {
    const title = document.getElementById('evt-title').value;
    const type = document.getElementById('evt-type').value;

    if (!title) return showToast("Enter event title", "error");

    const db = getDB();
    if (!db.events) db.events = [];

    db.events.push({
        id: generateId(),
        date: currentCalendarDate,
        title,
        type
    });

    saveDB(db);
    showToast("Event Added");
    document.getElementById('evt-title').value = '';
    document.getElementById('add-event-form').classList.add('hidden');
    renderCalendarEvents(currentCalendarDate);
}

function deleteCalendarEvent(id) {
    if (!confirm("Delete this event?")) return;
    const db = getDB();
    db.events = db.events.filter(e => e.id !== id);
    saveDB(db);
    renderCalendarEvents(currentCalendarDate);
    showToast("Event Deleted");
}

function quickAddSubject(classId, name) {
    document.getElementById('sub-name').value = name;
    /* Optional: Auto-submit? Let's prepopulate so user can check marks */
    showToast(`Pre-filled ${name}`);
    document.getElementById('sub-full').focus();
}

function addSubject(classId) {
    const nameInput = document.getElementById('sub-name');
    const fullInput = document.getElementById('sub-full');
    const passInput = document.getElementById('sub-pass');

    const name = nameInput.value.trim();
    const full = fullInput.value;
    const pass = passInput.value;

    if (!name || !full || !pass) return showToast("All fields required", "error");

    // Save preferences
    localStorage.setItem('last_full_marks', full);
    localStorage.setItem('last_pass_marks', pass);

    try {
        const db = getDB();

        // Validation: Check for duplicates in this class
        if (db.subjects.some(s => s.classId === classId && s.name.toLowerCase() === name.toLowerCase())) {
            return showToast("Subject already exists", "error");
        }

        db.subjects.push({
            id: generateId(),
            classId,
            name,
            fullMarks: parseInt(full),
            passMarks: parseInt(pass)
        });

        saveDB(db);
        showToast('Subject Added');
        manageSubjects(classId); // Refresh view correctly

    } catch (e) {
        console.error(e);
        showToast("Error adding subject", "error");
    }
}

// --- ADD STUDENT (FIXED) ---
function addStudent() {
    const name = document.getElementById('st-name').value;
    const adm = document.getElementById('st-adm').value;
    const dob = document.getElementById('st-dob').value;
    const classId = document.getElementById('st-class').value;
    const mobile = document.getElementById('st-mobile').value;
    const fatherName = document.getElementById('st-father').value;

    if (!name || !adm) return showToast('Name/Adm required', 'error');
    // If inst setting is DOB, require it
    if (currentUser.authMethod !== 'password' && !dob) return showToast('DOB required', 'error');

    setButtonLoading('btn-add-st', true);
    setTimeout(() => {
        const db = getDB();
        if (db.students.some(s => s.institutionId === currentUser.id && s.admissionNo === adm)) { setButtonLoading('btn-add-st', false); return showToast('Exists', 'error'); }
        localStorage.setItem('last_selected_class_id', classId);
        db.students.push({
            id: generateId(),
            institutionId: currentUser.id,
            classId,
            name,
            admissionNo: adm,
            dob: dob || '',
            mobile,
            fatherName: fatherName || '',
            password: adm // Default password
        });
        saveDB(db);
        showToast('Added');
        setButtonLoading('btn-add-st', false);
        showInstTab('students');
        setTimeout(initDatePickers, 200); // Double check for re-render
    }, PROCESS_DELAY);
}

function addExam() { const name = document.getElementById('new-exam-name').value; if (!name) return; const db = getDB(); db.exams.push({ id: generateId(), institutionId: currentUser.id, name }); saveDB(db); showToast('Created'); showInstTab('exams'); }

// --- FORGOT PASSWORD ---
function initForgotPassword() {
    const modalTitle = document.getElementById('modal-title');
    const modalInputs = document.getElementById('modal-inputs');
    const modalSaveBtn = document.getElementById('btn-modal-save');

    if (!modalTitle || !modalInputs) return;

    modalTitle.innerText = "Reset Password";
    modalInputs.innerHTML = `
        <div>
            <label class="block text-xs font-bold text-gray-400 uppercase mb-1">Registered Email</label>
            <input id="reset-email" type="email" placeholder="Enter your email" class="w-full p-3 border rounded-lg outline-none focus:ring-2 focus:ring-blue-200">
        </div>
        <div id="reset-new-pass-container" class="hidden mt-4">
             <label class="block text-xs font-bold text-gray-400 uppercase mb-1">New Password</label>
            <input id="reset-new-pass" type="password" placeholder="Enter new password" class="w-full p-3 border rounded-lg outline-none focus:ring-2 focus:ring-blue-200">
        </div>
    `;

    // Change button action
    modalSaveBtn.innerText = "Verify Email";
    modalSaveBtn.onclick = handleVerifyResetEmail;

    document.getElementById('modal-overlay').classList.remove('hidden');
}

function handleVerifyResetEmail() {
    const email = document.getElementById('reset-email').value;
    const db = getDB();
    const inst = db.institutions.find(i => i.email === email);

    if (inst) {
        showToast("Email Verified! Enter new password.");
        document.getElementById('reset-new-pass-container').classList.remove('hidden');
        document.getElementById('reset-email').disabled = true;

        const btn = document.getElementById('btn-modal-save');
        btn.innerText = "Update Password";
        btn.onclick = () => confirmResetPassword(inst.id);
    } else {
        showToast("Email not found", "error");
    }
}

function confirmResetPassword(instId) {
    const newPass = document.getElementById('reset-new-pass').value;
    if (!newPass) return showToast("Enter new password", "error");

    const db = getDB();
    const idx = db.institutions.findIndex(i => i.id === instId);
    if (idx > -1) {
        db.institutions[idx].pass = newPass;
        saveDB(db);
        showToast("Password Reset Successful!");
        closeModal();
    } else {
        showToast("Error updating password", "error");
    }
}

// --- LOAD PUBLISH TABLE (FIXED CRASH) ---
function loadPublishTable() {
    try {
        const examId = document.getElementById('pub-exam').value;
        const classId = document.getElementById('pub-class').value;
        if (!examId || !classId) return showToast('Please select both Exam and Class', 'error');

        const db = getDB();
        const subjects = db.subjects.filter(s => s.classId === classId);

        if (subjects.length === 0) {
            document.getElementById('publish-table-container').innerHTML = `
            <div class="p-12 text-center text-gray-400">
                <i class="fas fa-exclamation-circle text-4xl mb-3 text-yellow-400"></i>
                <h4 class="font-bold text-gray-700">No Subjects Found</h4>
                <p>Add subjects to this class before publishing results.</p>
                <button onclick="showInstTab('classes')" class="mt-4 text-blue-600 font-bold hover:underline">Go to Classes</button>
            </div>`;
            return showToast('No subjects found for this class', 'warning');
        }

        const students = db.students.filter(s => s.classId === classId);
        if (students.length === 0) {
            document.getElementById('publish-table-container').innerHTML = `
            <div class="p-12 text-center text-gray-400">
                <i class="fas fa-users-slash text-4xl mb-3 text-yellow-400"></i>
                <h4 class="font-bold text-gray-700">No Students Found</h4>
                <p>Add students to this class first.</p>
            </div>`;
            return showToast('No students found in this class', 'warning');
        }

        const existingResults = db.results.filter(r => r.examId === examId);

        let html = `<div class="bg-white rounded shadow overflow-x-auto pb-16 border border-gray-200"><div class="flex justify-end gap-2 p-4 bg-gray-50 border-b border-gray-100"><button onclick="downloadMarksTemplate('${classId}')" class="bg-indigo-50 text-indigo-600 border border-indigo-200 px-3 py-1.5 rounded text-xs font-bold hover:bg-indigo-100 flex items-center gap-2"><i class="fas fa-download"></i> Template</button><label class="bg-green-50 text-green-600 border border-green-200 px-3 py-1.5 rounded text-xs font-bold hover:bg-green-100 cursor-pointer flex items-center gap-2"><i class="fas fa-upload"></i> Upload Filled Excel<input type="file" class="hidden" onchange="processMarksUpload(this, '${classId}')" accept=".xlsx, .xls, .csv"></label></div><table class="w-full text-sm whitespace-nowrap"><thead class="bg-blue-50 text-gray-700 table-sticky-header"><tr><th class="p-3 text-left border-r table-sticky-col">Student</th>${subjects.map(s => `<th class="p-3 text-center border-r w-24">${s.name}<br><span class="text-xs opacity-60">(${s.passMarks}/${s.fullMarks})</span></th>`).join('')}<th class="p-3 text-center w-24">Attendance</th><th class="p-3 text-center w-20">Total</th><th class="p-3 text-center w-20">Result</th></tr></thead><tbody>`;

        students.forEach(st => {
            const res = existingResults.find(r => r.studentId === st.id);
            const marks = res ? (res.subjectMarks || {}) : {};
            const att = res ? (res.attendance || '') : '';
            const total = res ? (res.total || 0) : 0;
            const status = res ? (res.status || '-') : '-';

            html += `<tr class="hover:bg-gray-50" id="row-${st.id}"><td class="p-3 border-b border-r font-medium table-sticky-col">${st.name}<br><span class="text-xs text-gray-500">${st.admissionNo}</span></td>${subjects.map(sub => {
                const val = marks[sub.id] !== undefined ? marks[sub.id] : '';
                // Color coding logic
                let colorClass = '';
                if (val !== '') {
                    const valNum = parseInt(val);
                    if (!isNaN(valNum)) {
                        colorClass = (valNum < sub.passMarks) ? 'text-red-500 font-bold' : 'text-green-600 font-bold';
                    }
                }

                return `<td class="p-2 border-b border-r text-center"><input type="number" class="w-16 p-1 border rounded text-center outline-none focus:ring-2 transition input-mark ${colorClass}" data-student="${st.id}" data-subject="${sub.id}" data-max="${sub.fullMarks}" value="${val}" oninput="validateAndColor(this, ${sub.passMarks}); calculateRowTotal('${st.id}')"></td>`;
            }).join('')}<td class="p-2 border-b text-center"><input type="number" class="w-16 p-1 border rounded text-center outline-none input-att" data-student="${st.id}" value="${att}"></td><td class="p-3 text-center font-bold text-gray-800 border-b border-l bg-gray-50 row-total">${total}</td><td class="p-3 text-center font-bold text-xs border-b row-status ${status === 'PASS' ? 'text-green-600' : 'text-red-600'}">${status}</td></tr>`;
        });

        html += `</tbody></table></div><div class="fixed bottom-8 right-8 flex gap-2"><button onclick="downloadResults('pdf')" class="bg-red-500 text-white px-4 py-3 rounded-full shadow-xl hover:bg-red-600"><i class="fas fa-file-pdf"></i></button><button onclick="downloadResults('excel')" class="bg-green-600 text-white px-4 py-3 rounded-full shadow-xl hover:bg-green-700"><i class="fas fa-file-excel"></i></button><button id="btn-publish" onclick="saveResults('${examId}', '${classId}')" class="btn-master bg-blue-600 text-white px-8 py-3 rounded-full shadow-xl text-lg flex items-center gap-2 hover:bg-blue-700"><i class="fas fa-save"></i> Publish Results</button></div>`;
        document.getElementById('publish-table-container').innerHTML = html;

    } catch (e) {
        console.error("Load Publish Table Error:", e);
        showToast("Error loading table: " + e.message, "error");
    }
}

function validateAndColor(input, passMark) { const max = parseInt(input.getAttribute('data-max')); let val = parseInt(input.value); if (val > max) { input.value = max; val = max; showToast('Max exceeded', 'error'); } if (input.value !== '') { if (val >= passMark) { input.classList.remove('text-red-500'); input.classList.add('text-green-600', 'font-bold'); } else { input.classList.remove('text-green-600'); input.classList.add('text-red-500', 'font-bold'); } } }
function calculateRowTotal(studentId) { const row = document.getElementById(`row-${studentId}`); const inputs = row.querySelectorAll('.input-mark'); let total = 0; let isFail = false; inputs.forEach(inp => { const val = inp.value ? parseInt(inp.value) : 0; const pass = parseInt(inp.getAttribute('oninput').match(/\d+/)[0]); total += val; if (val < pass) isFail = true; }); row.querySelector('.row-total').innerText = total; const statusEl = row.querySelector('.row-status'); statusEl.innerText = isFail ? 'FAIL' : 'PASS'; statusEl.className = `p-3 text-center font-bold text-xs border-b row-status ${isFail ? 'text-red-600' : 'text-green-600'}`; }

// --- SAVE RESULTS (FIXED CRASH) ---
function saveResults(examId, classId) {
    setButtonLoading('btn-publish', true, '<i class="fas fa-save mr-2"></i> Publish Results');
    setTimeout(() => {
        try {
            const db = getDB();
            const students = db.students.filter(s => s.classId === classId);
            const subjects = db.subjects.filter(s => s.classId === classId);

            if (students.length === 0 || subjects.length === 0) {
                setButtonLoading('btn-publish', false, '<i class="fas fa-save mr-2"></i> Publish Results');
                return showToast("Cannot publish: Data missing (students or subjects)", "error");
            }

            let tempResults = [];
            let errorCount = 0;

            students.forEach(st => {
                let totalMarks = 0;
                let isFail = false;
                let subjectMarks = {};

                subjects.forEach(sub => {
                    const input = document.querySelector(`input[data-student="${st.id}"][data-subject="${sub.id}"]`);
                    let val = 0;

                    if (input) {
                        if (input.value !== '') {
                            val = parseInt(input.value);
                            if (isNaN(val)) val = 0; // Fallback
                        } else {
                            // Treat empty as zero? Or ideally warn? For now warn but allow
                            // val = 0; 
                        }
                    } else {
                        // Input not found in DOM?! Logic error or re-render needed
                        errorCount++;
                    }

                    subjectMarks[sub.id] = val;
                    totalMarks += val;
                    if (val < sub.passMarks) isFail = true;
                });

                const attInput = document.querySelector(`input.input-att[data-student="${st.id}"]`);
                const attendance = (attInput && attInput.value) ? parseInt(attInput.value) : 0;

                tempResults.push({
                    id: generateId(),
                    examId,
                    studentId: st.id,
                    subjectMarks,
                    attendance,
                    total: totalMarks,
                    status: isFail ? 'FAIL' : 'PASS'
                });
            });

            if (errorCount > 0) {
                console.warn("Some inputs were missing during save");
            }

            // Clean up old results for this exam/students to avoid duplicates
            // We want to KEEP results for OTHER students in this exam (if any - though usually per class)
            // But usually results are published Class-wise. 
            // Better approach: Remove all results for this Exam AND this Class
            const studentIds = students.map(s => s.id);
            db.results = db.results.filter(r => !(r.examId === examId && studentIds.includes(r.studentId)));

            // Add new rank logic
            tempResults.sort((a, b) => {
                if (b.total !== a.total) {
                    return b.total - a.total;
                }
                return b.attendance - a.attendance;
            });

            tempResults.forEach((r, index) => {
                if (index > 0) {
                    const prev = tempResults[index - 1];
                    if (prev.total === r.total && prev.attendance === r.attendance) {
                        r.rank = prev.rank;
                    } else {
                        r.rank = index + 1;
                    }
                } else {
                    r.rank = 1;
                }
            });

            db.results.push(...tempResults);
            saveDB(db);

            showToast('Results Published Successfully!');

        } catch (e) {
            console.error("Save Results Error:", e);
            showToast("Failed to save results: " + e.message, "error");
        } finally {
            setButtonLoading('btn-publish', false, '<i class="fas fa-save mr-2"></i> Publish Results');
        }
    }, PROCESS_DELAY);
}

function openEditModal(type, id) {
    currentEditType = type; currentEditId = id; const db = getDB(); const container = document.getElementById('modal-inputs'); document.getElementById('modal-overlay').classList.remove('hidden'); container.innerHTML = ''; setTimeout(() => { const inp = container.querySelector('input'); if (inp) inp.focus(); }, 100); if (type === 'class') { const item = db.classes.find(c => c.id === id); container.innerHTML = `<div><label class="text-xs font-bold text-gray-500">Class Name</label><input id="edit-1" value="${item.name}" class="w-full p-3 border rounded mt-1"></div><div><label class="text-xs font-bold text-gray-500">Total Days</label><input id="edit-2" type="number" value="${item.totalAttendance}" class="w-full p-3 border rounded mt-1"></div>`; } else if (type === 'student') {
        const item = db.students.find(s => s.id === id);
        const imgHTML = item.profileImage ? `<img src="${item.profileImage}" class="w-20 h-20 rounded-full object-cover border mx-auto mb-4">` : `<div class="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center text-2xl text-gray-400 mx-auto mb-4 border"><i class="fas fa-user"></i></div>`;
        container.innerHTML = `${imgHTML}<div class="grid grid-cols-2 gap-3"><div class="col-span-2"><label class="text-xs font-bold text-gray-500">Full Name</label><input id="edit-1" value="${item.name}" class="w-full p-2 border rounded"></div><div><label class="text-xs font-bold text-gray-500">Adm No</label><input id="edit-2" value="${item.admissionNo}" class="w-full p-2 border rounded"></div><div><label class="text-xs font-bold text-gray-500">DOB</label><input id="edit-3" type="text" value="${item.dob}" class="dob-picker w-full p-2 border rounded" placeholder="Select DOB"></div><div><label class="text-xs font-bold text-gray-500">Father's Name</label><input id="edit-father" value="${item.fatherName || ''}" class="w-full p-2 border rounded"></div><div><label class="text-xs font-bold text-gray-500">Mother's Name</label><input id="edit-mother" value="${item.motherName || ''}" class="w-full p-2 border rounded"></div><div><label class="text-xs font-bold text-gray-500">Mobile</label><input id="edit-4" value="${item.mobile || ''}" class="w-full p-2 border rounded"></div><div><label class="text-xs font-bold text-gray-500">ID Marks</label><input id="edit-idmark" value="${item.idMark || ''}" class="w-full p-2 border rounded"></div><div class="col-span-2"><label class="text-xs font-bold text-gray-500">Address</label><textarea id="edit-address" rows="2" class="w-full p-2 border rounded">${item.address || ''}</textarea></div>
        <div class="col-span-2 mt-4 pt-4 border-t">
             <label class="text-xs font-bold text-gray-500">Reset Login Password</label>
             <div class="flex gap-2 mt-1">
                 <input id="edit-reset-pass" placeholder="New Password" class="w-full p-2 border rounded">
                 <button onclick="adminResetPassword()" class="bg-red-50 text-red-600 px-4 rounded border border-red-200 text-sm font-bold">Reset</button>
             </div>
        </div></div>`;
    } else if (type === 'exam') { const item = db.exams.find(e => e.id === id); container.innerHTML = `<div><label class="text-xs font-bold text-gray-500">Name</label><input id="edit-1" value="${item.name}" class="w-full p-3 border rounded mt-1"></div>`; } else if (type === 'subject') { const item = db.subjects.find(s => s.id === id); container.innerHTML = `<div><label class="text-xs font-bold text-gray-500">Name</label><input id="edit-1" value="${item.name}" class="w-full p-3 border rounded mt-1"></div><div><label class="text-xs font-bold text-gray-500">Full Marks</label><input id="edit-2" type="number" value="${item.fullMarks}" class="w-full p-3 border rounded mt-1"></div><div><label class="text-xs font-bold text-gray-500">Pass Marks</label><input id="edit-3" type="number" value="${item.passMarks}" class="w-full p-3 border rounded mt-1"></div>`; }
    initDatePickers(); // Re-init modal inputs
}

function adminResetPassword() {
    const newPass = document.getElementById('edit-reset-pass').value;
    if (!newPass) return showToast('Enter a password', 'error');
    const db = getDB();
    const s = db.students.find(s => s.id === currentEditId);
    if (s) {
        s.password = newPass;
        saveDB(db);
        showToast('Password Reset');
    }
}

function saveEdit() {
    const db = getDB(); setButtonLoading('btn-modal-save', true); setTimeout(() => {
        if (currentEditType === 'class') { const x = db.classes.find(c => c.id === currentEditId); x.name = document.getElementById('edit-1').value; x.totalAttendance = document.getElementById('edit-2').value; showInstTab('classes'); } else if (currentEditType === 'student') {
            const x = db.students.find(s => s.id === currentEditId);
            const newAdm = document.getElementById('edit-2').value;
            if (db.students.some(s => s.institutionId === currentUser.id && s.admissionNo === newAdm && s.id !== currentEditId)) { setButtonLoading('btn-modal-save', false); return showToast('Admission Exists', 'error'); }
            x.name = document.getElementById('edit-1').value;
            x.admissionNo = newAdm;
            x.dob = document.getElementById('edit-3').value;
            x.mobile = document.getElementById('edit-4').value;
            x.fatherName = document.getElementById('edit-father').value;
            x.motherName = document.getElementById('edit-mother').value;
            x.idMark = document.getElementById('edit-idmark').value;
            x.address = document.getElementById('edit-address').value;
            showInstTab('students');
        } else if (currentEditType === 'exam') { db.exams.find(e => e.id === currentEditId).name = document.getElementById('edit-1').value; showInstTab('exams'); } else if (currentEditType === 'subject') { const s = db.subjects.find(x => x.id === currentEditId); s.name = document.getElementById('edit-1').value; s.fullMarks = parseInt(document.getElementById('edit-2').value); s.passMarks = parseInt(document.getElementById('edit-3').value); saveDB(db); showToast('Subject Updated'); setButtonLoading('btn-modal-save', false); closeModal(); manageSubjects(s.classId); return; } saveDB(db); showToast('Saved'); setButtonLoading('btn-modal-save', false); closeModal();
    }, PROCESS_DELAY);
}
function deleteItem(type, id) {
    if (!confirm('Are you sure you want to delete this?')) return;
    try {
        const db = getDB();
        if (type === 'class') {
            db.classes = db.classes.filter(x => x.id !== id);
            db.subjects = db.subjects.filter(s => s.classId !== id);
            db.students = db.students.filter(s => s.classId !== id); // Also remove students in that class to prevent orphans
        } else if (type === 'student') {
            db.students = db.students.filter(x => x.id !== id);
            db.results = db.results.filter(r => r.studentId !== id);
        } else if (type === 'exam') {
            db.exams = db.exams.filter(x => x.id !== id);
        } else if (type === 'subject') {
            const sub = db.subjects.find(s => s.id === id);
            db.subjects = db.subjects.filter(x => x.id !== id);
            if (sub) {
                saveDB(db);
                manageSubjects(sub.classId);
                return;
            }
        }
        saveDB(db);
        showToast('Deleted Successfully');
        // Refresh the correct tab
        if (type === 'class') showInstTab('classes');
        else if (type === 'student') showInstTab('students');
        else if (type === 'exam') showInstTab('exams');
    } catch (e) {
        console.error(e);
        showToast("Error deleting item", "error");
    }
}
function deleteInstitutionAccount(instId = null) { if (!confirm('Delete Account?')) return; const db = getDB(); const targetId = instId || currentUser.id; db.results = db.results.filter(r => { const exam = db.exams.find(e => e.id === r.examId); return exam ? exam.institutionId !== targetId : true; }); db.exams = db.exams.filter(e => e.institutionId !== targetId); db.students = db.students.filter(s => s.institutionId !== targetId); db.teachers = db.teachers.filter(t => t.institutionId !== targetId); db.classes = db.classes.filter(c => c.institutionId !== targetId); db.institutions = db.institutions.filter(i => i.id !== targetId); saveDB(db); if (instId) { showToast('Deleted'); renderOwnerInstList(); } else { clearSession(); alert("Deleted"); } }
function calculateGrade(percentage) { if (percentage >= 90) return { grade: 'A+', css: 'grade-A' }; if (percentage >= 80) return { grade: 'A', css: 'grade-A' }; if (percentage >= 70) return { grade: 'B', css: 'grade-B' }; if (percentage >= 60) return { grade: 'C', css: 'grade-C' }; if (percentage >= 50) return { grade: 'D', css: 'grade-D' }; return { grade: 'F', css: 'grade-F' }; }
function viewMarksheet(resultId) {
    currentResultId = resultId;
    const db = getDB();
    const res = db.results.find(r => r.id === resultId);
    if (!res) return showToast("Result not found", "error");

    const exam = db.exams.find(e => e.id === res.examId);
    const cls = db.classes.find(c => c.id === currentUser.classId);
    const className = cls ? cls.name : 'Unknown Class';

    const subjects = db.subjects.filter(s => s.classId === currentUser.classId);
    const inst = db.institutions.find(i => i.id === currentUser.institutionId);
    const student = db.students.find(s => s.id === currentUser.id);

    safeSetText('mk-inst-name', inst.name);
    safeSetText('mk-name', currentUser.name);
    safeSetText('mk-adm', currentUser.admissionNo);
    safeSetText('mk-dob', currentUser.dob);
    safeSetText('mk-class', className);
    safeSetText('mk-exam', exam.name);

    const photoBox = document.getElementById('mk-photo-container');
    if (photoBox) {
        photoBox.innerHTML = currentUser.profileImage
            ? `<img src="${currentUser.profileImage}" class="w-full h-full object-cover">`
            : `<i class="fas fa-user text-gray-300 text-4xl"></i>`;
    }

    let attText = "N/A";
    if (res.attendance !== undefined && res.attendance !== "") {
        const totalDays = cls ? cls.totalAttendance : 0;
        if (totalDays > 0) {
            const percent = Math.round((res.attendance / totalDays) * 100);
            attText = `${res.attendance} / ${totalDays} (${percent}%)`;
        } else {
            attText = `${res.attendance} Days`;
        }
    }
    safeSetText('mk-attendance', attText);

    safeSetText('mk-date', new Date().toLocaleDateString());

    const tbody = document.getElementById('mk-tbody');
    tbody.innerHTML = '';
    let totalObtained = 0;
    let totalMax = 0;

    const resultSubjects = Object.keys(res.subjectMarks).map(subId => {
        return db.subjects.find(s => s.id === subId) || { name: 'Deleted Subject', fullMarks: 100, passMarks: 35, id: subId };
    });
    const displaySubjects = subjects.length > 0 ? subjects : resultSubjects;

    displaySubjects.forEach(sub => {
        const obtained = parseInt(res.subjectMarks ? (res.subjectMarks[sub.id] || 0) : 0);
        const full = sub.fullMarks || 100;
        const pass = sub.passMarks || 35;

        totalObtained += obtained;
        totalMax += full;

        const status = obtained >= pass ? 'PASS' : 'FAIL';
        const statusColor = obtained >= pass ? 'text-green-600' : 'text-red-600 font-bold';
        const gradeObj = calculateGrade((obtained / full) * 100);

        tbody.innerHTML += `
            <tr class="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td class="p-3 text-gray-800 font-medium border-r border-gray-100">${sub.name}</td>
                <td class="p-3 text-center text-gray-600 border-r border-gray-100">${full}</td>
                <td class="p-3 text-center font-bold text-gray-900 border-r border-gray-100">${obtained}</td>
                <td class="p-3 text-center"><span class="grade-badge ${gradeObj.css}">${gradeObj.grade}</span></td>
            </tr>
        `;
    });

    const percentage = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(2) : 0;
    safeSetText('mk-total-max', totalMax);
    safeSetText('mk-total-obt', totalObtained);
    safeSetText('mk-percentage', `${percentage}%`);
    safeSetText('mk-rank', getOrdinal(res.rank));

    const finalStatusEl = document.getElementById('mk-final-status');
    const messageEl = document.getElementById('mk-message-text');
    if (finalStatusEl) {
        finalStatusEl.innerText = res.status;
        if (res.status === 'PASS') {
            finalStatusEl.className = 'text-3xl font-black text-green-500';
            if (messageEl) {
                messageEl.innerText = "Congratulations! Your hard work and dedication have paid off. Keep striving for excellence!";
                messageEl.className = "text-sm text-green-800 italic";
                messageEl.parentElement.className = "bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg mb-4 relative z-10";
            }
        } else {
            finalStatusEl.className = 'text-3xl font-black text-red-500';
            if (messageEl) {
                messageEl.innerText = "Don't be discouraged. Success is not final, failure is not fatal: it is the courage to continue that counts.";
                messageEl.className = "text-sm text-red-800 italic";
                messageEl.parentElement.className = "bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg mb-4 relative z-10";
            }
        }
    }

    document.getElementById('view-student').classList.add('hidden');
    document.getElementById('view-marksheet').classList.remove('hidden');
}
function closeMarksheet() { document.getElementById('view-marksheet').classList.add('hidden'); document.getElementById('view-student').classList.remove('hidden'); }
function getOrdinal(n) { const s = ["th", "st", "nd", "rd"]; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

// --- CERTIFICATE LOGIC ---
function viewCertificate(resultId = null) {
    if (resultId) currentResultId = resultId;
    const db = getDB();
    const res = db.results.find(r => r.id === currentResultId);
    if (!res) return;
    const exam = db.exams.find(e => e.id === res.examId);
    const cls = db.classes.find(c => c.id === currentUser.classId);
    const inst = db.institutions.find(i => i.id === currentUser.institutionId);
    const student = db.students.find(s => s.id === currentUser.id);

    if (res.status === 'FAIL') return showToast("Certificate only for Passed students", "error");

    safeSetText('cert-name', student.name);
    safeSetText('cert-exam', exam.name);
    safeSetText('cert-class', cls ? cls.name : '');
    safeSetText('cert-inst', inst.name);

    const subjects = db.subjects.filter(s => s.classId === currentUser.classId);
    const totalMax = subjects.reduce((sum, sub) => sum + sub.fullMarks, 0);
    const percent = totalMax > 0 ? ((res.total / totalMax) * 100).toFixed(2) : 0;

    safeSetText('cert-percent', percent + '%');
    const gradeObj = calculateGrade(percent);
    safeSetText('cert-grade', gradeObj.grade);
    safeSetText('cert-date', new Date().toLocaleDateString());

    const sigContainer = document.getElementById('cert-sig-container');
    if (inst.signatureImage) {
        sigContainer.innerHTML = `<img src="${inst.signatureImage}" class="h-full object-contain">`;
    } else {
        sigContainer.innerHTML = `<p class="text-xs text-gray-300 italic self-end">Digital Signature</p>`;
    }

    const templateContainer = document.getElementById('cert-printable');
    const defaultLayer = document.getElementById('cert-default-layer');

    if (inst.certTemplate) {
        templateContainer.style.backgroundImage = `url(${inst.certTemplate})`;
        templateContainer.style.backgroundSize = 'cover';
        templateContainer.style.backgroundPosition = 'center';
        defaultLayer.classList.add('hidden');
    } else {
        templateContainer.style.backgroundImage = '';
        defaultLayer.classList.remove('hidden');
    }

    document.getElementById('view-certificate').classList.remove('hidden');
}

async function downloadCertPDF() {
    const element = document.getElementById('cert-printable');
    if (!element) return;
    try {
        const canvas = await html2canvas(element, { scale: 2, useCORS: true });
        const imgData = canvas.toDataURL('image/png');
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('l', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save("Certificate.pdf");
    } catch (err) {
        console.error(err);
        showToast("Download failed", "error");
    }
}
async function shareResult(type) {
    const element = document.getElementById('mk-printable');
    if (!element) return showToast("Error", "error");

    try {
        // Capture the element
        const canvas = await html2canvas(element, { scale: 2, useCORS: true });

        if (type === 'image') {
            canvas.toBlob(async (blob) => {
                const file = new File([blob], "result.png", { type: "image/png" });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({ title: 'Result', files: [file] });
                } else {
                    const link = document.createElement('a');
                    link.download = 'result.png';
                    link.href = canvas.toDataURL();
                    link.click();
                }
            });
        } else if (type === 'pdf') {
            const imgData = canvas.toDataURL('image/png');
            const { jsPDF } = window.jspdf;

            // A4 dimensions in mm: 210 x 297
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();

            // Calculate image height maintaining aspect ratio
            const imgHeight = (canvas.height * pdfWidth) / canvas.width;

            let heightLeft = imgHeight;
            let position = 0;

            // First page
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
            heightLeft -= pageHeight;

            // Add extra pages if image is longer than one page
            while (heightLeft > 0) {
                position -= pageHeight; // Move the image up
                pdf.addPage();
                pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                heightLeft -= pageHeight;
            }

            const pdfBlob = pdf.output('blob');
            const file = new File([pdfBlob], "result.pdf", { type: "application/pdf" });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'Result PDF', files: [file] });
            } else {
                pdf.save("result.pdf");
            }
        }
    } catch (err) {
        console.error(err);
        showToast("Sharing failed", "error");
    }
}