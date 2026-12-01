import { initializeApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCsMsImlcADEKuJF6gE4rMVgfw4vqf9eJM",
  authDomain: "kokky-hot-spring-hop-2027.firebaseapp.com",
  projectId: "kokky-hot-spring-hop-2027",
  storageBucket: "kokky-hot-spring-hop-2027.firebasestorage.app",
  messagingSenderId: "461477344871",
  appId: "1:461477344871:web:e2f7be7f90f1e54f1c06c2"
};

// initialize Firebase
const app = initializeApp(firebaseConfig);

// export database + auth so other files can use them
export const db = getFirestore(app);
export const auth = getAuth(app);

// sign in anonymously (auto, no popup)
export const authReady = signInAnonymously(auth).catch(console.error);
