import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { ref, get } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";
import { applyTranslations, setLanguage, currentLang } from "./i18n.js";

document.addEventListener('DOMContentLoaded', () => {
    // Apply the saved dark-mode preference (toggled on setting.html) on every page
    const isDarkMode = JSON.parse(localStorage.getItem('darkMode') || 'false');
    document.body.classList.toggle('dark-mode', isDarkMode);

    // Native hover tooltips on sidebar nav items (shows the label when collapsed)
    document.querySelectorAll('.sidebar .menu li a').forEach((link) => {
        const label = link.querySelector('.menu-text');
        if (label) link.title = label.textContent.trim();
    });

    // ===== Mobile off-canvas sidebar drawer (≤768px) =====
    // The sidebar itself is hidden off-screen at this breakpoint (see each page's
    // own CSS); #mobileMenuBtn/#sidebarBackdrop are the only way to reach it.
    const sidebarEl = document.getElementById('sidebar');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');

    function openMobileSidebar() {
        sidebarEl?.classList.add('mobile-open');
        sidebarBackdrop?.classList.add('open');
    }

    function closeMobileSidebar() {
        sidebarEl?.classList.remove('mobile-open');
        sidebarBackdrop?.classList.remove('open');
    }

    mobileMenuBtn?.addEventListener('click', openMobileSidebar);
    sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

    // The in-sidebar toggle button doubles as a close ("X") once the drawer is open
    document.getElementById('menuToggle')?.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 768px)').matches) closeMobileSidebar();
    });

    // Tapping a nav link should close the drawer too, not leave it covering the page
    document.querySelectorAll('.sidebar .menu li a').forEach((link) => {
        link.addEventListener('click', closeMobileSidebar);
    });

    // Derive the breadcrumb + page title from the sidebar's active link (re-run
    // after a language switch too, since the active link's label just got re-translated)
    const topbarTitle = document.getElementById('topbarTitle');
    const topbarCrumb = document.getElementById('topbarCrumb');
    function syncTopbarTitle() {
        const activeLink = document.querySelector('.sidebar .menu a.active .menu-text');
        const pageTitle = activeLink ? activeLink.textContent.trim() : document.title;
        if (topbarTitle) topbarTitle.textContent = pageTitle;
        if (topbarCrumb) topbarCrumb.textContent = pageTitle;
    }
    syncTopbarTitle();

    // A user counts as "signed in with Google" when Google is one of their linked providers.
    function isGoogleUser(user) {
        return (user.providerData || []).some((p) => p.providerId === 'google.com');
    }

    // Downloads + resizes an external photo (the Google account photo) into local
    // storage under the same key setting.js uses for uploaded photos, so it survives
    // even if the live Google URL later breaks (blocked, expired token, offline).
    function cacheExternalPhoto(uid, photoURL) {
        fetch(photoURL, { mode: 'cors' })
            .then((res) => res.blob())
            .then((blob) => new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error('Could not read the photo.'));
                reader.readAsDataURL(blob);
            }))
            .then((rawDataUrl) => new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => {
                    const size = 200;
                    const canvas = document.createElement('canvas');
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext('2d');
                    const scale = Math.max(size / img.width, size / img.height);
                    const w = img.width * scale;
                    const h = img.height * scale;
                    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.85));
                };
                img.onerror = () => reject(new Error('Could not decode the photo.'));
                img.src = rawDataUrl;
            }))
            .then((dataUrl) => {
                localStorage.setItem(`profile_${uid}`, JSON.stringify({ imageSrc: dataUrl }));
            })
            .catch((err) => {
                // Cross-origin fetch can fail (CORS, offline, ad-blocker) - the live
                // Google URL is still shown directly in the meantime, so this is a soft failure.
                console.warn('Could not cache Google profile photo:', err);
            });
    }

    // Reflect the profile picture into the navbar avatar. Prefers a photo the user
    // uploaded on setting.html (cached per-account by UID, matching setting.js, so
    // switching accounts on the same browser never shows another user's photo);
    // falls back to the Google account photo for users who signed in with Google,
    // and caches that Google photo locally the first time so it stops depending on
    // a live fetch to Google's servers on every future page load.
    function applyCachedAvatar(user) {
        let profile;
        try {
            profile = JSON.parse(localStorage.getItem(`profile_${user.uid}`));
        } catch {
            profile = null;
        }
        const cachedImageSrc = profile && profile.imageSrc;
        const googlePhotoURL = isGoogleUser(user) ? user.photoURL : null;
        const imageSrc = cachedImageSrc || googlePhotoURL;
        if (!imageSrc) return;

        if (!cachedImageSrc && googlePhotoURL) {
            cacheExternalPhoto(user.uid, googlePhotoURL);
        }

        // If the photo URL fails to load (blocked, expired Google token, offline...),
        // fall back to the plain user-circle icon instead of leaving a blank box.
        function replaceWithAvatar(iconEl, sizeClass) {
            if (!iconEl) return;
            const img = document.createElement('img');
            img.src = imageSrc;
            img.alt = '';
            img.className = `navbar-avatar ${sizeClass}`;
            img.addEventListener('error', () => {
                const fallbackIcon = document.createElement('i');
                fallbackIcon.className = 'ti ti-user-circle';
                img.replaceWith(fallbackIcon);
            });
            iconEl.replaceWith(img);
        }

        replaceWithAvatar(document.querySelector('.navbar-profile-btn > i.ti-user-circle'), 'navbar-avatar-small');
        replaceWithAvatar(document.querySelector('.navbar-profile-summary > i.ti-user-circle'), 'navbar-avatar-large');
    }

    // Populate profile info once signed in (auth-guard.js handles the sign-out redirect)
    onAuthStateChanged(auth, (user) => {
        if (!user) return;
        const displayName = user.displayName || 'Account';
        const firstName = displayName.split(' ')[0];

        const navbarUserName = document.getElementById('navbarUserName');
        const navbarProfileName = document.getElementById('navbarProfileName');
        const navbarProfileEmail = document.getElementById('navbarProfileEmail');

        if (navbarUserName) navbarUserName.textContent = firstName;
        if (navbarProfileEmail) navbarProfileEmail.textContent = user.email || '';

        // Rebuild the name text (keeping the verified badge <i> element) rather than
        // overwriting textContent, which would wipe out the badge icon.
        const verifiedBadge = document.getElementById('navbarVerifiedBadge');
        if (navbarProfileName) {
            navbarProfileName.childNodes[0].textContent = displayName + ' ';
        }
        if (verifiedBadge) {
            const verified = isGoogleUser(user);
            verifiedBadge.classList.toggle('is-verified', verified);
            verifiedBadge.title = verified ? 'Verified via Google' : 'Not verified';
        }

        applyCachedAvatar(user);

        // Admin badge: looked up from admins/{uid} in the database, not a client-trusted claim
        const adminBadge = document.getElementById('navbarAdminBadge');
        if (adminBadge) {
            get(ref(db, `admins/${user.uid}`))
                .then((snap) => {
                    adminBadge.style.display = snap.exists() ? 'inline-flex' : 'none';
                })
                .catch(() => {
                    adminBadge.style.display = 'none';
                });
        }
    });

    // Generic dropdown open/close + click-outside-to-close
    const dropdowns = [
        { wrap: 'langDropdownWrap', menu: 'langDropdownMenu' },
        { wrap: 'profileDropdownWrap', menu: 'profileDropdownMenu' }
    ];

    function closeAllDropdowns() {
        dropdowns.forEach(({ menu }) => {
            document.getElementById(menu)?.classList.remove('open');
        });
    }

    dropdowns.forEach(({ wrap, menu }) => {
        const wrapEl = document.getElementById(wrap);
        const menuEl = document.getElementById(menu);
        if (!wrapEl || !menuEl) return;

        const trigger = wrapEl.querySelector('button');
        trigger.addEventListener('click', (event) => {
            event.stopPropagation();
            const isOpen = menuEl.classList.contains('open');
            closeAllDropdowns();
            if (!isOpen) menuEl.classList.add('open');
        });
    });

    document.addEventListener('click', closeAllDropdowns);

    // Language switcher - actually translates the page now via i18n.js
    const langLabel = document.getElementById('langDropdownLabel');
    if (langLabel) langLabel.textContent = currentLang() === 'km' ? 'ភាសាខ្មែរ' : 'English';

    document.querySelectorAll('.navbar-dropdown-item[data-lang]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const lang = btn.dataset.lang;
            setLanguage(lang);
            if (langLabel) langLabel.textContent = lang === 'km' ? 'ភាសាខ្មែរ' : 'English';
            syncTopbarTitle();
            closeAllDropdowns();
        });
    });

    // Log out
    const logoutBtn = document.getElementById('navbarLogoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            signOut(auth).then(() => {
                window.location.href = 'form.html';
            });
        });
    }
});
