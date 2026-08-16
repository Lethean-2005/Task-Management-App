import { db } from "./firebase-config.js";
import { ref, onValue, update } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { t } from "./i18n.js";

// Sidebar toggle
const menuToggle = document.getElementById('menuToggle');
const sidebar = document.getElementById('sidebar');
const mainContent = document.getElementById('mainContent');
const menuItems = document.querySelectorAll('.sidebar .menu li a');

menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');

    const icon = menuToggle.querySelector('i');
    if (sidebar.classList.contains('collapsed')) {
        icon.classList.remove('ti-menu-2');
        icon.classList.add('ti-x');
    } else {
        icon.classList.remove('ti-x');
        icon.classList.add('ti-menu-2');
    }
});

menuItems.forEach(item => {
    item.addEventListener('click', () => {
        menuItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');
    });
});

// ===== Pending tasks (all projects, category != Complete) =====

function priorityClass(priority) {
    const p = (priority || '').toLowerCase();
    if (p === 'high') return 'priority-high';
    if (p === 'medium') return 'priority-medium';
    if (p === 'low') return 'priority-low';
    return '';
}

function categoryClass(category) {
    const c = (category || '').toLowerCase();
    if (c === 'in progress') return 'in-progress';
    if (c === 'stuck') return 'stuck';
    if (c === 'complete') return 'complete';
    return 'not-started';
}

function isOverdue(dueDate) {
    if (!dueDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    return due < today;
}

function formatDueDate(dueDate) {
    if (!dueDate) return t('common.noDueDate');
    const due = new Date(dueDate);
    return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function priorityLabel(priority) {
    const p = (priority || 'medium').toLowerCase();
    if (p === 'high') return t('dashboard.priorityHigh');
    if (p === 'low') return t('dashboard.priorityLow');
    return t('dashboard.priorityMedium');
}

function categoryLabel(category) {
    const cls = categoryClass(category);
    if (cls === 'in-progress') return t('pending.inProgress');
    if (cls === 'stuck') return t('pending.stuckCategory');
    if (cls === 'complete') return t('project.statusCompleted');
    return t('pending.notStarted');
}

let allPendingTasks = [];

function renderStats(tasks) {
    document.getElementById('statPendingTotal').textContent = String(tasks.length);
    document.getElementById('statNotStarted').textContent = String(tasks.filter((t) => categoryClass(t.category) === 'not-started').length);
    document.getElementById('statInProgressCount').textContent = String(tasks.filter((t) => categoryClass(t.category) === 'in-progress').length);
    document.getElementById('statStuck').textContent = String(tasks.filter((t) => categoryClass(t.category) === 'stuck').length);
}

function renderTaskCard(task) {
    const overdue = isOverdue(task.dueDate);
    return `
        <div class="pending-task-card">
            <div class="pending-task-top">
                <span class="kanban-card-priority ${priorityClass(task.priority)}"><span class="dot"></span>${priorityLabel(task.priority)}</span>
                <span class="pending-task-category cat-${categoryClass(task.category)}">${categoryLabel(task.category)}</span>
            </div>
            <div class="pending-task-title">${task.name}</div>
            <a class="pending-task-project" href="project.html?viewProject=${task.projectId}"><i class="ti ti-briefcase"></i> ${task.projectName}</a>
            <div class="pending-task-bottom">
                <span class="pending-task-due${overdue ? ' overdue' : ''}"><i class="ti ti-calendar"></i> ${formatDueDate(task.dueDate)}</span>
                <div class="pending-task-actions">
                    <button type="button" class="pending-task-complete-btn" data-project-id="${task.projectId}" data-task-id="${task.id}" title="${t('pending.markComplete')}"><i class="ti ti-check"></i></button>
                    <a class="pending-task-open-btn" href="project.html?viewProject=${task.projectId}" title="${t('pending.openProject')}"><i class="ti ti-arrow-up-right"></i></a>
                </div>
            </div>
        </div>
    `;
}

function renderGrid() {
    const grid = document.getElementById('pendingTaskGrid');
    if (!grid) return;

    const searchTerm = (document.getElementById('pendingSearchInput')?.value || '').trim().toLowerCase();
    const filtered = allPendingTasks.filter((t) =>
        !searchTerm ||
        (t.name || '').toLowerCase().includes(searchTerm) ||
        (t.projectName || '').toLowerCase().includes(searchTerm)
    );

    if (filtered.length === 0) {
        grid.innerHTML = `<div class="pending-empty">${t('pending.noneFound')}</div>`;
        return;
    }

    grid.innerHTML = filtered.map(renderTaskCard).join('');

    grid.querySelectorAll('.pending-task-complete-btn').forEach((btn) => {
        btn.addEventListener('click', () => markComplete(btn.dataset.projectId, btn.dataset.taskId));
    });
}

function markComplete(projectId, taskId) {
    update(ref(db, `projects/${projectId}/tasks/${taskId}`), { category: 'Complete' })
        .then(() => {
            Swal.fire({ toast: true, icon: 'success', title: 'Task marked complete', position: 'top-end', showConfirmButton: false, timer: 1800 });
        })
        .catch((error) => {
            console.error('Error updating task:', error);
            Swal.fire('Error', 'Failed to update task', 'error');
        });
}

function loadPendingTasks() {
    onValue(ref(db, 'projects'), (snapshot) => {
        const data = snapshot.val();
        allPendingTasks = [];

        if (data) {
            Object.entries(data).forEach(([projectId, project]) => {
                const tasks = project.tasks || {};
                Object.entries(tasks).forEach(([taskId, task]) => {
                    if ((task.category || '').toLowerCase() !== 'complete') {
                        allPendingTasks.push({ id: taskId, projectId, projectName: project.name || t('pending.untitledProject'), ...task });
                    }
                });
            });
        }

        renderStats(allPendingTasks);
        renderGrid();
    }, (error) => {
        console.error('Error loading pending tasks:', error);
        Swal.fire('Error', 'Failed to load pending tasks', 'error');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    loadPendingTasks();
    document.getElementById('pendingSearchInput')?.addEventListener('input', renderGrid);
    document.addEventListener('languagechange', () => {
        renderStats(allPendingTasks);
        renderGrid();
    });
});
