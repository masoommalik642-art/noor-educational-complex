const SIM_SMS_LINE = "0325-9982860";
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v2";
const SESSION_STORAGE_KEY = "nec_session_auth_2026_v1";

const SUPABASE_URL = "https://fkkpbavlhldscahzubam.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_fyVfDq_1TpCb--5K_pke3g_WSFaU4CW";
const SUPABASE_TABLE = "school_system_state";
const STATE_ROW_ID = "noor_educational_complex_main";

const ADMIN_CREDENTIALS = {
  email: "admin@noorschool.edu.pk",
  password: "NEC@1214"
};

const TEACHER_CREDENTIALS = {
  email: "teacher@noorschool.edu.pk",
  password: "Teacher@321"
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

function setDefaultDates() {
  const admInput = document.getElementById("studentAdmissionDate");
  if (admInput && !admInput.value) {
    admInput.value = getTodayIso();
  }
  const attInput = document.getElementById("attendanceDate");
  if (attInput && !attInput.value) {
    attInput.value = getTodayIso();
  }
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
            <strong>Roll #${s.rollNo || "-"} — ${s.name}</strong> <small>(${getClassLabel(s.classId)})</small><br/>
            <small>Father: ${s.fatherName || "-"} | Family Code: ${s.familyCode || "-"} | Guardian: ${s.guardianPhone}</small>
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

  const container = document.getElementById("studentsList");
  if (filtered.length === 0) {
    container.innerHTML = "<div class='card'><p>No students match the selected filter.</p></div>";
    return;
  }

  container.innerHTML = filtered
    .map((s) => {
      let actionsHtml = `<span class="muted">Admin only</span>`;
      if (admin) {
        const statusBtn =
          s.status === "Active"
            ? `<button type="button" class="btn" onclick="setStudentStatus('${s.id}', 'Left')">Mark Left</button>`
            : `<button type="button" class="btn primary" onclick="setStudentStatus('${s.id}', 'Active')">Re-admit</button>`;
        const delBtn = `<button type="button" class="btn danger" onclick="deleteStudent('${s.id}')">Delete</button>`;
        actionsHtml = `${statusBtn} ${delBtn}`;
      }

      return `
        <div class="row-card">
          <div>
            <strong>Roll #${s.rollNo || "-"} — ${s.name}</strong> — <span>${s.status}</span><br/>
            <small>Father: ${s.fatherName || "-"} | Family Code: ${s.familyCode || "-"} | ${getClassLabel(s.classId)}</small><br/>
            <small>Guardian: ${s.guardianPhone} | Admission Date: ${s.admissionDate || "-"}</small>
          </div>
          <div>${actionsHtml}</div>
        </div>
      `;
    })
    .join("");
}

window.setStudentStatus = async function (studentId, nextStatus) {
  if (!isAdmin()) {
    alert("Only Admin can mark students Left or Re-admit.");
    return;
  }
  const student = store.students.find((s) => s.id === studentId);
  if (!student) return;
  student.status = nextStatus;
  renderAll();
  await pushToCloud();
};

window.deleteStudent = async function (studentId) {
  if (!isAdmin()) {
    alert("Only Admin can delete students.");
    return;
  }
  if (!confirm("Permanently delete this student record?")) return;
  store.students = store.students.filter((s) => s.id !== studentId);
  renderAll();
  await pushToCloud();
};

function renderClasses() {
  const admin = isAdmin();
  const container = document.getElementById("classesList");
  container.innerHTML = store.classes
    .map(
      (c) => `
      <div class="row-card">
        <div><strong>${c.name}</strong> — Section ${c.section}</div>
        <div>
          ${
            admin
              ? `<button type="button" class="btn danger" onclick="deleteClass('${c.id}')">Remove</button>`
              : `<span class="muted">Admin only</span>`
          }
        </div>
      </div>
    `
    )
    .join("");
}

window.deleteClass = async function (classId) {
  if (!isAdmin()) {
    alert("Only Admin can remove classes.");
    return;
  }
  if (!confirm("Remove this class?")) return;
  store.classes = store.classes.filter((c) => c.id !== classId);
  renderAll();
  await pushToCloud();
};

function renderSmsPreviews() {
  const container = document.getElementById("smsList");
  if (!store.smsPreviews || store.smsPreviews.length === 0) {
    container.innerHTML = "<div class='card'><p>No SMS previews generated yet.</p></div>";
    return;
  }

  container.innerHTML = store.smsPreviews
    .slice()
    .reverse()
    .map(
      (item) => `
      <div class="row-card">
        <div>
          <strong>${item.studentName}</strong> (${item.phone}) — <span>${item.status}</span><br/>
          <small>Sender Line: ${SIM_SMS_LINE} | Date: ${item.date}</small><br/>
          <p style="margin:6px 0 0 0;">${item.message}</p>
        </div>
      </div>
    `
    )
    .join("");
}

function setupForms() {
  document.getElementById("addStudentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin()) {
      alert("Only Admin can add students.");
      return;
    }
    const rollNo = document.getElementById("studentRollNo").value.trim();
    const familyCode = document.getElementById("studentFamilyCode").value.trim();
    const name = document.getElementById("studentName").value.trim();
    const fatherName = document.getElementById("studentFatherName").value.trim();
    const guardianPhone = document.getElementById("studentGuardianPhone").value.trim();
    const classId = document.getElementById("studentClassSelect").value;
    const admissionDate = document.getElementById("studentAdmissionDate").value || getTodayIso();

    if (!rollNo || !familyCode || !name || !fatherName || !guardianPhone || !classId) return;

    store.students.push({
      id: "st_" + Date.now(),
      rollNo,
      familyCode,
      name,
      fatherName,
      guardianPhone,
      classId,
      admissionDate,
      status: "Active"
    });
    e.target.reset();
    setDefaultDates();
    renderAll();
    await pushToCloud();
  });

  document.getElementById("addClassForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin()) {
      alert("Only Admin can add classes.");
      return;
    }
    const name = document.getElementById("className").value.trim();
    const section = document.getElementById("classSection").value.trim();
    if (!name || !section) return;

    store.classes.push({
      id: "c_" + Date.now(),
      name,
      section
    });
    e.target.reset();
    renderAll();
    await pushToCloud();
  });

  document.getElementById("finalizeDayBtn").addEventListener("click", async () => {
    const dateKey = document.getElementById("attendanceDate").value || getTodayIso();
    const dayRecords = store.attendance[dateKey] || {};
    const activeStudents = store.students.filter((s) => s.status === "Active");

    activeStudents.forEach((s) => {
      const status = dayRecords[s.id] || "Present";
      const msg = `Noor Educational Complex: ${s.name} (Roll #${s.rollNo || "-"}, ${getClassLabel(s.classId)}) is marked ${status} on ${dateKey}.`;
      store.smsPreviews.push({
        id: "sms_" + Date.now() + "_" + s.id,
        studentName: s.name,
        phone: s.guardianPhone,
        status,
        date: dateKey,
        message: msg
      });
    });

    renderSmsPreviews();
    await pushToCloud();
    alert("Attendance finalized and SMS previews updated.");
  });

  document.getElementById("clearSmsBtn").addEventListener("click", async () => {
    if (!isAdmin()) {
      alert("Only Admin can clear SMS log.");
      return;
    }
    store.smsPreviews = [];
    renderSmsPreviews();
    await pushToCloud();
  });

  document.getElementById("attendanceDate").addEventListener("change", renderAttendance);
  document.getElementById("attendanceClassFilter").addEventListener("change", renderAttendance);
  document.getElementById("studentClassFilter").addEventListener("change", renderStudents);
  document.getElementById("studentStatusFilter").addEventListener("change", renderStudents);
}

function renderAll() {
  setDefaultDates();
  renderClassSelects();
  renderAttendance();
  renderStudents();
  renderClasses();
  renderSmsPreviews();
  applyRolePermissions();
}

document.addEventListener("DOMContentLoaded", () => {
  setupAuth();
  setupTabs();
  setupForms();
  showLoginOrApp();
});
