import { create } from 'zustand';
import { doc, onSnapshot, updateDoc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface SystemAssets {
  logoUrl: string | null;
  developerPhotoUrl: string | null;
}

interface SystemState {
  assets: SystemAssets;
  isLoading: boolean;
  updateAsset: (key: keyof SystemAssets, url: string) => Promise<void>;
  initialize: () => () => void;
}

export const useSystemStore = create<SystemState>((set) => ({
  assets: {
    logoUrl: null,
    developerPhotoUrl: null,
  },
  isLoading: true,
  updateAsset: async (key, url) => {
    const assetDoc = doc(db, 'system_config', 'assets');
    try {
      await updateDoc(assetDoc, { [key]: url });
    } catch (e) {
      // If doc doesn't exist, create it
      await setDoc(assetDoc, { [key]: url }, { merge: true });
    }
  },
  initialize: () => {
    const assetDoc = doc(db, 'system_config', 'assets');
    const unsub = onSnapshot(assetDoc, (snapshot) => {
      if (snapshot.exists()) {
        set({ assets: snapshot.data() as SystemAssets, isLoading: false });
      } else {
        set({ isLoading: false });
      }
    });
    return unsub;
  },
}));
