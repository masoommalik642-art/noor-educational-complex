const SIM_SMS_LINE = "0325-9982860";
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v3";
const SESSION_STORAGE_KEY = "nec_session_auth_2026_v1";

const SUPABASE_URL = "https://fkkpbavlhldscahzubam.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_fyVfDq_1TpCb--5K_pke3g_WSFaU4CW";
const SUPABASE_TABLE = "school_system_state";
const STATE_ROW_ID = "noor_educational_complex_main";

const ADMIN_CREDENTIALS = { email: "admin@noorschool.edu.pk", password: "NEC@1214" };
const TEACHER_CREDENTIALS = { email: "teacher@noorschool.edu.pk", password: "Teacher@1122" };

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

async function pullFromCloud() {
  try {
    setSyncStatus("Syncing...");
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(STATE_ROW_ID)}&select=payload`,
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
    );
    if (!res.ok) throw new Error(res.status);
    const rows = await res.json();
    if (rows[0]?.payload && !hasLocalMutation) {
      store = { ...store, ...rows[0].payload };
      saveLocal();
      renderAll();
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
    setSyncStatus("Cloud Synced");
  } catch {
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
  document.querySelectorAll(".admin-only").forEach((el) => (el.style.display = admin ? "" : "none"));
}

function showLoginOrApp() {
  const auth = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) || "null");
  currentRole = auth?.role || null;
  document.getElementById("loginScreen")?.classList.toggle("hidden-app", !!currentRole);
  document.getElementById("appRoot")?.classList.toggle("hidden-app", !currentRole);
  if (currentRole) {
    applyRolePermissions();
    renderAll();
    pullFromCloud();
  }
}

function setupAuth() {
  document.getElementById("loginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    const err = document.getElementById("loginError");
    if (email === ADMIN_CREDENTIALS.email && password === ADMIN_CREDENTIALS.password) {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ role: "admin", email }));
      if (err) err.textContent = "";
      showLoginOrApp();
    } else if (email === TEACHER_CREDENTIALS.email && password === TEACHER_CREDENTIALS.password) {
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
    showLoginOrApp();
  });
}

function buildSmsUrl(phone, msg) {
  let d = String(phone || "").replace(/[^\d+]/g, "");
  if (d.startsWith("03") && d.length === 11) d = "+92" + d.slice(1);
  return `sms:${d}?body=${encodeURIComponent(msg)}`;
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
    JSON.stringify({ exportedAt: new Date().toISOString(), data: store }, null, 2),
    "application/json"
  );

window.exportAttendanceCsv = (dateKey = null) => {
  const dates = dateKey ? [dateKey] : Object.keys(store.attendance || {}).sort().reverse();
  const rows = [["Date", "Class", "Roll No", "Family Code", "Student Name", "Father Name", "Guardian Phone", "Status"]];
  dates.forEach((d) => {
    const day = store.attendance[d] || {};
    store.students.forEach((s) =>
      rows.push([
        d,
        getClassLabel(s.classId),
        s.rollNo || "",
        s.familyCode || "",
        s.name || "",
        s.fatherName || "",
        s.guardianPhone || "",
        day[s.id] || "Present"
      ])
    );
  });
  downloadFile(
    `attendance-backup-${dateKey || "all-dates"}.csv`,
    rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"),
    "text/csv"
  );
};

window.restoreBackupJson = async (e) => {
  if (!isAdmin()) return alert("Sirf Admin backup restore kar sakta hai.");
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const payload = parsed.data || parsed;
    store = { ...store, ...payload, updatedAt: new Date().toISOString() };
    renderAll();
    await pushToCloud();
    alert("Backup restore ho gaya.");
  } catch {
    alert("Invalid JSON file.");
  } finally {
    e.target.value = "";
  }
};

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
    const summaryEl = document.getElementById("attendanceSummary");
    if (summaryEl && summaryEl.parentNode === host) {
      summaryEl.insertAdjacentElement("afterend", panel);
    } else {
      host.appendChild(panel);
    }
  }

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <strong>Attendance Backup &amp; Date History</strong>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <select id="historyDateSelect" class="input">${(dates.length ? dates : [activeDate])
          .map((d) => `<option value="${d}" ${d === activeDate ? "selected" : ""}>${d}</option>`)
          .join("")}</select>
        <button type="button" class="btn" onclick="exportAttendanceCsv('${activeDate}')">Date CSV</button>
        <button type="button" class="btn" onclick="exportAttendanceCsv()">All CSV</button>
        <button type="button" class="btn primary" onclick="exportFullBackupJson()">JSON Backup</button>
        <label class="btn admin-only" style="cursor:pointer;margin:0;">Restore JSON
          <input type="file" accept="application/json" style="display:none" onchange="restoreBackupJson(event)">
        </label>
      </div>
    </div>
  `;

  const sel = document.getElementById("historyDateSelect");
  if (sel) {
    sel.onchange = (e) => renderBackupPanel(e.target.value);
  }

  applyRolePermissions();
}

function renderAttendance() {
  const dateInput = document.getElementById("attendanceDate");
  if (dateInput && !dateInput.value) dateInput.value = getTodayIso();
  const dateKey = dateInput?.value || getTodayIso();
  const classFilter = document.getElementById("attendanceClassFilter")?.value || "ALL";
  store.attendance[dateKey] ||= {};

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
            const msg = `Noor Educational Complex: ${s.name} (${getClassLabel(s.classId)}) ${dateKey}: ${st}.`;
            return `<div class="row-card"><div><strong>${s.name}</strong> <span class="status-pill status-${st.toLowerCase()}">${st}</span></div><div class="action-btns"><button type="button" class="btn" onclick="markAtt('${dateKey}','${s.id}','Present')">Present</button><button type="button" class="btn danger" onclick="markAtt('${dateKey}','${s.id}','Absent')">Absent</button><button type="button" class="btn" onclick="markAtt('${dateKey}','${s.id}','Leave')">Leave</button><a class="btn" href="${buildSmsUrl(s.guardianPhone, msg)}">Open Messages</a></div></div>`;
          })
          .join("")
      : "<div class='card'><p>No active students.</p></div>";
  }
}

window.markAtt = async (d, id, st) => {
  store.attendance[d] ||= {};
  store.attendance[d][id] = st;
  renderAttendance();
  await pushToCloud();
};

function renderAll() {
  ["attendanceClassFilter", "studentClassSelect", "studentClassFilter", "smsClassFilter"].forEach((id, i) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML =
      (i !== 1 ? `<option value="ALL">All Classes</option>` : "") +
      store.classes.map((c) => `<option value="${c.id}">${c.name} (${c.section})</option>`).join("");
    if (prev) sel.value = prev;
  });
  renderAttendance();
}

document.addEventListener("DOMContentLoaded", () => {
  setupAuth();
  document.querySelectorAll(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn,.tab-panel").forEach((x) => x.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab)?.classList.add("active");
    })
  );
  document.getElementById("finalizeDayBtn")?.addEventListener("click", async () => {
    await pushToCloud();
    alert("Attendance backup updated.");
  });
  showLoginOrApp();
});
