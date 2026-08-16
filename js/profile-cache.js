// Caches lightweight profile info (name/photo) per email in localStorage, shared
// across pages, so invite lists / member avatars can show a real name/photo
// without re-hitting Firebase Auth.
const PROFILE_CACHE_KEY = "skilltask_user_profile_cache";

function loadProfileCache() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY)) || {};
  } catch (e) {
    return {};
  }
}

let profileCache = loadProfileCache();

export function cacheUserProfile(profile) {
  if (!profile || !profile.email) return;
  const key = profile.email.toLowerCase();
  const existing = profileCache[key] || {};
  profileCache[key] = {
    uid: profile.uid || existing.uid || null,
    name: profile.name || existing.name || key.split("@")[0],
    email: profile.email,
    photoURL: profile.photoURL || existing.photoURL || null,
  };
  localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profileCache));
}

export function getCachedProfile(email) {
  if (!email) return null;
  return profileCache[email.toLowerCase()] || null;
}

// Render an avatar: a photo if we have one cached, otherwise initials
export function avatarHtml(profile, className) {
  const name = (profile && profile.name) || "?";
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  if (profile && profile.photoURL) {
    return `<img src="${profile.photoURL}" alt="${name}" class="${className} avatar-img" title="${name}">`;
  }
  return `<div class="${className}" title="${name}">${initial}</div>`;
}
