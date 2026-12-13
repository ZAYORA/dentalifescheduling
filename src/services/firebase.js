import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
export const firebaseConfigured = required.every(
  (key) => typeof firebaseConfig[key] === 'string' && firebaseConfig[key].trim() !== '',
);

// Starter tetap dapat dijalankan sebelum konfigurasi Firebase diisi.
// Tidak melakukan pembacaan, penulisan, atau seeding Firestore.
export const app = firebaseConfigured
  ? (getApps().some((item) => item.name === '[DEFAULT]') ? getApp() : initializeApp(firebaseConfig))
  : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
