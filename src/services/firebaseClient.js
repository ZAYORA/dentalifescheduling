import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const env = import.meta.env;
const useEmulators = env.VITE_FIREBASE_EMULATORS === 'true';

let clients;

export function firebaseClients() {
  if (clients) return clients;

  const config = useEmulators
    ? { projectId: 'demo-dentalife', apiKey: 'demo-key' }
    : {
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        appId: env.VITE_FIREBASE_APP_ID,
      };

  if (!config.apiKey || (!useEmulators && (!config.authDomain || !config.appId))) {
    throw new Error('Pengaturan Firebase Web belum lengkap di .env.local.');
  }

  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8181);
  }

  clients = { auth, db };
  return clients;
}
