// ===== Custom dropdown (visual trigger + option panel on top of a hidden native <select>) =====
// Keeps the real <select> in the DOM (just visually hidden) so every existing
// `select.value` read/write keeps working unchanged.
const customSelectInstances = [];

// True if `target` belongs to `entry` itself, or to a nested custom-select whose
// trigger lives inside entry's own panel (e.g. the month/year pickers rendered
// inside the date picker's calendar panel) - so opening/clicking a nested picker
// doesn't get mistaken for "outside" and close its parent popup.
function customSelectOwns(entry, target) {
  if (entry.wrapper.contains(target) || entry.panel.contains(target)) return true;
  return customSelectInstances.some((other) => {
    if (other === entry || !entry.panel.contains(other.wrapper)) return false;
    return other.wrapper.contains(target) || other.panel.contains(target);
  });
}

function closeAllCustomSelects(exceptWrapper) {
  const exceptEntry = customSelectInstances.find((e) => e.wrapper === exceptWrapper);
  customSelectInstances.forEach((entry) => {
    if (entry.wrapper === exceptWrapper) return;
    // Don't close an ancestor popup (e.g. the date picker) when opening a picker nested inside it.
    if (exceptEntry && entry.panel.contains(exceptEntry.wrapper)) return;
    entry.wrapper.classList.remove("open");
    entry.panel.classList.remove("open");
  });
}

export function initCustomSelect(select, opts = {}) {
  const wrapper = document.createElement("div");
  wrapper.className = "custom-select";
  if (opts.wrapperClass) wrapper.classList.add(opts.wrapperClass);
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);
  select.classList.add("custom-select-native");
  select.tabIndex = -1;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "custom-select-trigger";
  const leadIcon = opts.icon ? `<i class="ti ${opts.icon} custom-select-lead-icon"></i>` : "";
  trigger.innerHTML = `${leadIcon}<span class="custom-select-value"></span><i class="ti ti-chevron-down"></i>`;
  wrapper.appendChild(trigger);

  // The panel is portaled onto <body> (not nested in wrapper) and positioned with
  // fixed coordinates computed from the trigger. Modals on this page center
  // themselves with a CSS transform and clip overflow with overflow-y:auto, which
  // would otherwise clip/cut off a panel that tries to render past the modal's edge.
  const panel = document.createElement("div");
  panel.className = "custom-select-panel";
  document.body.appendChild(panel);

  // Nudge the panel back on-screen if it would otherwise overflow the viewport edge
  // (narrow phone screens, or a panel whose CSS forces a wider fixed width than its trigger).
  function clampPanelToViewport() {
    const margin = 8;
    const panelRect = panel.getBoundingClientRect();
    if (panelRect.right > window.innerWidth - margin) {
      panel.style.left = `${Math.max(margin, window.innerWidth - panelRect.width - margin)}px`;
    }
    if (panelRect.left < margin) {
      panel.style.left = `${margin}px`;
    }
  }

  function positionPanel() {
    const rect = trigger.getBoundingClientRect();
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.bottom + 6}px`;
    panel.style.width = `${rect.width}px`;
    clampPanelToViewport();
  }

  function closePanel() {
    wrapper.classList.remove("open");
    panel.classList.remove("open");
  }

  function openPanel() {
    closeAllCustomSelects(wrapper);
    positionPanel();
    wrapper.classList.add("open");
    panel.classList.add("open");
  }

  function syncFromSelect() {
    const selectedOption = select.options[select.selectedIndex];
    trigger.querySelector(".custom-select-value").textContent = selectedOption ? selectedOption.textContent : "";
    panel.querySelectorAll(".custom-select-option").forEach((row) => {
      row.classList.toggle("selected", row.dataset.value === select.value);
    });
  }

  function renderOptions() {
    panel.innerHTML = "";
    Array.from(select.options).forEach((opt) => {
      const row = document.createElement("div");
      row.className = "custom-select-option";
      row.dataset.value = opt.value;
      row.innerHTML = `<span>${opt.textContent}</span><i class="ti ti-check custom-select-check"></i>`;
      row.addEventListener("click", () => {
        select.value = opt.value;
        select.dispatchEvent(new Event("change"));
        syncFromSelect();
        closePanel();
      });
      panel.appendChild(row);
    });
  }

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    wrapper.classList.contains("open") ? closePanel() : openPanel();
  });

  window.addEventListener("resize", () => { if (panel.classList.contains("open")) positionPanel(); });
  window.addEventListener("scroll", () => { if (panel.classList.contains("open")) positionPanel(); }, true);

  renderOptions();
  syncFromSelect();

  const entry = { wrapper, panel };
  customSelectInstances.push(entry);
  return {
    refresh: syncFromSelect,
    close: closePanel,
    destroy() {
      panel.remove();
      const idx = customSelectInstances.indexOf(entry);
      if (idx !== -1) customSelectInstances.splice(idx, 1);
    },
  };
}

// ===== Custom date picker (calendar popup on top of a hidden native date <input>) =====
const DATEPICKER_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATEPICKER_WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function initDatePicker(input) {
  const wrapper = document.createElement("div");
  wrapper.className = "custom-select custom-datepicker";
  input.parentNode.insertBefore(wrapper, input);
  wrapper.appendChild(input);
  input.classList.add("custom-datepicker-native");
  input.tabIndex = -1;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "custom-select-trigger custom-datepicker-trigger";
  trigger.innerHTML = `<i class="ti ti-calendar"></i><span class="custom-datepicker-value">Select date</span><i class="ti ti-chevron-down"></i>`;
  wrapper.appendChild(trigger);

  // The date picker opens as a centered popup (with its own dim backdrop) rather
  // than an anchored dropdown, so it doesn't inherit positionPanel()'s trigger-relative logic.
  const overlay = document.createElement("div");
  overlay.className = "custom-datepicker-overlay";
  document.body.appendChild(overlay);

  const panel = document.createElement("div");
  panel.className = "custom-select-panel custom-datepicker-panel";
  document.body.appendChild(panel);

  const pad2 = (n) => String(n).padStart(2, "0");
  const parseIso = (iso) => {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  };
  const toIso = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const formatDisplay = (date) => `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}/${date.getFullYear()}`;
  const sameDate = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();

  function closePanel() {
    wrapper.classList.remove("open");
    panel.classList.remove("open");
    overlay.classList.remove("open");
    headerSelectInstances.forEach((ui) => ui.destroy());
    headerSelectInstances = [];
  }

  function openPanel() {
    closeAllCustomSelects(wrapper);
    const selected = parseIso(input.value) || today;
    viewYear = selected.getFullYear();
    viewMonth = selected.getMonth();
    renderCalendar();
    wrapper.classList.add("open");
    panel.classList.add("open");
    overlay.classList.add("open");
  }

  function syncTrigger() {
    const valueEl = trigger.querySelector(".custom-datepicker-value");
    const selected = parseIso(input.value);
    valueEl.textContent = selected ? formatDisplay(selected) : "Select date";
    valueEl.classList.toggle("is-placeholder", !selected);
  }

  function selectDate(date) {
    input.value = toIso(date);
    input.dispatchEvent(new Event("change"));
    syncTrigger();
    closePanel();
  }

  let headerSelectInstances = [];

  function renderCalendar() {
    headerSelectInstances.forEach((ui) => ui.destroy());
    headerSelectInstances = [];

    const selected = parseIso(input.value);
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      cells.push({ day: daysInPrevMonth - i, muted: true, date: new Date(viewYear, viewMonth - 1, daysInPrevMonth - i) });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, muted: false, date: new Date(viewYear, viewMonth, d) });
    }
    for (let d = 1; cells.length < 42; d++) {
      cells.push({ day: d, muted: true, date: new Date(viewYear, viewMonth + 1, d) });
    }

    const monthOptions = DATEPICKER_MONTHS.map((m, i) => `<option value="${i}" ${i === viewMonth ? "selected" : ""}>${m}</option>`).join("");
    const yearStart = today.getFullYear() - 6;
    const yearOptions = Array.from({ length: 13 }, (_, i) => yearStart + i)
      .map((y) => `<option value="${y}" ${y === viewYear ? "selected" : ""}>${y}</option>`)
      .join("");

    panel.innerHTML = `
      <div class="datepicker-header">
        <select class="datepicker-month-select">${monthOptions}</select>
        <select class="datepicker-year-select">${yearOptions}</select>
        <div class="datepicker-nav">
          <button type="button" class="datepicker-nav-btn" data-dir="-1"><i class="ti ti-chevron-left"></i></button>
          <button type="button" class="datepicker-nav-btn" data-dir="1"><i class="ti ti-chevron-right"></i></button>
        </div>
      </div>
      <div class="datepicker-weekdays">${DATEPICKER_WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div>
      <div class="datepicker-days"></div>
    `;

    const daysEl = panel.querySelector(".datepicker-days");
    cells.forEach((cell) => {
      const cellEl = document.createElement("button");
      cellEl.type = "button";
      cellEl.className = "datepicker-day";
      if (cell.muted) cellEl.classList.add("muted");
      if (selected && sameDate(cell.date, selected)) cellEl.classList.add("selected");
      if (sameDate(cell.date, today) && !(selected && sameDate(cell.date, selected))) cellEl.classList.add("today");
      cellEl.textContent = cell.day;
      cellEl.addEventListener("click", () => selectDate(cell.date));
      daysEl.appendChild(cellEl);
    });

    const monthSelect = panel.querySelector(".datepicker-month-select");
    const yearSelect = panel.querySelector(".datepicker-year-select");
    monthSelect.addEventListener("change", (e) => {
      viewMonth = Number(e.target.value);
      renderCalendar();
    });
    yearSelect.addEventListener("change", (e) => {
      viewYear = Number(e.target.value);
      renderCalendar();
    });
    headerSelectInstances.push(initCustomSelect(monthSelect, { wrapperClass: "datepicker-header-picker" }));
    headerSelectInstances.push(initCustomSelect(yearSelect, { wrapperClass: "datepicker-header-picker" }));
    panel.querySelectorAll(".datepicker-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewMonth += Number(btn.dataset.dir);
        if (viewMonth < 0) { viewMonth = 11; viewYear--; }
        if (viewMonth > 11) { viewMonth = 0; viewYear++; }
        renderCalendar();
      });
    });
  }

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    wrapper.classList.contains("open") ? closePanel() : openPanel();
  });

  overlay.addEventListener("click", closePanel);

  syncTrigger();
  customSelectInstances.push({ wrapper, panel });

  return {
    refresh: syncTrigger,
    close: closePanel,
    destroy() {
      panel.remove();
      overlay.remove();
      const idx = customSelectInstances.findIndex((e) => e.wrapper === wrapper);
      if (idx !== -1) customSelectInstances.splice(idx, 1);
    },
  };
}

document.addEventListener("click", (e) => {
  customSelectInstances.forEach((entry) => {
    if (!customSelectOwns(entry, e.target)) {
      entry.wrapper.classList.remove("open");
      entry.panel.classList.remove("open");
    }
  });
});
