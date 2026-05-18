import { create } from 'zustand';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, db, signInWithGoogle } from '../lib/firebase';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role?: 'admin' | 'user';
  badges: string[];
  stats: {
    highestWpm: number;
    highestAccuracy: number;
    averageWpm: number;
    averageAccuracy: number;
    totalTests: number;
    totalXP: number;
    level: number;
    coins: number;
    totalWords?: number;
    totalLetters?: number;
    highestCorrectWords?: number;
  };
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isSigningIn: boolean;
  isLoggingOut: boolean;
  isSuperAdmin: boolean;
  error: string | null;
  setUser: (user: User | null) => void;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  setError: (error: string | null) => void;
  fetchProfile: (uid: string) => Promise<void>;
  updateStats: (wpm: number, accuracy: number, contestId?: string, extra?: { mistakes: number, backspaces: number, correctWords: number, letterCount: number }) => Promise<void>;
}

const ADM_EMAILS = [
    'riat.moshiur22@gmail.com', 
    'riat.moshiur22@diu.edu.bd',
    'riat.moshiur.22@gmail.com',
    'rahaman242-35-606@diu.edu.bd'
];

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
  isSigningIn: false,
  isLoggingOut: false,
  isSuperAdmin: false,
  error: null,
  setUser: (user) => {
    console.log('Auth state update. User present:', !!user);
    const isAdm = user?.email ? ADM_EMAILS.includes(user.email.toLowerCase()) : false;
    
    if (user) {
      set({ user, isAdmin: isAdm, isSuperAdmin: isAdm });
      // Safety timeout for loading state
      const loadingTimeout = setTimeout(() => {
        if (get().loading) {
          console.warn('Profile sync taking longer than expected. Force-unlocking UI.');
          set({ loading: false });
        }
      }, 5000);

      get().fetchProfile(user.uid).finally(() => {
        clearTimeout(loadingTimeout);
        set({ loading: false });
      });
    } else {
      set({ user: null, profile: null, isAdmin: false, isSuperAdmin: false, loading: false });
    }
  },
  setError: (error) => {
    console.log('Auth error set:', error);
    set({ error });
  },
  login: async () => {
    if (get().isSigningIn) {
        console.warn('Sync already in progress. Ignoring request.');
        return;
    }
    console.log('User triggered login protocol.');
    set({ isSigningIn: true, error: null });
    try {
      await signInWithGoogle();
      console.log('Login implementation completed.');
    } catch (error: any) {
      console.error('Store login error path:', error);
      let errorMsg = 'Neural synchronization protocol failed.';
      if (error.code === 'auth/popup-blocked') {
        errorMsg = 'Neural Gate Blocked: Please allow popups or open the app in a new tab.';
      } else if (error.code === 'auth/cancelled-popup-request') {
        errorMsg = 'Neural handshake interrupted.';
      } else if (error.message?.includes('closed by user')) {
        errorMsg = 'Neural sync cancelled by pilot.';
      }
      set({ error: errorMsg });
    } finally {
      set({ isSigningIn: false });
    }
  },
  logout: async () => {
    set({ isLoggingOut: true, error: null });
    try {
      // 1. Sign out from Firebase
      await auth.signOut();
      
      // 2. Clear local storage
      localStorage.clear();
      sessionStorage.clear();
      
      // 3. Reset state
      set({ 
        user: null, 
        profile: null, 
        isAdmin: false, 
        isSuperAdmin: false, 
        error: null, 
        loading: false, 
        isLoggingOut: false 
      });

      // 4. Force redirect
      window.location.href = '/';
    } catch (error: any) {
      console.error('Logout error:', error);
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = '/';
    }
  },
  fetchProfile: async (uid) => {
    try {
      const userDoc = doc(db, 'users', uid);
      const snap = await getDoc(userDoc);
      
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        set({ profile: { ...data, badges: data.badges || [] } });
      } else {
        // Initialize new profile
        const { user } = get();
        if (!user) return;
        
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || 'Typogrammer',
          email: user.email || '',
          photoURL: user.photoURL || '',
          role: ADM_EMAILS.includes(user.email?.toLowerCase() || '') ? 'admin' : 'user',
          badges: [],
          stats: {
            highestWpm: 0,
            highestAccuracy: 0,
            averageWpm: 0,
            averageAccuracy: 0,
            totalTests: 0,
            totalXP: 0,
            level: 1,
            coins: 100
          }
        };
        await setDoc(userDoc, { 
          ...newProfile, 
          isAdmin: ADM_EMAILS.includes(user.email?.toLowerCase() || ''),
          createdAt: serverTimestamp() 
        });
        set({ profile: newProfile });
      }
    } catch (error: any) {
      console.error('Error fetching profile:', error);
      if (error.code !== 'permission-denied') {
        set({ error: 'Failed to synchronize neural profile data.' });
      }
    }
  },
  updateStats: async (wpm, accuracy, contestId, extra) => {
    const { profile, user } = get();
    if (!profile || !user) return;

    const newTests = profile.stats.totalTests + 1;
    const newAvgWpm = (profile.stats.averageWpm * profile.stats.totalTests + wpm) / newTests;
    const newAvgAcc = (profile.stats.averageAccuracy * profile.stats.totalTests + accuracy) / newTests;
    const newHighestWpm = Math.max(profile.stats.highestWpm, wpm);
    const newHighestAccuracy = Math.max(profile.stats.highestAccuracy || 0, accuracy);
    
    // Advanced metrics
    const newTotalWords = (profile.stats.totalWords || 0) + (extra?.correctWords || 0);
    const newTotalLetters = (profile.stats.totalLetters || 0) + (extra?.letterCount || 0);
    const newHighestCorrectWords = Math.max(profile.stats.highestCorrectWords || 0, extra?.correctWords || 0);

    const xpGained = Math.floor(wpm * (accuracy / 100)) * 5; // Balanced XP
    const newXP = profile.stats.totalXP + xpGained;
    const newLevel = Math.floor(Math.sqrt(newXP / 100)) + 1; // Square root scaling for levels
    const coinsGained = Math.floor(wpm / 10) + (accuracy === 100 ? 50 : 0);

    // Award badges
    const newBadges = [...(profile.badges || [])];
    if (newHighestWpm >= 50 && !newBadges.includes('speed_demon_50')) newBadges.push('speed_demon_50');
    if (newHighestWpm >= 80 && !newBadges.includes('high_velocity_80')) newBadges.push('high_velocity_80');
    if (newHighestWpm >= 100 && !newBadges.includes('sonic_scribe_100')) newBadges.push('sonic_scribe_100');
    if (newHighestWpm >= 120 && !newBadges.includes('neural_overdrive_120')) newBadges.push('neural_overdrive_120');
    if (accuracy === 100 && !newBadges.includes('pixel_perfect')) newBadges.push('pixel_perfect');
    if (newLevel >= 10 && !newBadges.includes('veteran_node')) newBadges.push('veteran_node');
    if (newLevel >= 25 && !newBadges.includes('cyber_sentinel')) newBadges.push('cyber_sentinel');
    if (newTests >= 100 && !newBadges.includes('marathon_scribe')) newBadges.push('marathon_scribe');

    const updatedProfile = {
      ...profile,
      badges: newBadges,
      stats: {
        ...profile.stats,
        totalTests: newTests,
        averageWpm: Math.round(newAvgWpm),
        averageAccuracy: Math.round(newAvgAcc),
        highestWpm: newHighestWpm,
        highestAccuracy: newHighestAccuracy,
        totalXP: newXP,
        level: newLevel,
        coins: profile.stats.coins + coinsGained,
        totalWords: newTotalWords,
        totalLetters: newTotalLetters,
        highestCorrectWords: newHighestCorrectWords
      }
    };

    // 1. Update user profile
    await updateDoc(doc(db, 'users', user.uid), {
      'stats': updatedProfile.stats,
      'badges': updatedProfile.badges
    });

    // 2. Save individual record
    const recordId = `REC-${Date.now()}`;
    await setDoc(doc(db, 'records', recordId), {
      uid: user.uid,
      displayName: profile.displayName,
      wpm,
      accuracy,
      xpGained,
      coinsGained,
      mistakes: extra?.mistakes || 0,
      backspaces: extra?.backspaces || 0,
      correctWords: extra?.correctWords || 0,
      letterCount: extra?.letterCount || 0,
      contestId: contestId || null,
      timestamp: serverTimestamp()
    });

    set({ profile: updatedProfile });
  }
}));

// Initialize auth listener
onAuthStateChanged(auth, (user) => {
  useAuthStore.getState().setUser(user);
});
