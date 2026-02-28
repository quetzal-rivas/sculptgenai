
'use client';

import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, connectAuthEmulator } from 'firebase/auth';
import { Firestore, getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFirebaseConfig } from '@/firebase/config';

let firebaseApp: FirebaseApp;
let auth: Auth;
let firestore: Firestore;

function initializeFirebase() {
    if (getApps().length === 0) {
        const firebaseConfig = getFirebaseConfig();
        firebaseApp = initializeApp(firebaseConfig);
        auth = getAuth(firebaseApp);
        firestore = getFirestore(firebaseApp);

        // Connect to emulators in development
        if (process.env.NODE_ENV === 'development') {
            // It's important to check if the emulators are already running to avoid errors
            // @ts-ignore
            if (!auth.emulatorConfig) {
              connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
            }
            // @ts-ignore
            if (!firestore.emulatorConfig) {
              connectFirestoreEmulator(firestore, 'localhost', 8080);
            }
        }
    } else {
        firebaseApp = getApp();
        auth = getAuth(firebaseApp);
        firestore = getFirestore(firebaseApp);
    }
    return { firebaseApp, auth, firestore };
}


export { initializeFirebase };
export * from './provider';
export * from './auth/use-user';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
