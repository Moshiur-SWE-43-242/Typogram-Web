import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup,
  browserPopupRedirectResolver
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  console.log('Initiating neural sync via Google...');
  try {
    const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    console.log('Neural sync successful for:', result.user.email);
    return result.user;
  } catch (error: any) {
    console.error('Neural Sync Error:', error);
    
    if (error.code === 'auth/popup-blocked') {
        console.error('Popup blocked by node security protocols');
    } else if (error.code === 'auth/cancelled-popup-request') {
        console.warn('Sync cancelled by user or overlapping protocols');
    }
    throw error;
  }
}

// Connection test
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('Firebase connection successful');
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();
