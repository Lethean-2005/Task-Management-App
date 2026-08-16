import { auth } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";

onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = "form.html";
    }
});

const signOutBtn = document.getElementById("sidebarSignOut");
if (signOutBtn) {
    signOutBtn.addEventListener("click", (event) => {
        event.preventDefault();
        signOut(auth).then(() => {
            window.location.href = "form.html";
        });
    });
}
