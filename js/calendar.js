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

// ===== Firebase =====
import { ref, push, set, update, remove, onValue } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { db, auth } from "./firebase-config.js";
import { initCustomSelect, initDatePicker } from "./custom-select.js";
import { cacheUserProfile, getCachedProfile, avatarHtml } from "./profile-cache.js";
import { t } from "./i18n.js";

let currentUser = null;
onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
        cacheUserProfile({
            uid: user.uid,
            email: user.email,
            name: user.displayName || (user.email ? user.email.split('@')[0] : 'You'),
            photoURL: user.photoURL || null,
        });
    }
});

// ===== Calendar (workweek agenda view) =====

let events = [];

const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];
const dayShortNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isSameDate(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function toISODate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ordinalSuffix(n) {
    const rem100 = n % 100;
    if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
    switch (n % 10) {
        case 1: return `${n}st`;
        case 2: return `${n}nd`;
        case 3: return `${n}rd`;
        default: return `${n}th`;
    }
}

function eventsOnDate(date) {
    const iso = toISODate(date);
    return events
        .filter((e) => e.date === iso)
        .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
}

// Stable pastel color per event, assigned once at creation time
function hashColorIndex(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) % 5;
    return hash + 1;
}

function to12Hour(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatDuration(start, end) {
    if (!start || !end) return '';
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins < 0) mins += 24 * 60;
    const h = Math.floor(mins / 60), m = mins % 60;
    if (h && m) return `${h}h ${m}m`;
    if (h) return `${h}h`;
    return `${m}m`;
}

const TIME_SECTIONS = [
    { key: 'All day', labelKey: 'calendar.allDay', icon: 'ti-calendar' },
    { key: 'Morning', labelKey: 'calendar.morning', icon: 'ti-sunrise' },
    { key: 'Afternoon', labelKey: 'calendar.afternoon', icon: 'ti-sun' },
    { key: 'Evening', labelKey: 'calendar.evening', icon: 'ti-sunset-2' },
    { key: 'Night', labelKey: 'calendar.night', icon: 'ti-moon-stars' },
];

function timeSectionFor(startTime) {
    if (!startTime) return 'All day';
    const h = Number(startTime.split(':')[0]);
    if (h < 12) return 'Morning';
    if (h < 17) return 'Afternoon';
    if (h < 21) return 'Evening';
    return 'Night';
}

// Monday on/before the given date
function mondayOf(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
}

const today = new Date();
today.setHours(0, 0, 0, 0);
let viewStart = mondayOf(today);

function renderHeader() {
    document.getElementById('calMonthTitle').textContent = `${t('calendar.month.' + viewStart.getMonth())} ${viewStart.getFullYear()}`;
    document.getElementById('calTodaySub').textContent =
        `${t('calendar.todayIs')} ${t('calendar.weekday.' + today.getDay())}, ${t('calendar.month.' + today.getMonth())} ${ordinalSuffix(today.getDate())} ${today.getFullYear()}`;
}

function renderAgendaGrid() {
    const grid = document.getElementById('calendarAgendaGrid');
    grid.innerHTML = '';

    for (let i = 0; i < 5; i++) {
        const d = new Date(viewStart);
        d.setDate(d.getDate() + i);
        const isToday = isSameDate(d, today);
        const dayEvents = eventsOnDate(d);

        const bucketed = {};
        dayEvents.forEach((ev) => {
            const key = timeSectionFor(ev.startTime);
            (bucketed[key] = bucketed[key] || []).push(ev);
        });

        const col = document.createElement('div');
        col.className = 'agenda-col';
        col.innerHTML = `
            <div class="agenda-col-header${isToday ? ' is-today' : ''}">
                <span>${dayShortNames[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}</span>
                <button type="button" class="agenda-col-add" data-date="${toISODate(d)}" title="${t('calendar.addActivityIcon')}"><i class="ti ti-plus"></i></button>
            </div>
            ${TIME_SECTIONS.filter((s) => bucketed[s.key]).map((s) => `
                <div class="agenda-section">
                    <div class="agenda-section-label"><i class="ti ${s.icon}"></i> ${t(s.labelKey)}</div>
                    ${bucketed[s.key].map((ev) => `
                        <div class="agenda-event-card agenda-color-${ev.color || hashColorIndex(ev.title)}">
                            <button type="button" class="agenda-chip-delete" title="${t('calendar.deleteActivity')}" data-event-id="${ev.id}"><i class="ti ti-x"></i></button>
                            <div class="agenda-event-title">${ev.title}</div>
                            ${ev.startTime ? `<div class="agenda-event-time"><i class="ti ti-clock"></i> ${to12Hour(ev.startTime)}${ev.endTime ? ' - ' + to12Hour(ev.endTime) : ''}${formatDuration(ev.startTime, ev.endTime) ? ' (' + formatDuration(ev.startTime, ev.endTime) + ')' : ''}</div>` : ''}
                            ${ev.location ? `<div class="agenda-event-location"><i class="ti ti-map-pin"></i> ${ev.location}</div>` : ''}
                            <div class="agenda-event-members">
                                <span class="agenda-member-count"><i class="ti ti-users"></i> ${ev.members ? Object.keys(ev.members).length : 0}</span>
                                <button type="button" class="agenda-member-add-btn" data-event-id="${ev.id}" title="${t('calendar.manageAccess')}"><i class="ti ti-user-plus"></i></button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `).join('') || `<div class="agenda-empty">${t('calendar.noActivities')}</div>`}
        `;
        col.querySelector('.agenda-col-add').addEventListener('click', () => openEventModal(toISODate(d)));
        col.querySelectorAll('.agenda-chip-delete').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteEvent(btn.dataset.eventId);
            });
        });
        col.querySelectorAll('.agenda-member-add-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openInviteModal(btn.dataset.eventId);
            });
        });
        grid.appendChild(col);
    }
}

function renderCalendar() {
    renderHeader();
    renderAgendaGrid();
}

function deleteEvent(eventId) {
    Swal.fire({
        title: 'Are you sure?',
        text: "This activity will be deleted permanently.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'No, cancel!',
    }).then((result) => {
        if (result.isConfirmed) {
            remove(ref(db, `calendarEvents/${eventId}`))
                .then(() => {
                    Swal.fire('Deleted!', 'Your activity has been deleted.', 'success');
                })
                .catch((error) => {
                    console.error('Error deleting activity:', error);
                    Swal.fire('Error', 'Failed to delete activity', 'error');
                });
        }
    });
}

document.getElementById('calPrevWeek').addEventListener('click', () => {
    viewStart.setDate(viewStart.getDate() - 7);
    renderCalendar();
});

document.getElementById('calNextWeek').addEventListener('click', () => {
    viewStart.setDate(viewStart.getDate() + 7);
    renderCalendar();
});

document.getElementById('calTodayBtn').addEventListener('click', () => {
    viewStart = mondayOf(today);
    renderCalendar();
});

// ===== New Activity modal =====

const eventModalOverlay = document.getElementById('eventModalOverlay');
const eventModalCard = document.getElementById('eventModalCard');
const eventForm = document.getElementById('eventForm');
const eventDateInput = document.getElementById('eventDate');
const eventDateInputUI = initDatePicker(eventDateInput);
const eventTitleInput = document.getElementById('eventTitle');
const eventStartTimeInput = document.getElementById('eventStartTime');
const eventEndTimeInput = document.getElementById('eventEndTime');
const eventLocationInput = document.getElementById('eventLocation');
const eventDescriptionInput = document.getElementById('eventDescription');

function lockBodyScroll() {
    document.body.style.overflow = 'hidden';
}

function unlockBodyScroll() {
    document.body.style.overflow = '';
}

function openEventModal(prefillDate) {
    const inView = today >= viewStart && today < new Date(viewStart.getFullYear(), viewStart.getMonth(), viewStart.getDate() + 5);
    eventDateInput.value = prefillDate || toISODate(inView ? today : viewStart);
    eventDateInputUI.refresh();
    eventModalOverlay.classList.add('open');
    eventModalCard.classList.add('open');
    lockBodyScroll();
}

function closeEventModal() {
    eventModalOverlay.classList.remove('open');
    eventModalCard.classList.remove('open');
    eventForm.reset();
    eventDateInputUI.close();
    unlockBodyScroll();
}

document.getElementById('calAddEventBtn').addEventListener('click', () => openEventModal());
document.getElementById('closeEventModal').addEventListener('click', closeEventModal);
document.getElementById('cancelEventForm').addEventListener('click', closeEventModal);
eventModalOverlay.addEventListener('click', closeEventModal);
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && eventModalCard.classList.contains('open')) closeEventModal();
});

eventForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = eventDateInput.value;
    const title = eventTitleInput.value.trim();
    const startTime = eventStartTimeInput.value;
    const endTime = eventEndTimeInput.value;
    const location = eventLocationInput.value.trim();
    const description = eventDescriptionInput.value.trim();
    if (!date || !title) return;

    const newRef = push(ref(db, 'calendarEvents'));
    const event = {
        date,
        title,
        startTime,
        endTime,
        location,
        description,
        color: hashColorIndex(title),
        createdBy: currentUser ? {
            uid: currentUser.uid,
            email: currentUser.email,
            name: currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'You'),
        } : null,
        createdAt: Date.now(),
    };

    set(newRef, event)
        .then(() => {
            const eventDate = new Date(date + 'T00:00:00');
            viewStart = mondayOf(eventDate);
            closeEventModal();
            Swal.fire({
                icon: 'success',
                title: 'Activity Added!',
                text: 'Your activity has been successfully added.',
            });
        })
        .catch((error) => {
            console.error('Error adding activity:', error);
            closeEventModal();
            Swal.fire('Error', 'Failed to add activity', 'error');
        });
});

// ===== Live sync from Firebase =====

onValue(ref(db, 'calendarEvents'), (snapshot) => {
    const data = snapshot.val();
    events = data ? Object.entries(data).map(([id, ev]) => ({ id, ...ev })) : [];
    renderCalendar();
}, (error) => {
    console.error('Error loading calendar events:', error);
});

document.addEventListener('languagechange', renderCalendar);

// ===== Invite Members modal (per-activity "Members with access") =====

const inviteModalOverlay = document.getElementById('inviteModalOverlay');
const inviteModalCard = document.getElementById('inviteModalCard');
const closeInviteModal = document.getElementById('closeInviteModal');
const inviteMemberForm = document.getElementById('inviteMemberForm');
const inviteEmailInput = document.getElementById('inviteEmailInput');
const invitePermissionSelect = document.getElementById('invitePermissionSelect');
const invitePermissionSelectUI = initCustomSelect(invitePermissionSelect, { wrapperClass: 'invite-permission-picker' });
const inviteMembersList = document.getElementById('inviteMembersList');

const editMemberModalOverlay = document.getElementById('editMemberModalOverlay');
const editMemberModalCard = document.getElementById('editMemberModalCard');
const closeEditMemberModal = document.getElementById('closeEditMemberModal');
const editMemberForm = document.getElementById('editMemberForm');
const editMemberNameInput = document.getElementById('editMemberNameInput');
const cancelEditMemberForm = document.getElementById('cancelEditMemberForm');

let inviteEventId = null;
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
            const name = member.name || cached.name || member.email.split('@')[0];
            const avatar = avatarHtml({ name, photoURL: cached.photoURL }, 'invite-member-avatar');
            const permissions = ['Can view', 'Can edit', 'Can manage'];
            const options = permissions
                .map((p) => `<option value="${p}" ${member.permission === p ? 'selected' : ''}>${p}</option>`)
                .join('');
            const emailStatusHtml = member.emailStatus === 'sent'
                ? `<i class="ti ti-mail-check invite-member-email-status status-sent" title="Invite email sent"></i>`
                : member.emailStatus === 'failed'
                ? `<i class="ti ti-mail-exclamation invite-member-email-status status-failed" title="${(member.emailError || 'Failed to send invite email').replace(/"/g, '&quot;')}"></i>`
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
        .join('');

    inviteMembersList.querySelectorAll('.invite-member-permission').forEach((select) => {
        select.addEventListener('change', () => updateMemberPermission(select.dataset.memberId, select.value));
        memberSelectInstances.push(initCustomSelect(select, { wrapperClass: 'invite-permission-picker' }));
    });
    inviteMembersList.querySelectorAll('[data-action="edit"]').forEach((btn) => {
        btn.addEventListener('click', () => editMember(btn.dataset.memberId));
    });
    inviteMembersList.querySelectorAll('[data-action="delete"]').forEach((btn) => {
        btn.addEventListener('click', () => deleteMember(btn.dataset.memberId));
    });
}

function openInviteModal(eventId) {
    inviteEventId = eventId;
    inviteMemberForm.reset();
    invitePermissionSelectUI.refresh();
    const event = events.find((e) => e.id === eventId);
    currentMembers = (event && event.members) ? { ...event.members } : {};
    renderInviteMembers();
    inviteModalOverlay.classList.add('open');
    inviteModalCard.classList.add('open');
    lockBodyScroll();
}

function closeInviteModalFn() {
    inviteModalOverlay.classList.remove('open');
    inviteModalCard.classList.remove('open');
    inviteEventId = null;
    unlockBodyScroll();
    invitePermissionSelectUI.close();
    memberSelectInstances.forEach((ui) => ui.close());
    closeEditMemberModalFn();
}

closeInviteModal.addEventListener('click', closeInviteModalFn);
inviteModalOverlay.addEventListener('click', closeInviteModalFn);
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && inviteModalCard.classList.contains('open')) closeInviteModalFn();
});

inviteMemberForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = inviteEmailInput.value.trim().toLowerCase();
    const permission = invitePermissionSelect.value;
    if (!email || !inviteEventId) return;

    const alreadyMember = Object.values(currentMembers).some((m) => m.email.toLowerCase() === email);
    if (alreadyMember) {
        Swal.fire('Already invited', 'This person already has access to this activity.', 'info');
        return;
    }

    const membersRef = ref(db, `calendarEvents/${inviteEventId}/members`);
    const newRef = push(membersRef);
    const member = {
        email,
        permission,
        name: (getCachedProfile(email) || {}).name || email.split('@')[0],
        addedAt: Date.now(),
        addedBy: currentUser ? currentUser.uid : null,
    };

    set(newRef, member)
        .then(() => {
            currentMembers[newRef.key] = member;
            renderInviteMembers();
            watchMemberEmailStatus(inviteEventId, newRef.key);
            inviteMemberForm.reset();
            Swal.fire({ toast: true, icon: 'success', title: 'Invitation sent', position: 'top-end', showConfirmButton: false, timer: 1800 });
        })
        .catch((error) => {
            console.error('Error inviting member:', error);
            Swal.fire('Error!', 'Failed to invite member.', 'error');
        });
});

// Watch a just-invited member's emailStatus field (set by the sendCalendarInviteEmail
// Cloud Function once it has actually sent/failed the email) and reflect it live.
function watchMemberEmailStatus(eventId, memberId) {
    const memberRef = ref(db, `calendarEvents/${eventId}/members/${memberId}`);
    const unsubscribe = onValue(memberRef, (snapshot) => {
        const data = snapshot.val();
        if (!data || (data.emailStatus !== 'sent' && data.emailStatus !== 'failed')) return;
        if (currentMembers[memberId]) {
            currentMembers[memberId].emailStatus = data.emailStatus;
            currentMembers[memberId].emailError = data.emailError;
            renderInviteMembers();
        }
        unsubscribe();
    });
}

function updateMemberPermission(memberId, permission) {
    if (!inviteEventId || !currentMembers[memberId]) return;
    update(ref(db, `calendarEvents/${inviteEventId}/members/${memberId}`), { permission })
        .then(() => {
            currentMembers[memberId].permission = permission;
        })
        .catch((error) => console.error('Error updating member permission:', error));
}

let editingMemberId = null;

function editMember(memberId) {
    const member = currentMembers[memberId];
    if (!member) return;
    editingMemberId = memberId;
    editMemberNameInput.value = member.name || '';
    editMemberModalOverlay.classList.add('open');
    editMemberModalCard.classList.add('open');
    lockBodyScroll();
}

function closeEditMemberModalFn() {
    editMemberModalOverlay.classList.remove('open');
    editMemberModalCard.classList.remove('open');
    editMemberForm.reset();
    editingMemberId = null;
    unlockBodyScroll();
}

closeEditMemberModal.addEventListener('click', closeEditMemberModalFn);
editMemberModalOverlay.addEventListener('click', closeEditMemberModalFn);
cancelEditMemberForm.addEventListener('click', closeEditMemberModalFn);
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editMemberModalCard.classList.contains('open')) closeEditMemberModalFn();
});

editMemberForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const memberId = editingMemberId;
    const member = currentMembers[memberId];
    if (!memberId || !member) return;
    const name = editMemberNameInput.value.trim() || member.email.split('@')[0];
    update(ref(db, `calendarEvents/${inviteEventId}/members/${memberId}`), { name })
        .then(() => {
            currentMembers[memberId].name = name;
            renderInviteMembers();
            closeEditMemberModalFn();
        })
        .catch((error) => {
            console.error('Error editing member:', error);
            Swal.fire('Error!', 'Failed to update member.', 'error');
        });
});

function deleteMember(memberId) {
    const member = currentMembers[memberId];
    if (!member) return;
    Swal.fire({
        title: 'Remove member?',
        text: `${member.email} will lose access to this activity.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#6b7280',
        confirmButtonText: 'Yes, remove',
    }).then((result) => {
        if (!result.isConfirmed) return;
        remove(ref(db, `calendarEvents/${inviteEventId}/members/${memberId}`))
            .then(() => {
                delete currentMembers[memberId];
                renderInviteMembers();
            })
            .catch((error) => console.error('Error removing member:', error));
    });
}
