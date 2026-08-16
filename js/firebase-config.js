import { initializeApp } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.2.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBYtzmjKrNWhJSBGxWpiGikQJUvrEAGazw",
  authDomain: "task-management-8593e.firebaseapp.com",
  databaseURL: "https://task-management-8593e-default-rtdb.firebaseio.com",
  projectId: "task-management-8593e",
  storageBucket: "task-management-8593e.firebasestorage.app",
  messagingSenderId: "386033705833",
  appId: "1:386033705833:web:867ca8426fb8f23c92d3f8",
  measurementId: "G-7J0DWWPXPR"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
