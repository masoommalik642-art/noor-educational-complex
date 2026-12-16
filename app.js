const SIM_SMS_LINE = "0325-9982860"; // Backend SIM identifier (screen par show nahi hoga)
const DB_STORAGE_KEY = "nec_classes_attendance_2026_v1";

let store = JSON.parse(localStorage.getItem(DB_STORAGE_KEY)) || {
  classes: [
    { id: "c1", name: "Nursery", section: "A" },
    { id: "c2", name: "Prep", section: "A" },
    { id: "c3", name: "Class 1", section: "A" }
  ],
  students: [],
  attendance: {}, // { "YYYY-MM-DD": { studentId: "Present" | "Absent" } }
  smsPreviews: []
};

function getTodayIso() {
  return new Date().toISOString().split("T")[0];
}

function saveStore() {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(store));
  renderAll();
}

// Sirf SIM SMS trigger karega (WhatsApp bilkul nahi)
function triggerSimSms(phone, message) {
  const digits = (phone || "").replace(/[^0-9+]/g, "");
  window.location.href = `sms:${digits}?body=${encodeURIComponent(message)}`;
}

// Date setup
const attDateInput = document.getElementById("attDateInput");
if (attDateInput && !attDateInput.value) {
  attDateInput.value = getTodayIso();
}
const overviewSub = document.getElementById("overviewSubtext");
if (overviewSub) {
  overviewSub.textContent = `Today's school attendance overview · ${getTodayIso()}`;
}

// Tabs navigation
const navLinks = document.querySelectorAll(".nav-link");
const tabPanels = document.querySelectorAll(".tab-panel");

function openTab(tabName) {
  navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("data-tab") === tabName));
  tabPanels.forEach((p) => p.classList.toggle("active", p.id === tabName));
}

navLinks.forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    openTab(a.getAttribute("data-tab"));
  });
});

// Add Class / Section
document.getElementById("addClassForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const cName = document.getElementById("classNameInput").value.trim();
  const secName = document.getElementById("sectionNameInput").value.trim();
  if (!cName || !secName) return;

  store.classes.push({
    id: Date.now().toString(),
    name: cName,
    section: secName
  });
  e.target.reset();
  saveStore();
});

function deleteClass(classId) {
  store.classes = store.classes.filter((c) => c.id !== classId);
  saveStore();
}

// Add Student
document.getElementById("addStudentForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const classLabel = document.getElementById("stuClassSelect").value;
  if (!classLabel) return;

  const famVal = document.getElementById("stuFamilyCode").value.trim();
  store.students.push({
    id: Date.now().toString(),
    roll: document.getElementById("stuRoll").value.trim(),
    familyCode: famVal || "-",
    name: document.getElementById("stuName").value.trim(),
    father: document.getElementById("stuFather").value.trim(),
    classLabel: classLabel,
    phone: document.getElementById("stuPhone").value.trim(),
    status: "active"
  });
  e.target.reset();
  saveStore();
});

function setStudentStatus(studentId, newStatus) {
  const st = store.students.find((s) => s.id === studentId);
  if (!st) return;
  st.status = newStatus;
  saveStore();
}

function deleteStudent(studentId) {
  store.students = store.students.filter((s) => s.id !== studentId);
  saveStore();
}

// Load Students in Daily Attendance
let currentlyLoadedClass = "";
let currentlyLoadedDate = getTodayIso();

function renderLoadedAttendanceList() {
  const dateVal = attDateInput.value || getTodayIso();
  const classVal = currentlyLoadedClass || document.getElementById("attClassSelect").value;
  const heading = document.getElementById("markStudentsHeading");
  const area = document.getElementById("markStudentsArea");

  const matching = store.students.filter(
    (s) => s.status === "active" && s.classLabel === classVal
  );

  heading.textContent = `Mark Students · ${matching.length} students`;

  if (!matching.length) {
    area.innerHTML = `<p style="font-size:13px;color:#64748b;">No students in this class yet. Add students first.</p>`;
    return;
  }

  const dayMap = store.attendance[dateVal] || {};
  area.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Roll No</th>
            <th>Family Code</th>
            <th>Student Name</th>
            <th>Parent SMS</th>
            <th>Status</th>
            <th>Mark</th>
          </tr>
        </thead>
        <tbody>
          ${matching.map((s) => {
            const st = dayMap[s.id] || "Pending";
            return `
              <tr>
                <td>${s.roll}</td>
                <td>${s.familyCode}</td>
                <td><strong>${s.name}</strong></td>
                <td>${s.phone}</td>
                <td><strong>${st}</strong></td>
                <td class="action-cell">
                  <button type="button" class="btn-sm btn-present" onclick="saveStudentAttendance('${dateVal}','${s.id}','Present')">Present</button>
                  <button type="button" class="btn-sm btn-absent" onclick="saveStudentAttendance('${dateVal}','${s.id}','Absent')">Absent</button>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function saveStudentAttendance(dateVal, studentId, statusVal) {
  if (!store.attendance[dateVal]) store.attendance[dateVal] = {};
  store.attendance[dateVal][studentId] = statusVal;
  saveStore();
  renderLoadedAttendanceList();
}

document.getElementById("loadStudentsBtn").addEventListener("click", () => {
  currentlyLoadedDate = attDateInput.value || getTodayIso();
  currentlyLoadedClass = document.getElementById("attClassSelect").value;
  renderLoadedAttendanceList();
});

// Finalize Day & Create Family SIM SMS Previews
document.getElementById("finalizeDayBtn").addEventListener("click", () => {
  const dateVal = attDateInput.value || getTodayIso();
  const dayMap = store.attendance[dateVal] || {};
  const active = store.students.filter((s) => s.status === "active");

  if (!active.length) {
    alert("Koi active student maujood nahi hai.");
    return;
  }

  const created = [];
  active.forEach((s) => {
    const statusVal = dayMap[s.id] || "Pending";
    const msg = `Noor Educational Complex: ${s.name} (${s.classLabel}) date ${dateVal} attendance: ${statusVal}.`;
    created.push({
      id: `${Date.now()}_${s.id}`,
      date: dateVal,
      familyOrName: s.familyCode !== "-" ? `${s.familyCode} (${s.name})` : s.name,
      phone: s.phone,
      message: msg
    });
  });

  store.smsPreviews = [...created, ...store.smsPreviews];
  saveStore();
  openTab("sms-previews");
});

document.getElementById("logoutBtn").addEventListener("click", (e) => {
  e.preventDefault();
  openTab("dashboard");
});

function renderAll() {
  const activeStudents = store.students.filter((s) => s.status === "active");
  const leftStudents = store.students.filter((s) => s.status === "left");
  const todayMap = store.attendance[getTodayIso()] || {};

  let presentCount = 0;
  let absentCount = 0;
  activeStudents.forEach((s) => {
    if (todayMap[s.id] === "Present") presentCount++;
    if (todayMap[s.id] === "Absent") absentCount++;
  });

  // Dashboard counts
  document.getElementById("countTotalStudents").textContent = activeStudents.length;
  document.getElementById("countPresent").textContent = presentCount;
  document.getElementById("countAbsent").textContent = absentCount;
  document.getElementById("countLeft").textContent = leftStudents.length;

  // Class dropdowns (Students tab + Daily Attendance tab)
  const stuClassSelect = document.getElementById("stuClassSelect");
  const attClassSelect = document.getElementById("attClassSelect");
  const prevAttVal = attClassSelect.value;

  const classOptionsHtml = store.classes.map((c) => {
    const label = `${c.name} ${c.section}`;
    return `<option value="${label}">${label}</option>`;
  }).join("");

  stuClassSelect.innerHTML = `<option value="">Select Class / Section</option>${classOptionsHtml}`;
  attClassSelect.innerHTML = classOptionsHtml || `<option value="">No Class Added</option>`;
  if (prevAttVal && Array.from(attClassSelect.options).some((o) => o.value === prevAttVal)) {
    attClassSelect.value = prevAttVal;
  }
  if (!currentlyLoadedClass && attClassSelect.value) {
    currentlyLoadedClass = attClassSelect.value;
  }

  // Available Classes Table
  document.getElementById("availableClassesTbody").innerHTML = store.classes.length
    ? store.classes.map((c) => {
      const fullLabel = `${c.name} ${c.section}`;
      const countInClass = activeStudents.filter((s) => s.classLabel === fullLabel).length;
      return `
        <tr>
          <td>${c.name}</td>
          <td>${c.section}</td>
          <td>${countInClass}</td>
          <td><button type="button" class="btn-danger" onclick="deleteClass('${c.id}')">Delete</button></td>
        </tr>
      `;
    }).join("")
    : `<tr><td colspan="4">Koi class add nahi hui.</td></tr>`;

  // Active Students Table
  document.getElementById("activeStudentsTbody").innerHTML = activeStudents.length
    ? activeStudents.map((s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${s.roll}</td>
        <td>${s.familyCode}</td>
        <td><strong>${s.name}</strong></td>
        <td>${s.father}</td>
        <td>${s.classLabel}</td>
        <td>${s.phone}</td>
        <td class="action-cell">
          <button type="button" class="btn-secondary btn-sm" onclick="setStudentStatus('${s.id}','left')">Left</button>
          <button type="button" class="btn-danger" onclick="deleteStudent('${s.id}')">Delete</button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="8">Koi active student nahi hai.</td></tr>`;

  // Left Students Table
  document.getElementById("leftStudentsTbody").innerHTML = leftStudents.length
    ? leftStudents.map((s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${s.roll}</td>
        <td>${s.familyCode}</td>
        <td><strong>${s.name}</strong></td>
        <td>${s.father}</td>
        <td>${s.classLabel}</td>
        <td>${s.phone}</td>
        <td class="action-cell">
          <button type="button" class="btn-primary btn-sm" onclick="setStudentStatus('${s.id}','active')">Re-Admit</button>
          <button type="button" class="btn-danger" onclick="deleteStudent('${s.id}')">Delete</button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="8">Koi left student nahi hai.</td></tr>`;

  // SMS Previews Table (SIM only)
  document.getElementById("smsPreviewsTbody").innerHTML = store.smsPreviews.length
    ? store.smsPreviews.map((item) => `
      <tr>
        <td>${item.date}</td>
        <td><strong>${item.familyOrName}</strong></td>
        <td>${item.phone}</td>
        <td>${item.message}</td>
        <td><button type="button" class="btn-sm btn-sms" onclick="triggerSimSms('${item.phone}','${item.message.replace(/'/g, "\\'")}')">Send SIM SMS</button></td>
      </tr>
    `).join("")
    : `<tr><td colspan="5">Abhi koi SMS preview nahi bana. Daily Attendance mein Finalize Day dabayein.</td></tr>`;

  // Reports Box
  document.getElementById("reportBox").innerHTML = `
    <h3>Noor Educational Complex — Summary (${getTodayIso()})</h3>
    <p style="margin-top:8px;line-height:1.7;">
      Total Active Students: <strong>${activeStudents.length}</strong><br/>
      Present Today: <strong>${presentCount}</strong><br/>
      Absent Today: <strong>${absentCount}</strong><br/>
      Left Students: <strong>${leftStudents.length}</strong><br/>
      Total Classes/Sections: <strong>${store.classes.length}</strong>
    </p>
  `;

  renderLoadedAttendanceList();
}

renderAll();