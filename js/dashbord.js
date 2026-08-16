import { db, auth } from "./firebase-config.js";
import { ref, get } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { t } from "./i18n.js";

const menuToggle = document.getElementById('menuToggle');
const sidebar = document.getElementById('sidebar');
const mainContent = document.getElementById('mainContent');
const menuItems = document.querySelectorAll('.sidebar .menu li a');

// Toggle menu collapse/expand
menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');

    // Toggle the icon between list and x (using bi-list and bi-x)
    const icon = menuToggle.querySelector('i');
    if (sidebar.classList.contains('collapsed')) {
        icon.classList.remove('ti-menu-2');
        icon.classList.add('ti-x');
    } else {
        icon.classList.remove('ti-x');
        icon.classList.add('ti-menu-2');
    }
});

// Add active class to clicked menu item
menuItems.forEach(item => {
    item.addEventListener('click', () => {
        menuItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');
    });
});

// Welcome heading: use the signed-in user's first name
onAuthStateChanged(auth, (user) => {
    const heading = document.getElementById('welcomeHeading');
    if (!heading || !user) return;
    const firstName = (user.displayName || '').trim().split(' ')[0];
    heading.textContent = `${t('dashboard.welcome')}${firstName ? ' ' + firstName : ''}..!`;
});

// Map a task's category to one of the 4 dashboard board columns
function boardColumnForCategory(category) {
    const c = (category || '').toLowerCase();
    if (c === 'in progress') return 'pending';
    if (c === 'complete') return 'completed';
    if (c === 'stuck') return 'underreview';
    return 'notstarted';
}

const COLUMN_META = {
    notstarted: { titleKey: 'dashboard.notStarted', dot: 'dot-notstarted' },
    pending: { titleKey: 'dashboard.pending', dot: 'dot-pending' },
    completed: { titleKey: 'dashboard.completed', dot: 'dot-completed' },
    underreview: { titleKey: 'dashboard.underReview', dot: 'dot-underreview' },
};

function priorityClass(priority) {
    const p = (priority || '').toLowerCase();
    if (p === 'high') return 'priority-high';
    if (p === 'medium') return 'priority-medium';
    if (p === 'low') return 'priority-low';
    return '';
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
    if (!dueDate) return 'No due date';
    const due = new Date(dueDate);
    return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Short deterministic ticket tag from a project name, e.g. "Launch Marketing Site" -> "LMS"
function projectTag(projectName) {
    const initials = (projectName || 'GEN')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
    return (initials || 'GEN').slice(0, 3);
}

let allTasks = [];
let tagCounters = {};

function renderCard(task) {
    tagCounters[task.projectId] = (tagCounters[task.projectId] || 0) + 1;
    const tag = `${projectTag(task.projectName)}-${tagCounters[task.projectId]}`;
    const initial = (task.projectName || '?').trim().charAt(0).toUpperCase() || '?';
    const subtaskCount = task.subtasks ? Object.keys(task.subtasks).length : 0;
    const subtaskDone = task.subtasks ? Object.values(task.subtasks).filter((s) => s.done).length : 0;
    const overdue = isOverdue(task.dueDate) && boardColumnForCategory(task.category) !== 'completed';

    const card = document.createElement('a');
    card.className = 'kanban-card';
    card.href = `project.html?viewProject=${task.projectId}`;
    card.innerHTML = `
        <div class="kanban-card-top">
            <span class="kanban-card-tag">${tag}</span>
            <span class="kanban-card-priority ${priorityClass(task.priority)}"><span class="dot"></span>${task.priority || 'Medium'}</span>
        </div>
        <div class="kanban-card-title">${task.name}</div>
        <div class="kanban-card-project">${task.projectName}</div>
        <div class="kanban-card-bottom">
            <div class="kanban-card-avatar">${initial}</div>
            ${subtaskCount > 0 ? `<span class="kanban-card-subtasks"><i class="ti ti-checklist"></i> ${subtaskDone}/${subtaskCount}</span>` : ''}
            <span class="kanban-card-due${overdue ? ' overdue' : ''}"><i class="ti ti-calendar"></i> ${formatDueDate(task.dueDate)}</span>
        </div>
    `;
    return card;
}

function renderBoard() {
    const board = document.getElementById('dashKanbanBoard');
    if (!board) return;

    const searchTerm = (document.getElementById('dashSearchInput')?.value || '').trim().toLowerCase();
    const priorityFilter = document.getElementById('dashPriorityFilter')?.value || '';

    const filtered = allTasks.filter((task) => {
        const matchesSearch = !searchTerm ||
            (task.name || '').toLowerCase().includes(searchTerm) ||
            (task.projectName || '').toLowerCase().includes(searchTerm);
        const matchesPriority = !priorityFilter || (task.priority || '').toLowerCase() === priorityFilter.toLowerCase();
        return matchesSearch && matchesPriority;
    });

    const columns = { notstarted: [], pending: [], completed: [], underreview: [] };
    filtered.forEach((task) => columns[boardColumnForCategory(task.category)].push(task));

    board.innerHTML = '';
    tagCounters = {};

    Object.keys(COLUMN_META).forEach((key) => {
        const meta = COLUMN_META[key];
        const tasks = columns[key];

        const col = document.createElement('div');
        col.className = 'kanban-column';
        col.innerHTML = `
            <div class="kanban-column-header">
                <span class="kanban-col-dot ${meta.dot}"></span>
                <span class="kanban-col-title">${t(meta.titleKey)}</span>
                <span class="kanban-col-count">${tasks.length}</span>
            </div>
            <div class="kanban-col-body"></div>
        `;

        const body = col.querySelector('.kanban-col-body');
        if (tasks.length === 0) {
            body.innerHTML = `<div class="kanban-col-empty">${t('dashboard.noTasks')}</div>`;
        } else {
            tasks.forEach((task) => body.appendChild(renderCard(task)));
        }

        board.appendChild(col);
    });
}

// Populate stat cards from the projects + tasks already fetched
function renderStats(projectList, taskCount, completedTaskCount) {
    const statTotal = document.getElementById('statTotal');
    const statInProgress = document.getElementById('statInProgress');
    const statTasks = document.getElementById('statTasks');
    const statCompletionRate = document.getElementById('statCompletionRate');

    if (statTotal) statTotal.textContent = String(projectList.length);
    if (statInProgress) {
        statInProgress.textContent = String(
            projectList.filter((p) => (p.status || '').toLowerCase() === 'in progress').length
        );
    }
    if (statTasks) statTasks.textContent = String(taskCount);
    if (statCompletionRate) {
        const rate = taskCount > 0 ? Math.round((completedTaskCount / taskCount) * 100) : 0;
        statCompletionRate.textContent = `${rate}%`;
    }
}

// Load all projects, then all tasks within each project, to build the dashboard
async function loadDashboardData() {
    const board = document.getElementById('dashKanbanBoard');
    try {
        const projectsSnap = await get(ref(db, 'projects'));
        if (!projectsSnap.exists()) {
            renderStats([], 0, 0);
            if (board) board.innerHTML = '';
            renderBoard();
            return;
        }

        const projectsData = projectsSnap.val();
        const projectList = Object.entries(projectsData).map(([id, project]) => ({ id, ...project }));

        const taskFetches = projectList.map((project) =>
            get(ref(db, `projects/${project.id}/tasks`)).then((snap) => {
                if (!snap.exists()) return [];
                const tasksData = snap.val();
                return Object.entries(tasksData).map(([taskId, task]) => ({
                    id: taskId,
                    projectId: project.id,
                    projectName: project.name || 'Untitled project',
                    ...task,
                }));
            })
        );

        const taskLists = await Promise.all(taskFetches);
        allTasks = taskLists.flat();

        const completedCount = allTasks.filter((t) => (t.category || '').toLowerCase() === 'complete').length;
        renderStats(projectList, allTasks.length, completedCount);
        renderBoard();
    } catch (error) {
        console.error('Error loading dashboard data:', error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadDashboardData();

    document.getElementById('dashSearchInput')?.addEventListener('input', renderBoard);
    document.getElementById('dashPriorityFilter')?.addEventListener('change', renderBoard);
    document.addEventListener('languagechange', renderBoard);

    // View tab switching
    const viewTabs = document.querySelectorAll('.dash-view-tab[data-view]');
    const panels = {
        kanban: document.getElementById('dashKanbanView'),
        timeline: document.getElementById('dashTimelineView'),
        spreadsheet: document.getElementById('dashSpreadsheetView'),
    };
    viewTabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            viewTabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            const view = tab.dataset.view;
            Object.entries(panels).forEach(([key, panel]) => {
                if (panel) panel.style.display = key === view ? '' : 'none';
            });
        });
    });

    document.getElementById('calendarViewTab')?.addEventListener('click', () => {
        window.location.href = 'calendar.html';
    });
});
