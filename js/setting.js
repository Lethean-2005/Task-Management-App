import { auth } from "./firebase-config.js";
import {
    onAuthStateChanged,
    signOut,
    updateProfile,
    EmailAuthProvider,
    reauthenticateWithCredential,
    updatePassword,
    GoogleAuthProvider,
    linkWithPopup,
    unlink,
} from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { initCustomSelect } from "./custom-select.js";
import { setLanguage, currentLang, t } from "./i18n.js";

const menuToggle = document.getElementById('menuToggle');
const sidebar = document.getElementById('sidebar');
const mainContent = document.getElementById('mainContent');

// Function to apply menu state
function applyMenuState(isCollapsed) {
    sidebar.classList.toggle('collapsed', isCollapsed);
    mainContent.classList.toggle('expanded', isCollapsed);

    const icon = menuToggle.querySelector('i');
    if (isCollapsed) {
        icon.classList.remove('ti-menu-2');
        icon.classList.add('ti-x');
    } else {
        icon.classList.remove('ti-x');
        icon.classList.add('ti-menu-2');
    }
}

// Profile picture is cached in localStorage per-account, keyed by the signed-in
// user's Firebase UID - otherwise every account on the same browser would see
// each other's cached photo.
let currentUid = null;
let currentGooglePhotoURL = null;
const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='50' r='50' fill='%23e5e7eb'/%3E%3Ccircle cx='50' cy='38' r='16' fill='%239ca3af'/%3E%3Cpath d='M18 88c0-17.7 14.3-32 32-32s32 14.3 32 32' fill='%239ca3af'/%3E%3C/svg%3E";

// A user counts as "signed in with Google" when Google is one of their linked providers.
function isGoogleUser(user) {
    return (user.providerData || []).some((p) => p.providerId === 'google.com');
}

function profileStorageKey() {
    return currentUid ? `profile_${currentUid}` : null;
}

function saveImageToStorage(imageSrc) {
    const key = profileStorageKey();
    if (!key) return;
    localStorage.setItem(key, JSON.stringify({ imageSrc }));
}

function loadAvatarFromStorage() {
    const key = profileStorageKey();
    const profile = (key && JSON.parse(localStorage.getItem(key))) || {};
    document.getElementById('profileImg').src = profile.imageSrc || currentGooglePhotoURL || DEFAULT_AVATAR;
}

// ===== Personal Information =====

document.getElementById('personalInfoForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('profileNameInput').value.trim();
    if (!name) {
        Swal.fire('Name required', 'Please enter your name.', 'warning');
        return;
    }

    updateProfile(auth.currentUser, { displayName: name })
        .then(() => {
            // Keep the navbar (same page) in sync without waiting for a reload
            const firstName = name.split(' ')[0];
            const navbarUserName = document.getElementById('navbarUserName');
            const navbarProfileName = document.getElementById('navbarProfileName');
            if (navbarUserName) navbarUserName.textContent = firstName;
            if (navbarProfileName) navbarProfileName.textContent = name;

            Swal.fire('Saved', 'Your profile has been updated.', 'success');
        })
        .catch((error) => {
            console.error('Error updating profile:', error);
            Swal.fire('Error', 'Failed to update your profile.', 'error');
        });
});

// Downscale to a small square JPEG before storing - a profile picture doesn't need
// full camera resolution, and full-size photos (often 5-15MB) blow past localStorage's
// quota, which silently failed to save with no error shown to the user.
function resizeImageToDataUrl(file, maxSize = 200, quality = 0.85) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = maxSize;
                canvas.height = maxSize;
                const ctx = canvas.getContext('2d');
                const scale = Math.max(maxSize / img.width, maxSize / img.height);
                const w = img.width * scale;
                const h = img.height * scale;
                ctx.drawImage(img, (maxSize - w) / 2, (maxSize - h) / 2, w, h);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = () => reject(new Error('Could not read that image.'));
            img.src = reader.result;
        };
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
    });
}

// Preview + persist the uploaded profile picture
function previewProfilePicture(event) {
    const file = event.target.files[0];
    if (!file) return;
    resizeImageToDataUrl(file)
        .then((dataUrl) => {
            document.getElementById('profileImg').src = dataUrl;
            try {
                saveImageToStorage(dataUrl);
            } catch (err) {
                console.error('Failed to cache profile picture:', err);
                Swal.fire('Could not save picture', 'Your browser storage is full. Try clearing some browser data and try again.', 'warning');
            }
        })
        .catch((err) => {
            console.error('Failed to process profile picture:', err);
            Swal.fire('Error', 'Could not process that image.', 'error');
        });
}
window.previewProfilePicture = previewProfilePicture;

// ===== Change Password =====

function friendlyAuthError(error) {
    const map = {
        'auth/wrong-password': 'Your old password is incorrect.',
        'auth/invalid-credential': 'Your old password is incorrect.',
        'auth/weak-password': 'Your new password is too weak (use at least 6 characters).',
        'auth/too-many-requests': 'Too many attempts. Please try again later.',
        'auth/requires-recent-login': 'Please sign out and sign back in, then try again.',
    };
    return map[error.code] || error.message;
}

function renderPasswordCardState(user) {
    const hasPassword = user.providerData.some((p) => p.providerId === 'password');
    const form = document.getElementById('passwordForm');
    const helpText = document.getElementById('passwordHelpText');
    const saveBtn = document.getElementById('passwordSaveBtn');

    form.querySelectorAll('input').forEach((input) => { input.disabled = !hasPassword; });
    saveBtn.disabled = !hasPassword;

    if (hasPassword) {
        helpText.style.display = 'none';
    } else {
        helpText.textContent = "Password changes aren't available because this account only signs in with Google.";
        helpText.style.display = 'block';
    }
}

document.getElementById('passwordForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const oldPassword = document.getElementById('oldPasswordInput').value;
    const newPassword = document.getElementById('newPasswordInput').value;
    const newPasswordAgain = document.getElementById('newPasswordAgainInput').value;

    if (!oldPassword || !newPassword || !newPasswordAgain) {
        Swal.fire('Missing fields', 'Please fill in all three password fields.', 'warning');
        return;
    }
    if (newPassword !== newPasswordAgain) {
        Swal.fire('Passwords do not match', 'Double-check your new password.', 'warning');
        return;
    }
    if (newPassword.length < 6) {
        Swal.fire('Password too short', 'Use at least 6 characters.', 'warning');
        return;
    }

    const user = auth.currentUser;
    const credential = EmailAuthProvider.credential(user.email, oldPassword);

    reauthenticateWithCredential(user, credential)
        .then(() => updatePassword(user, newPassword))
        .then(() => {
            Swal.fire('Password updated', '', 'success');
            document.getElementById('passwordForm').reset();
        })
        .catch((error) => {
            console.error('Error updating password:', error);
            Swal.fire('Error', friendlyAuthError(error), 'error');
        });
});

// ===== Preferences =====

function initPreferences() {
    const themeSelect = document.getElementById('themeSelect');
    const isDarkMode = JSON.parse(localStorage.getItem('darkMode') || 'false');
    themeSelect.value = isDarkMode ? 'dark' : 'light';
    initCustomSelect(themeSelect);
    themeSelect.addEventListener('change', () => {
        const isDark = themeSelect.value === 'dark';
        localStorage.setItem('darkMode', JSON.stringify(isDark));
        document.body.classList.toggle('dark-mode', isDark);
    });

    const languageSelect = document.getElementById('languageSelect');
    languageSelect.value = currentLang();
    initCustomSelect(languageSelect);
    languageSelect.addEventListener('change', () => {
        setLanguage(languageSelect.value);
        const langLabel = document.getElementById('langDropdownLabel');
        if (langLabel) langLabel.textContent = languageSelect.value === 'km' ? 'ភាសាខ្មែរ' : 'English';
    });

    const COMMON_TIMEZONES = [
        'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
        'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow',
        'Africa/Cairo', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Bangkok',
        'Asia/Phnom_Penh', 'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Seoul', 'Australia/Sydney',
        'Pacific/Auckland',
    ];
    const timezoneSelect = document.getElementById('timezoneSelect');
    const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const timezones = detectedTimezone && !COMMON_TIMEZONES.includes(detectedTimezone)
        ? [detectedTimezone, ...COMMON_TIMEZONES]
        : COMMON_TIMEZONES;

    timezones.forEach((tz) => {
        const opt = document.createElement('option');
        opt.value = tz;
        opt.textContent = tz.replace(/_/g, ' ');
        timezoneSelect.appendChild(opt);
    });
    timezoneSelect.value = localStorage.getItem('timezonePref') || detectedTimezone || '';
    initCustomSelect(timezoneSelect);
    timezoneSelect.addEventListener('change', () => {
        localStorage.setItem('timezonePref', timezoneSelect.value);
    });
}

// ===== Connected Accounts =====

const googleProvider = new GoogleAuthProvider();
const PROVIDER_META = {
    'google.com': { label: 'Google', icon: 'ti-brand-google' },
    'password': { label: 'Email / Password', icon: 'ti-key' },
};

function renderConnectedAccounts(user) {
    const list = document.getElementById('connectedAccountsList');
    list.innerHTML = '';

    user.providerData.forEach((p) => {
        const meta = PROVIDER_META[p.providerId] || { label: p.providerId, icon: 'ti-plug' };
        const item = document.createElement('div');
        item.className = 'settings-list-item';
        item.innerHTML = `
            <div class="settings-list-icon"><i class="ti ${meta.icon}"></i></div>
            <div class="settings-list-text">
                <strong>${meta.label}</strong>
                <span>Connected as ${p.email || p.displayName || ''}</span>
            </div>
            <button type="button" class="btn-settings-list-action danger" data-provider="${p.providerId}">Disconnect</button>
        `;
        list.appendChild(item);
    });

    if (!isGoogleUser(user)) {
        const item = document.createElement('div');
        item.className = 'settings-list-item';
        item.innerHTML = `
            <div class="settings-list-icon"><i class="ti ti-brand-google"></i></div>
            <div class="settings-list-text">
                <strong>Google</strong>
                <span>Not connected</span>
            </div>
            <button type="button" class="btn-settings-list-action" id="connectGoogleBtn">Connect</button>
        `;
        list.appendChild(item);
        document.getElementById('connectGoogleBtn').addEventListener('click', connectGoogle);
    }

    list.querySelectorAll('button[data-provider]').forEach((btn) => {
        btn.addEventListener('click', () => disconnectProvider(btn.dataset.provider));
    });
}

function disconnectProvider(providerId) {
    const user = auth.currentUser;
    if (user.providerData.length <= 1) {
        Swal.fire('Cannot disconnect', 'You need at least one sign-in method connected to your account.', 'warning');
        return;
    }

    Swal.fire({
        title: 'Disconnect this account?',
        text: 'You will no longer be able to sign in using this method.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, disconnect',
        cancelButtonText: 'Cancel',
    }).then((result) => {
        if (!result.isConfirmed) return;
        unlink(user, providerId)
            .then(() => {
                Swal.fire('Disconnected', '', 'success');
                renderConnectedAccounts(auth.currentUser);
                renderPasswordCardState(auth.currentUser);
            })
            .catch((error) => {
                console.error('Error disconnecting provider:', error);
                Swal.fire('Error', error.message, 'error');
            });
    });
}

function connectGoogle() {
    linkWithPopup(auth.currentUser, googleProvider)
        .then(() => {
            currentGooglePhotoURL = auth.currentUser.photoURL;
            loadAvatarFromStorage();
            renderConnectedAccounts(auth.currentUser);
            renderPasswordCardState(auth.currentUser);
            Swal.fire('Connected!', 'Your Google account is now linked.', 'success');
        })
        .catch((error) => {
            console.error('Error linking Google account:', error);
            Swal.fire('Error', error.message, 'error');
        });
}

// ===== Devices (current session only - no server-side session tracking) =====

function detectDevice() {
    const ua = navigator.userAgent;
    let os = 'Unknown OS';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X/i.test(ua)) os = 'macOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = 'Unknown browser';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

    return { os, browser };
}

function renderDeviceList() {
    const { os, browser } = detectDevice();
    const list = document.getElementById('deviceList');
    list.innerHTML = `
        <div class="settings-list-item">
            <div class="settings-list-icon"><i class="ti ti-device-desktop"></i></div>
            <div class="settings-list-text">
                <strong>${browser} on ${os}</strong>
                <span>Active now &middot; This device</span>
            </div>
            <span class="settings-current-badge">Current</span>
        </div>
    `;
}

// ===== Auth guard + populate the real signed-in user =====

onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = 'form.html';
        return;
    }
    currentUid = user.uid;
    currentGooglePhotoURL = isGoogleUser(user) ? user.photoURL : null;

    document.getElementById('profileNameInput').value = user.displayName || '';
    document.getElementById('profileEmailInput').value = user.email || '';
    loadAvatarFromStorage();

    renderPasswordCardState(user);
    renderConnectedAccounts(user);
    renderDeviceList();
});

// ===== Page init =====

document.addEventListener('DOMContentLoaded', () => {
    const isMenuCollapsed = JSON.parse(localStorage.getItem('menuCollapsed')) || false;
    applyMenuState(isMenuCollapsed);

    menuToggle.addEventListener('click', () => {
        const isCollapsed = !sidebar.classList.contains('collapsed');
        localStorage.setItem('menuCollapsed', isCollapsed);
        applyMenuState(isCollapsed);
    });

    initPreferences();
});

// ===== Logout =====

function logout() {
    signOut(auth).then(() => {
        window.location.href = 'form.html';
    });
}
window.logout = logout;
