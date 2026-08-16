import { ref, push, onValue, remove, update } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { db } from "./firebase-config.js";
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

// ===== Categories =====
const categoriesRef = ref(db, "categories");
const categoriesList = document.getElementById("categoriesList");
const categoriesEmpty = document.getElementById("categoriesEmpty");

const addCategoryBtn = document.getElementById("addCategoryBtn");
const categoryModalOverlay = document.getElementById("categoryModalOverlay");
const categoryModalCard = document.getElementById("categoryModalCard");
const closeCategoryModal = document.getElementById("closeCategoryModal");
const cancelCategoryForm = document.getElementById("cancelCategoryForm");
const categoryForm = document.getElementById("categoryForm");
const categoryNameInput = document.getElementById("categoryNameInput");
const categoryModalTitle = document.getElementById("categoryModalTitle");
const categoryModalSubmitBtn = document.getElementById("categoryModalSubmitBtn");

let currentCategories = {};
let editingCategoryId = null;

function lockBodyScroll() {
  document.body.style.overflow = "hidden";
}

function unlockBodyScroll() {
  document.body.style.overflow = "";
}

function openCategoryModal(id) {
  if (id) {
    editingCategoryId = id;
    categoryModalTitle.textContent = t("categories.editCategory");
    categoryModalSubmitBtn.textContent = t("project.saveChanges");
    categoryNameInput.value = currentCategories[id]?.name || "";
  } else {
    editingCategoryId = null;
    categoryModalTitle.textContent = t("categories.addCategory");
    categoryModalSubmitBtn.textContent = t("categories.saveCategory");
  }
  categoryModalOverlay.classList.add("open");
  categoryModalCard.classList.add("open");
  lockBodyScroll();
  categoryNameInput.focus();
}

function closeCategoryModalFn() {
  categoryModalOverlay.classList.remove("open");
  categoryModalCard.classList.remove("open");
  categoryForm.reset();
  editingCategoryId = null;
  unlockBodyScroll();
}

addCategoryBtn.addEventListener("click", () => openCategoryModal());
closeCategoryModal.addEventListener("click", closeCategoryModalFn);
cancelCategoryForm.addEventListener("click", closeCategoryModalFn);
categoryModalOverlay.addEventListener("click", closeCategoryModalFn);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && categoryModalCard.classList.contains("open")) closeCategoryModalFn();
});

categoryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = categoryNameInput.value.trim();
  if (!name) return;

  const request = editingCategoryId
    ? update(ref(db, `categories/${editingCategoryId}`), { name })
    : push(categoriesRef, { name });

  request
    .then(() => {
      closeCategoryModalFn();
      Swal.fire({ toast: true, icon: "success", title: editingCategoryId ? "Category updated" : "Category added", position: "top-end", showConfirmButton: false, timer: 1800 });
    })
    .catch((error) => {
      console.error("Error saving category:", error);
      Swal.fire("Error!", "Failed to save category. Please try again.", "error");
    });
});

function renderCategories() {
  const entries = Object.entries(currentCategories);
  categoriesEmpty.style.display = entries.length ? "none" : "block";
  categoriesList.innerHTML = entries
    .map(
      ([id, category]) => `
        <div class="category-row">
          <div class="category-row-icon"><i class="ti ti-tag"></i></div>
          <span class="category-row-name">${category.name}</span>
          <div class="category-row-actions">
            <button type="button" class="category-icon-btn" data-action="edit" data-id="${id}" title="Edit"><i class="ti ti-pencil"></i></button>
            <button type="button" class="category-icon-btn category-icon-btn-danger" data-action="delete" data-id="${id}" title="Delete"><i class="ti ti-trash"></i></button>
          </div>
        </div>
      `
    )
    .join("");

  categoriesList.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener("click", () => openCategoryModal(btn.dataset.id));
  });
  categoriesList.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener("click", () => deleteCategory(btn.dataset.id));
  });
}

function deleteCategory(id) {
  const category = currentCategories[id];
  if (!category) return;
  Swal.fire({
    title: "Delete this category?",
    text: `"${category.name}" will be permanently removed.`,
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#dc2626",
    cancelButtonColor: "#6b7280",
    confirmButtonText: "Yes, delete it",
  }).then((result) => {
    if (!result.isConfirmed) return;
    remove(ref(db, `categories/${id}`)).catch((error) => {
      console.error("Error deleting category:", error);
      Swal.fire("Error!", "Failed to delete category. Please try again.", "error");
    });
  });
}

onValue(categoriesRef, (snapshot) => {
  currentCategories = snapshot.val() || {};
  renderCategories();
});
