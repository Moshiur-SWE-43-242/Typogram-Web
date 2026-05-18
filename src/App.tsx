import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutGrid, Sword, Trophy, Terminal, Plus, LogOut, MessageSquare, Menu, X as CloseIcon, Settings, Volume2, Zap, Shield, Cpu, Globe, Rocket, HelpCircle, Github, Linkedin } from 'lucide-react';
import { LandingPage } from './pages/Landing';
import { ContestPage } from './pages/Contest';
import { Dashboard } from './pages/Dashboard';
import { HostContest } from './pages/HostContest';
import { GameArena } from './pages/GameArena';
import { Leaderboard } from './pages/Leaderboard';
import { ContestsManager } from './pages/Contests';
import { Certificate } from './pages/Certificate';
import { AIHelpCenter } from './components/AIHelpCenter';
import { TypogramLogo } from './components/TypogramLogo';
import { useAuthStore } from './store/useAuthStore';
import { useSettingsStore } from './store/useSettingsStore';
import { useSystemStore } from './store/useSystemStore';
import { auth, db } from './lib/firebase';
import { doc, updateDoc, setDoc, serverTimestamp, collection, onSnapshot } from 'firebase/firestore';
import { cn } from './lib/utils';

export default function App() {
  const { initialize } = useSystemStore();
  
  React.useEffect(() => {
    return initialize();
  }, []);

  return (
    <Router>
      <AppContent />
    </Router>
  );
}

function AppContent() {
  const { user, profile, login, isSigningIn, isLoggingOut, isAdmin, logout, error, setError, loading } = useAuthStore();
  const { volume, setVolume } = useSettingsStore();
  const { assets, updateAsset } = useSystemStore();
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [currentUpdateKey, setCurrentUpdateKey] = useState<'logoUrl' | 'developerPhotoUrl' | 'profilePhoto' | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Firestore Error Handler (Skill Requirement)
  const handleFirestoreError = React.useCallback((error: any, operation: string, path: string) => {
    const info = {
      error: error.message || String(error),
      operation,
      path,
      auth: {
        uid: user?.uid,
        email: user?.email
      }
    };
    console.error('FIRESTORE_ERROR:', JSON.stringify(info));
    // Optionally alert the user or show a global error toast
  }, [user]);

  // Presence Tracking
  React.useEffect(() => {
    if (!db) return;

    let active = true;
    let unsub: (() => void) | undefined;
    let interval: NodeJS.Timeout | undefined;

    const setupPresence = async () => {
      const sessionId = `VIBE-${Math.random().toString(36).substr(2, 9)}`;
      const presenceRef = doc(db, 'presence', user?.uid || sessionId);
      
      const updatePresence = async () => {
        if (!active || useAuthStore.getState().isLoggingOut) return;
        try {
          await setDoc(presenceRef, {
            lastSeen: serverTimestamp(),
            uid: user?.uid || null,
            displayName: profile?.displayName || 'Anonymous Pilot'
          });
        } catch (e: any) {
          if (active && e.code !== 'permission-denied' && e.code !== 'cancelled') {
            handleFirestoreError(e, 'write', 'presence');
          }
        }
      };

      await updatePresence();
      if (!active) return;
      
      interval = setInterval(updatePresence, 30000);

      const q = collection(db, 'presence');
      unsub = onSnapshot(q, (snapshot) => {
        if (!active) return;
        const now = Date.now();
        const activeDocs = snapshot.docs.filter(doc => {
          const data = doc.data();
          if (!data.lastSeen) return true;
          const lastSeen = data.lastSeen.seconds * 1000;
          return (now - lastSeen) < 120000;
        });
        setOnlineCount(Math.max(1, activeDocs.length));
      }, (err) => {
        if (active && !useAuthStore.getState().isLoggingOut) {
          handleFirestoreError(err, 'list', 'presence');
        }
      });
    };

    setupPresence();

    return () => {
      active = false;
      if (interval) clearInterval(interval);
      if (unsub) unsub();
    };
  }, [user, profile, handleFirestoreError]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err: any) {
      console.error('Logout error handler:', err);
      setError('Neural decoupling failed. Emergency reset initiated.');
    }
  };

  const isSuperAdmin = React.useMemo(() => {
    const email = user?.email?.toLowerCase() || '';
    return [
      'riat.moshiur22@gmail.com',
      'riat.moshiur22@diu.edu.bd',
      'riat.moshiur.22@gmail.com',
      'rahaman242-35-606@diu.edu.bd'
    ].includes(email);
  }, [user]);

  const handleUpdateImage = React.useCallback((key: 'logoUrl' | 'developerPhotoUrl' | 'profilePhoto') => {
    setCurrentUpdateKey(key);
    fileInputRef.current?.click();
  }, []);

  React.useEffect(() => {
    (window as any).triggerUpdateImage = handleUpdateImage;
    (window as any).triggerToggleSettings = () => setShowSettings(prev => !prev);
    return () => {};
  }, [handleUpdateImage]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && currentUpdateKey) {
      // 1. Basic size check (approx 5MB limit for base64 safety)
      if (file.size > 5 * 1024 * 1024) {
        setError('File too large. Neural buffer limit is 5MB.');
        e.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        
        // 2. Compress image if it's still large or just for safety
        const img = new Image();
        img.src = base64String;
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);

          try {
            if (currentUpdateKey === 'profilePhoto') {
              if (user) {
                const userRef = doc(db, 'users', user.uid);
                await updateDoc(userRef, { photoURL: compressedBase64 });
                await useAuthStore.getState().fetchProfile(user.uid);
              }
            } else {
              await updateAsset(currentUpdateKey, compressedBase64);
            }
          } catch (err: any) {
            console.error('Neural Sync Error:', err);
            setError(`Neural sync failed: ${err.code || err.message || 'Access Denied'}.`);
          } finally {
            e.target.value = '';
          }
        };
      };
      reader.readAsDataURL(file);
    }
  };

  const AboutPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-5xl mx-auto space-y-20">
      <header className="text-center space-y-8">
        <motion.div 
          whileHover={isSuperAdmin ? { scale: 1.05, cursor: 'pointer' } : {}}
          onClick={() => isSuperAdmin && setShowSettings(true)}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="inline-block px-6 py-2 bg-[#00F3FF]/10 border border-[#00F3FF]/30 rounded-full text-xs font-black text-[#00F3FF] uppercase tracking-[0.4em] mb-4 shadow-[0_0_30px_rgba(0,243,255,0.2)] active:scale-95 transition-all cursor-default"
        >
          Neural Architecture / MiraCore v2.0.4
        </motion.div>
        <motion.h1 
          whileHover={isSuperAdmin ? { scale: 1.02, cursor: 'pointer' } : {}}
          onClick={() => isSuperAdmin && setShowSettings(true)}
          className="text-8xl font-black italic tracking-tighter uppercase leading-tight group/about-title"
        >
          About <span className="text-[#00F3FF] drop-shadow-[0_0_20px_rgba(0,243,255,0.5)] group-hover/about-title:drop-shadow-[0_0_40px_rgba(0,243,255,0.8)] transition-all">Typogram</span>
        </motion.h1>
        <div className="relative group/about-header max-w-4xl mx-auto">
          <p className="text-white/40 text-xl uppercase tracking-[0.3em] font-bold">
            Developed by <span className="text-white">MiraCore Logix</span> / A subsidiary of <span className="text-[#8B5CF6]">M-Square Devs</span>
          </p>
          {isSuperAdmin && (
            <motion.button 
              whileHover={{ scale: 1.1 }}
              onClick={() => setShowSettings(true)}
              className="absolute -right-12 top-1/2 -translate-y-1/2 p-2 bg-white/5 border border-white/10 rounded-lg text-[#00F3FF] opacity-0 group-hover/about-header:opacity-100 transition-opacity hover:bg-[#00F3FF]/10 active:scale-95 shadow-[0_0_15px_rgba(0,243,255,0.2)]"
              title="System Configuration"
            >
              <Settings className="w-4 h-4" />
            </motion.button>
          )}
        </div>
      </header>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {[
          { title: 'The Vision', text: 'Typogram was born from a desire to turn data entry into a high-octane neural experience. We believe your keyboard is your sword in the digital arena.', icon: Rocket, color: 'from-[#00F3FF] to-[#00D8FF]' },
          { title: 'MiraCore Engine', text: 'Our proprietary synchronization protocol ensures that every keystroke is registered and verified across the global grid in under 5ms.', icon: Cpu, color: 'from-[#8B5CF6] to-[#7C3AED]' },
          { title: 'Global Grid', text: 'With nodes spanning across 4 continents, Typogram connects elites from every corner of the globe in a singular, unified stream.', icon: Globe, color: 'from-[#00FF95] to-[#00E686]' }
        ].map((card, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            whileHover={{ y: -10, scale: 1.02 }}
            className="p-10 bg-[#0B0F19] border border-white/10 rounded-[3rem] space-y-6 relative overflow-hidden group shadow-2xl"
          >
            <div className={cn("absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity bg-gradient-to-br", card.color)} />
            <div className={cn("w-16 h-16 rounded-2xl flex items-center justify-center text-[#0B0F19] bg-gradient-to-br shadow-lg", card.color)}>
              <card.icon className="w-8 h-8" />
            </div>
            <h2 className="text-3xl font-black italic text-white uppercase tracking-tight">{card.title}</h2>
            <p className="text-white/50 text-sm leading-relaxed font-bold tracking-tight">
              {card.text}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="p-16 bg-white/[0.02] border border-white/5 rounded-[5rem] space-y-12 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#00F3FF]/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />
        
        <div className="flex flex-col md:flex-row items-center gap-16 relative z-10">
          <motion.div 
            whileHover={{ rotate: 5, scale: 1.05 }}
            className="relative"
          >
            <img 
              src={assets.developerPhotoUrl || "https://api.dicebear.com/7.x/avataaars/svg?seed=Moshiur"} 
              className="w-56 h-56 rounded-[4rem] border-8 border-white/5 shadow-[0_0_80px_rgba(0,243,255,0.2)] object-cover"
              alt="Lead Architect"
            />
            {isSuperAdmin && (
              <motion.button 
                animate={{ scale: [1, 1.1, 1], boxShadow: ['0 0 20px rgba(0,243,255,0.2)', '0 0 40px rgba(0,243,255,0.5)', '0 0 20px rgba(0,243,255,0.2)'] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                onClick={() => handleUpdateImage('developerPhotoUrl')}
                className="absolute top-2 right-2 p-2 bg-[#00F3FF] text-[#0B0F19] rounded-xl shadow-xl hover:scale-125 active:scale-95 transition-all z-20"
                title="Update Profile Image"
              >
                <Plus className="w-4 h-4" />
              </motion.button>
            )}
            <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-[#00F3FF] rounded-2xl flex items-center justify-center text-[#0B0F19] shadow-xl border-4 border-[#0B0F19]">
              <Sword className="w-8 h-8" />
            </div>
          </motion.div>
          
          <div className="space-y-8 flex-1">
            <div className="space-y-2">
               <div className="text-xs font-black text-[#00F3FF] uppercase tracking-[0.5em]">Lead Neural Architect</div>
               <h2 className="text-6xl font-black italic uppercase tracking-tighter leading-tight text-white">Md Moshiur <br /> Rahaman Riat</h2>
               <p className="text-[#8B5CF6] font-mono text-lg tracking-[0.2em] uppercase font-bold">Founder / M-Square Devs</p>
            </div>
            <p className="text-white/60 text-xl leading-relaxed italic font-medium">
              "Starting as a solo developer with a dream of building the ultimate typing arena, I founded MiraCore Logix to turn that vision into a global protocol. With a history of building complex real-time systems and high-fidelity UIs, Typogram is the culmination of our engineering journey at M-Square Devs."
            </p>
            <div className="flex flex-wrap gap-4">
               {[
                 { label: '50+ Neural Nodes', icon: <Globe className="w-4 h-4" /> },
                 { label: 'Elite Scribe Status', icon: <Terminal className="w-4 h-4" /> },
                 { label: 'Cloud Architect', icon: <Shield className="w-4 h-4" /> }
               ].map(stat => (
                 <div key={stat.label} className="px-6 py-3 bg-white/5 border border-white/10 rounded-full text-[11px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2 hover:bg-white/10 hover:text-white transition-all cursor-default">
                   {stat.icon} {stat.label}
                 </div>
               ))}
            </div>
          </div>
        </div>

        <div className="border-t border-white/5 pt-16 space-y-12">
            <h3 className="text-2xl font-black italic uppercase tracking-[0.4em] text-[#00F3FF] text-center">Neural Timeline / Working History</h3>
            <div className="grid md:grid-cols-4 gap-8">
                {[
                    { year: '2022', title: 'Foundation Node', event: 'M-Square Devs founded. Initial protocol discovery and architectural sketches.' },
                    { year: '2023', title: 'MiraCore Engine', event: 'v1.0 release. High-frequency synchronization stable and ready for scale.' },
                    { year: '2024', title: 'Global Grid', event: 'Typogram Public Beta. Connecting neural frequencies globally for the first time.' },
                    { year: '2025', title: 'Neural Tiers', event: 'Scalable Arenas and Verifiable Certificates globally deployed via the Grid.' }
                ].map((item, i) => (
                    <motion.div 
                      key={i} 
                      className="space-y-4 group"
                      whileHover={{ y: -5 }}
                    >
                        <div className="flex justify-between items-end">
                            <div className="text-xl font-mono text-[#00F3FF] font-bold group-hover:scale-110 transition-transform origin-left">{item.year}</div>
                            <div className="text-[10px] font-black uppercase text-white/20">{item.title}</div>
                        </div>
                        <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                            <motion.div 
                                initial={{ width: 0 }}
                                whileInView={{ width: '100%' }}
                                transition={{ duration: 1.5, delay: i * 0.3 }}
                                className="h-full bg-gradient-to-r from-[#00F3FF] to-[#8B5CF6]"
                            />
                        </div>
                        <p className="text-xs text-white/40 font-bold uppercase tracking-wider group-hover:text-white/70 transition-colors leading-relaxed">
                            {item.event}
                        </p>
                    </motion.div>
                ))}
            </div>
        </div>
      </div>
    </div>
  );

  const SupportPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-4xl mx-auto space-y-20">
      <header className="text-center space-y-8">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-20 h-20 bg-[#FF4D6D]/10 text-[#FF4D6D] rounded-[2rem] flex items-center justify-center mx-auto mb-4 border border-[#FF4D6D]/20 shadow-[0_0_40px_rgba(255,77,109,0.1)]"
        >
          <HelpCircle className="w-10 h-10" />
        </motion.div>
        <h1 className="text-8xl font-black italic tracking-tighter uppercase leading-tight text-white">Help <span className="text-[#FF4D6D] drop-shadow-[0_0_20px_rgba(255,77,109,0.5)]">Terminal</span></h1>
        <p className="text-white/40 text-xl uppercase tracking-[0.3em] font-bold">Neural link support & protocol troubleshooting.</p>
      </header>
      <div className="grid gap-8">
        {[
          { q: 'Neural Frequency Mismatch', a: 'Check your internet connection. MiraCore requires a stable 60Hz pulse. Fluctuations in packet stream can cause decoupling.', icon: Zap },
          { q: 'Sync Latency Issues', a: 'Proximity to our edge nodes matters. Try switching your neural gateway or refreshing your global DNS cache.', icon: Volume2 },
          { q: 'Profile Decoupling', a: 'Re-authenticate via the global Sync Profile button. If persistent, your neural handshake might be corrupted.', icon: LogOut },
          { q: 'Arena Credit Mining', a: 'Tokens are mined through consistency. 100% accuracy yields high rewards, while speed increases the mining frequency.', icon: Trophy }
        ].map((item, i) => (
          <motion.div 
            key={i} 
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.1 }}
            className="p-12 bg-[#0B0F19] border border-white/10 rounded-[3rem] space-y-6 hover:border-[#FF4D6D]/40 transition-all cursor-help group shadow-2xl relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-[#FF4D6D]/5 opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center gap-6 relative z-10">
               <div className="p-4 bg-[#FF4D6D]/10 text-[#FF4D6D] rounded-2xl group-hover:rotate-12 transition-transform shadow-lg border border-[#FF4D6D]/20">
                 <item.icon className="w-8 h-8" />
               </div>
               <h3 className="text-3xl font-black uppercase italic tracking-tight text-white group-hover:text-[#FF4D6D] transition-colors">{item.q}</h3>
            </div>
            <p className="text-white/40 text-lg leading-relaxed translate-x-20 font-medium">{item.a}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );

  const ContactPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-5xl mx-auto space-y-20">
      <header className="text-center space-y-8">
        <motion.div 
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-24 h-24 bg-[#8B5CF6] text-white rounded-[2.5rem] flex items-center justify-center mx-auto mb-4 border-4 border-[#0B0F19] shadow-[0_0_50px_rgba(139,92,246,0.3)] animate-bounce"
        >
          <MessageSquare className="w-12 h-12" />
        </motion.div>
        <h1 className="text-8xl font-black italic tracking-tighter uppercase leading-tight text-white">Initialize <span className="text-[#8B5CF6] drop-shadow-[0_0_20px_rgba(139,92,246,0.5)]">Link</span></h1>
        <p className="text-white/40 text-xl uppercase tracking-[0.3em] font-bold">Direct secure connection for elite nodes.</p>
      </header>
      
      <div className="relative p-1 bg-gradient-to-br from-[#8B5CF6] via-[#00F3FF] to-[#8B5CF6] rounded-[5rem] group overflow-hidden">
        <div className="absolute -inset-10 bg-[#8B5CF6]/30 blur-[120px] opacity-50 group-hover:opacity-100 transition-opacity" />
        <div className="bg-[#0B0F19] p-20 rounded-[4.8rem] relative z-10 flex flex-col items-center text-center space-y-16">
            <div className="space-y-6">
              <h2 className="text-5xl font-black italic uppercase tracking-tighter text-white">Direct Transmission</h2>
              <p className="text-white/50 max-w-lg mx-auto text-lg leading-relaxed font-medium">Whether you're looking for enterprise neural licensing or want to report a protocol bug, we're listening on the global frequency.</p>
            </div>

            <div className="flex flex-col gap-8 w-full max-w-xl">
              <motion.a 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                href="mailto:riat.moshiur22@gmail.com" 
                className="w-full py-8 bg-[#8B5CF6] text-white font-black uppercase tracking-[0.4em] rounded-[3rem] shadow-[0_0_60px_rgba(139,92,246,0.4)] flex items-center justify-center gap-6 text-sm relative overflow-hidden group/btn"
              >
                <div className="absolute inset-0 bg-white opacity-0 group-hover/btn:opacity-10 transition-opacity" />
                <Terminal className="w-6 h-6 animate-pulse" /> Global Node: riat.moshiur22@gmail.com
              </motion.a>
              <div className="flex flex-col sm:flex-row gap-4 w-full">
                 <a 
                   href="https://github.com/Moshiur-SWE-43-242"
                   target="_blank"
                   rel="noopener noreferrer"
                   className="flex-1 py-6 bg-white/5 border border-white/10 rounded-[2.5rem] text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white hover:bg-[#24292e] hover:border-[#24292e]/40 transition-all flex items-center justify-center gap-3 group/link shadow-xl"
                 >
                   <Github className="w-5 h-5 group-hover/link:scale-110 transition-transform" /> GitHub Hub
                 </a>
                 <a 
                   href="https://www.linkedin.com/in/md-moshiur-rahaman-riat-ba7624319/"
                   target="_blank"
                   rel="noopener noreferrer"
                   className="flex-1 py-6 bg-white/5 border border-white/10 rounded-[2.5rem] text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white hover:bg-[#0077b5] hover:border-[#0077b5]/40 transition-all flex items-center justify-center gap-3 group/link shadow-xl"
                 >
                   <Linkedin className="w-5 h-5 group-hover/link:scale-110 transition-transform" /> LinkedIn Node
                 </a>
              </div>
            </div>
        </div>
      </div>
    </div>
  );

  const DetailsPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-6xl mx-auto space-y-20">
      <header className="text-center space-y-8">
        <h1 className="text-8xl font-black italic tracking-tighter uppercase leading-tight text-white">Neural <span className="text-[#00FF95] drop-shadow-[0_0_20px_rgba(0,255,149,0.5)]">Protocol</span></h1>
        <p className="text-white/40 text-xl uppercase tracking-[0.3em] font-bold">Technical specifications & grid architecture.</p>
      </header>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { title: 'Core Processing', value: 'MiraCore v2.4', desc: 'Low-latency WASM stream logic with custom Rust sub-routines.', color: 'text-[#00F3FF]', icon: Cpu },
          { title: 'Data Security', value: 'Neural AES-256', desc: 'Symmetric encryption for absolute profile integrity across nodes.', color: 'text-[#8B5CF6]', icon: Shield },
          { title: 'Validation Rate', value: '1.2k CPS', desc: 'Predictive anti-cheat validation with keystroke sound signature.', color: 'text-[#00FF95]', icon: Terminal },
          { title: 'Global Gateway', value: 'UDP Neural Stream', desc: 'Multipath protocol ensuring near-zero jitter in global arenas.', color: 'text-[#FF4D6D]', icon: Globe }
        ].map((spec, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            whileHover={{ y: -5 }}
            className="p-10 bg-white/[0.02] border border-white/10 rounded-[3rem] space-y-6 hover:bg-white/[0.05] transition-all group flex flex-col shadow-xl"
          >
            <div className="flex justify-between items-start">
               <div className={cn("p-3 rounded-xl bg-white/5 shadow-inner", spec.color)}>
                 <spec.icon className="w-6 h-6" />
               </div>
               <div className={cn("w-3 h-3 rounded-full animate-ping opacity-50 shadow-[0_0_10px_currentColor]", spec.color)} />
            </div>
            <div className="space-y-4">
                <span className="text-[10px] font-black uppercase tracking-[0.4em] text-white/20">{spec.title}</span>
                <h3 className="text-2xl font-black italic uppercase tracking-tight text-white group-hover:text-[#00FF95] transition-colors">{spec.value}</h3>
                <p className="text-sm text-white/40 leading-relaxed font-bold uppercase tracking-tight italic">{spec.desc}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="p-12 bg-[#0B0F19] border border-white/5 rounded-[4rem] shadow-inner text-center">
        <p className="text-white/20 text-[10px] font-black uppercase tracking-[0.5em] mb-8">End to End Neural Encryption Active</p>
        <div className="flex flex-wrap justify-center gap-12 opacity-20 hover:opacity-50 transition-opacity">
            {['TLS 1.3', 'HTTP/3', 'QUIC', 'MiraCore', 'M-Square'].map(tech => (
                <span key={tech} className="text-xs font-mono font-bold">{tech}</span>
            ))}
        </div>
      </div>
    </div>
  );

  const PrivacyPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-4xl mx-auto space-y-12">
      <div className="space-y-4 text-center">
        <h1 className="text-4xl font-black uppercase tracking-tighter">Privacy <span className="text-[#00F3FF]">Pulse</span></h1>
        <div className="h-1 w-24 bg-[#00F3FF] mx-auto rounded-full shadow-[0_0_15px_#00F3FF]" />
      </div>
      <div className="prose prose-invert max-w-none text-white/60 space-y-8 font-medium">
        <p className="uppercase tracking-widest text-xs leading-relaxed">Your neural data is yours alone. We encrypt all keystroke patterns using AES-256 neural encryption protocols.</p>
        <p className="uppercase tracking-widest text-xs leading-relaxed">This application follows strict privacy protocols to ensure your typing rhythm is protected from unauthorized nodes. We do not sell or share your performance data with external networks.</p>
        <div className="p-8 bg-white/5 border border-white/10 rounded-3xl">
          <h3 className="text-white font-black uppercase mb-4 text-sm tracking-widest">Data Retention</h3>
          <p className="uppercase tracking-widest text-[10px] leading-relaxed">Profiles and stats are kept until neural decoupling (account deletion). Session tokens expire after 24 hours of inactivity.</p>
        </div>
      </div>
    </div>
  );

  const TermsPage = () => (
    <div className="pt-32 pb-20 px-4 max-w-4xl mx-auto space-y-12">
      <div className="space-y-4 text-center">
        <h1 className="text-4xl font-black uppercase tracking-tighter">Terms of <span className="text-[#8B5CF6]">Ops</span></h1>
        <div className="h-1 w-24 bg-[#8B5CF6] mx-auto rounded-full shadow-[0_0_15px_#8B5CF6]" />
      </div>
      <div className="prose prose-invert max-w-none text-white/60 space-y-8 font-medium">
        <p className="uppercase tracking-widest text-xs leading-relaxed">By using Typogram, you agree to the neural architecture protocols. Misuse of the engine may result in permanent session termination.</p>
        <p className="uppercase tracking-widest text-xs leading-relaxed">Automated typing agents (bots) are strictly forbidden in the arena. Real human neural input is the only permitted interface method.</p>
        <div className="p-8 bg-white/5 border border-white/10 rounded-3xl">
          <h3 className="text-white font-black uppercase mb-4 text-sm tracking-widest">Usage Rights</h3>
          <p className="uppercase tracking-widest text-[10px] leading-relaxed">All generated certificates and performance tokens are for personal verification only. Commercial use requires MiraCore licensing.</p>
        </div>
      </div>
    </div>
  );

  const LegalNodes = () => (
    <div className="pt-32 pb-20 px-4 max-w-4xl mx-auto space-y-12">
      <div className="space-y-4 text-center">
        <h1 className="text-4xl font-black uppercase tracking-tighter">Legal <span className="text-[#00F3FF]">Nodes</span></h1>
        <div className="h-1 w-24 bg-[#00F3FF] mx-auto rounded-full shadow-[0_0_15px_#00F3FF]" />
      </div>
      <div className="prose prose-invert max-w-none text-white/60 space-y-8 font-medium">
        <p className="uppercase tracking-widest text-xs leading-relaxed">© 2026 MiraCore Logix Systems. All trademarks and patents regarding the Typogram Engine are proprietary intellectual property.</p>
        <p className="uppercase tracking-widest text-xs leading-relaxed">Unauthorized reproduction or reverse engineering of the neural architecture is prosecutable under international cyber-law protocols.</p>
        <div className="p-8 bg-white/5 border border-white/10 rounded-3xl">
          <h3 className="text-white font-black uppercase mb-4 text-sm tracking-widest">Compliance</h3>
          <p className="uppercase tracking-widest text-[10px] leading-relaxed">This platform complies with the Digital Neural Systems Act of 2024. All protocols are audited by M-Square Devs Group.</p>
        </div>
      </div>
    </div>
  );

  const navItems = [
    { label: 'Practice', path: '/', icon: <LayoutGrid className="w-4 h-4" />, color: 'hover:text-[#00F3FF]' },
    { label: 'Arenas', path: '/contests', icon: <Trophy className="w-4 h-4" />, color: 'hover:text-[#00FF95]' },
    { label: 'Rankings', path: '/leaderboard', icon: <Sword className="w-4 h-4" />, color: 'hover:text-[#8B5CF6]' },
    { label: 'Campaign', path: '/game', icon: <Terminal className="w-4 h-4" />, color: 'hover:text-[#FF4D6D]' }
  ];

  const footerLinks = [
    { label: 'Details', path: '/details', icon: Cpu, color: 'text-[#00F3FF]', glow: 'bg-[#00F3FF]' },
    { label: 'About Us', path: '/about', icon: Shield, color: 'text-[#8B5CF6]', glow: 'bg-[#8B5CF6]' },
    { label: 'Support', path: '/support', icon: HelpCircle, color: 'text-[#FF4D6D]', glow: 'bg-[#FF4D6D]' },
    { label: 'Contact Us', path: '/contact', icon: MessageSquare, color: 'text-[#00FF95]', glow: 'bg-[#00FF95]' }
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-white selection:bg-[#00F3FF] selection:text-[#0B0F19] transition-colors duration-500">
      <AnimatePresence>
        {loading && (
          <motion.div 
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-[#0B0F19] flex flex-col items-center justify-center space-y-8"
          >
            <div className="relative group">
              <div className="absolute inset-0 bg-[#00F3FF] blur-[60px] opacity-20 animate-pulse" />
              <div className="w-24 h-24 border-2 border-white/5 rounded-[2.5rem] flex items-center justify-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-t from-[#00F3FF]/20 to-transparent animate-scan" />
                <TypogramLogo className="scale-125" />
              </div>
            </div>
            <div className="space-y-2 text-center">
              <div className="text-[10px] font-black text-[#00F3FF] uppercase tracking-[0.6em] animate-pulse">Initializing Neural Link</div>
              <div className="text-[8px] font-bold text-white/20 uppercase tracking-[0.4em]">MiraCore v2.4.0 / Protocol 7</div>
            </div>
          </motion.div>
        )}

        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -20, x: '-50%' }}
            className="fixed top-24 left-1/2 z-[100] w-full max-w-sm px-4"
          >
            <div className="bg-[#FF4D6D] border border-white/20 p-4 rounded-2xl shadow-2xl flex items-center justify-between text-xs font-black uppercase tracking-widest">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="p-1 hover:bg-white/10 rounded">
                  <CloseIcon className="w-4 h-4" />
                </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Input for Admin */}
      {isSuperAdmin && (
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="image/*" 
          onChange={onFileChange} 
        />
      )}

      {/* Neural Navbar */}
      <nav className="fixed top-0 w-full z-[60] bg-[#0B0F19]/80 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex flex-col items-start group">
              <TypogramLogo customUrl={assets.logoUrl} />
              <div className="hidden md:block text-[7px] font-black text-white/20 uppercase tracking-[0.2em] mt-1.5 leading-tight group-hover:text-white/40 transition-colors">
                DEVELOPED BY MD MOSHIUR RAHAMAN RIAT <br />
                <span className="text-[#00F3FF]/40 group-hover:text-[#00F3FF]">MIRACORE LOGIX / M-SQUARE DEVS</span>
              </div>
            </Link>
            
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-white/5 border border-white/5 rounded-full">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00FF95] animate-pulse shadow-[0_0_8px_#00FF95]" />
              <span className="text-[10px] font-black font-mono text-[#00FF95] tracking-widest">{onlineCount} ALIVE</span>
            </div>
          </div>
          
          <div className="flex items-center bg-white/5 rounded-2xl p-1.5 border border-white/5 shadow-2xl transition-all hover:bg-white/10 group/nav">
            <div className="hidden lg:flex items-center gap-1">
                {navItems.map(item => (
                    <Link 
                        key={item.path}
                        to={item.path} 
                        className={cn(
                            "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2",
                            item.color,
                            location.pathname === item.path ? "bg-white/10 text-white shadow-inner" : "text-white/40"
                        )}
                    >
                        {item.icon} {item.label}
                    </Link>
                ))}
            </div>

            <div className="w-px h-6 bg-white/10 mx-2 hidden lg:block" />

            <div className="flex items-center gap-2">
              <div className="relative">
                      <button 
                          type="button"
                          onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setShowSettings(prev => !prev);
                          }}
                          className={cn(
                            "p-2.5 transition-all rounded-xl group/settings relative",
                            showSettings ? "bg-white/10 text-[#00F3FF]" : "text-white/40 hover:text-white hover:bg-white/5"
                          )}
                          title="Neural Configuration"
                      >
                    <Settings className={cn("w-5 h-5 transition-transform", showSettings ? "rotate-90" : "group-hover/settings:rotate-90")} />
                </button>

                <AnimatePresence>
                  {showSettings && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-full right-0 mt-4 w-72 bg-[#0B0F19] border border-white/10 rounded-2xl p-6 shadow-2xl z-[100] space-y-6"
                      >
                          <div className="space-y-4">
                              <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-black uppercase tracking-widest text-white/40">Neural Volume</span>
                                  <span className="text-[10px] font-mono text-[#00F3FF] font-bold">{Math.round(volume * 100)}%</span>
                              </div>
                              <div className="flex items-center gap-3">
                                  <Volume2 className="w-4 h-4 text-white/20" />
                                  <input 
                                      type="range"
                                      min="0"
                                      max="1"
                                      step="0.01"
                                      value={volume}
                                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                                      className="flex-1 accent-[#00F3FF] h-1.5 bg-white/10 rounded-lg cursor-pointer"
                                  />
                              </div>
                          </div>

                          {isSuperAdmin && (
                            <div className="pt-6 border-t border-white/5 space-y-4 text-left">
                              <div className="text-[10px] font-black uppercase tracking-widest text-[#00F3FF] flex items-center gap-2">
                                <Cpu className="w-3 h-3" /> System Nodes Management
                              </div>
                              <div className="grid grid-cols-1 gap-2">
                                  <button 
                                    type="button"
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleUpdateImage('developerPhotoUrl'); setShowSettings(false); }}
                                    className="w-full p-3 bg-white/5 border border-white/5 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center justify-between hover:bg-white/10 hover:border-[#8B5CF6]/30 transition-all text-white/60 hover:text-white"
                                  >
                                    Update Lead Architect <Plus className="w-3 h-3" />
                                  </button>
                              </div>
                            </div>
                          )}

                          <div className="pt-4 border-t border-white/5 flex flex-col gap-4">
                            {user && (
                              <div className="space-y-3">
                                <div className="text-[10px] font-black uppercase tracking-widest text-[#FF4D6D] flex items-center gap-2 px-1">
                                  <LogOut className="w-3 h-3" /> Session Protocol
                                </div>
                                <div className="text-[8px] text-white/20 uppercase tracking-widest px-1 font-bold">
                                  To switch accounts, terminate session and re-sync.
                                </div>
                                <button 
                                  onClick={handleLogout}
                                  disabled={isLoggingOut}
                                  className={cn(
                                    "w-full p-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-[0_0_30px_rgba(255,77,109,0.1)] active:scale-95",
                                    isLoggingOut 
                                      ? "bg-[#FF4D6D]/30 border border-[#FF4D6D]/40 text-white cursor-not-allowed" 
                                      : "bg-[#FF4D6D]/10 border border-[#FF4D6D]/20 text-[#FF4D6D] hover:bg-[#FF4D6D] hover:text-white"
                                  )}
                                >
                                  {isLoggingOut ? "Decoupling..." : "Terminate Session"}
                                </button>
                              </div>
                            )}
                            <div className="flex items-center justify-between">
                              <div className="text-[9px] font-black uppercase tracking-widest text-white/20">Version 2.0.4 r7</div>
                              <div className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-[#00FF95] animate-pulse shadow-[0_0_5px_#00FF95]" />
                                <span className="text-[9px] font-black uppercase tracking-widest text-[#00FF95]">Sync Active</span>
                              </div>
                            </div>
                          </div>
                      </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button 
                className="lg:hidden p-2.5 text-white/40"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              >
                <Menu className="w-5 h-5" />
              </button>

              {isAdmin && (
                  <Link to="/host" title="Host Contest" className="p-2.5 bg-[#8B5CF6]/10 text-[#8B5CF6] rounded-xl hover:bg-[#8B5CF6] hover:text-white transition-all">
                      <Plus className="w-5 h-5" />
                  </Link>
              )}
              
              <button 
                onClick={() => setShowHelp(!showHelp)}
                title="Neural Assistant"
                className={cn(
                  "p-2.5 rounded-xl transition-all relative",
                  showHelp ? "bg-[#00F3FF] text-[#0B0F19]" : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                )}
              >
                  <MessageSquare className="w-5 h-5" />
                  {!showHelp && <div className="absolute top-0 right-0 w-2 h-2 bg-[#FF4D6D] rounded-full animate-ping" />}
              </button>

              {user ? (
                  <div className="flex items-center gap-2">
                      <Link to="/dashboard" className="flex items-center gap-3 pl-2 pr-1 py-1 rounded-xl bg-white/5 border border-white/5 group hover:border-[#00F3FF]/30 transition-all">
                          <div className="text-right hidden sm:block">
                              <div className="text-[9px] font-black uppercase leading-none text-white/40">Terminal</div>
                              <div className="text-[10px] font-bold text-[#00F3FF]">{profile?.displayName?.split(' ')[0]}</div>
                          </div>
                          <img 
                            src={profile?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} 
                            className="w-8 h-8 rounded-lg border border-white/10 group-hover:scale-105 transition-transform"
                            alt="Profile" 
                            referrerPolicy="no-referrer"
                          />
                      </Link>
                      <button 
                          onClick={handleLogout}
                          disabled={isLoggingOut}
                          className={cn(
                            "p-2.5 rounded-xl transition-all relative group/logout shadow-[0_0_30px_rgba(255,77,109,0)] z-[100] border border-transparent active:scale-90",
                            isLoggingOut 
                              ? "bg-[#FF4D6D]/20 text-white cursor-not-allowed" 
                              : "text-[#FF4D6D]/40 hover:text-[#FF4D6D] hover:bg-[#FF4D6D]/10 hover:shadow-[0_0_30px_rgba(255,77,109,0.3)] hover:border-[#FF4D6D]/20"
                          )}
                          title={isLoggingOut ? "Decoupling..." : "Terminate Neural Link"}
                      >
                          <LogOut className={cn("w-5 h-5 transition-transform", !isLoggingOut && "group-hover/logout:scale-110")} />
                          <div className="absolute inset-0 bg-[#FF4D6D] blur-2xl opacity-0 group-hover/logout:opacity-5 transition-opacity" />
                      </button>
                  </div>
              ) : (
                  <button 
                      onClick={login}
                      disabled={isSigningIn}
                      className="px-6 py-2.5 bg-[#00F3FF] text-[#0B0F19] text-[10px] font-black uppercase tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all shadow-[0_0_20px_rgba(0,243,255,0.2)]"
                  >
                      {isSigningIn ? "Syncing..." : "Sync Profile"}
                  </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-24 left-4 right-4 z-50 bg-[#0B0F19]/95 backdrop-blur-2xl border border-white/10 rounded-[2rem] p-6 lg:hidden"
          >
            <div className="grid grid-cols-2 gap-2">
              {navItems.map(item => (
                <Link 
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex flex-col items-center gap-2 p-4 bg-white/5 rounded-2xl hover:bg-white/10 transition-all"
                >
                  <div className="text-[#00F3FF]">{item.icon}</div>
                  <div className="text-[10px] font-black uppercase">{item.label}</div>
                </Link>
              ))}
            </div>
            {user && (
              <button 
                onClick={handleLogout}
                disabled={isLoggingOut}
                className={cn(
                  "w-full mt-4 py-4 text-[10px] font-black uppercase rounded-2xl flex items-center justify-center gap-2 transition-all shadow-[0_0_20px_rgba(255,77,109,0.1)]",
                  isLoggingOut
                    ? "bg-[#FF4D6D]/30 border border-[#FF4D6D]/40 text-white cursor-not-allowed"
                    : "bg-[#FF4D6D]/10 text-[#FF4D6D] border border-[#FF4D6D]/20 hover:bg-[#FF4D6D] hover:text-white"
                )}
              >
                <LogOut className="w-4 h-4" /> {isLoggingOut ? "Decoupling..." : "Terminate Session"}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Help Center Portal */}
      <AnimatePresence>
        {showHelp && (
            <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-center justify-end p-4">
                <motion.div 
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    className="w-full max-w-md h-[80vh] bg-[#0B0F19] border border-white/10 rounded-[2.5rem] shadow-2xl relative overflow-hidden flex flex-col"
                >
                    <div className="p-6 flex justify-between items-center border-b border-white/5 bg-[#0B0F19]/50 backdrop-blur-xl shrink-0">
                        <h3 className="text-xs font-black uppercase tracking-widest text-[#00F3FF]">Neural Assistant</h3>
                        <button onClick={() => setShowHelp(false)} className="p-2 text-white/20 hover:text-white transition-all">
                          <CloseIcon className="w-5 h-5" />
                        </button>
                    </div>
                    <div className="flex-1 min-h-0">
                        <AIHelpCenter />
                    </div>
                </motion.div>
            </div>
        )}
      </AnimatePresence>

      <main>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/contest/:id" element={<ContestPage />} />
          <Route path="/contests" element={<ContestsManager />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/host" element={<HostContest />} />
          <Route path="/game" element={<GameArena />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/certificate" element={<Certificate />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/details" element={<DetailsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/legal" element={<LegalNodes />} />
        </Routes>
      </main>

      <footer className="py-24 border-t border-white/5 mt-32 relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-px bg-gradient-to-r from-transparent via-[#00F3FF]/30 to-transparent" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-[#00F3FF]/5 blur-[120px] rounded-full" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-[#8B5CF6]/5 blur-[120px] rounded-full" />
        
        <div className="max-w-7xl mx-auto px-4 grid md:grid-cols-2 lg:grid-cols-12 gap-16 items-start relative z-10">
          <div className="lg:col-span-5 space-y-10">
            <div className="flex flex-col items-start gap-4">
              <TypogramLogo customUrl={assets.logoUrl} className="scale-110 origin-left" />
              <div className="h-0.5 w-16 bg-gradient-to-r from-[#00F3FF] to-transparent rounded-full shadow-[0_0_15px_rgba(0,243,255,0.5)]" />
            </div>
            <p className="text-sm text-white/30 max-w-sm uppercase font-black tracking-[0.25em] leading-[2.2] space-y-2">
              <span className="block text-white/60">THE WORLD'S PREMIER NEURAL TYPING ARENA.</span>
              <span className="block">DEVELOPED BY <span className="text-white border-b border-white/20 pb-0.5">MD MOSHIUR RAHAMAN RIAT.</span></span>
              <span className="block">POWERED BY <span className="text-[#00F3FF] glow-sm hover:glow transition-all">MIRACORE LOGIX</span></span>
              <span className="block text-[10px]">A SUBSIDIARY OF <span className="text-[#8B5CF6]">M-SQUARE DEVS</span> GROUP.</span>
            </p>
            <div className="flex gap-3">
                {/* Social links removed as requested */}
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-6">
            {footerLinks.map((link, i) => (
              <Link 
                key={link.label}
                to={link.path}
                className="group relative p-8 bg-white/[0.015] border border-white/5 rounded-[2.5rem] overflow-hidden transition-all hover:bg-white/[0.04] hover:border-white/15 hover:-translate-y-3"
              >
                <div className={cn("absolute inset-0 opacity-0 group-hover:opacity-[0.07] transition-opacity bg-gradient-to-br duration-500", link.glow.replace('bg-', 'from-'))} />
                <div className={cn("w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6 transition-all duration-500 group-hover:scale-110 group-hover:rotate-12 group-hover:shadow-[0_0_20px_currentColor]", link.color)}>
                  <link.icon className="w-6 h-6 shadow-2xl" />
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40 group-hover:text-white transition-colors">
                    {link.label}
                  </div>
                  <div className={cn("w-0 group-hover:w-full h-1 transition-all duration-500 rounded-full", link.glow)} />
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 mt-32 flex flex-col sm:flex-row justify-between items-center gap-8 border-t border-white/5 pt-12 relative z-10">
          <div className="text-[10px] font-black uppercase tracking-[0.5em] text-white/10 group cursor-default">
            © 2026 <span className="group-hover:text-[#00F3FF] transition-colors">MIRACORE LOGIX</span> SYSTEMS. ALL PROTOCOLS RESERVED.
          </div>
          <div className="flex gap-10 text-[9px] font-black uppercase tracking-[0.3em] text-white/20">
            {[
              { text: 'Privacy Pulse', path: '/privacy' },
              { text: 'Terms of Ops', path: '/terms' },
              { text: 'Legal Nodes', path: '/legal' }
            ].map(link => (
              <Link key={link.text} to={link.path} className="hover:text-white cursor-pointer transition-all hover:tracking-[0.5em] duration-300">
                {link.text}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>

  );
}
