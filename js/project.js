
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



// Import Firebase modules
import { ref, set, get, push, remove, update, onValue } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { db, auth } from "./firebase-config.js";
import { initCustomSelect, initDatePicker } from "./custom-select.js";
import { cacheUserProfile, getCachedProfile, avatarHtml } from "./profile-cache.js";
import { t } from "./i18n.js";

// Realtime Database (shared instance from firebase-config.js)
const database = db;

let currentUser = null;
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) {
    cacheUserProfile({
      uid: user.uid,
      email: user.email,
      name: user.displayName || (user.email ? user.email.split("@")[0] : "You"),
      photoURL: user.photoURL || null,
    });
  }
});

// Build the small overlapping avatar stack shown on a project card (owner + invited members)
function memberAvatarStack(project) {
  const people = [];
  if (project.createdBy && project.createdBy.email) people.push(project.createdBy);
  const members = project.members ? Object.values(project.members) : [];
  members.forEach((m) => people.push(m));

  const seen = new Set();
  const unique = people.filter((p) => {
    const key = (p.email || "").toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (!unique.length) {
    return avatarHtml({ name: project.name }, "kanban-card-avatar");
  }

  const shown = unique.slice(0, 3);
  const extra = unique.length - shown.length;
  const avatars = shown
    .map((p) => {
      const cached = getCachedProfile(p.email) || {};
      const name = cached.name || p.name || (p.email ? p.email.split("@")[0] : "?");
      const photoURL = cached.photoURL || p.photoURL || null;
      return avatarHtml({ name, photoURL }, "kanban-card-avatar stack-avatar");
    })
    .join("");
  const extraHtml = extra > 0 ? `<div class="kanban-card-avatar stack-avatar stack-avatar-extra">+${extra}</div>` : "";
  return `<div class="kanban-card-avatar-stack">${avatars}${extraHtml}</div>`;
}

// DOM elements
const projectInput = document.getElementById("projectInput");
const projectDescription = document.getElementById("projectDescription");
const projectCategory = document.getElementById("projectCategory");
const projectStatus = document.getElementById("projectStatus");
const projectDueDate = document.getElementById("projectDueDate");
const projectPriority = document.getElementById("projectPriority");
const projectCategorySelectUI = initCustomSelect(projectCategory);
const projectStatusSelectUI = initCustomSelect(projectStatus);
const projectPrioritySelectUI = initCustomSelect(projectPriority);
const projectDueDateUI = initDatePicker(projectDueDate);
const projectList = document.getElementById("projectList");
const taskSection = document.getElementById("taskSection");
const selectedProjectName = document.getElementById("selectedProjectName");
const selectedProjectCrumb = document.getElementById("selectedProjectCrumb");
const kanbanProjectIcon = document.getElementById("kanbanProjectIcon");
const taskModalOverlay = document.getElementById("taskModalOverlay");
const taskModalCard = document.getElementById("taskModalCard");
const closeTaskModal = document.getElementById("closeTaskModal");
const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskDescriptionInput = document.getElementById("taskDescriptionInput");
const categoryInput = document.getElementById("categoryInput");
const priorityInput = document.getElementById("priorityInput");
const dueDateInput = document.getElementById("dueDateInput");
const categoryInputUI = initCustomSelect(categoryInput);
const priorityInputUI = initCustomSelect(priorityInput);
const dueDateInputUI = initDatePicker(dueDateInput);
const todoList = document.getElementById("todoList");
const inProgressList = document.getElementById("inProgressList");
const stuckList = document.getElementById("stuckList");
const completeList = document.getElementById("completeList");
const todoCount = document.getElementById("todoCount");
const inProgressCount = document.getElementById("inProgressCount");
const stuckCount = document.getElementById("stuckCount");
const completeCount = document.getElementById("completeCount");
const backToProjects = document.getElementById("backToProjects");
const searchInput = document.getElementById("searchInput");
const projectSection = document.getElementById("projectSection");
const createProjectButton = document.getElementById("createProjectButton");
const projectForm = document.getElementById("projectForm");
const cancelProjectForm = document.getElementById("cancelProjectForm");
const projectModalOverlay = document.getElementById("projectModalOverlay");
const projectModalCard = document.getElementById("projectModalCard");
const closeProjectModal = document.getElementById("closeProjectModal");

const projectModalTitle = document.getElementById("projectModalTitle");
const projectModalSubmitBtn = document.getElementById("projectModalSubmitBtn");
let editingProjectId = null;

function lockBodyScroll() {
  document.body.style.overflow = "hidden";
}

function unlockBodyScroll() {
  document.body.style.overflow = "";
}

function openProjectModal(project) {
  if (project) {
    editingProjectId = project.id;
    projectModalTitle.textContent = "Edit Project";
    projectModalSubmitBtn.textContent = "Save Changes";
    projectInput.value = project.name || "";
    projectDescription.value = project.description || "";
    projectCategory.value = project.category || "Personal";
    projectStatus.value = project.status || "Not Started";
    projectDueDate.value = project.dueDate || "";
    projectPriority.value = project.priority || "Medium";
  } else {
    editingProjectId = null;
    projectModalTitle.textContent = "Create Project";
    projectModalSubmitBtn.textContent = "Save Project";
  }
  projectCategorySelectUI.refresh();
  projectStatusSelectUI.refresh();
  projectPrioritySelectUI.refresh();
  projectDueDateUI.refresh();
  projectModalOverlay.classList.add("open");
  projectModalCard.classList.add("open");
  lockBodyScroll();
}

function closeProjectModalFn() {
  projectModalOverlay.classList.remove("open");
  projectModalCard.classList.remove("open");
  projectForm.reset();
  editingProjectId = null;
  unlockBodyScroll();
  projectCategorySelectUI.close();
  projectStatusSelectUI.close();
  projectPrioritySelectUI.close();
  projectDueDateUI.close();
}

// ===== Invite Members modal =====
const inviteModalOverlay = document.getElementById("inviteModalOverlay");
const inviteModalCard = document.getElementById("inviteModalCard");
const closeInviteModal = document.getElementById("closeInviteModal");
const inviteMemberForm = document.getElementById("inviteMemberForm");
const inviteEmailInput = document.getElementById("inviteEmailInput");
const invitePermissionSelect = document.getElementById("invitePermissionSelect");
const invitePermissionSelectUI = initCustomSelect(invitePermissionSelect, { wrapperClass: "invite-permission-picker" });
const inviteMembersList = document.getElementById("inviteMembersList");

// ===== Edit Member modal =====
const editMemberModalOverlay = document.getElementById("editMemberModalOverlay");
const editMemberModalCard = document.getElementById("editMemberModalCard");
const closeEditMemberModal = document.getElementById("closeEditMemberModal");
const editMemberForm = document.getElementById("editMemberForm");
const editMemberNameInput = document.getElementById("editMemberNameInput");
const cancelEditMemberForm = document.getElementById("cancelEditMemberForm");

let inviteProjectId = null;
let currentMembers = {};
let memberSelectInstances = [];

function renderInviteMembers() {
  memberSelectInstances.forEach((ui) => ui.destroy());
  memberSelectInstances = [];

  const entries = Object.entries(currentMembers);
  if (!entries.length) {
    inviteMembersList.innerHTML = `<p class="invite-members-empty">No members invited yet.</p>`;
    return;
  }

  inviteMembersList.innerHTML = entries
    .map(([memberId, member]) => {
      const cached = getCachedProfile(member.email) || {};
      const name = member.name || cached.name || member.email.split("@")[0];
      const avatar = avatarHtml({ name, photoURL: cached.photoURL }, "invite-member-avatar");
      const permissions = ["Can view", "Can edit", "Can manage"];
      const options = permissions
        .map((p) => `<option value="${p}" ${member.permission === p ? "selected" : ""}>${p}</option>`)
        .join("");
      const emailStatusHtml = member.emailStatus === "sent"
        ? `<i class="ti ti-mail-check invite-member-email-status status-sent" title="Invite email sent"></i>`
        : member.emailStatus === "failed"
        ? `<i class="ti ti-mail-exclamation invite-member-email-status status-failed" title="${(member.emailError || "Failed to send invite email").replace(/"/g, "&quot;")}"></i>`
        : `<i class="ti ti-mail invite-member-email-status status-pending" title="Sending invite email..."></i>`;
      return `
        <div class="invite-member-row">
          ${avatar}
          <div class="invite-member-info">
            <span class="invite-member-name">${name}</span>
            <span class="invite-member-email">${member.email}</span>
          </div>
          ${emailStatusHtml}
          <select class="invite-member-permission" data-member-id="${memberId}">${options}</select>
          <button type="button" class="invite-member-icon-btn" data-action="edit" data-member-id="${memberId}" title="Edit member"><i class="ti ti-pencil"></i></button>
          <button type="button" class="invite-member-icon-btn invite-member-icon-btn-danger" data-action="delete" data-member-id="${memberId}" title="Remove member"><i class="ti ti-trash"></i></button>
        </div>
      `;
    })
    .join("");

  inviteMembersList.querySelectorAll(".invite-member-permission").forEach((select) => {
    select.addEventListener("change", () => updateMemberPermission(select.dataset.memberId, select.value));
    memberSelectInstances.push(initCustomSelect(select, { wrapperClass: "invite-permission-picker" }));
  });
  inviteMembersList.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener("click", () => editMember(btn.dataset.memberId));
  });
  inviteMembersList.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener("click", () => deleteMember(btn.dataset.memberId));
  });
}

// Keep the project card's avatar stack / member count in sync with the modal
function syncProjectMembers() {
  const project = projects.find((p) => p.id === inviteProjectId);
  if (project) {
    project.members = { ...currentMembers };
    renderProjects();
  }
}

window.openInviteModal = function (projectId) {
  inviteProjectId = projectId;
  inviteMemberForm.reset();
  invitePermissionSelectUI.refresh();
  const project = projects.find((p) => p.id === projectId);
  currentMembers = (project && project.members) ? { ...project.members } : {};
  renderInviteMembers();
  inviteModalOverlay.classList.add("open");
  inviteModalCard.classList.add("open");
  lockBodyScroll();
};

function closeInviteModalFn() {
  inviteModalOverlay.classList.remove("open");
  inviteModalCard.classList.remove("open");
  inviteProjectId = null;
  unlockBodyScroll();
  invitePermissionSelectUI.close();
  memberSelectInstances.forEach((ui) => ui.close());
  closeEditMemberModalFn();
}

closeInviteModal.addEventListener("click", closeInviteModalFn);
inviteModalOverlay.addEventListener("click", closeInviteModalFn);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && inviteModalCard.classList.contains("open")) closeInviteModalFn();
});

inviteMemberForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = inviteEmailInput.value.trim().toLowerCase();
  const permission = invitePermissionSelect.value;
  if (!email || !inviteProjectId) return;

  const alreadyMember = Object.values(currentMembers).some((m) => m.email.toLowerCase() === email);
  if (alreadyMember) {
    Swal.fire("Already invited", "This person already has access to the project.", "info");
    return;
  }

  const membersRef = ref(database, `projects/${inviteProjectId}/members`);
  const newRef = push(membersRef);
  const member = {
    email,
    permission,
    name: (getCachedProfile(email) || {}).name || email.split("@")[0],
    addedAt: Date.now(),
    addedBy: auth.currentUser ? auth.currentUser.uid : null,
  };

  set(newRef, member)
    .then(() => {
      currentMembers[newRef.key] = member;
      renderInviteMembers();
      syncProjectMembers();
      watchMemberEmailStatus(inviteProjectId, newRef.key);
      inviteMemberForm.reset();
      Swal.fire({ toast: true, icon: "success", title: "Invitation sent", position: "top-end", showConfirmButton: false, timer: 1800 });
    })
    .catch((error) => {
      console.error("Error inviting member:", error);
      Swal.fire("Error!", "Failed to invite member.", "error");
    });
});

// Watch a just-invited member's emailStatus field (set by the sendProjectInviteEmail
// Cloud Function once it has actually sent/failed the email) and reflect it live.
function watchMemberEmailStatus(projectId, memberId) {
  const memberRef = ref(database, `projects/${projectId}/members/${memberId}`);
  const unsubscribe = onValue(memberRef, (snapshot) => {
    const data = snapshot.val();
    if (!data || (data.emailStatus !== "sent" && data.emailStatus !== "failed")) return;
    if (currentMembers[memberId]) {
      currentMembers[memberId].emailStatus = data.emailStatus;
      currentMembers[memberId].emailError = data.emailError;
      renderInviteMembers();
    }
    unsubscribe();
  });
}

function updateMemberPermission(memberId, permission) {
  if (!inviteProjectId || !currentMembers[memberId]) return;
  update(ref(database, `projects/${inviteProjectId}/members/${memberId}`), { permission })
    .then(() => {
      currentMembers[memberId].permission = permission;
      syncProjectMembers();
    })
    .catch((error) => console.error("Error updating member permission:", error));
}

let editingMemberId = null;

function editMember(memberId) {
  const member = currentMembers[memberId];
  if (!member) return;
  editingMemberId = memberId;
  editMemberNameInput.value = member.name || "";
  editMemberModalOverlay.classList.add("open");
  editMemberModalCard.classList.add("open");
  lockBodyScroll();
}

function closeEditMemberModalFn() {
  editMemberModalOverlay.classList.remove("open");
  editMemberModalCard.classList.remove("open");
  editMemberForm.reset();
  editingMemberId = null;
  unlockBodyScroll();
}

closeEditMemberModal.addEventListener("click", closeEditMemberModalFn);
editMemberModalOverlay.addEventListener("click", closeEditMemberModalFn);
cancelEditMemberForm.addEventListener("click", closeEditMemberModalFn);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && editMemberModalCard.classList.contains("open")) closeEditMemberModalFn();
});

editMemberForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const memberId = editingMemberId;
  const member = currentMembers[memberId];
  if (!memberId || !member) return;
  const name = editMemberNameInput.value.trim() || member.email.split("@")[0];
  update(ref(database, `projects/${inviteProjectId}/members/${memberId}`), { name })
    .then(() => {
      currentMembers[memberId].name = name;
      renderInviteMembers();
      syncProjectMembers();
      closeEditMemberModalFn();
    })
    .catch((error) => {
      console.error("Error editing member:", error);
      Swal.fire("Error!", "Failed to update member.", "error");
    });
});

function deleteMember(memberId) {
  const member = currentMembers[memberId];
  if (!member) return;
  Swal.fire({
    title: "Remove member?",
    text: `${member.email} will lose access to this project.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#dc2626",
    cancelButtonColor: "#6b7280",
    confirmButtonText: "Yes, remove",
  }).then((result) => {
    if (!result.isConfirmed) return;
    remove(ref(database, `projects/${inviteProjectId}/members/${memberId}`))
      .then(() => {
        delete currentMembers[memberId];
        renderInviteMembers();
        syncProjectMembers();
      })
      .catch((error) => console.error("Error removing member:", error));
  });
}

// Task detail panel elements
const taskDetailOverlay = document.getElementById("taskDetailOverlay");
const taskDetailPanel = document.getElementById("taskDetailPanel");
const detailProjectName = document.getElementById("detailProjectName");
const detailCategoryName = document.getElementById("detailCategoryName");
const taskDetailCloseBtn = document.getElementById("taskDetailCloseBtn");
const taskDetailDeleteBtn = document.getElementById("taskDetailDeleteBtn");
const detailTaskName = document.getElementById("detailTaskName");
const detailStatusSelect = document.getElementById("detailStatusSelect");
const detailDueDateInput = document.getElementById("detailDueDateInput");
const detailPrioritySelect = document.getElementById("detailPrioritySelect");
const detailDescription = document.getElementById("detailDescription");
const subtasksList = document.getElementById("subtasksList");
const subtasksProgressLabel = document.getElementById("subtasksProgressLabel");
const newSubtaskInput = document.getElementById("newSubtaskInput");
const addSubtaskBtn = document.getElementById("addSubtaskBtn");

let projects = [];
let selectedProjectId = null;
let currentTasks = [];
let currentDetailTaskId = null;


// Map a project's status to a compact icon + color class
function projectStatusMeta(status) {
  const s = (status || "").toLowerCase();
  if (s === "completed") return { cls: "status-completed", icon: "ti-circle-check", label: t("project.statusCompleted") };
  if (s === "in progress") return { cls: "status-inprogress", icon: "ti-loader-2", label: t("project.statusInProgress") };
  return { cls: "status-notstarted", icon: "ti-circle-dashed", label: t("project.statusNotStarted") };
}

// Render projects
function renderProjects() {
  projectList.innerHTML = "";
  projects.forEach((project) => {
    const status = projectStatusMeta(project.status);
    const due = formatDueDate(project.dueDate);

    const projectCard = document.createElement("div");
    projectCard.className = "col-md-4 mb-4";
    projectCard.innerHTML = `
      <div class="kanban-card project-list-card">
        <div class="kanban-card-top">
          <span class="kanban-card-tag"><i class="ti ti-tag"></i> ${project.category || t("project.generalCategory")}</span>
          <span class="kanban-card-priority priority-${(project.priority || "medium").toLowerCase()}"><span class="dot"></span>${project.priority || t("dashboard.priorityMedium")}</span>
        </div>
        <div class="kanban-card-title">${project.name}</div>
        <div class="kanban-card-desc">${project.description || t("project.noDescription")}</div>
        <div class="kanban-card-bottom">
          <div class="kanban-card-status-date">
            <span class="project-status-pill ${status.cls}"><i class="ti ${status.icon}"></i> ${status.label}</span>
            <span class="kanban-card-due${due && due.overdue ? " overdue" : ""}"><i class="ti ti-calendar"></i> ${due ? due.label : t("common.noDueDate")}</span>
          </div>
          ${memberAvatarStack(project)}
        </div>
        <div class="project-list-card-actions">
          <button class="btn-project-action" onclick="viewTasks('${project.id}')"><i class="ti ti-layout-kanban"></i> ${t("project.viewTasks")}</button>
          <button class="btn-project-action" onclick="openInviteModal('${project.id}')" title="${t("project.inviteMembersTitle")}"><i class="ti ti-user-plus"></i></button>
          <button class="btn-project-action" onclick="editProject('${project.id}')" title="${t("project.editTitle")}"><i class="ti ti-pencil"></i></button>
          <button class="btn-project-action btn-project-action-danger" onclick="deleteProject('${project.id}')" title="${t("project.deleteTitle")}"><i class="ti ti-trash"></i></button>
        </div>
      </div>
    `;
    projectList.appendChild(projectCard);
  });
}


// Save project event listener
projectForm.addEventListener("submit", (e) => {
  e.preventDefault();

  if (editingProjectId) {
    const updates = {
      name: projectInput.value.trim(),
      description: projectDescription.value.trim(),
      category: projectCategory.value,
      status: projectStatus.value,
      dueDate: projectDueDate.value,
      priority: projectPriority.value,
    };
    const projectRef = ref(database, `projects/${editingProjectId}`);
    update(projectRef, updates)
      .then(() => loadProjects())
      .catch((error) => console.error("Error updating project in Firebase:", error));
    closeProjectModalFn();
    return;
  }

  const project = {
    name: projectInput.value.trim(),
    description: projectDescription.value.trim(),
    category: projectCategory.value,
    status: projectStatus.value,
    dueDate: projectDueDate.value,
    priority: projectPriority.value,
    progress: 0,
    tasks: [],
    createdBy: auth.currentUser
      ? {
          uid: auth.currentUser.uid,
          email: auth.currentUser.email,
          name: auth.currentUser.displayName || (auth.currentUser.email ? auth.currentUser.email.split("@")[0] : "You"),
          photoURL: auth.currentUser.photoURL || null,
        }
      : null,
  };
  if (project.createdBy) cacheUserProfile(project.createdBy);
  console.log("Form submitted with data:", project); // Debugging
  saveProject(project);
  closeProjectModalFn();
});


// Save project to Firebase
function saveProject(project) {
  console.log("Saving project:", project); // Debugging
  const projectRef = ref(database, `projects/${project.id || push(ref(database, 'projects')).key}`);
  set(projectRef, project)
    .then(() => {
      console.log("Project saved to Firebase!");
      loadProjects();
    })
    .catch((error) => {
      console.error("Error saving project:", error);
    });
}


// Open the modal when "Create Project" button is clicked
createProjectButton.addEventListener("click", () => openProjectModal());

// Close the modal when "Cancel", the X button, the overlay, or Escape is used
cancelProjectForm.addEventListener("click", closeProjectModalFn);
closeProjectModal.addEventListener("click", closeProjectModalFn);
projectModalOverlay.addEventListener("click", closeProjectModalFn);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && projectModalCard.classList.contains("open")) closeProjectModalFn();
});


// Load projects from Firebase
let didAutoOpenFromQuery = false;

function loadProjects() {
  const projectsRef = ref(database, 'projects');
  get(projectsRef)
    .then((snapshot) => {
      if (snapshot.exists()) {
        projects = Object.entries(snapshot.val()).map(([id, project]) => ({ id, ...project }));
        renderProjects();
      } else {
        console.log("No projects found in Firebase.");
      }

      if (!didAutoOpenFromQuery) {
        didAutoOpenFromQuery = true;
        const viewProjectId = new URLSearchParams(window.location.search).get("viewProject");
        if (viewProjectId) window.viewTasks(viewProjectId);
      }
    })
    .catch((error) => {
      console.error("Error loading projects:", error);
    });
}


// Edit a project
window.editProject = function (projectId) {
  const projectRef = ref(database, `projects/${projectId}`);

  get(projectRef)
    .then((snapshot) => {
      if (snapshot.exists()) {
        openProjectModal({ id: projectId, ...snapshot.val() });
      } else {
        console.error("Project not found in Firebase.");
        Swal.fire("Error", "Project not found.", "error");
      }
    })
    .catch((error) => {
      console.error("Error loading project from Firebase:", error);
      Swal.fire("Error", "Failed to load project.", "error");
    });
};


// Delete project
window.deleteProject = function (projectId) {
  Swal.fire({
    title: 'Are you sure?',
    text: "You won't be able to revert this!",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#3085d6',
    cancelButtonColor: '#d33',
    confirmButtonText: 'Yes, delete it!'
  }).then((result) => {
    if (result.isConfirmed) {
      const projectRef = ref(database, `projects/${projectId}`);
      remove(projectRef)
        .then(() => {
          Swal.fire(
            'Deleted!',
            'Your project has been deleted.',
            'success'
          );
          loadProjects();
        })
        .catch((error) => {
          console.error("Error deleting project:", error);
          Swal.fire(
            'Error!',
            'Failed to delete project.',
            'error'
          );
        });
    }
  });
};



// View tasks for a project
window.viewTasks = function (projectId) {
  const project = projects.find((p) => p.id === projectId);
  if (project) {
      selectedProjectId = projectId;
      selectedProjectName.textContent = project.name;
      if (selectedProjectCrumb) selectedProjectCrumb.textContent = project.name;
      if (kanbanProjectIcon) kanbanProjectIcon.textContent = (project.name || "?").trim().charAt(0).toUpperCase() || "?";
      projectSection.style.display = "none";
      taskSection.style.display = "block";
      closeTaskModalFn();
      loadTasks(projectId);
  } else {
      console.error("Project not found with ID:", projectId);
  }
};


// Add Task modal (shared by the header "Add Task" button and per-column "+" buttons)
function showTaskForm(presetCategory) {
  taskForm.reset();
  categoryInput.value = presetCategory || "Todo";
  priorityInput.value = "Medium";
  categoryInputUI.refresh();
  priorityInputUI.refresh();
  dueDateInputUI.refresh();
  taskModalOverlay.classList.add("open");
  taskModalCard.classList.add("open");
  lockBodyScroll();
}

function closeTaskModalFn() {
  taskModalOverlay.classList.remove("open");
  taskModalCard.classList.remove("open");
  unlockBodyScroll();
  categoryInputUI.close();
  priorityInputUI.close();
  dueDateInputUI.close();
}

document.getElementById("toggleTaskFormButton").addEventListener("click", function () {
  showTaskForm();
});

document.querySelectorAll(".kanban-col-add").forEach((btn) => {
  btn.addEventListener("click", () => showTaskForm(btn.dataset.category));
});

closeTaskModal.addEventListener("click", closeTaskModalFn);
taskModalOverlay.addEventListener("click", closeTaskModalFn);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && taskModalCard.classList.contains("open")) closeTaskModalFn();
});


// Load tasks for the selected project
function loadTasks(projectId) {
  const tasksRef = ref(database, `projects/${projectId}/tasks`);
  get(tasksRef)
    .then((snapshot) => {
      currentTasks = snapshot.exists()
        ? Object.entries(snapshot.val()).map(([id, task]) => ({ id, ...task }))
        : [];
      renderTasks(currentTasks);
    })
    .catch((error) => {
      console.error("Error loading tasks:", error);
    });
}

// Format a yyyy-mm-dd date for display, and flag it red if overdue
function formatDueDate(dueDate) {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const overdue = due < today;
  const label = due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { label, overdue };
}

// Render tasks as Kanban cards
function renderTasks(tasks) {
  todoList.innerHTML = "";
  inProgressList.innerHTML = "";
  stuckList.innerHTML = "";
  completeList.innerHTML = "";

  const counts = { Todo: 0, "In Progress": 0, Stuck: 0, Complete: 0 };
  const currentProject = projects.find((p) => p.id === selectedProjectId);
  const projectTag = currentProject ? currentProject.category : "";

  tasks.forEach((task) => {
    if (counts[task.category] !== undefined) counts[task.category]++;

    const priority = (task.priority || "Medium").toLowerCase();
    const due = formatDueDate(task.dueDate);
    const subtaskEntries = task.subtasks ? Object.values(task.subtasks) : [];
    const doneCount = subtaskEntries.filter((s) => s.done).length;

    const card = document.createElement("div");
    card.className = "kanban-card";
    card.dataset.taskId = task.id;
    card.draggable = true;
    card.innerHTML = `
      <div class="kanban-card-top">
        ${projectTag ? `<span class="kanban-card-tag"><i class="ti ti-tag"></i> ${projectTag}</span>` : "<span></span>"}
        <span class="kanban-card-priority priority-${priority}"><span class="dot"></span>${task.priority || t("dashboard.priorityMedium")}</span>
      </div>
      <div class="kanban-card-title">${task.name}</div>
      ${task.description ? `<div class="kanban-card-desc">${task.description}</div>` : ""}
      <div class="kanban-card-bottom">
        <div class="kanban-card-avatar">${(currentProject && currentProject.name ? currentProject.name.charAt(0) : "?").toUpperCase()}</div>
        ${due ? `<span class="kanban-card-due${due.overdue ? " overdue" : ""}"><i class="ti ti-calendar"></i> ${due.label}</span>` : "<span></span>"}
        ${subtaskEntries.length ? `<span class="kanban-card-subtasks"><i class="ti ti-subtask"></i> ${doneCount}/${subtaskEntries.length}</span>` : "<span></span>"}
      </div>
    `;
    card.addEventListener("click", () => {
      if (card.classList.contains("dragging") || card.dataset.justDragged) return;
      openTaskDetail(task.id);
    });
    card.addEventListener("dragstart", (e) => {
      draggedTaskId = task.id;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", task.id);
    });
    card.addEventListener("dragend", () => {
      card.classList.remove("dragging");
      draggedTaskId = null;
      // Swallow the click that some browsers fire right after a drag ends
      card.dataset.justDragged = "1";
      setTimeout(() => delete card.dataset.justDragged, 0);
    });

    if (task.category === "Todo") {
      todoList.appendChild(card);
    } else if (task.category === "In Progress") {
      inProgressList.appendChild(card);
    } else if (task.category === "Stuck") {
      stuckList.appendChild(card);
    } else if (task.category === "Complete") {
      completeList.appendChild(card);
    }
  });

  if (todoCount) todoCount.textContent = counts.Todo;
  if (inProgressCount) inProgressCount.textContent = counts["In Progress"];
  if (stuckCount) stuckCount.textContent = counts.Stuck;
  if (completeCount) completeCount.textContent = counts.Complete;
}

// ===== Drag & drop between kanban columns =====
let draggedTaskId = null;

function moveTaskToCategory(taskId, newCategory) {
  const task = currentTasks.find((t) => t.id === taskId);
  if (!task || task.category === newCategory || !selectedProjectId) return;

  const previousCategory = task.category;
  task.category = newCategory;
  renderTasks(currentTasks);

  update(ref(database, `projects/${selectedProjectId}/tasks/${taskId}`), { category: newCategory }).catch((error) => {
    console.error("Error moving task:", error);
    task.category = previousCategory;
    renderTasks(currentTasks);
    Swal.fire("Error!", "Failed to move task.", "error");
  });
}

[
  { list: todoList, category: "Todo" },
  { list: inProgressList, category: "In Progress" },
  { list: stuckList, category: "Stuck" },
  { list: completeList, category: "Complete" },
].forEach(({ list, category }) => {
  list.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    list.classList.add("drag-over");
  });
  list.addEventListener("dragleave", (e) => {
    if (!list.contains(e.relatedTarget)) list.classList.remove("drag-over");
  });
  list.addEventListener("drop", (e) => {
    e.preventDefault();
    list.classList.remove("drag-over");
    const taskId = draggedTaskId || e.dataTransfer.getData("text/plain");
    if (taskId) moveTaskToCategory(taskId, category);
  });
});


// Add task event listener
taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const task = {
      name: taskInput.value.trim(),
      description: taskDescriptionInput.value.trim(),
      category: categoryInput.value,
      priority: priorityInput.value,
      dueDate: dueDateInput.value
  };
  saveTask(selectedProjectId, task);
  closeTaskModalFn();
});


// Cancel Task Form
document.getElementById("cancelTaskForm").addEventListener("click", function () {
  closeTaskModalFn();
});


/// Save task to Firebase
function saveTask(projectId, task) {
  const taskRef = ref(database, `projects/${projectId}/tasks/${task.id || push(ref(database, `projects/${projectId}/tasks`)).key}`);
  set(taskRef, task)
      .then(() => {
          loadTasks(projectId);
      })
      .catch((error) => {
          console.error("Error saving task:", error);
          Swal.fire(
              'Error!',
              'Failed to save task.',
              'error'
          );
      });
}


// Search tasks
document.getElementById("searchInput").addEventListener("input", function (e) {
  const searchTerm = e.target.value.trim().toLowerCase();
  filterTasks(searchTerm);
});


// Function to filter tasks
function filterTasks(searchTerm) {
  const allCards = document.querySelectorAll(".kanban-card");

  allCards.forEach((card) => {
      const titleEl = card.querySelector(".kanban-card-title");
      const taskName = titleEl ? titleEl.textContent.toLowerCase() : "";
      card.style.display = taskName.includes(searchTerm) ? "" : "none";
  });
}


// ===== Task Detail Panel =====

function findCurrentTask() {
  return currentTasks.find((t) => t.id === currentDetailTaskId);
}

function openTaskDetail(taskId) {
  const task = currentTasks.find((t) => t.id === taskId);
  if (!task) return;
  currentDetailTaskId = taskId;

  const project = projects.find((p) => p.id === selectedProjectId);
  detailProjectName.textContent = project ? project.name : "";
  detailCategoryName.textContent = task.category || "";

  detailTaskName.value = task.name || "";
  detailStatusSelect.value = task.category || "Todo";
  detailDueDateInput.value = task.dueDate || "";
  detailPrioritySelect.value = task.priority || "Medium";
  detailDescription.value = task.description || "";

  // Reset to the Subtasks tab
  document.querySelectorAll(".task-detail-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === "subtasks"));
  document.getElementById("subtasksPanel").style.display = "block";
  document.getElementById("commentsPanel").style.display = "none";
  document.getElementById("activitiesPanel").style.display = "none";

  renderSubtasks(task);

  taskDetailOverlay.classList.add("open");
  taskDetailPanel.classList.add("open");
  lockBodyScroll();
}

function closeTaskDetail() {
  taskDetailOverlay.classList.remove("open");
  taskDetailPanel.classList.remove("open");
  currentDetailTaskId = null;
  unlockBodyScroll();
}

taskDetailCloseBtn.addEventListener("click", closeTaskDetail);
taskDetailOverlay.addEventListener("click", closeTaskDetail);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && currentDetailTaskId) closeTaskDetail();
});

// Update a single field on the open task, save it, and refresh the board without closing the panel
function updateDetailField(field, value) {
  if (!selectedProjectId || !currentDetailTaskId) return;
  const taskRef = ref(database, `projects/${selectedProjectId}/tasks/${currentDetailTaskId}`);
  update(taskRef, { [field]: value }).then(() => {
    const task = findCurrentTask();
    if (task) task[field] = value;
    if (task) {
      detailCategoryName.textContent = task.category || "";
      renderTasks(currentTasks);
    }
  }).catch((error) => console.error(`Error updating task ${field}:`, error));
}

detailTaskName.addEventListener("change", () => updateDetailField("name", detailTaskName.value.trim()));
detailStatusSelect.addEventListener("change", () => updateDetailField("category", detailStatusSelect.value));
detailDueDateInput.addEventListener("change", () => updateDetailField("dueDate", detailDueDateInput.value));
detailPrioritySelect.addEventListener("change", () => updateDetailField("priority", detailPrioritySelect.value));
detailDescription.addEventListener("change", () => updateDetailField("description", detailDescription.value.trim()));

taskDetailDeleteBtn.addEventListener("click", () => {
  if (!currentDetailTaskId) return;
  const taskId = currentDetailTaskId;
  Swal.fire({
    title: 'Are you sure?',
    text: "You won't be able to revert this!",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#3085d6',
    cancelButtonColor: '#d33',
    confirmButtonText: 'Yes, delete it!'
  }).then((result) => {
    if (result.isConfirmed) {
      const taskRef = ref(database, `projects/${selectedProjectId}/tasks/${taskId}`);
      remove(taskRef)
        .then(() => {
          closeTaskDetail();
          loadTasks(selectedProjectId);
        })
        .catch((error) => {
          console.error("Error deleting task:", error);
          Swal.fire('Error!', 'Failed to delete task.', 'error');
        });
    }
  });
});

// Detail panel tabs (Subtasks / Comments / Activities)
document.querySelectorAll(".task-detail-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".task-detail-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("subtasksPanel").style.display = tab.dataset.tab === "subtasks" ? "block" : "none";
    document.getElementById("commentsPanel").style.display = tab.dataset.tab === "comments" ? "block" : "none";
    document.getElementById("activitiesPanel").style.display = tab.dataset.tab === "activities" ? "block" : "none";
  });
});

// ===== Subtasks =====

function renderSubtasks(task) {
  const entries = task.subtasks ? Object.entries(task.subtasks) : [];
  subtasksList.innerHTML = "";

  entries.forEach(([subtaskId, subtask]) => {
    const row = document.createElement("div");
    row.className = `subtask-item${subtask.done ? " done" : ""}`;
    row.innerHTML = `
      <input type="checkbox" ${subtask.done ? "checked" : ""} data-subtask-id="${subtaskId}">
      <span>${subtask.text}</span>
      <button type="button" class="subtask-remove" data-subtask-id="${subtaskId}" title="Remove"><i class="ti ti-x"></i></button>
    `;
    subtasksList.appendChild(row);
  });

  const doneCount = entries.filter(([, s]) => s.done).length;
  subtasksProgressLabel.textContent = `${doneCount}/${entries.length}`;

  subtasksList.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener("change", () => toggleSubtask(cb.dataset.subtaskId, cb.checked));
  });
  subtasksList.querySelectorAll(".subtask-remove").forEach((btn) => {
    btn.addEventListener("click", () => deleteSubtask(btn.dataset.subtaskId));
  });
}

function subtasksRef(subtaskId) {
  return ref(database, `projects/${selectedProjectId}/tasks/${currentDetailTaskId}/subtasks${subtaskId ? "/" + subtaskId : ""}`);
}

addSubtaskBtn.addEventListener("click", addSubtask);
newSubtaskInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addSubtask();
  }
});

function addSubtask() {
  const text = newSubtaskInput.value.trim();
  if (!text || !currentDetailTaskId) return;
  const newRef = push(subtasksRef());
  set(newRef, { text, done: false }).then(() => {
    const task = findCurrentTask();
    if (!task) return;
    if (!task.subtasks) task.subtasks = {};
    task.subtasks[newRef.key] = { text, done: false };
    newSubtaskInput.value = "";
    renderSubtasks(task);
    renderTasks(currentTasks);
  });
}

function toggleSubtask(subtaskId, done) {
  update(subtasksRef(subtaskId), { done }).then(() => {
    const task = findCurrentTask();
    if (!task || !task.subtasks || !task.subtasks[subtaskId]) return;
    task.subtasks[subtaskId].done = done;
    renderSubtasks(task);
    renderTasks(currentTasks);
  });
}

function deleteSubtask(subtaskId) {
  remove(subtasksRef(subtaskId)).then(() => {
    const task = findCurrentTask();
    if (!task || !task.subtasks) return;
    delete task.subtasks[subtaskId];
    renderSubtasks(task);
    renderTasks(currentTasks);
  });
}


// Go back to projects
backToProjects.addEventListener("click", () => {
  projectSection.style.display = "block";
  taskSection.style.display = "none";
  closeProjectModalFn();
  closeTaskModalFn();
  closeTaskDetail();
});


// Load projects on page load
window.addEventListener("load", () => {
  loadProjects();
});

document.addEventListener("languagechange", () => {
  renderProjects();
  if (taskSection.style.display !== "none") renderTasks(currentTasks);
});
