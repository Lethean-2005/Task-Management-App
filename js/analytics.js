import { db, auth } from "./firebase-config.js";
import { ref, get } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { t } from "./i18n.js";

// ===== Sidebar toggle (same pattern as every other page) =====
const menuToggle = document.getElementById("menuToggle");
const sidebar = document.getElementById("sidebar");
const mainContent = document.getElementById("mainContent");

function applyMenuState(isCollapsed) {
  sidebar.classList.toggle("collapsed", isCollapsed);
  mainContent.classList.toggle("expanded", isCollapsed);
  const icon = menuToggle.querySelector("i");
  icon.classList.toggle("ti-x", isCollapsed);
  icon.classList.toggle("ti-menu-2", !isCollapsed);
}

document.addEventListener("DOMContentLoaded", () => {
  const isMenuCollapsed = JSON.parse(localStorage.getItem("menuCollapsed")) || false;
  applyMenuState(isMenuCollapsed);
  menuToggle.addEventListener("click", () => {
    const isCollapsed = !sidebar.classList.contains("collapsed");
    localStorage.setItem("menuCollapsed", isCollapsed);
    applyMenuState(isCollapsed);
  });
});

// ===== Date helpers =====
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function parseIso(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// ===== State =====
let allProjects = [];
let allTasks = [];
let currentHeatmapRange = "month";
let currentRangeFilter = "month";
let statusChartInstance = null;
const sparklineInstances = {};

// ===== Firebase load (same get()-fan-out pattern as dashbord.js) =====
async function loadData() {
  const projectsSnap = await get(ref(db, "projects"));
  if (!projectsSnap.exists()) {
    allProjects = [];
    allTasks = [];
    renderAll();
    return;
  }

  const projectsData = projectsSnap.val();
  allProjects = Object.entries(projectsData).map(([id, project]) => ({ id, ...project }));

  const taskFetches = allProjects.map((project) =>
    get(ref(db, `projects/${project.id}/tasks`)).then((snap) => {
      if (!snap.exists()) return [];
      const tasksData = snap.val();
      return Object.entries(tasksData).map(([taskId, task]) => ({
        id: taskId,
        projectId: project.id,
        projectName: project.name || "Untitled project",
        ...task,
      }));
    })
  );

  const taskLists = await Promise.all(taskFetches);
  allTasks = taskLists.flat();
  renderAll();
}

function renderAll() {
  renderStats();
  renderHeatmap();
  renderStatusChart();
  renderTable();
}

// ===== Range filter (header "This Week / This Month / ..." select) =====
function isWithinRange(dueDate, range) {
  const d = parseIso(dueDate);
  if (!d) return range === "all";
  if (range === "all") return true;
  const now = startOfToday();
  if (range === "week") {
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    return d >= weekAgo;
  }
  if (range === "month") {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  if (range === "year") {
    return d.getFullYear() === now.getFullYear();
  }
  return true;
}

function filteredTasks() {
  return allTasks.filter((t) => isWithinRange(t.dueDate, currentRangeFilter));
}

// ===== Stat cards =====
function rollingMonthBuckets(items, predicate, monthsBack = 6) {
  const now = new Date();
  const buckets = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ year: d.getFullYear(), month: d.getMonth(), count: 0 });
  }
  items.forEach((item) => {
    if (predicate && !predicate(item)) return;
    const d = parseIso(item.dueDate);
    if (!d) return;
    const bucket = buckets.find((b) => b.year === d.getFullYear() && b.month === d.getMonth());
    if (bucket) bucket.count++;
  });
  return buckets.map((b) => b.count);
}

function rollingCompletionRateBuckets(monthsBack = 6) {
  const now = new Date();
  const buckets = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ year: d.getFullYear(), month: d.getMonth(), total: 0, done: 0 });
  }
  allTasks.forEach((task) => {
    const d = parseIso(task.dueDate);
    if (!d) return;
    const bucket = buckets.find((b) => b.year === d.getFullYear() && b.month === d.getMonth());
    if (!bucket) return;
    bucket.total++;
    if (task.category === "Complete") bucket.done++;
  });
  return buckets.map((b) => (b.total ? Math.round((b.done / b.total) * 100) : 0));
}

function renderSparkline(canvasId, data, color) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof Chart === "undefined") return;
  if (sparklineInstances[canvasId]) sparklineInstances[canvasId].destroy();
  sparklineInstances[canvasId] = new Chart(canvas, {
    type: "line",
    data: {
      labels: data.map((_, i) => i),
      datasets: [{ data, borderColor: color, borderWidth: 2, pointRadius: 0, tension: 0.35, fill: false }],
    },
    options: {
      responsive: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: { display: false }, y: { display: false } },
    },
  });
}

function renderStats() {
  const tasks = filteredTasks();
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.category === "Complete").length;
  const activeProjects = allProjects.filter((p) => p.status !== "Completed").length;
  const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

  document.getElementById("statTotalTasks").textContent = totalTasks;
  document.getElementById("statCompletedTasks").textContent = completedTasks;
  document.getElementById("statActiveProjects").textContent = activeProjects;
  document.getElementById("statCompletionRate").textContent = `${completionRate}%`;

  const now = startOfToday();
  const in7Days = new Date(now);
  in7Days.setDate(now.getDate() + 7);
  const dueSoon = allTasks.filter((t) => {
    const d = parseIso(t.dueDate);
    return d && d >= now && d <= in7Days && t.category !== "Complete";
  }).length;
  const overdue = allTasks.filter((t) => {
    const d = parseIso(t.dueDate);
    return d && d < now && t.category !== "Complete";
  }).length;

  document.getElementById("statTotalTasksCaption").textContent = `${dueSoon} due in the next 7 days`;
  document.getElementById("statCompletedTasksCaption").textContent = totalTasks
    ? `${completedTasks} of ${totalTasks} in range`
    : "No tasks yet";
  document.getElementById("statActiveProjectsCaption").textContent = `${allProjects.length} project${allProjects.length === 1 ? "" : "s"} total`;
  document.getElementById("statCompletionRateCaption").textContent = overdue ? `${overdue} overdue` : "Nothing overdue";

  renderSparkline("sparkTotalTasks", rollingMonthBuckets(allTasks, null), "#9C6CFE");
  renderSparkline("sparkCompletedTasks", rollingMonthBuckets(allTasks, (t) => t.category === "Complete"), "#16a34a");
  renderSparkline("sparkActiveProjects", rollingMonthBuckets(allProjects, (p) => p.status !== "Completed"), "#3b82f6");
  renderSparkline("sparkCompletionRate", rollingCompletionRateBuckets(), "#f59e0b");
}

// ===== Task Activity heatmap =====
function getHeatmapBuckets(range) {
  const now = new Date();

  if (range === "year") {
    const years = [];
    for (let i = 4; i >= 0; i--) years.push(now.getFullYear() - i);
    return years.map((year) => {
      const inYear = allTasks.filter((t) => {
        const d = parseIso(t.dueDate);
        return d && d.getFullYear() === year;
      });
      return {
        label: String(year),
        newCount: inYear.filter((t) => t.category !== "Complete").length,
        doneCount: inYear.filter((t) => t.category === "Complete").length,
      };
    });
  }

  if (range === "week") {
    const weeks = [];
    for (let i = 11; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(now.getDate() - 7 * i);
      end.setHours(23, 59, 59, 999);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      weeks.push({ start, end, label: `${start.getMonth() + 1}/${start.getDate()}` });
    }
    return weeks.map((w) => {
      const inWeek = allTasks.filter((t) => {
        const d = parseIso(t.dueDate);
        return d && d >= w.start && d <= w.end;
      });
      return {
        label: w.label,
        newCount: inWeek.filter((t) => t.category !== "Complete").length,
        doneCount: inWeek.filter((t) => t.category === "Complete").length,
      };
    });
  }

  // month: the 12 months of the current year
  return MONTH_LABELS.map((label, i) => {
    const inMonth = allTasks.filter((t) => {
      const d = parseIso(t.dueDate);
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === i;
    });
    return {
      label,
      newCount: inMonth.filter((t) => t.category !== "Complete").length,
      doneCount: inMonth.filter((t) => t.category === "Complete").length,
    };
  });
}

const heatmapTooltip = document.getElementById("heatmapTooltip");

function showHeatmapTooltip(e, bucket) {
  heatmapTooltip.innerHTML = `<strong>${bucket.label}</strong>New tasks: ${bucket.newCount}<br>Completed: ${bucket.doneCount}`;
  heatmapTooltip.classList.add("open");
  positionHeatmapTooltip(e);
}

function positionHeatmapTooltip(e) {
  heatmapTooltip.style.left = `${e.clientX + 14}px`;
  heatmapTooltip.style.top = `${e.clientY - 10}px`;
}

function hideHeatmapTooltip() {
  heatmapTooltip.classList.remove("open");
}

function renderHeatmap() {
  const buckets = getHeatmapBuckets(currentHeatmapRange);
  const maxCount = Math.max(1, ...buckets.map((b) => b.newCount + b.doneCount));
  const maxBlocks = 10;
  const heatmapEl = document.getElementById("taskHeatmap");
  heatmapEl.innerHTML = "";
  let total = 0;

  buckets.forEach((bucket) => {
    const bucketTotal = bucket.newCount + bucket.doneCount;
    total += bucketTotal;

    const filledBlocks = Math.round((bucketTotal / maxCount) * maxBlocks);
    const doneBlocks = bucketTotal ? Math.round((bucket.doneCount / bucketTotal) * filledBlocks) : 0;
    const newBlocks = filledBlocks - doneBlocks;
    const emptyBlocks = maxBlocks - filledBlocks;

    const col = document.createElement("div");
    col.className = "analytics-heatmap-col";

    for (let i = 0; i < emptyBlocks; i++) {
      const block = document.createElement("div");
      block.className = "analytics-heatmap-block";
      col.appendChild(block);
    }
    for (let i = 0; i < doneBlocks; i++) {
      const block = document.createElement("div");
      block.className = "analytics-heatmap-block filled done";
      col.appendChild(block);
    }
    for (let i = 0; i < newBlocks; i++) {
      const block = document.createElement("div");
      block.className = "analytics-heatmap-block filled";
      col.appendChild(block);
    }

    const labelEl = document.createElement("div");
    labelEl.className = "analytics-heatmap-col-label";
    labelEl.textContent = bucket.label;
    col.appendChild(labelEl);

    col.addEventListener("mouseenter", (e) => showHeatmapTooltip(e, bucket));
    col.addEventListener("mousemove", positionHeatmapTooltip);
    col.addEventListener("mouseleave", hideHeatmapTooltip);

    heatmapEl.appendChild(col);
  });

  document.getElementById("heatmapTotal").textContent = total;
}

document.querySelectorAll(".analytics-range-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".analytics-range-tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentHeatmapRange = btn.dataset.range;
    renderHeatmap();
  });
});

// ===== Tasks by Status bar chart =====
function renderStatusChart() {
  const canvas = document.getElementById("statusBarChart");
  if (!canvas || typeof Chart === "undefined") return;

  const statuses = ["Todo", "In Progress", "Stuck", "Complete"];
  const counts = statuses.map((s) => allTasks.filter((t) => t.category === s).length);
  const colors = ["#9ca3af", "#3b82f6", "#ef4444", "#16a34a"];

  if (statusChartInstance) statusChartInstance.destroy();
  statusChartInstance = new Chart(canvas, {
    type: "bar",
    data: {
      labels: statuses,
      datasets: [{ data: counts, backgroundColor: colors, borderRadius: 6, maxBarThickness: 36 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { precision: 0 } },
        x: { grid: { display: false } },
      },
    },
  });

  const dates = allTasks.map((t) => parseIso(t.dueDate)).filter(Boolean);
  const rangeLabel = document.getElementById("statusBreakdownRange");
  if (dates.length) {
    const min = new Date(Math.min(...dates));
    const max = new Date(Math.max(...dates));
    const fmt = (d) => `${MONTH_LABELS[d.getMonth()]} ${d.getDate()}`;
    rangeLabel.textContent = `${fmt(min)} - ${fmt(max)}`;
  } else {
    rangeLabel.textContent = "No tasks yet";
  }
}

// ===== Get insight (rule-based summary of the real data, not an external AI call) =====
document.getElementById("getInsightBtn").addEventListener("click", () => {
  const insightEl = document.getElementById("insightText");
  const now = startOfToday();

  const overdue = allTasks.filter((t) => {
    const d = parseIso(t.dueDate);
    return d && d < now && t.category !== "Complete";
  });

  const categoryCounts = {};
  allTasks.forEach((t) => {
    categoryCounts[t.category] = (categoryCounts[t.category] || 0) + 1;
  });
  const busiestCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0];

  const lines = [];
  if (overdue.length) {
    lines.push(`You have <strong>${overdue.length}</strong> overdue task${overdue.length === 1 ? "" : "s"} that need attention.`);
  } else {
    lines.push("Nothing is overdue right now — nice work staying on top of things.");
  }
  if (busiestCategory) {
    lines.push(`Most tasks are currently in <strong>${busiestCategory[0]}</strong> (${busiestCategory[1]}).`);
  }
  if (allProjects.length) {
    const stalled = allProjects.filter((p) => p.status === "Not Started").length;
    if (stalled) lines.push(`${stalled} project${stalled === 1 ? "" : "s"} ${stalled === 1 ? "hasn't" : "haven't"} been started yet.`);
  }

  insightEl.innerHTML = lines.join(" ");
  insightEl.style.display = "block";
});

// ===== Upcoming tasks table =====
function statusPillClass(category) {
  if (category === "In Progress") return "status-inprogress";
  if (category === "Stuck") return "status-stuck";
  if (category === "Complete") return "status-complete";
  return "status-todo";
}

function priorityPillClass(priority) {
  const p = (priority || "medium").toLowerCase();
  return `priority-${p}`;
}

let tableSearchTerm = "";

function renderTable() {
  const tbody = document.getElementById("tasksTableBody");
  const emptyEl = document.getElementById("tasksTableEmpty");

  const upcoming = allTasks
    .filter((t) => t.category !== "Complete")
    .filter((t) => !tableSearchTerm || (t.name || "").toLowerCase().includes(tableSearchTerm) || (t.projectName || "").toLowerCase().includes(tableSearchTerm))
    .sort((a, b) => {
      const da = parseIso(a.dueDate);
      const db_ = parseIso(b.dueDate);
      if (!da && !db_) return 0;
      if (!da) return 1;
      if (!db_) return -1;
      return da - db_;
    })
    .slice(0, 8);

  tbody.innerHTML = "";
  emptyEl.style.display = upcoming.length ? "none" : "block";

  const now = startOfToday();

  upcoming.forEach((task) => {
    const d = parseIso(task.dueDate);
    const overdue = d && d < now;
    const dueLabel = d ? `${MONTH_LABELS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : "No due date";

    const row = document.createElement("tr");
    row.innerHTML = `
      <td class="analytics-table-task-name">${task.name || "Untitled task"}</td>
      <td>${task.projectName}</td>
      <td><span class="analytics-table-status-pill ${statusPillClass(task.category)}">${task.category || "Todo"}</span></td>
      <td><span class="analytics-table-priority-pill ${priorityPillClass(task.priority)}">${task.priority || "Medium"}</span></td>
      <td class="analytics-table-due${overdue ? " overdue" : ""}">${dueLabel}</td>
      <td><a class="analytics-table-open-btn" href="project.html?viewProject=${task.projectId}" title="Open project"><i class="ti ti-arrow-up-right"></i></a></td>
    `;
    tbody.appendChild(row);
  });
}

document.getElementById("taskSearchInput").addEventListener("input", (e) => {
  tableSearchTerm = e.target.value.trim().toLowerCase();
  renderTable();
});

// ===== Header range select =====
document.getElementById("analyticsRangeSelect").addEventListener("change", (e) => {
  currentRangeFilter = e.target.value;
  renderStats();
});

// ===== Export CSV (real client-side export of the currently visible task set) =====
document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const rows = [["Task", "Project", "Status", "Priority", "Due Date"]];
  filteredTasks().forEach((t) => {
    rows.push([t.name || "", t.projectName || "", t.category || "", t.priority || "", t.dueDate || ""]);
  });
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tasks-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

// ===== Header date label + welcome name =====
const today = new Date();
document.getElementById("analyticsDateLabel").textContent = today.toLocaleDateString(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

onAuthStateChanged(auth, (user) => {
  if (!user) return;
  const firstName = (user.displayName || "").split(" ")[0] || "";
  document.getElementById("analyticsWelcome").textContent = `${t("analytics.welcomeBack")}${firstName ? ", " + firstName : ""}`;
});

loadData();
