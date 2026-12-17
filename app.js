const SIM_SMS_LINE = "0325-9982860";
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v2";
const SESSION_STORAGE_KEY = "nec_session_auth_2026_v1";

const SUPABASE_URL = "https://fkkpbavlhldscahzubam.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_fyVfDq_1TpCb--5K_pke3g_WSFaU4CW";
const SUPABASE_TABLE = "school_system_state";
const STATE_ROW_ID = "noor_educational_complex_main";

const ADMIN_CREDENTIALS = {
  email: "admin@noorschool.edu.pk",
  password: "ChangeMe@123"
};

const TEACHER_CREDENTIALS = {
  email: "teacher@noorschool.edu.pk",
  password: "Teacher@123"
};

let currentRole = null;

let store = JSON.parse(localStorage.getItem(DB_STORAGE_KEY)) || {
  classes: [
    { id: "c1", name: "Nursery", section: "A" },
    { id: "c2", name: "Prep", section: "A" },
    { id: "c3", name: "Class 1", section: "A" }
  ],
  students: [],
  attendance: {},
  smsPreviews: []
};

function isAdmin() {
  return currentRole === "admin";
}

function setSyncStatus(text) {
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = text;
}

function saveLocal() {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(store));
}

async function pullFromCloud() {
  try {
    setSyncStatus("Syncing...");
    const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(STATE_ROW_ID)}&select=payload`;
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error(`Pull failed: ${res.status}`);
    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].payload) {
      store = rows[0].payload;
      saveLocal();
      renderAll();
    }
    setSyncStatus("Cloud Synced");
  } catch (err) {
    console.warn(err);
    setSyncStatus("Offline / Local");
  }
}

async function pushToCloud() {
  saveLocal();
  try {
    setSyncStatus("Saving...");
    const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?on_conflict=id`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify([{ id: STATE_ROW_ID, payload: store }])
    });
    if (!res.ok) throw new Error(`Push failed: ${res.status}`);
    setSyncStatus("Cloud Synced");
  } catch (err) {
    console.warn(err);
    setSyncStatus("Saved Locally");
  }
}

function applyRolePermissions() {
  const admin = isAdmin();
  const badge = document.getElementById("roleBadge");
  if (badge) {
    badge.textContent = admin ? "Admin (Full Access)" : "Teacher (Attendance & SMS Only)";
    badge.className = `role-badge ${admin ? "role-admin" : "role-staff"}`;
  }
  document.querySelectorAll(".admin-only").forEach((el) => {
    el.style.display = admin ? "" : "none";
  });
}

function showLoginOrApp() {
  const savedAuth = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) || "null");
  currentRole = savedAuth && savedAuth.role ? savedAuth.role : null;

  const loginScreen = document.getElementById("loginScreen");
  const appRoot = document.getElementById("appRoot");

  if (!currentRole) {
    loginScreen.classList.remove("hidden-app");
    appRoot.classList.add("hidden-app");
  } else {
    loginScreen.classList.add("hidden-app");
    appRoot.classList.remove("hidden-app");
    applyRolePermissions();
    renderAll();
    pullFromCloud();
  }
}

function setupAuth() {
  const form = document.getElementById("loginForm");
  const errorEl = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;

    if (
      email === ADMIN_CREDENTIALS.email.toLowerCase() &&
      password === ADMIN_CREDENTIALS.password
    ) {
      errorEl.textContent = "";
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ role: "admin", email }));
      showLoginOrApp();
    } else if (
      email === TEACHER_CREDENTIALS.email.toLowerCase() &&
      password === TEACHER_CREDENTIALS.password
    ) {
      errorEl.textContent = "";
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ role: "staff", email }));
      showLoginOrApp();
    } else {
      errorEl.textContent = "Invalid email or password.";
    }
  });

  logoutBtn.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    currentRole = null;
    document.getElementById("loginPassword").value = "";
    showLoginOrApp();
  });
}

function getTodayIso() {
  return new Date().toISOString().split("T")[0];
}

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });
}

function getClassLabel(classId) {
  const cls = store.classes.find((c) => c.id === classId);
  return cls ? `${cls.name} (${cls.section})` : "Unassigned";
}

function renderClassSelects() {
  const selects = [
    document.getElementById("attendanceClassFilter"),
    document.getElementById("studentClassSelect"),
    document.getElementById("studentClassFilter")
  ];

  selects.forEach((sel, idx) => {
    if (!sel) return;
    const prevVal = sel.value;
    sel.innerHTML = "";
    if (idx === 0 || idx === 2) {
      const allOpt = document.createElement("option");
      allOpt.value = "ALL";
      allOpt.textContent = "All Classes";
      sel.appendChild(allOpt);
    }
    store.classes.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.section})`;
      sel.appendChild(opt);
    });
    if (prevVal && [...sel.options].some((o) => o.value === prevVal)) {
      sel.value = prevVal;
    }
  });
}

function renderAttendance() {
  const dateInput = document.getElementById("attendanceDate");
  if (!dateInput.value) dateInput.value = getTodayIso();
  const dateKey = dateInput.value;
  const classFilter = document.getElementById("attendanceClassFilter").value || "ALL";

  if (!store.attendance[dateKey]) {
    store.attendance[dateKey] = {};
  }

  const activeStudents = store.students.filter(
    (s) => s.status === "Active" && (classFilter === "ALL" || s.classId === classFilter)
  );

  const container = document.getElementById("attendanceList");
  if (activeStudents.length === 0) {
    container.innerHTML = "<div class='card'><p>No active students found for this selection.</p></div>";
    return;
  }

  container.innerHTML = activeStudents
    .map((s) => {
      const currentStatus = store.attendance[dateKey][s.id] || "Present";
      return `
        <div class="row-card">
          <div>
            <strong>${s.name}</strong> <small>(${getClassLabel(s.classId)})</small><br/>
            <small>Guardian: ${s.guardianPhone}</small>
          </div>
          <div>
            <button type="button" class="btn ${currentStatus === "Present" ? "primary" : ""}" onclick="markAttendance('${dateKey}', '${s.id}', 'Present')">Present</button>
            <button type="button" class="btn ${currentStatus === "Absent" ? "danger" : ""}" onclick="markAttendance('${dateKey}', '${s.id}', 'Absent')">Absent</button>
          </div>
        </div>
      `;
    })
    .join("");
}

window.markAttendance = async function (dateKey, studentId, status) {
  if (!store.attendance[dateKey]) store.attendance[dateKey] = {};
  store.attendance[dateKey][studentId] = status;
  renderAttendance();
  await pushToCloud();
};

function renderStudents() {
  const classFilter = document.getElementById("studentClassFilter").value || "ALL";
  const statusFilter = document.getElementById("studentStatusFilter").value || "Active";
  const admin = isAdmin();

  const filtered = store.students.filter((s) => {
    const classMatch = classFilter === "ALL" || s.classId === classFilter;
    const statusMatch = statusFilter === "All" || s.status === statusFilter;
    return classMatch && statusMatch;
  });

  const container = document.get
