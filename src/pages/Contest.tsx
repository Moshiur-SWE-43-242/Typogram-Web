import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Users, Timer, Trophy, Zap, Clock, Lock, Share2, Crown, Medal, HelpCircle, User as UserIcon, BarChart3, Settings as SettingsIcon, X, Shield, Plus, Award, Target, MessageSquare, Trash2 } from 'lucide-react';
import { TypingEngine } from '../components/TypingEngine';
import { useAuthStore } from '../store/useAuthStore';
import { useContestStore } from '../store/useContestStore';
import { sounds } from '../lib/sounds';
import { cn } from '../lib/utils';
import { db } from '../lib/firebase';
import { collection, doc, setDoc, onSnapshot, query, where, orderBy, serverTimestamp, updateDoc, limit, getDoc } from 'firebase/firestore';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';

interface Participant {
  id: string;
  uid: string;
  displayName: string;
  photoURL: string;
  wpm: number;
  accuracy: number;
  progress: number;
  mistakes: number;
  backspaces: number;
  correctWords: number;
  letterCount: number;
  lastUpdate?: any;
}

export const ContestPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, isAdmin } = useAuthStore();
  const { fetchContestById, deleteContest } = useContestStore();
  const [contest, setContest] = useState<any>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [status, setStatus] = useState<'waiting' | 'scheduled' | 'active' | 'finished'>('waiting');
  const [countdown, setCountdown] = useState(5);
  const [showSummary, setShowSummary] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [wpmHistory, setWpmHistory] = useState<any[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [editFormData, setEditFormData] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const handleFirestoreError = React.useCallback((error: any, operation: string, path: string) => {
    const info = {
      error: error.message || String(error),
      operation,
      path,
      auth: { uid: user?.uid, email: user?.email }
    };
    console.error('FIRESTORE_ERROR:', JSON.stringify(info));
  }, [user]);

  useEffect(() => {
    if (!id || !isAuthorized || !user) return;

    let active = true;
    let unsubMessages: (() => void) | undefined;

    const setupChat = async () => {
      // Chat subscription
      const messagesQuery = query(
        collection(db, `contests/${id}/messages`),
        orderBy('timestamp', 'asc'),
        limit(50)
      );
      
      unsubMessages = onSnapshot(messagesQuery, (snapshot) => {
        if (!active) return;
        setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, (err) => {
        if (active && !useAuthStore.getState().isLoggingOut) {
          handleFirestoreError(err, 'list', `contests/${id}/messages`);
        }
      });
    };

    setupChat();

    return () => {
      active = false;
      if (unsubMessages) unsubMessages();
    };
  }, [id, isAuthorized, user, handleFirestoreError]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !id || !user) return;
    const msg = newMessage;
    setNewMessage('');
    try {
      await setDoc(doc(collection(db, `contests/${id}/messages`)), {
        uid: user.uid,
        displayName: profile?.displayName || 'Pilot',
        text: msg,
        timestamp: serverTimestamp()
      });
    } catch (err: any) {
      handleFirestoreError(err, 'write', `contests/${id}/messages`);
    }
  };

  useEffect(() => {
    const initContest = async () => {
      if (id) {
        const data = await fetchContestById(id);
        if (data) {
          setContest(data);
          setStatus(data.status);
          if (data.status === 'finished') {
            setAuthError('PROTOCOL TERMINATED: This arena instance is no longer active.');
          } else if (data.isPublic || useAuthStore.getState().isAdmin) {
            setIsAuthorized(true);
          }
        } else {
          setAuthError('ENCRYPTION ERROR: Instance not found in the neural grid.');
        }
      }
    };
    initContest();
  }, [id, fetchContestById]);

  useEffect(() => {
    if (contest) {
      setEditFormData({
        title: contest.title,
        duration: contest.duration,
        text: contest.text,
        isPublic: contest.isPublic,
        difficulty: contest.difficulty || 'medium',
        startAt: contest.startAt || '',
        endAt: contest.endAt || ''
      });
      
      // Auto-open settings if edit param is present and user is admin
      const params = new URLSearchParams(location.search);
      if (params.get('edit') === 'true' && (user?.uid === contest.createdBy || isAdmin)) {
        setShowSettings(true);
      }
    }
  }, [contest, location.search, user, isAdmin]);

  // Real-time synchronization via Firestore
  useEffect(() => {
    if (!id || !isAuthorized || !user) return;

    let active = true;
    let unsubParticipants: (() => void) | undefined;
    let unsubContest: (() => void) | undefined;

    // 1. Join the contest (upsert participant record)
    const joinAndSync = async () => {
      try {
        const participantRef = doc(db, `contests/${id}/participants`, user.uid);
        await setDoc(participantRef, {
          uid: user.uid,
          displayName: profile?.displayName || 'Pilot',
          photoURL: profile?.photoURL || '',
          wpm: 0,
          accuracy: 100,
          progress: 0,
          mistakes: 0,
          backspaces: 0,
          correctWords: 0,
          letterCount: 0,
          lastUpdate: serverTimestamp()
        }, { merge: true });

        if (!active) return;

        // 2. Listen to participants
        const participantsQuery = query(
          collection(db, `contests/${id}/participants`)
        );
        unsubParticipants = onSnapshot(participantsQuery, (snapshot) => {
          if (!active) return;
          const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Participant));
          const sorted = [...data].sort((a, b) => {
            if (b.wpm !== a.wpm) return b.wpm - a.wpm;
            if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
            if ((a as any).mistakes !== (b as any).mistakes) return (a as any).mistakes - (b as any).mistakes;
            if ((a as any).backspaces !== (b as any).backspaces) return (a as any).backspaces - (b as any).backspaces;
            return (b as any).letterCount - (a as any).letterCount;
          });
          setParticipants(sorted);
        }, (err) => {
          if (active && !useAuthStore.getState().isLoggingOut) {
            handleFirestoreError(err, 'list', `contests/${id}/participants`);
          }
        });

        // 3. Listen to contest status changes
        unsubContest = onSnapshot(doc(db, 'contests', id), (snapshot) => {
          if (!active) return;
          if (snapshot.exists()) {
            const data = snapshot.data();
            if (data.status !== status) {
              setStatus(data.status);
              if (data.status === 'finished') {
                setShowSummary(true);
                sounds.playFinish();
              }
            }
          }
        }, (err) => {
          if (active && !useAuthStore.getState().isLoggingOut) {
             handleFirestoreError(err, 'read', `contests/${id}`);
          }
        });
      } catch (err) {
        if (active) handleFirestoreError(err, 'sync', `contests/${id}`);
      }
    };
    
    joinAndSync();

    return () => {
      active = false;
      if (unsubParticipants) unsubParticipants();
      if (unsubContest) unsubContest();
    };
  }, [id, isAuthorized, user, profile, status, handleFirestoreError]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (contest) {
      if (inviteInput === contest.inviteCode) {
        setIsAuthorized(true);
        setAuthError(null);
      } else {
        setAuthError('INVALID NEURAL KEY: Frequency mismatch.');
      }
    }
  };

  const copyInviteCode = () => {
    if (contest?.inviteCode) {
      navigator.clipboard.writeText(contest.inviteCode);
    }
  };

  useEffect(() => {
    if (status === 'scheduled' && countdown > 0) {
      const timer = setInterval(() => {
        setCountdown(c => {
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    } else if (countdown === 0 && status === 'scheduled') {
      setStatus('active');
      sounds.playNotification();
      // Update Firestore if creator
      if (id && user?.uid === contest?.createdBy) {
        updateDoc(doc(db, 'contests', id), { status: 'active' });
      }
    }
  }, [status, countdown, id, user, contest]);

  const handleTypingUpdate = async (stats: { 
    wpm: number; 
    accuracy: number; 
    progress: number;
    mistakes: number;
    backspaces: number;
    correctWords: number;
    letterCount: number;
  }) => {
    if (id && status === 'active' && user) {
      const participantRef = doc(db, `contests/${id}/participants`, user.uid);
      await updateDoc(participantRef, {
        ...stats,
        lastUpdate: serverTimestamp()
      });

      // Update local history for graph
      setWpmHistory(prev => {
        const lastEntry = prev[prev.length - 1];
        const newTime = lastEntry ? lastEntry.time + 1 : 0;
        const newEntry: any = { time: newTime };
        participants.forEach(p => {
          newEntry[p.displayName || p.uid] = p.uid === user.uid ? stats.wpm : p.wpm;
        });
        return [...prev.slice(-30), newEntry];
      });
    }
  };

  const handleTypingComplete = async (finalStats: { 
    wpm: number; 
    accuracy: number; 
    mistakes: number;
    backspaces: number;
    correctWords: number;
    letterCount: number;
  }) => {
    if (user) {
      await useAuthStore.getState().updateStats(
        finalStats.wpm, 
        finalStats.accuracy, 
        id,
        {
          mistakes: finalStats.mistakes,
          backspaces: finalStats.backspaces,
          correctWords: finalStats.correctWords,
          letterCount: finalStats.letterCount
        }
      );
    }
  };

  const openProfile = async (uid: string) => {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      setSelectedProfile(snap.data());
    }
  };

  const updateContestSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !user || (!isAdmin && user.uid !== contest.createdBy)) return;
    
    try {
      await updateDoc(doc(db, 'contests', id), editFormData);
      setContest({ ...contest, ...editFormData });
      setShowSettings(false);
    } catch (err) {
      console.error('Update failed:', err);
    }
  };

  if (!contest) return (
    <div className="min-h-screen flex items-center justify-center">
        <Zap className="w-12 h-12 text-[#00F3FF] animate-spin" />
    </div>
  );

  if (!isAuthorized) {
    return (
        <div className="min-h-screen pt-40 px-4 max-w-md mx-auto text-center space-y-8">
            <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-[2rem] flex items-center justify-center mx-auto">
                <Lock className="w-10 h-10 text-[#8B5CF6]" />
            </div>
            <div className="space-y-2">
                <h2 className="text-3xl font-black italic uppercase italic tracking-tighter">ENCRYPTED ARENA</h2>
                <p className="text-white/40 text-xs uppercase tracking-widest">{authError || 'This instance requires a valid Neural Invite Key to synchronize.'}</p>
            </div>
            {contest && contest.status !== 'finished' && (
                <form onSubmit={handleJoin} className="space-y-4">
                    <input 
                        type="text"
                        value={inviteInput}
                        onChange={e => setInviteInput(e.target.value.toUpperCase())}
                        placeholder="ENTER NEURAL KEY"
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-6 text-center text-sm font-black tracking-[0.3em] outline-none focus:border-[#00F3FF] transition-all"
                    />
                    <button className="w-full py-4 bg-gradient-to-r from-[#00F3FF] to-[#8B5CF6] text-[#0B0F19] font-black rounded-2xl hover:scale-[1.02] active:scale-95 transition-all">
                        SYNC PULSE
                    </button>
                </form>
            )}
            {contest?.status === 'finished' && (
                <button 
                  onClick={() => navigate('/contests')}
                  className="w-full py-4 bg-white/5 border border-white/10 text-white font-black rounded-2xl hover:bg-white/10 transition-all uppercase text-xs tracking-widest"
                >
                  Return to Hub
                </button>
            )}
        </div>
    );
  }

  const myStats = participants.find(p => p.uid === user?.uid);
  const myRank = participants.findIndex(p => p.uid === user?.uid) + 1;

  return (
    <div className="min-h-screen pt-24 pb-20 px-4 max-w-7xl mx-auto space-y-12 cyber-grid relative">
      <AnimatePresence>
        {showSummary && (
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-[#0B0F19]/95 backdrop-blur-2xl flex items-center justify-center p-4"
            >
                <motion.div 
                    initial={{ scale: 0.9, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    className="max-w-2xl w-full bg-[#0B0F19] border border-white/10 rounded-[3rem] p-12 relative overflow-hidden shadow-[0_0_100px_rgba(0,243,255,0.1)]"
                >
                    <div className="absolute -top-20 -right-20 w-64 h-64 bg-[#00F3FF]/10 blur-[100px] rounded-full" />
                    <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-[#8B5CF6]/10 blur-[100px] rounded-full" />

                    <div className="relative z-10 text-center space-y-12">
                        <div className="space-y-4">
                            <Trophy className={cn("w-24 h-24 mx-auto", myRank === 1 ? "text-[#FFD700] drop-shadow-[0_0_20px_rgba(255,215,0,0.5)]" : "text-white/20")} />
                            <h2 className="text-6xl font-black italic uppercase tracking-tighter grad-text">ARENA CONCLUDED</h2>
                            <p className="text-white/40 font-black tracking-[0.3em] uppercase text-xs">Neural Data Extraction Statistics</p>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                            {[
                                { label: 'Arena Rank', value: `#${myRank}`, color: 'text-[#00F3FF]', icon: <Medal className="w-4 h-4" /> },
                                { label: 'Peak Velocity', value: `${myStats?.wpm || 0} WPM`, color: 'text-[#8B5CF6]', icon: <Zap className="w-4 h-4" /> },
                                { label: 'Precision', value: `${myStats?.accuracy || 0}%`, color: 'text-[#00FF95]', icon: <Shield className="w-4 h-4" /> },
                                { label: 'Neural Stability', value: `${myStats?.mistakes || 0} Err / ${myStats?.backspaces || 0} BS`, color: 'text-[#FF4D6D]', icon: <Target className="w-4 h-4" /> },
                                { label: 'Logic Segments', value: `${myStats?.correctWords || 0} Words`, color: 'text-[#8B5CF6]', icon: <Trophy className="w-4 h-4" /> },
                                { label: 'Data Density', value: `${myStats?.letterCount || 0} Letters`, color: 'text-[#00F3FF]', icon: <BarChart3 className="w-4 h-4" /> }
                            ].map((s, i) => (
                                <div key={i} className="p-6 bg-white/[0.03] rounded-[2rem] border border-white/10 backdrop-blur-xl group hover:border-white/20 transition-all">
                                    <div className="flex items-center gap-2 mb-3">
                                      <div className={cn("p-1.5 rounded-lg bg-white/5", s.color)}>{s.icon}</div>
                                      <div className="text-[9px] font-black uppercase text-white/30 tracking-widest">{s.label}</div>
                                    </div>
                                    <div className={cn("text-xl md:text-3xl font-black italic tracking-tighter whitespace-nowrap", s.color)}>{s.value}</div>
                                </div>
                            ))}
                        </div>

                        <div className="space-y-6">
                          <h3 className="text-xs font-black uppercase tracking-[0.4em] text-white/20">Final Leaderboard Pulse</h3>
                          <div className="max-h-48 overflow-y-auto space-y-2 pr-2 scrollbar-hide">
                            {participants.map((p, i) => (
                              <div key={p.id} className={cn(
                                "flex items-center justify-between p-4 bg-white/5 border rounded-2xl transition-all",
                                p.uid === user?.uid ? "border-[#00F3FF]/30 bg-[#00F3FF]/5 shadow-[0_0_20px_rgba(0,243,255,0.05)]" : "border-white/5"
                              )}>
                                <div className="flex items-center gap-4">
                                  <div className={cn(
                                    "w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black",
                                    i === 0 ? "bg-[#FFD700] text-black" : "bg-white/10 text-white/40"
                                  )}>
                                    #{i+1}
                                  </div>
                                  <div className="space-y-0.5">
                                    <div className="text-xs font-black uppercase text-white flex items-center gap-2">
                                      {p.displayName}
                                      {p.uid === user?.uid && <span className="text-[8px] text-[#00F3FF]">YOU</span>}
                                    </div>
                                    <div className="text-[8px] font-bold text-white/20 uppercase tracking-widest">
                                      {p.mistakes || 0} ERR / {p.backspaces || 0} BS / {p.correctWords || 0} WORDS
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="text-xs font-black text-[#00F3FF] tracking-widest italic">{p.wpm} WPM</div>
                                  <div className="text-[8px] font-black text-white/20 uppercase">{p.accuracy}% ACC</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-6">
                          <h3 className="text-xs font-black uppercase tracking-[0.4em] text-white/20">Neural Recognition</h3>
                          <div className="flex flex-wrap justify-center gap-3">
                            {profile?.badges?.slice(-4).map((b) => (
                              <div key={b} className="p-3 bg-white/5 border border-white/10 rounded-2xl flex items-center gap-2 group/badge">
                                <Award className="w-4 h-4 text-[#8B5CF6]" />
                                <div className="text-[8px] font-black uppercase tracking-widest text-white/60">{b.replace(/_/g, ' ')}</div>
                              </div>
                            ))}
                            {(!profile?.badges || profile.badges.length === 0) && (
                              <div className="text-[8px] font-black uppercase tracking-widest text-white/20">No new recognition units recorded.</div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col gap-3 pt-4">
                            <div className="flex gap-4">
                                <button 
                                    onClick={() => navigate('/contests')}
                                    className="flex-1 py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all font-mono"
                                >
                                    Leave Arena
                                </button>
                                <button 
                                    onClick={() => window.location.reload()}
                                    className="flex-1 py-4 bg-[#00F3FF] text-[#0B0F19] font-black rounded-2xl text-[10px] uppercase tracking-widest hover:scale-[1.02] transition-all"
                                >
                                    Resync Instance
                                </button>
                            </div>
                            <button 
                                onClick={() => navigate(`/certificate?wpm=${myStats?.wpm || 0}&acc=${myStats?.accuracy || 0}`)}
                                className="w-full py-4 bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#8B5CF6] font-black rounded-2xl text-[10px] uppercase tracking-widest hover:bg-[#8B5CF6]/30 transition-all flex items-center justify-center gap-2"
                            >
                                <Award className="w-4 h-4" /> Generate Neural Certificate
                            </button>
                        </div>
                    </div>
                </motion.div>
            </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        
        {/* Main Console */}
        <div className="flex-1 space-y-8 w-full">
          <div className="flex justify-between items-end">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className={cn(
                    "px-3 py-1.5 rounded-full font-black text-[9px] uppercase tracking-[0.2em] flex items-center gap-2",
                    status === 'active' ? "bg-[#00FF95] text-black shadow-[0_0_20px_rgba(0,255,149,0.3)]" : 
                    status === 'finished' ? "bg-white/10 text-white/40 border border-white/10" : 
                    status === 'scheduled' ? "bg-[#00F3FF] text-[#0B0F19] shadow-[0_0_20px_rgba(0,243,255,0.3)]" :
                    "bg-[#8B5CF6] text-[#0B0F19] shadow-[0_0_20px_rgba(139,92,246,0.3)]"
                )}>
                    <div className={cn("w-1.5 h-1.5 rounded-full shadow-sm", 
                        status === 'active' ? "bg-black" : 
                        status === 'finished' ? "bg-white/20" : 
                        "bg-white"
                    )} />
                    {status}
                </div>
                <div className="text-white/20 text-[10px] font-mono uppercase tracking-[0.4em] hidden sm:block">Arena Instance {id?.slice(0, 8)}</div>
                {contest.createdAt && (
                  <div className="text-white/20 text-[10px] font-mono uppercase tracking-[0.2em] ml-auto">
                    Created: {new Date(contest.createdAt.seconds * 1000).toLocaleDateString()}
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h1 className="text-5xl font-black tracking-tighter uppercase italic">{contest.title}</h1>
                    <button 
                      onClick={() => setShowRules(true)}
                      className="p-2 hover:bg-white/5 rounded-full transition-colors text-white/20 hover:text-[#00F3FF]"
                    >
                      <HelpCircle className="w-6 h-6" />
                    </button>
                    { (user?.uid === contest.createdBy || isAdmin) && (
                      <button 
                        onClick={() => setShowSettings(true)}
                        className="p-2 hover:bg-white/5 rounded-full transition-colors text-white/20 hover:text-[#8B5CF6]"
                      >
                        <SettingsIcon className="w-6 h-6" />
                      </button>
                    )}
                    {isAdmin && (
                      <button 
                        onClick={async () => {
                          if (window.confirm('Nuclear Protocol: Vaporize this arena instance from the network?')) {
                            try {
                              await deleteContest(id!);
                              navigate('/contests');
                            } catch (e) {
                              console.error('Termination failed:', e);
                            }
                          }
                        }}
                        className="p-2 hover:bg-[#FF4D6D]/10 rounded-full transition-colors text-[#FF4D6D]/40 hover:text-[#FF4D6D]"
                        title="Vaporize Instance"
                      >
                        <Trash2 className="w-6 h-6" />
                      </button>
                    )}
                  </div>
                  <div className="text-[10px] text-white/40 uppercase font-black tracking-widest mt-1 flex items-center gap-2">
                    Architected by <span className="text-[#00F3FF]">MiraCore Logix</span>
                    {contest.difficulty && (
                      <span className={cn(
                        "ml-2 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest",
                        contest.difficulty === 'easy' ? "text-[#00FF95] border border-[#00FF95]/30 bg-[#00FF95]/5" :
                        contest.difficulty === 'medium' ? "text-[#00F3FF] border border-[#00F3FF]/30 bg-[#00F3FF]/5" :
                        "text-[#FF4D6D] border border-[#FF4D6D]/30 bg-[#FF4D6D]/5"
                      )}>
                        {contest.difficulty}
                      </span>
                    )}
                  </div>
                </div>
                {!contest.isPublic && contest.inviteCode && (
                  <button 
                    onClick={() => {
                      const url = `${window.location.origin}/contest/${id}`;
                      navigator.clipboard.writeText(url);
                      alert('Arena URL copied. Share with other pilots.');
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-all group"
                    title="Copy Share Link"
                  >
                    <div className="text-[9px] font-black uppercase text-white/40 tracking-widest">Link: /contest/{id?.slice(0,6)}...</div>
                    <Share2 className="w-3 h-3 text-[#00F3FF] group-hover:scale-110 transition-transform" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-4">
              <div className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg flex items-center gap-2 text-white/50 text-xs font-mono">
                <span className="w-2 h-2 bg-[#00FF95] rounded-full shadow-[0_0_10px_#00FF95]" />
                {participants.length} PILOTS SYNCED
              </div>
              <div className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg flex items-center gap-2 text-white/50 text-xs font-mono">
                <Timer className="w-4 h-4" />
                {contest.duration}s PROTOCOL
              </div>
            </div>
          </div>

          <div className="relative">
            <TypingEngine 
              onUpdate={handleTypingUpdate}
              onComplete={handleTypingComplete}
              text={contest.text}
              duration={contest.duration}
              mode="timer"
            />
            {status === 'waiting' && (
                <div className="absolute inset-0 bg-[#0B0F19]/90 backdrop-blur-xl z-30 flex flex-col items-center justify-center space-y-6">
                    <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-[2rem] flex items-center justify-center mb-4">
                        <Users className="w-10 h-10 text-[#00F3FF]" />
                    </div>
                    <h2 className="text-4xl font-black italic uppercase tracking-tighter">Awaiting Pilots</h2>
                    <p className="text-white/40 uppercase tracking-widest text-xs max-w-xs text-center">
                        {participants.length < 1 ? 'Neural link established. Waiting for other pilots to synchronize.' : `${participants.length} pilots currently synchronized in the arena node.`}
                    </p>
                    
                    {user?.uid === contest.createdBy ? (
                        <button 
                            onClick={async () => {
                                try {
                                    await updateDoc(doc(db, 'contests', id!), { status: 'scheduled' });
                                    setStatus('scheduled');
                                } catch (e) {
                                    console.error('Failed to start arena:', e);
                                }
                            }}
                            className="bg-[#00F3FF] text-[#0B0F19] px-12 py-4 rounded-2xl font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-[0_0_30px_rgba(0,243,255,0.3)]"
                        >
                            INITIATE DATA EXTRACTION
                        </button>
                    ) : (
                        <div className="flex flex-col items-center gap-4">
                            <div className="px-8 py-3 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] text-white/40">
                                Waiting for Architect to initiate
                            </div>
                        </div>
                    )}
                </div>
            )}
            {status === 'scheduled' && (
                <div className="absolute inset-0 bg-[#0B0F19]/90 backdrop-blur-xl z-30 flex flex-col items-center justify-center space-y-6">
                    <div className="text-[#00F3FF] text-[10px] font-black uppercase tracking-[0.5em] mb-4">Neural Synchronization in Progress</div>
                    <div className="text-9xl font-black text-white italic tracking-tighter counter-glow">
                        {countdown}
                    </div>
                    <div className="flex gap-2">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className={cn("w-12 h-1 bg-white/10 rounded-full", i < (5-countdown) && "bg-[#00F3FF]")} />
                        ))}
                    </div>
                </div>
            )}
             {status === 'finished' && (
                <div className="absolute inset-0 bg-[#0B0F19]/90 backdrop-blur-xl z-30 flex flex-col items-center justify-center space-y-6">
                    <Trophy className="w-20 h-20 text-[#FFD700] mb-4" />
                    <h2 className="text-5xl font-black italic uppercase tracking-tighter">PROTOCOL TERMINATED</h2>
                    <p className="text-white/40 uppercase tracking-widest text-xs">Examine the terminal for ranking results.</p>
                    <button onClick={() => window.location.reload()} className="px-8 py-3 bg-[#00F3FF] text-[#0B0F19] font-black rounded-xl">RESYNC</button>
                </div>
            )}
          </div>

          {/* Real-time WPM Graph */}
          {status === 'active' && wpmHistory.length > 2 && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-8 bg-white/[0.02] border border-white/5 rounded-[2.5rem] h-64 overflow-hidden backdrop-blur-sm"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#00F3FF]" /> Velocity Pulse Graph
                </h3>
              </div>
              <ResponsiveContainer width="100%" height={210} minWidth={0} minHeight={0}>
                <AreaChart data={wpmHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorWpm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00F3FF" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#00F3FF" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0B0F19', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px' }}
                    itemStyle={{ color: '#00F3FF', fontWeight: 'bold' }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey={user?.displayName || "wpm"} 
                    stroke="#00F3FF" 
                    fill="url(#colorWpm)" 
                    strokeWidth={3}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </motion.div>
          )}
        </div>

        {/* Real-time Sideboard */}
        <div className="w-full lg:w-96 space-y-6">
          <div className="p-8 bg-white/5 border border-white/10 rounded-[2.5rem] space-y-6 relative overflow-hidden backdrop-blur-md">
             <div className="absolute -top-10 -right-10 opacity-5">
                <Trophy className="w-40 h-40 text-[#00F3FF]" />
             </div>
             
             <div className="flex justify-between items-center bg-white/5 -mx-8 -mt-8 p-6 border-b border-white/10">
                <h3 className="text-[10px] font-black italic flex items-center gap-2 text-white tracking-[0.2em] uppercase">
                    <Zap className="w-4 h-4 text-[#00F3FF]" /> LIVE RANKINGS
                </h3>
                <div className="text-[10px] text-white/30 font-bold uppercase tracking-widest">
                    SYNCING...
                </div>
             </div>

             <div className="space-y-3">
                <AnimatePresence>
                  {participants.map((p, i) => (
                    <motion.div 
                      key={p.id}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      onClick={() => openProfile(p.uid)}
                      className={cn(
                        "p-4 rounded-2xl border transition-all flex items-center justify-between relative overflow-hidden cursor-pointer hover:scale-[1.02] active:scale-98 group",
                        p.uid === user?.uid
                          ? "bg-[#00F3FF]/15 border-[#00F3FF]/50 shadow-[0_0_30px_rgba(0,243,255,0.15)] ring-1 ring-[#00F3FF]/30" 
                          : "bg-white/5 border-white/5 hover:bg-white/10"
                      )}
                    >
                      { p.uid === user?.uid && (
                        <div className="absolute top-0 left-0 w-1 h-full bg-[#00F3FF] shadow-[0_0_10px_rgba(0,243,255,0.5)]" />
                      )}
                      <div className="flex items-center gap-4">
                        <div className={cn("w-8 h-8 flex items-center justify-center rounded-lg text-xs font-black ring-1 ring-white/10", 
                          i === 0 ? "bg-[#FFD700] text-black shadow-[0_0_15px_rgba(255,215,0,0.3)]" : 
                          i === 1 ? "bg-[#C0C0C0] text-black" : 
                          i === 2 ? "bg-[#CD7F32] text-black" : "bg-white/5 text-white/40"
                        )}>
                          #{i + 1}
                        </div>
                        <div className="space-y-1">
                          <div className={cn(
                             "text-[10px] font-black uppercase tracking-wider truncate w-32 flex items-center gap-2",
                             p.uid === user?.uid ? "text-[#00F3FF]" : "text-white"
                          )}>
                            {p.displayName || `ID_${p.uid?.slice(0,4)}`}
                            {i === 0 && <Crown className="w-3 h-3 text-[#FFD700]" />}
                            {(i === 1 || i === 2) && <Medal className="w-3 h-3 text-white/40" />}
                            {p.uid === user?.uid && <span className="text-[10px] text-[#00F3FF] font-black italic">★</span>}
                          </div>
                          <div className="w-28 h-1 bg-white/10 rounded-full overflow-hidden">
                             <motion.div 
                               initial={{ width: 0 }}
                               animate={{ width: `${p.progress}%` }}
                               className="h-full bg-gradient-to-r from-[#00F3FF] to-[#8B5CF6]"
                             />
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-black italic tracking-tighter flex items-baseline gap-2 justify-end">
                          {p.wpm}
                          <span className={cn(
                            "text-[10px] font-bold not-italic",
                            p.accuracy >= 98 ? "text-[#00FF95]" : p.accuracy >= 90 ? "text-[#00F3FF]" : "text-[#FF4D6D]"
                          )}>
                            {p.accuracy}%
                          </span>
                        </div>
                        <div className="text-[8px] text-white/30 font-bold uppercase tracking-widest">VELOCITY & PRECISION</div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {participants.length === 0 && (
                    <div className="text-center py-10 opacity-20 italic text-xs uppercase tracking-widest">
                        Awaiting network pulses...
                    </div>
                )}
             </div>
          </div>

          <div className="p-8 bg-white/5 border border-white/10 rounded-[2.5rem] relative overflow-hidden group h-[500px] flex flex-col backdrop-blur-xl">
             <div className="relative z-10 flex flex-col h-full">
                <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#8B5CF6]" />
                    <div className="text-[#8B5CF6] text-[10px] font-black tracking-[0.2em] uppercase">Neural Chat</div>
                  </div>
                  <div className="text-[8px] text-white/20 uppercase font-black tracking-widest">{messages.length} PULSES</div>
                </div>
                
                <div className="flex-1 overflow-y-auto space-y-4 pr-2 scrollbar-hide mb-4">
                   {messages.map((m) => (
                     <div key={m.id} className={cn("space-y-1.5", m.uid === user?.uid ? "text-right" : "text-left")}>
                       <div className={cn("flex items-center gap-2 px-1", m.uid === user?.uid ? "justify-end" : "justify-start")}>
                          <div className={cn("text-[8px] font-black uppercase tracking-widest", m.uid === user?.uid ? "text-[#8B5CF6]" : "text-white/20")}>
                            {m.displayName}
                          </div>
                          <div className="text-[7px] font-mono text-white/10">{m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (m.timestamp ? 'Syncing...' : 'Just now')}</div>
                       </div>
                       <div className={cn(
                         "inline-block px-4 py-2.5 rounded-2xl text-[11px] font-medium max-w-[85%] break-words shadow-sm relative group/msg transition-all",
                         m.uid === user?.uid 
                           ? "bg-[#8B5CF6] text-white rounded-tr-none shadow-[0_5px_15px_rgba(139,92,246,0.2)] hover:bg-[#7C4DFF]" 
                           : "bg-white/5 border border-white/10 text-white/80 rounded-tl-none hover:bg-white/10"
                       )}>
                         {m.text}
                       </div>
                     </div>
                   ))}
                   <div ref={chatEndRef} />
                </div>

                <form onSubmit={sendMessage} className="relative mt-auto">
                   <div className="absolute inset-0 bg-[#8B5CF6]/10 blur-xl opacity-0 group-focus-within:opacity-100 transition-opacity" />
                   <div className="relative">
                     <input 
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="INPUT NEURAL PULSE..."
                        className="w-full bg-[#0B0F19] border border-white/10 rounded-2xl py-4 pl-5 pr-14 text-xs font-bold focus:border-[#8B5CF6] outline-none transition-all placeholder:text-white/10 tracking-widest uppercase"
                     />
                     <button 
                        type="submit" 
                        disabled={!newMessage.trim()}
                        className={cn(
                          "absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-xl transition-all",
                          newMessage.trim() ? "bg-[#8B5CF6] text-white shadow-lg" : "text-white/10"
                        )}
                     >
                        <Zap className="w-4 h-4 fill-current" />
                     </button>
                   </div>
                </form>
             </div>
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      <AnimatePresence>
        {showRules && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-[#0B0F19]/90 backdrop-blur-xl flex items-center justify-center p-4"
            onClick={() => setShowRules(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-md w-full bg-[#0B0F19] border border-white/10 rounded-[2.5rem] p-8 space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black italic uppercase italic tracking-tighter">Arena Protocols</h3>
                <button onClick={() => setShowRules(false)} className="p-2 hover:bg-white/5 rounded-full"><X className="w-5 h-5"/></button>
              </div>
              <div className="space-y-4 text-xs font-black uppercase tracking-[0.2em] text-white/40">
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                  <div className="text-[#00F3FF]">01. SCORING SYSTEM</div>
                  <p className="leading-relaxed">Base WPM is calculated per stroke. Accuracy below 95% triggers a neural decay penalty of 20% total units.</p>
                </div>
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                  <div className="text-[#8B5CF6]">02. RANKING LOGIC</div>
                  <p className="leading-relaxed">Pilots are sorted by real-time effective WPM. In case of a tie, the higher precision pilot takes priority.</p>
                </div>
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                  <div className="text-[#00FF95]">03. REWARDS</div>
                  <p className="leading-relaxed">Victory yields 500 XP and the "Champion" prefix. All participants gain experience relative to their intensity.</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile Modal */}
      <AnimatePresence>
        {selectedProfile && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-[#0B0F19]/90 backdrop-blur-xl flex items-center justify-center p-4"
            onClick={() => setSelectedProfile(null)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-sm w-full bg-[#0B0F19] border border-white/10 rounded-[2.5rem] overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="h-24 bg-gradient-to-r from-[#00F3FF]/20 to-[#8B5CF6]/20 relative">
                <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-20 h-20 rounded-2xl bg-[#0B0F19] p-1 border border-white/10">
                  {selectedProfile.photoURL ? (
                    <img src={selectedProfile.photoURL} alt="" className="w-full h-full rounded-xl object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full rounded-xl bg-white/5 flex items-center justify-center">
                      <UserIcon className="w-8 h-8 text-white/20" />
                    </div>
                  )}
                </div>
              </div>
              <div className="pt-12 pb-8 px-8 text-center space-y-6">
                <div className="space-y-1">
                  <h3 className="text-xl font-black uppercase italic tracking-tighter">{selectedProfile.displayName}</h3>
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#00F3FF]">LEVEL {selectedProfile.stats?.level || 1} PILOT</div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                    <div className="text-[8px] font-black uppercase text-white/30 tracking-widest mb-1">Peak WPM</div>
                    <div className="text-xl font-black italic">{selectedProfile.stats?.highestWpm || 0}</div>
                  </div>
                  <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                    <div className="text-[8px] font-black uppercase text-white/30 tracking-widest mb-1">Precision</div>
                    <div className="text-xl font-black italic">{Math.round(selectedProfile.stats?.averageAccuracy || 0)}%</div>
                  </div>
                </div>

                {selectedProfile.badges?.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 py-2">
                    {selectedProfile.badges.slice(0, 5).map((badgeId: string) => (
                      <div key={badgeId} className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[#8B5CF6]" title={badgeId}>
                        <Award className="w-4 h-4" />
                      </div>
                    ))}
                  </div>
                )}

                <button 
                  onClick={() => setSelectedProfile(null)}
                  className="w-full py-3 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all font-mono"
                >
                  TERMINATE VIEW
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && editFormData && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-[#0B0F19]/90 backdrop-blur-xl flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-2xl w-full bg-[#0B0F19] border border-white/10 rounded-[2.5rem] p-10 space-y-8 max-h-[90vh] overflow-y-auto scrollbar-hide"
            >
              <div className="flex justify-between items-center">
                <div className="space-y-1">
                  <h3 className="text-3xl font-black italic uppercase italic tracking-tighter text-[#8B5CF6]">Edit Protocol</h3>
                  <p className="text-[10px] text-white/40 uppercase tracking-[0.3em]">Configure arena parameters</p>
                </div>
                <button onClick={() => setShowSettings(false)} className="p-3 hover:bg-white/5 rounded-2xl"><X className="w-6 h-6"/></button>
              </div>

              <form onSubmit={updateContestSettings} className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 px-1">Arena Designation</label>
                    <input 
                      type="text"
                      required
                      value={editFormData.title}
                      onChange={e => setEditFormData({...editFormData, title: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-black tracking-widest focus:border-[#8B5CF6] outline-none"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 px-1">Time Protocol (Seconds)</label>
                    <input 
                      type="number"
                      required
                      min="15"
                      max="300"
                      value={editFormData.duration}
                      onChange={e => setEditFormData({...editFormData, duration: parseInt(e.target.value)})}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-black tracking-widest focus:border-[#8B5CF6] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 px-1">Reschedule Start</label>
                    <input 
                      type="datetime-local"
                      value={editFormData.startAt}
                      onChange={e => setEditFormData({...editFormData, startAt: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-black tracking-widest focus:border-[#8B5CF6] outline-none"
                    />
                  </div>
                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 px-1">Reschedule End</label>
                    <input 
                      type="datetime-local"
                      value={editFormData.endAt}
                      onChange={e => setEditFormData({...editFormData, endAt: e.target.value})}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-black tracking-widest focus:border-[#8B5CF6] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 px-1">Neural Input Strings (Text)</label>
                  <textarea 
                    required
                    rows={4}
                    value={editFormData.text}
                    onChange={e => setEditFormData({...editFormData, text: e.target.value})}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm font-medium leading-relaxed focus:border-[#8B5CF6] outline-none resize-none"
                  />
                </div>

                <div className="flex gap-4">
                  <button 
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="flex-1 py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-white/10"
                  >
                    Discard Changes
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-4 bg-[#8B5CF6] text-white font-black rounded-2xl text-[10px] uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all"
                  >
                    Update Instance
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

