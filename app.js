const SIM_SMS_LINE = "0325-9982860";
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v3";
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
  password: "Teacher@1122"
};

let currentRole = null;
let hasLocalMutation = false;

let store = JSON.parse(localStorage.getItem(DB_STORAGE_KEY)) || {
  classes: [
    { id: "c1", name: "Nursery", section: "A" },
    { id: "c2", name: "Prep", section: "A" },
    { id: "c3", name: "Class 1", section: "A" }
  ],
  students: [],
  attendance: {},
  smsPreviews: [],
  updatedAt: null
};

function isAdmin() {
  return currentRole === "admin";
}

function setSyncStatus(text) {
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = text;
}

function saveLocal() {
  store.updatedAt = new Date().toISOString();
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
      if (!hasLocalMutation) {
        const cloudPayload = rows[0].payload;
        store = {
          classes: Array.isArray(cloudPayload.classes) ? cloudPayload.classes : store.classes,
          students: Array.isArray(cloudPayload.students) ? cloudPayload.students : [],
          attendance: cloudPayload.attendance && typeof cloudPayload.attendance === "object" ? cloudPayload.attendance : {},
          smsPreviews: Array.isArray(cloudPayload.smsPreviews) ? cloudPayload.smsPreviews : [],
          updatedAt: cloudPayload.updatedAt || null
        };
        saveLocal();
        renderAll();
      } else {
        await pushToCloud();
      }
    }
    setSyncStatus("Cloud Synced");
  } catch (err) {
    console.warn(err);
    setSyncStatus("Offline / Local");
  }
}

async function pushToCloud() {
  hasLocalMutation = true;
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

  form?.addEventListener("submit", (e) => {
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

  logoutBtn?.addEventListener("click", () => {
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
  if (admInput && !admInput.value) admInput.value = getTodayIso();

  const attInput = document.getElementById("attendanceDate");
  if (attInput && !attInput.value) attInput.value = getTodayIso();

  const smsInput = document.getElementById("smsDateFilter");
  if (smsInput && !smsInput.value) smsInput.value = getTodayIso();
}

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab)?.classList.add("active");
    });
  });
}

function getClassLabel(classId) {
  const cls = store.classes.find((c) => c.id === classId);
  return cls ? `${cls.name} ${cls.section}` : "Unassigned";
}

function normalizePhoneForSms(phone) {
  let digits = String(phone || "").replace(/[^\d+]/g, "");
  if (digits.startsWith("03") && digits.length === 11) {
    digits = "+92" + digits.slice(1);
  }
  return digits;
}

function buildSmsIntentUrl(phone, message) {
  const num = normalizePhoneForSms(phone);
  return `sms:${num}?body=${encodeURIComponent(message)}`;
}

function renderClassSelects() {
  const selects = [
    document.getElementById("attendanceClassFilter"),
    document.getElementById("studentClassSelect"),
    document.getElementById("studentClassFilter"),
    document.getElementById("smsClassFilter")
  ];

  selects.forEach((sel, idx) => {
    if (!sel) return;
    const prevVal = sel.value;
    sel.innerHTML = "";
    if (idx === 0 || idx === 2 || idx === 3) {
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

function buildSmsMessage(student, status, dateKey) {
  return `Noor Educational Complex: ${student.name} (${getClassLabel(student.classId)}) date ${dateKey} attendance: ${status}.`;
}

function setSingleSmsPreviewForStudent(student, status, dateKey) {
  if (!Array.isArray(store.smsPreviews)) store.smsPreviews = [];
  store.smsPreviews = store.smsPreviews.filter(
    (item) => !(item.studentId === student.id && item.date === dateKey)
  );
  store.smsPreviews.push({
    id: `sms_${dateKey}_${student.id}`,
    studentId: student.id,
    classId: student.classId,
    classLabel: getClassLabel(student.classId),
    studentName: student.name,
    rollNo: student.rollNo || "-",
    phone: student.guardianPhone,
    status,
    date: dateKey,
    message: buildSmsMessage(student, status, dateKey)
  });
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

window.exportFullBackupJson = function () {
  const backup = {
    exportedAt: new Date().toISOString(),
    school: "Noor Educational Complex",
    data: store
  };
  downloadFile(
    `noor-school-backup-${getTodayIso()}.json`,
    JSON.stringify(backup, null, 2),
    "application/json"
  );
};

window.exportAttendanceCsv = function (dateKey = null) {
  const dates = dateKey
    ? [dateKey]
    : Object.keys(store.attendance || {}).sort().reverse();

  const rows = [
    ["Date", "Class", "Roll No", "Family Code", "Student Name", "Father Name", "Guardian Phone", "Status"]
  ];

  dates.forEach((d) => {
    const dayMap = store.attendance[d] || {};
    store.students.forEach((s) => {
      if (dayMap[s.id] || s.status === "Active") {
        rows.push([
          d,
          getClassLabel(s.classId),
          s.rollNo || "",
          s.familyCode || "",
          s.name || "",
          s.fatherName || "",
          s.guardianPhone || "",
          dayMap[s.id] || "Present"
        ]);
      }
    });
  });

  const csv = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const label = dateKey || "all-dates";
  downloadFile(`attendance-backup-${label}.csv`, csv, "text/csv;charset=utf-8;");
};

window.restoreBackupJson = async function (event) {
  if (!isAdmin()) {
    alert("Sirf Admin backup restore kar sakta hai.");
    return;
  }
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const payload = parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    if (!Array.isArray(payload.students) || typeof payload.attendance !== "object") {
      alert("Invalid backup JSON file.");
      return;
    }
    if (!confirm("Kya aap is backup file se mojooda records replace karna chahte hain?")) return;
    store = {
      classes: Array.isArray(payload.classes) ? payload.classes : store.classes,
      students: payload.students,
      attendance: payload.attendance,
      smsPreviews: Array.isArray(payload.smsPreviews) ? payload.smsPreviews : [],
      updatedAt: new Date().toISOString()
    };
    renderAll();
    await pushToCloud();
    alert("Backup successfully restore aur cloud sync ho gaya.");
  } catch (err) {
    console.error(err);
    alert("Backup file parhne mein masla aaya.");
  } finally {
    event.target.value = "";
  }
};

function renderAttendanceHistoryPanel(selectedDate, classFilter) {
  const attTab = document.getElementById("attendance");
  if (!attTab) return;

  let panel = document.getElementById("attendanceHistoryPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "attendanceHistoryPanel";
    panel.className = "card";
    panel.style.marginTop = "16px";
    attTab.appendChild(panel);
  }

  const allDates = Object.keys(store.attendance || {}).sort().reverse();
  const historyDate =
    panel.dataset.selectedDate && allDates.includes(panel.dataset.selectedDate)
      ? panel.dataset.selectedDate
      : allDates.includes(selectedDate)
      ? selectedDate
      : allDates[0] || selectedDate;

  const dayMap = store.attendance[historyDate] || {};
  const studentsList = store.students.filter(
    (s) => classFilter === "ALL" || s.classId === classFilter
  );

  const present = studentsList.filter((s) => dayMap[s.id] === "Present");
  const absent = studentsList.filter((s) => dayMap[s.id] === "Absent");
  const leave = studentsList.filter((s) => dayMap[s.id] === "Leave");

  const dateOptions = (allDates.length ? allDates : [historyDate])
    .map((d) => `<option value="${d}" ${d === historyDate ? "selected" : ""}>${d}</option>`)
    .join("");

  const rowsHtml = studentsList
    .map((s) => {
      const st = dayMap[s.id] || "Not Marked";
      return `
        <tr>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">${s.rollNo || "-"}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">${s.name}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">${getClassLabel(s.classId)}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;">${s.guardianPhone || "-"}</td>
          <td style="padding:8px; border-bottom:1px solid #e2e8f0;"><strong>${st}</strong></td>
        </tr>
      `;
    })
    .join("");

  panel.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <div>
        <h3 style="margin:0;">Attendance Backup &amp; Date History</h3>
        <small style="color:#475569;">Saved Dates: ${allDates.length} | Last Update: ${store.updatedAt ? new Date(store.updatedAt).toLocaleString() : "N/A"}</small>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
        <select id="historyDateSelect" class="input" style="padding:6px 10px;">${dateOptions}</select>
        <button type="button" class="btn" onclick="exportAttendanceCsv('${historyDate}')">Download Date CSV</button>
        <button type="button" class="btn" onclick="exportAttendanceCsv()">Download All History CSV</button>
        <button type="button" class="btn primary" onclick="exportFullBackupJson()">JSON Backup</button>
        <label class="btn admin-only" style="cursor:pointer; margin:0;">
          Restore JSON
          <input type="file" accept="application/json" style="display:none;" onchange="restoreBackupJson(event)" />
        </label>
      </div>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:12px; margin-bottom:12px; font-size:13px;">
      <span><strong>Date:</strong> ${historyDate}</span>
      <span><strong>Present:</strong> ${present.length}</span>
      <span><strong>Absent:</strong> ${absent.length}</span>
      <span><strong>Leave:</strong> ${leave.length}</span>
    </div>
    <div style="overflow-x:auto;">
      <table style="width:100%; border-collapse:collapse; font-size:13px;">
        <thead>
          <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; text-align:left;">
            <th style="padding:8px;">Roll</th>
            <th style="padding:8px;">Student</th>
            <th style="padding:8px;">Class</th>
            <th style="padding:8px;">Phone</th>
            <th style="padding:8px;">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || `<tr><td colspan="5" style="padding:10px;">Is tarikh ka record mojood nahi.</td></tr>`}</tbody>
      </table>
    </div>
  `;

  document.getElementById("historyDateSelect")?.addEventListener("change", (e) => {
    panel.dataset.selectedDate = e.target.value;
    renderAttendanceHistoryPanel(e.target.value, classFilter);
    applyRolePermissions();
  });

  applyRolePermissions();
}

function renderAttendanceSummary(dateKey, classFilter) {
  const summaryEl = document.getElementById("attendanceSummary");
  if (!summaryEl) return;

  const dayMap = store.attendance[dateKey] || {};
  const activeAll = store.students.filter((s) => s.status === "Active");
  const leftAllCount = store.students.filter((s) => s.status === "Left").length;

  const activeFiltered =
    classFilter === "ALL" ? activeAll : activeAll.filter((s) => s.classId === classFilter);

  const presentCount = activeFiltered.filter(
    (s) => (dayMap[s.id] || "Present") === "Present"
  ).length;
  const absentCount = activeFiltered.filter(
    (s) => (dayMap[s.id] || "Present") === "Absent"
  ).length;
  const leaveCount = activeFiltered.filter(
    (s) => (dayMap[s.id] || "Present") === "Leave"
  ).length;

  const perClassCards = store.classes
    .map((c) => {
      const cActive = activeAll.filter((s) => s.classId === c.id);
      const cPresent = cActive.filter((s) => (dayMap[s.id] || "Present") === "Present").length;
      const cAbsent = cActive.filter((s) => (dayMap[s.id] || "Present") === "Absent").length;
      const cLeave = cActive.filter((s) => (dayMap[s.id] || "Present") === "Leave").length;
      const cLeft = store.students.filter((s) => s.classId === c.id && s.status === "Left").length;
      return `
        <div class="per-class-item">
          <strong>${c.name} (${c.section})</strong>
          Active: ${cActive.length} | Present: ${cPresent} | Absent: ${cAbsent} | Leave: ${cLeave} | Left: ${cLeft}
        </div>
      `;
    })
    .join("");

  summaryEl.innerHTML = `
    <div class="stat-box">
      <small>Active Students (${classFilter === "ALL" ? "All Classes" : getClassLabel(classFilter)})</small>
      <strong>${activeFiltered.length}</strong>
    </div>
    <div class="stat-box">
      <small>Present Today</small>
      <strong>${presentCount}</strong>
    </div>
    <div class="stat-box">
      <small>Absent Today</small>
      <strong>${absentCount}</strong>
    </div>
    <div class="stat-box">
      <small>Leave Today</small>
      <strong>${leaveCount}</strong>
    </div>
    <div class="stat-box">
      <small>Left Students (All Classes)</small>
      <strong>${leftAllCount}</strong>
    </div>
    <div class="stat-box" style="grid-column: 1 / -1;">
      <small>Class-wise Attendance &amp; Left Summary</small>
      <div class="per-class-grid">${perClassCards || "<p>No classes added yet.</p>"}</div>
    </div>
  `;
}

function renderAttendance() {
  const dateInput = document.getElementById("attendanceDate");
  if (!dateInput.value) dateInput.value = getTodayIso();
  const dateKey = dateInput.value;
  const classFilter = document.getElementById("attendanceClassFilter").value || "ALL";

  if (!store.attendance[dateKey]) {
    store.attendance[dateKey] = {};
  }

  renderAttendanceSummary(dateKey, classFilter);

  const activeStudents = store.students.filter(
    (s) => s.status === "Active" && (classFilter === "ALL" || s.classId === classFilter)
  );

  const container = document.getElementById("attendanceList");
  if (activeStudents.length === 0) {
    container.innerHTML = "<div class='card'><p>No active students found for this selection.</p></div>";
  } else {
    container.innerHTML = activeStudents
      .map((s) => {
        const currentStatus = store.attendance[dateKey][s.id] || "Present";
        const badgeClass =
          currentStatus === "Present"
            ? "status-present"
            : currentStatus === "Absent"
            ? "status-absent"
            : "status-leave";
        const smsMsg = buildSmsMessage(s, currentStatus, dateKey);
        const smsUrl = buildSmsIntentUrl(s.guardianPhone, smsMsg);

        return `
          <div class="row-card">
            <div>
              <strong>Roll #${s.rollNo || "-"} — ${s.name}</strong>
              <span class="status-pill ${badgeClass}">${currentStatus}</span>
              <small>(${getClassLabel(s.classId)})</small><br/>
              <small>Father: ${s.fatherName || "-"} | Family Code: ${s.familyCode || "-"} | Guardian: ${s.guardianPhone}</small>
            </div>
            <div class="action-btns">
              <button type="button" class="btn ${currentStatus === "Present" ? "primary" : ""}" onclick="markAttendance('${dateKey}', '${s.id}', 'Present')">Present</button>
              <button type="button" class="btn ${currentStatus === "Absent" ? "danger" : ""}" onclick="markAttendance('${dateKey}', '${s.id}', 'Absent')">Absent</button>
              <button type="button" class="btn ${currentStatus === "Leave" ? "primary" : ""}" onclick="markAttendance('${dateKey}', '${s.id}', 'Leave')">Leave</button>
              <a class="btn" href="${smsUrl}">Open Messages</a>
            </div>
          </div>
        `;
      })
      .join("");
  }

  renderAttendanceHistoryPanel(dateKey, classFilter);
}

window.markAttendance = async function (dateKey, studentId, status) {
  if (!store.attendance[dateKey]) store.attendance[dateKey] = {};
  store.attendance[dateKey][studentId] = status;

  const student = store.students.find((s) => s.id === studentId);
  if (student) {
    setSingleSmsPreviewForStudent(student, status, dateKey);
  }

  renderAttendance();
  renderSmsPreviews();
  await pushToCloud();
};

function renderStudentsSummary(classFilter, familyQuery) {
  const summaryEl = document.getElementById("studentsSummary");
  if (!summaryEl) return;

  const allStudents = store.students;
  const scoped = allStudents.filter((s) => {
    const classMatch = familyQuery ? true : classFilter === "ALL" || s.classId === classFilter;
    const famMatch =
      !familyQuery ||
      String(s.familyCode || "").toLowerCase().includes(familyQuery.toLowerCase());
    return classMatch && famMatch;
  });

  const activeCount = scoped.filter((s) => s.status === "Active").length;
  const leftCount = scoped.filter((s) => s.status === "Left").length;

  const perClassCards = store.classes
    .map((c) => {
      const cActive = allStudents.filter((s) => s.classId === c.id && s.status === "Active").length;
      const cLeft = allStudents.filter((s) => s.classId === c.id && s.status === "Left").length;
      return `
        <div class="per-class-item">
          <strong>${c.name} (${c.section})</strong>
          Active: ${cActive} | Left: ${cLeft}
        </div>
      `;
    })
    .join("");

  const todayKey = document.getElementById("attendanceDate")?.value || getTodayIso();
  const dayMap = store.attendance[todayKey] || {};

  const familyRecordsHtml = familyQuery
    ? `
      <div class="stat-box" style="grid-column: 1 / -1; border-color: #1e3a8a; background: #f8fafc;">
        <small style="color: #1e3a8a; font-size: 13px;">
          Family Code "${familyQuery}" — Complete Record (${scoped.length} Students: ${activeCount} Active, ${leftCount} Left)
        </small>
        ${
          scoped.length === 0
            ? `<p style="margin:8px 0 0 0;">Is family code ka koi student nahi mila.</p>`
            : scoped
                .map(
                  (s) => `
                  <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-top:8px;">
                    <div style="font-size:14px; font-weight:700; color:#0f172a;">
                      Name: ${s.name} &nbsp;|&nbsp; Roll No: ${s.rollNo || "-"} &nbsp;|&nbsp; Family Code: ${s.familyCode || "-"}
                    </div>
                    <div style="font-size:13px; color:#334155; margin-top:4px;">
                      <strong>Father Name:</strong> ${s.fatherName || "-"} &nbsp;|&nbsp;
                      <strong>Class:</strong> ${getClassLabel(s.classId)} &nbsp;|&nbsp;
                      <strong>Status:</strong> ${s.status} &nbsp;|&nbsp;
                      <strong>Today Attendance:</strong> ${dayMap[s.id] || "Present"}
                    </div>
                    <div style="font-size:13px; color:#475569; margin-top:3px;">
                      <strong>Guardian Phone:</strong> ${s.guardianPhone || "-"} &nbsp;|&nbsp;
                      <strong>Admission Date:</strong> ${s.admissionDate || "-"}
                    </div>
                  </div>
                `
                )
                .join("")
        }
      </div>
    `
    : "";

  summaryEl.innerHTML = `
    ${familyRecordsHtml}
    <div class="stat-box">
      <small>Active Students</small>
      <strong>${activeCount}</strong>
    </div>
    <div class="stat-box">
      <small>Left Students</small>
      <strong>${leftCount}</strong>
    </div>
    <div class="stat-box">
      <small>Matching Students</small>
      <strong>${scoped.length}</strong>
    </div>
    <div class="stat-box" style="grid-column: 1 / -1;">
      <small>Class-wise Active &amp; Left Students (All Classes)</small>
      <div class="per-class-grid">${perClassCards || "<p>No classes added yet.</p>"}</div>
    </div>
  `;
}

function renderStudents() {
  const classFilter = document.getElementById("studentClassFilter").value || "ALL";
  const statusFilter = document.getElementById("studentStatusFilter").value || "Active";
  const familyQuery = (document.getElementById("familyCodeSearch")?.value || "").trim();
  const admin = isAdmin();
  const todayKey = document.getElementById("attendanceDate")?.value || getTodayIso();
  const dayMap = store.attendance[todayKey] || {};

  renderStudentsSummary(classFilter, familyQuery);

  const filtered = store.students.filter((s) => {
    const famMatch =
      !familyQuery ||
      String(s.familyCode || "").toLowerCase().includes(familyQuery.toLowerCase());
    if (familyQuery) return famMatch;
    const classMatch = classFilter === "ALL" || s.classId === classFilter;
    const statusMatch = statusFilter === "All" || s.status === statusFilter;
    return classMatch && statusMatch;
  });

  const container = document.getElementById("studentsList");
  if (filtered.length === 0) {
    container.innerHTML = "<div class='card'><p>No students match the selected filter or family code.</p></div>";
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

      const todayAtt = dayMap[s.id] || "Present";

      return `
        <div class="row-card">
          <div>
            <strong>${s.name}</strong> — <span>${s.status}</span> | <small>Today Attendance: <strong>${todayAtt}</strong></small><br/>
            <small><strong>Roll No:</strong> ${s.rollNo || "-"} | <strong>Family Code:</strong> ${s.familyCode || "-"} | <strong>Class:</strong> ${getClassLabel(s.classId)}</small><br/>
            <small><strong>Father Name:</strong> ${s.fatherName || "-"} | <strong>Guardian Phone:</strong> ${s.guardianPhone || "-"} | <strong>Admission Date:</strong> ${s.admissionDate || "-"}</small>
          </div>
          <div class="action-btns">${actionsHtml}</div>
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
  if (Array.isArray(store.smsPreviews)) {
    store.smsPreviews = store.smsPreviews.filter((item) => item.studentId !== studentId);
  }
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
  const dateFilter = document.getElementById("smsDateFilter")?.value || "";
  const classFilter = document.getElementById("smsClassFilter")?.value || "ALL";

  const items = (store.smsPreviews || []).filter((item) => {
    const dateMatch = !dateFilter || item.date === dateFilter;
    const classMatch = classFilter === "ALL" || item.classId === classFilter;
    return dateMatch && classMatch;
  });

  if (items.length === 0) {
    container.innerHTML = "<div class='card'><p>No SMS previews found for this date/class filter.</p></div>";
    return;
  }

  const rowsHtml = items
    .map((item) => {
      const student = store.students.find((s) => s.id === item.studentId);
      const familyLabel = student
        ? `${student.familyCode || "-"} / ${student.fatherName || student.name}`
        : item.studentName;
      const smsUrl = buildSmsIntentUrl(item.phone, item.message);

      return `
        <tr>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; white-space:nowrap;">${item.date}</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0;">${familyLabel}</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0; white-space:nowrap;">${item.phone}</td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0;">
            <details>
              <summary style="cursor:pointer; color:#0f172a;">View message</summary>
              <div style="margin-top:6px; font-size:13px; color:#334155;">${item.message}</div>
            </details>
          </td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0;">
            <a href="${smsUrl}" style="display:inline-block; background:#15803d; color:#fff; padding:8px 14px; border-radius:6px; text-decoration:none; font-weight:600; white-space:nowrap;">Open Messages</a>
          </td>
          <td style="padding:10px; border-bottom:1px solid #e2e8f0;">
            <span style="background:#e2e8f0; color:#334155; padding:4px 10px; border-radius:999px; font-size:12px;">Preview only</span>
          </td>
        </tr>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="card" style="overflow-x:auto;">
      <p style="margin-top:0; font-size:13px; color:#475569;">
        Family-wise messages are ready. On an Android mobile, tap <strong>Open Messages</strong>; the Messages app will open with the parent's number and message filled in. Review it and press Send yourself. Sender line: ${SIM_SMS_LINE}.
      </p>
      <table style="width:100%; border-collapse:collapse; text-align:left; font-size:14px;">
        <thead>
          <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1;">
            <th style="padding:10px;">Date</th>
            <th style="padding:10px;">Family</th>
            <th style="padding:10px;">Mobile</th>
            <th style="padding:10px;">Message Preview</th>
            <th style="padding:10px;">Action</th>
            <th style="padding:10px;">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function setupForms() {
  document.getElementById("addStudentForm")?.addEventListener("submit", async (e) => {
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
      id: "st_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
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

  document.getElementById("addClassForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin()) {
      alert("Only Admin can add classes.");
      return;
    }
    const name = document.getElementById("className").value.trim();
    const section = document.getElementById("classSection").value.trim();
    if (!name || !section) return;

    store.classes.push({
      id: "c_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      name,
      section
    });
    e.target.reset();
    renderAll();
    await pushToCloud();
  });

  document.getElementById("finalizeDayBtn")?.addEventListener("click", async () => {
    const dateKey = document.getElementById("attendanceDate").value || getTodayIso();
    const classFilter = document.getElementById("attendanceClassFilter").value || "ALL";
    const dayRecords = store.attendance[dateKey] || {};
    const activeStudents = store.students.filter(
      (s) => s.status === "Active" && (classFilter === "ALL" || s.classId === classFilter)
    );

    activeStudents.forEach((s) => {
      const status = dayRecords[s.id] || "Present";
      setSingleSmsPreviewForStudent(s, status, dateKey);
    });

    const smsDateEl = document.getElementById("smsDateFilter");
    if (smsDateEl) smsDateEl.value = dateKey;

    renderSmsPreviews();
    await pushToCloud();
    alert("Attendance finalized, backup updated, and SMS previews refreshed.");
  });

  document.getElementById("clearSmsBtn")?.addEventListener("click", async () => {
    if (!isAdmin()) {
      alert("Only Admin can clear SMS log.");
      return;
    }
    store.smsPreviews = [];
    renderSmsPreviews();
    await pushToCloud();
  });

  document.getElementById("clearFamilyFilterBtn")?.addEventListener("click", () => {
    const input = document.getElementById("familyCodeSearch");
    if (input) input.value = "";
    renderStudents();
  });

  document.getElementById("attendanceDate")?.addEventListener("change", () => {
    const panel = document.getElementById("attendanceHistoryPanel");
    if (panel) delete panel.dataset.selectedDate;
    renderAttendance();
  });
  document.getElementById("attendanceClassFilter")?.addEventListener("change", renderAttendance);
  document.getElementById("studentClassFilter")?.addEventListener("change", renderStudents);
  document.getElementById("studentStatusFilter")?.addEventListener("change", renderStudents);
  document.getElementById("familyCodeSearch")?.addEventListener("input", renderStudents);
  document.getElementById("smsDateFilter")?.addEventListener("change", renderSmsPreviews);
  document.getElementById("smsClassFilter")?.addEventListener("change", renderSmsPreviews);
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
