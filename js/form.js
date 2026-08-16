import { auth } from "./firebase-config.js";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signInWithPopup,
    GoogleAuthProvider,
    updateProfile,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";

const googleProvider = new GoogleAuthProvider();

document.addEventListener('DOMContentLoaded', function() {
    const signupForm = document.getElementById('signupForm');
    const loginForm = document.getElementById('loginForm');
    const authError = document.getElementById('authError');

    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');
    const loginSwitchText = document.getElementById('loginSwitchText');
    const registerSwitchText = document.getElementById('registerSwitchText');
    const goRegister = document.getElementById('goRegister');
    const goLogin = document.getElementById('goLogin');

    function showError(message) {
        authError.classList.remove('success');
        authError.textContent = message;
        authError.classList.add('visible');
    }

    function showSuccess(message) {
        authError.classList.add('success');
        authError.textContent = message;
        authError.classList.add('visible');
    }

    function clearError() {
        authError.textContent = '';
        authError.classList.remove('visible', 'success');
    }

    // Map Firebase Auth error codes to user-friendly messages
    function friendlyError(error) {
        switch (error.code) {
            case 'auth/email-already-in-use':
                return 'An account with this email already exists. Please log in.';
            case 'auth/weak-password':
                return 'Password should be at least 6 characters.';
            case 'auth/invalid-email':
                return 'Please enter a valid email address.';
            case 'auth/user-not-found':
            case 'auth/wrong-password':
            case 'auth/invalid-credential':
                return 'Incorrect email or password.';
            case 'auth/too-many-requests':
                return 'Too many attempts. Please try again later.';
            case 'auth/popup-blocked':
                return 'Please allow pop-ups for Google sign-in.';
            case 'auth/account-exists-with-different-credential':
                return 'An account already exists with this email using a different sign-in method.';
            case 'auth/unauthorized-domain':
                return 'This domain isn\'t authorized for sign-in yet. Add it in Firebase Console under Authentication > Settings > Authorized domains.';
            default:
                return error.message || 'Something went wrong. Please try again.';
        }
    }

    // Switch to the Login tab/form
    function showLogin() {
        clearError();
        loginForm.style.display = 'flex';
        signupForm.style.display = 'none';
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        loginSwitchText.style.display = 'block';
        registerSwitchText.style.display = 'none';
    }

    // Switch to the Register tab/form
    function showRegister() {
        clearError();
        loginForm.style.display = 'none';
        signupForm.style.display = 'flex';
        tabLogin.classList.remove('active');
        tabRegister.classList.add('active');
        loginSwitchText.style.display = 'none';
        registerSwitchText.style.display = 'block';
    }

    tabLogin.addEventListener('click', showLogin);
    tabRegister.addEventListener('click', showRegister);
    goRegister.addEventListener('click', showRegister);
    goLogin.addEventListener('click', showLogin);

    // Toggle password visibility
    document.querySelectorAll('.toggle-password').forEach(function(btn) {
        btn.addEventListener('click', function() {
            const input = document.getElementById(btn.dataset.target);
            const icon = btn.querySelector('i');
            const isHidden = input.type === 'password';
            input.type = isHidden ? 'text' : 'password';
            icon.classList.toggle('ti-eye', !isHidden);
            icon.classList.toggle('ti-eye-off', isHidden);
        });
    });

    // Google sign-in
    document.getElementById('googleBtn').addEventListener('click', async function() {
        clearError();
        try {
            await signInWithPopup(auth, googleProvider);
            location.href = 'dashboard.html';
        } catch (error) {
            // User closing the popup isn't an error worth showing
            if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') {
                return;
            }
            showError(friendlyError(error));
        }
    });

    // Handle signup form submission
    signupForm.addEventListener('submit', async function(event) {
        event.preventDefault();
        clearError();

        const firstName = document.getElementById('firstName').value.trim();
        const lastName = document.getElementById('lastName').value.trim();
        const email = document.getElementById('signupEmail').value.trim();
        const password = document.getElementById('signupPassword').value;

        if (!firstName || !lastName || !email || !password) {
            showError('Please fill in all fields.');
            return;
        }

        try {
            const credential = await createUserWithEmailAndPassword(auth, email, password);
            await updateProfile(credential.user, { displayName: `${firstName} ${lastName}` });
            // Signup signs the user in automatically, so go straight to the dashboard
            location.href = 'dashboard.html';
        } catch (error) {
            showError(friendlyError(error));
        }
    });

    // Handle login form submission
    loginForm.addEventListener('submit', async function(event) {
        event.preventDefault();
        clearError();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        if (!email || !password) {
            showError('Please fill in all fields.');
            return;
        }

        try {
            await signInWithEmailAndPassword(auth, email, password);
            location.href = 'dashboard.html';
        } catch (error) {
            showError(friendlyError(error));
        }
    });

    // Handle "Forgot password?" - sends a real Firebase password reset email
    const forgotPasswordLink = document.getElementById('forgotPasswordLink');
    forgotPasswordLink.addEventListener('click', async function(event) {
        event.preventDefault();
        clearError();

        const email = document.getElementById('email').value.trim();
        if (!email) {
            showError('Enter your email above first, then click "Forgot password?".');
            return;
        }

        try {
            await sendPasswordResetEmail(auth, email);
            showSuccess(`Password reset link sent to ${email}. Check your inbox.`);
        } catch (error) {
            showError(friendlyError(error));
        }
    });
});
