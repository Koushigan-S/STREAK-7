import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyA_Lg-H6twiuZfdvZPdFei2MIPoqyATzMY',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'streak7-16fb9.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'streak7-16fb9',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'streak7-16fb9.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '57316228885',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:57316228885:web:02b68c62d6206d09ccb31c',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Explicitly set browser local persistence (Firebase standard default)
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error('Failed to set auth persistence:', err);
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const db = getFirestore(app);

export default app;
