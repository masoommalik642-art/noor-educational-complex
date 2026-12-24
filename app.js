const SIM_SMS_LINE = "03124869273";
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v3";
const SESSION_STORAGE_KEY = "nec_session_auth_2026_v1";

const SUPABASE_URL = "https://fkkpbavlhldscahzubam.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZra3BiYXZsaGxkc2NhaHp1YmFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MTUwODgsImV4cCI6MjExMjk5MTA4OH0.3J0NpwnBeqhJoDqDqTz73deBOcwzG8TifLARlYOkBEM";
const SUPABASE_TABLE = "school_system_state";
const STATE_ROW_ID = "noor_educational_complex_main";

const ADMIN_CREDENTIALS = { email: "admin@noorschool.edu.pk", password: "NEC@1214" };
const TEACHER_CREDENTIALS = { email: "teacher@noorschool.edu.pk", password: "Teacher@1122" };

let currentRole = null;
let hasLocalMutation = false;
let cloudPollTimer = null;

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

const isAdmin = () => currentRole === "admin";
const getTodayIso = () => new Date().toISOString().split("T")[0];
const getClassLabel = (id) => {
  const c = store.classes.find((x) => x.id === id);
  return c ? `${c.name} ${c.section}` : "Unassigned";
};

function setSyncStatus(t) {
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = t;
}

function saveLocal() {
  store.updatedAt = new Date().toISOString();
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(store));
}

function normalizeCloudPayload(p) {
  return {
    classes: Array.isArray(p.classes) && p.classes.length ? p.classes : store.classes,
    students: Array.isArray(p.students) ? p.students : [],
    attendance: p.attendance && typeof p.attendance === "object" ? p.attendance : {},
    smsPreviews: Array.isArray(p.smsPreviews) ? p.smsPreviews : [],
    updatedAt: p.updatedAt || new Date().toISOString()
  };
}

async function pullFromCloud(force = false) {
  try {
    setSyncStatus("Syncing...");
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(STATE_ROW_ID)}&select=payload`,
      {
        cache: "no-store",
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
      }
    );
    if (!res.ok) throw new Error(res.status);
    const rows = await res.json();
    const p = rows[0]?.payload;
    if (p) {
      const cloudTime = Date.parse(p.updatedAt || 0) || 0;
      const localTime = Date.parse(store.updatedAt || 0) || 0;
      if (force || !hasLocalMutation || cloudTime > localTime) {
        store = normalizeCloudPayload(p);
        hasLocalMutation = false;
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(store));
        renderAll();
      }
    } else if (force) {
      await pushToCloud();
    }
    setSyncStatus("Cloud Synced");
  } catch {
    setSyncStatus("Offline / Local");
  }
}

async function pushToCloud() {
  hasLocalMutation = true;
  saveLocal();
  try {
    setSyncStatus("Saving...");
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify([{ id: STATE_ROW_ID, payload: store }])
    });
    if (!res.ok) throw new Error(res.status);
    hasLocalMutation = false;
    setSyncStatus("Cloud Synced");
  } catch {
    setSyncStatus("Saved Locally");
  }
}

window.syncNowFromCloud = () => pullFromCloud(true);

function startCloudAutoSync() {
  if (cloudPollTimer) clearInterval(cloudPollTimer);
  cloudPollTimer = setInterval(() => {
    if (currentRole && document.visibilityState === "visible") {
      pullFromCloud(false);
    }
  }, 30000);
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
  const auth = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) || "null");
  currentRole = auth?.role || null;
  document.getElementById("loginScreen")?.classList.toggle("hidden-app", !!currentRole);
  document.getElementById("appRoot")?.classList.toggle("hidden-app", !currentRole);
  if (currentRole) {
    applyRolePermissions();
    renderAll();
    pullFromCloud(true);
    startCloudAutoSync();
  } else if (cloudPollTimer) {
    clearInterval(cloudPollTimer);
    cloudPollTimer = null;
  }
}

function setupAuth() {
  document.getElementById("loginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    const err = document.getElementById("loginError");
    if (email === ADMIN_CREDENTIALS.email.toLowerCase() && password === ADMIN_CREDENTIALS.password) {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ role: "admin", email }));
      if (err) err.textContent = "";
      showLoginOrApp();
    } else if (
      email === TEACHER_CREDENTIALS.email.toLowerCase() &&
      password === TEACHER_CREDENTIALS.password
    ) {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ role: "staff", email }));
      if (err) err.textContent = "";
      showLoginOrApp();
    } else if (err) {
      err.textContent = "Invalid email or password.";
    }
  });

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    currentRole = null;
    const pwdEl = document.getElementById("loginPassword");
    if (pwdEl) pwdEl.value = "";
    showLoginOrApp();
  });
}

function setDefaultDates() {
  const adm = document.getElementById("studentAdmissionDate");
  if (adm && !adm.value) adm.value = getTodayIso();
  const att = document.getElementById("attendanceDate");
  if (att && !att.value) att.value = getTodayIso();
  const sms = document.getElementById("smsDateFilter");
  if (sms && !sms.value) sms.value = getTodayIso();
}

function buildSmsMessage(student, status, dateKey) {
  return `Noor Educational Complex: ${student.name} (${getClassLabel(student.classId)}) date ${dateKey} attendance: ${status}.`;
}

function buildSmsUrl(phone, msg) {
  let d = String(phone || "").replace(/[^\d+]/g, "");
  if (d.startsWith("03") && d.length === 11) d = "+92" + d.slice(1);
  return `sms:${d}?body=${encodeURIComponent(msg)}`;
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

function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

window.exportFullBackupJson = () =>
  downloadFile(
    `noor-school-backup-${getTodayIso()}.json`,
    JSON.stringify({ exportedAt: new Date().toISOString(), school: "Noor Educational Complex", data: store }, null, 2),
    "application/json"
  );

window.exportAttendanceCsv = (dateKey = null) => {
  const dates = dateKey ? [dateKey] : Object.keys(store.attendance || {}).sort().reverse();
  const rows = [["Date", "Class", "Roll No", "Family Code", "Student Name", "Father Name", "Guardian Phone", "Status"]];
  dates.forEach((d) => {
    const day = store.attendance[d] || {};
    store.students.forEach((s) => {
      if (day[s.id] || s.status === "Active") {
        rows.push([
          d,
          getClassLabel(s.classId),
          s.rollNo || "",
          s.familyCode || "",
          s.name || "",
          s.fatherName || "",
          s.guardianPhone || "",
          day[s.id] || "Present"
        ]);
      }
    });
  });
  downloadFile(
    `attendance-backup-${dateKey || "all-dates"}.csv`,
    rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"),
    "text/csv;charset=utf-8;"
  );
};

window.restoreBackupJson = async (e) => {
  if (!isAdmin()) return alert("Sirf Admin backup restore kar sakta hai.");
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const payload = parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    if (!Array.isArray(payload.students) || typeof payload.attendance !== "object") {
      return alert("Invalid backup file.");
    }
    if (!confirm("Kya aap is backup file se mojooda records replace karna chahte hain?")) return;
    store = normalizeCloudPayload({ ...payload, updatedAt: new Date().toISOString() });
    renderAll();
    await pushToCloud();
    alert("Backup restore aur cloud sync ho gaya.");
  } catch {
    alert("Backup file parhne mein masla aaya.");
  } finally {
    e.target.value = "";
  }
};

function renderClassSelects() {
  ["attendanceClassFilter", "studentClassSelect", "studentClassFilter", "smsClassFilter"].forEach((id, i) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML =
      (i !== 1 ? `<option value="ALL">All Classes</option>` : "") +
      store.classes.map((c) => `<option value="${c.id}">${c.name} (${c.section})</option>`).join("");
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  });
}

function renderBackupPanel(dateKey) {
  const host = document.getElementById("attendanceTab") || document.getElementById("appRoot");
  if (!host) return;
  const dates = Object.keys(store.attendance || {}).sort().reverse();
  const activeDate = dates.includes(dateKey) ? dateKey : dates[0] || dateKey;

  let panel = document.getElementById("attendanceHistoryPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "attendanceHistoryPanel";
    panel.className = "card";
    panel.style.margin = "14px 0";
    panel.style.borderTop = "4px solid #e0a800";
    const summaryEl = document.getElementById("attendanceSummary");
    if (summaryEl && summaryEl.parentNode === host) {
      summaryEl.insertAdjacentElement("afterend", panel);
    } else {
      host.appendChild(panel);
    }
  }

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div>
        <strong>Attendance Backup &amp; Date History</strong>
        <small style="display:block;color:#475569;">Dates: ${dates.length} | Last Update: ${
          store.updatedAt ? new Date(store.updatedAt).toLocaleString() : "N/A"
        }</small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <select id="historyDateSelect" class="input">${(dates.length ? dates : [activeDate])
          .map((d) => `<option value="${d}" ${d === activeDate ? "selected" : ""}>${d}</option>`)
          .join("")}</select>
        <button type="button" class="btn" onclick="syncNowFromCloud()">Sync Cloud</button>
        <button type="button" class="btn" onclick="exportAttendanceCsv('${activeDate}')">Date CSV</button>
        <button type="button" class="btn" onclick="exportAttendanceCsv()">All CSV</button>
        <button type="button" class="btn primary" onclick="exportFullBackupJson()">Backup</button>
        <label class="btn admin-only" style="cursor:pointer;margin:0;">Restore
          <input type="file" accept="application/json" style="display:none" onchange="restoreBackupJson(event)">
        </label>
      </div>
    </div>
  `;

  const sel = document.getElementById("historyDateSelect");
  if (sel) sel.onchange = (e) => renderBackupPanel(e.target.value);
  applyRolePermissions();
}

function renderAttendanceSummary(dateKey, classFilter) {
  const summaryEl = document.getElementById("attendanceSummary");
  if (!summaryEl) return;

  const dayMap = store.attendance[dateKey] || {};
  const activeAll = store.students.filter((s) => s.status === "Active");
  const leftAllCount = store.students.filter((s) => s.status === "Left").length;
  const activeFiltered = classFilter === "ALL" ? activeAll : activeAll.filter((s) => s.classId === classFilter);

  const presentCount = activeFiltered.filter((s) => (dayMap[s.id] || "Present") === "Present").length;
  const absentCount = activeFiltered.filter((s) => (dayMap[s.id] || "Present") === "Absent").length;
  const leaveCount = activeFiltered.filter((s) => (dayMap[s.id] || "Present") === "Leave").length;

  const perClassCards = store.classes
    .map((c) => {
      const cActive = activeAll.filter((s) => s.classId === c.id);
      const cPresent = cActive.filter((s) => (dayMap[s.id] || "Present") === "Present").length;
      const cAbsent = cActive.filter((s) => (dayMap[s.id] || "Present") === "Absent").length;
      const cLeave = cActive.filter((s) => (dayMap[s.id] || "Present") === "Leave").length;
      const cLeft = store.students.filter((s) => s.classId === c.id && s.status === "Left").length;
      return `<div class="per-class-item"><strong>${c.name} (${c.section})</strong>Active: ${cActive.length} | Present: ${cPresent} | Absent: ${cAbsent} | Leave: ${cLeave} | Left: ${cLeft}</div>`;
    })
    .join("");

  summaryEl.innerHTML = `
    <div class="stat-box"><small>Active Students</small><strong>${activeFiltered.length}</strong></div>
    <div class="stat-box"><small>Present Today</small><strong>${presentCount}</strong></div>
    <div class="stat-box"><small>Absent Today</small><strong>${absentCount}</strong></div>
    <div class="stat-box"><small>Leave Today</small><strong>${leaveCount}</strong></div>
    <div class="stat-box"><small>Left Students (All)</small><strong>${leftAllCount}</strong></div>
    <div class="stat-box" style="grid-column:1/-1;">
      <small>Class-wise Attendance &amp; Left Summary</small>
      <div class="per-class-grid">${perClassCards || "<p>No classes added yet.</p>"}</div>
    </div>
  `;
}

function renderAttendance() {
  const dateInput = document.getElementById("attendanceDate");
  if (dateInput && !dateInput.value) dateInput.value = getTodayIso();
  const dateKey = dateInput?.value || getTodayIso();
  const classFilter = document.getElementById("attendanceClassFilter")?.value || "ALL";
  store.attendance[dateKey] ||= {};

  renderAttendanceSummary(dateKey, classFilter);
  renderBackupPanel(dateKey);

  const active = store.students.filter(
    (s) => s.status === "Active" && (classFilter === "ALL" || s.classId === classFilter)
  );
  const listEl = document.getElementById("attendanceList");
  if (listEl) {
    listEl.innerHTML = active.length
      ? active
          .map((s) => {
            const st = store.attendance[dateKey][s.id] || "Present";
            const msg = buildSmsMessage(s, st, dateKey);
            return `
              <div class="row-card">
                <div>
                  <strong>Roll #${s.rollNo || "-"} — ${s.name}</strong>
                  <span class="status-pill status-${st.toLowerCase()}">${st}</span>
                  <small>(${getClassLabel(s.classId)})</small><br/>
                  <small>Father: ${s.fatherName || "-"} | Family Code: ${s.familyCode || "-"} | Guardian: ${s.guardianPhone || "-"}</small>
                </div>
                <div class="action-btns">
                  <button type="button" class="btn ${st === "Present" ? "primary" : ""}" onclick="markAtt('${dateKey}','${s.id}','Present')">Present</button>
                  <button type="button" class="btn ${st === "Absent" ? "danger" : ""}" onclick="markAtt('${dateKey}','${s.id}','Absent')">Absent</button>
                  <button type="button" class="btn ${st === "Leave" ? "primary" : ""}" onclick="markAtt('${dateKey}','${s.id}','Leave')">Leave</button>
                  <a class="btn" href="${buildSmsUrl(s.guardianPhone, msg)}">Open Messages</a>
                </div>
              </div>
            `;
          })
          .join("")
      : "<div class='card'><p>No active students found for this selection.</p></div>";
  }
}

window.markAtt = async (d, id, st) => {
  store.attendance[d] ||= {};
  store.attendance[d][id] = st;
  const student = store.students.find((s) => s.id === id);
  if (student) setSingleSmsPreviewForStudent(student, st, d);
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
      !familyQuery || String(s.familyCode || "").toLowerCase().includes(familyQuery.toLowerCase());
    return classMatch && famMatch;
  });

  const activeCount = scoped.filter((s) => s.status === "Active").length;
  const leftCount = scoped.filter((s) => s.status === "Left").length;
  const todayKey = document.getElementById("attendanceDate")?.value || getTodayIso();
  const dayMap = store.attendance[todayKey] || {};

  const perClassCards = store.classes
    .map((c) => {
      const cActive = allStudents.filter((s) => s.classId === c.id && s.status === "Active").length;
      const cLeft = allStudents.filter((s) => s.classId === c.id && s.status === "Left").length;
      return `<div class="per-class-item"><strong>${c.name} (${c.section})</strong>Active: ${cActive} | Left: ${cLeft}</div>`;
    })
    .join("");

  const familyRecordsHtml = familyQuery
    ? `
      <div class="stat-box" style="grid-column:1/-1;border-color:#1e3a8a;background:#f8fafc;">
        <small style="color:#1e3a8a;font-size:13px;">Family Code "${familyQuery}" — ${scoped.length} Students (${activeCount} Active, ${leftCount} Left)</small>
        ${
          scoped.length === 0
            ? `<p style="margin:8px 0 0 0;">Is family code ka koi student nahi mila.</p>`
            : scoped
                .map(
                  (s) => `
                  <div style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;margin-top:8px;">
                    <div style="font-size:14px;font-weight:700;color:#0f172a;">Name: ${s.name} | Roll No: ${s.rollNo || "-"} | Family Code: ${s.familyCode || "-"}</div>
                    <div style="font-size:13px;color:#334155;margin-top:4px;">Father: ${s.fatherName || "-"} | Class: ${getClassLabel(s.classId)} | Status: ${s.status} | Today: ${dayMap[s.id] || "Present"}</div>
                    <div style="font-size:13px;color:#475569;margin-top:3px;">Phone: ${s.guardianPhone || "-"} | Admission: ${s.admissionDate || "-"}</div>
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
    <div class="stat-box"><small>Active Students</small><strong>${activeCount}</strong></div>
    <div class="stat-box"><small>Left Students</small><strong>${leftCount}</strong></div>
    <div class="stat-box"><small>Matching Students</small><strong>${scoped.length}</strong></div>
    <div class="stat-box" style="grid-column:1/-1;">
      <small>Class-wise Active &amp; Left Students</small>
      <div class="per-class-grid">${perClassCards || "<p>No classes added yet.</p>"}</div>
    </div>
  `;
}

function renderStudents() {
  const classFilter = document.getElementById("studentClassFilter")?.value || "ALL";
  const statusFilter = document.getElementById("studentStatusFilter")?.value || "Active";
  const familyQuery = (document.getElementById("familyCodeSearch")?.value || "").trim();
  const admin = isAdmin();
  const todayKey = document.getElementById("attendanceDate")?.value || getTodayIso();
  const dayMap = store.attendance[todayKey] || {};

  renderStudentsSummary(classFilter, familyQuery);

  const filtered = store.students.filter((s) => {
    const famMatch =
      !familyQuery || String(s.familyCode || "").toLowerCase().includes(familyQuery.toLowerCase());
    if (familyQuery) return famMatch;
    const classMatch = classFilter === "ALL" || s.classId === classFilter;
    const statusMatch = statusFilter === "All" || s.status === statusFilter;
    return classMatch && statusMatch;
  });

  const listEl = document.getElementById("studentsList");
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = "<div class='card'><p>No students match the selected filter or family code.</p></div>";
    return;
  }

  listEl.innerHTML = filtered
    .map((s) => {
      const actions = admin
        ? `${
            s.status === "Active"
              ? `<button type="button" class="btn" onclick="setStudentStatus('${s.id}','Left')">Mark Left</button>`
              : `<button type="button" class="btn primary" onclick="setStudentStatus('${s.id}','Active')">Re-admit</button>`
          } <button type="button" class="btn danger" onclick="deleteStudent('${s.id}')">Delete</button>`
        : `<span class="muted">Admin only</span>`;

      return `
        <div class="row-card">
          <div>
            <strong>${s.name}</strong> — <span>${s.status}</span> | <small>Today: <strong>${dayMap[s.id] || "Present"}</strong></small><br/>
            <small>Roll No: ${s.rollNo || "-"} | Family Code: ${s.familyCode || "-"} | Class: ${getClassLabel(s.classId)}</small><br/>
            <small>Father: ${s.fatherName || "-"} | Phone: ${s.guardianPhone || "-"} | Admission: ${s.admissionDate || "-"}</small>
          </div>
          <div class="action-btns">${actions}</div>
        </div>
      `;
    })
    .join("");
}

window.setStudentStatus = async (id, nextStatus) => {
  if (!isAdmin()) return alert("Only Admin can mark students Left or Re-admit.");
  const s = store.students.find((x) => x.id === id);
  if (!s) return;
  s.status = nextStatus;
  renderAll();
  await pushToCloud();
};

window.deleteStudent = async (id) => {
  if (!isAdmin()) return alert("Only Admin can delete students.");
  if (!confirm("Permanently delete this student record?")) return;
  store.students = store.students.filter((x) => x.id !== id);
  store.smsPreviews = (store.smsPreviews || []).filter((x) => x.studentId !== id);
  renderAll();
  await pushToCloud();
};

function renderClasses() {
  const admin = isAdmin();
  const listEl = document.getElementById("classesList");
  if (!listEl) return;

  listEl.innerHTML = store.classes
    .map((c) => {
      const cActive = store.students.filter((s) => s.classId === c.id && s.status === "Active").length;
      const cLeft = store.students.filter((s) => s.classId === c.id && s.status === "Left").length;
      return `
        <div class="row-card">
          <div>
            <strong>${c.name}</strong> — Section ${c.section}<br/>
            <small>Active Students: <strong>${cActive}</strong> | Left Students: <strong>${cLeft}</strong></small>
          </div>
          <div>${
            admin
              ? `<button type="button" class="btn danger" onclick="deleteClass('${c.id}')">Remove</button>`
              : `<span class="muted">Admin only</span>`
          }</div>
        </div>
      `;
    })
    .join("");
}

window.deleteClass = async (id) => {
  if (!isAdmin()) return alert("Only Admin can remove classes.");
  if (!confirm("Remove this class?")) return;
  store.classes = store.classes.filter((x) => x.id !== id);
  renderAll();
  await pushToCloud();
};

function renderSmsPreviews() {
  const listEl = document.getElementById("smsList");
  if (!listEl) return;
  const dateFilter = document.getElementById("smsDateFilter")?.value || "";
  const classFilter = document.getElementById("smsClassFilter")?.value || "ALL";

  const items = (store.smsPreviews || []).filter((item) => {
    const dMatch = !dateFilter || item.date === dateFilter;
    const cMatch = classFilter === "ALL" || item.classId === classFilter;
    return dMatch && cMatch;
  });

  if (items.length === 0) {
    listEl.innerHTML = "<div class='card'><p>No SMS previews found for this date/class filter.</p></div>";
    return;
  }

  const rowsHtml = items
    .map((item) => {
      const s = store.students.find((x) => x.id === item.studentId);
      const familyLabel = s ? `${s.familyCode || "-"} / ${s.fatherName || s.name}` : item.studentName;
      return `
        <tr>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${item.date}</td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;">${familyLabel}</td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${item.phone}</td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;">
            <details><summary style="cursor:pointer;">View message</summary><div style="margin-top:6px;font-size:13px;">${item.message}</div></details>
          </td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;">
            <a href="${buildSmsUrl(item.phone, item.message)}" style="display:inline-block;background:#15803d;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none;font-weight:600;white-space:nowrap;">Open Messages</a>
          </td>
          <td style="padding:10px;border-bottom:1px solid #e2e8f0;"><span class="status-pill" style="background:#e2e8f0;color:#334155;">Preview only</span></td>
        </tr>
      `;
    })
    .join("");

  listEl.innerHTML = `
    <div class="card" style="overflow-x:auto;">
      <p style="margin-top:0;font-size:13px;color:#475569;">Sender line: ${SIM_SMS_LINE}. Tap <strong>Open Messages</strong> to review and send.</p>
      <table style="width:100%;border-collapse:collapse;text-align:left;font-size:14px;">
        <thead>
          <tr style="background:#f8fafc;border-bottom:2px solid #cbd5e1;">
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
    if (!isAdmin()) return alert("Only Admin can add students.");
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
    if (!isAdmin()) return alert("Only Admin can add classes.");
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
    const dateKey = document.getElementById("attendanceDate")?.value || getTodayIso();
    const classFilter = document.getElementById("attendanceClassFilter")?.value || "ALL";
    const dayRecords = store.attendance[dateKey] || {};
    const active = store.students.filter(
      (s) => s.status === "Active" && (classFilter === "ALL" || s.classId === classFilter)
    );
    active.forEach((s) => setSingleSmsPreviewForStudent(s, dayRecords[s.id] || "Present", dateKey));
    const smsDateEl = document.getElementById("smsDateFilter");
    if (smsDateEl) smsDateEl.value = dateKey;
    renderSmsPreviews();
    await pushToCloud();
    alert("Attendance finalized, backup updated, and SMS previews refreshed.");
  });

  document.getElementById("clearSmsBtn")?.addEventListener("click", async () => {
    if (!isAdmin()) return alert("Only Admin can clear SMS log.");
    store.smsPreviews = [];
    renderSmsPreviews();
    await pushToCloud();
  });

  document.getElementById("clearFamilyFilterBtn")?.addEventListener("click", () => {
    const input = document.getElementById("familyCodeSearch");
    if (input) input.value = "";
    renderStudents();
  });

  document.getElementById("attendanceDate")?.addEventListener("change", renderAttendance);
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

document.addEventListener("visibilitychange", () => {
  if (currentRole && document.visibilityState === "visible") {
    pullFromCloud(false);
  }
});

document.addEventListener("DOMContentLoaded", () => {
  setupAuth();
  document.querySelectorAll(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn,.tab-panel").forEach((x) => x.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab)?.classList.add("active");
    })
  );
  setupForms();
  showLoginOrApp();
});
