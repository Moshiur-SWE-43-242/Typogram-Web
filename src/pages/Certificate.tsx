import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { useAuthStore } from '../store/useAuthStore';
import { TypogramLogo } from '../components/TypogramLogo';
import { Trophy, Zap, Download, ShieldCheck } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { useSearchParams } from 'react-router-dom';

export const Certificate: React.FC = () => {
    const { profile } = useAuthStore();
    const [searchParams] = useSearchParams();
    const certificateRef = useRef<HTMLDivElement>(null);

    const downloadCertificate = async () => {
        if (!certificateRef.current) return;
        
        const canvas = await html2canvas(certificateRef.current, {
            backgroundColor: '#0B0F19',
            scale: 2
        });
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('l', 'mm', 'a4');
        const imgProps = pdf.getImageProperties(imgData);
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save(`${profile?.displayName || 'User'}_Typogram_Certificate.pdf`);
    };

    if (!profile) return null;

    const wpm = searchParams.get('wpm') ? Number(searchParams.get('wpm')) : profile.stats.highestWpm;
    const accuracy = searchParams.get('acc') ? Number(searchParams.get('acc')) : profile.stats.highestAccuracy;

    return (
        <div className="min-h-screen pt-32 pb-20 px-4 flex flex-col items-center gap-12 cyber-grid">
            <header className="text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] text-[10px] font-black uppercase tracking-widest">
                    Neural Hub / Achievement Terminal
                </div>
                <h1 className="text-5xl font-black italic tracking-tighter uppercase">Generate <span className="text-[#8B5CF6]">Certificate</span></h1>
                <p className="text-white/40 text-xs uppercase tracking-widest">Formal validation of your neural synchronization speed and accuracy.</p>
            </header>

            {/* Certificate Preview Container */}
            <div className="relative group">
                {/* Neon Glow Outer */}
                <div className="absolute -inset-1 bg-gradient-to-r from-[#00F3FF] via-[#8B5CF6] to-[#00F3FF] rounded-[32px] blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200 animate-pulse"></div>
                
                <div 
                    ref={certificateRef}
                    className="w-[840px] h-[580px] bg-[#0B0F19] border border-white/5 rounded-3xl p-16 relative overflow-hidden flex flex-col justify-between"
                    style={{ fontFamily: 'Inter, sans-serif' }}
                >
                    {/* Background Elements - Subtler */}
                    <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-[#00F3FF]/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2 opacity-50" />
                    <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-[#8B5CF6]/5 blur-[120px] rounded-full translate-y-1/2 -translate-x-1/2 opacity-50" />
                    
                    {/* Minimalist Grid Pattern */}
                    <div className="absolute inset-0 opacity-[0.02] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,1) 1px, transparent 0)', backgroundSize: '40px 40px' }} />

                    {/* Elegant Border Frame */}
                    <div className="absolute inset-8 border border-white/10 rounded-2xl pointer-events-none" />
                    <div className="absolute inset-10 border border-white/5 rounded-xl pointer-events-none" />

                    <div className="flex justify-between items-start relative z-10">
                        <div className="space-y-1 scale-90 origin-top-left">
                            <TypogramLogo />
                            <div className="h-0.5 w-24 bg-gradient-to-r from-[#00F3FF] to-transparent mt-2" />
                        </div>
                        <div className="text-right">
                            <div className="text-[8px] font-black text-white/20 uppercase tracking-[0.4em] mb-1">Verification Node</div>
                            <div className="text-xs font-mono text-[#00F3FF] font-black tracking-widest">TS-{profile.uid.slice(0, 12).toUpperCase()}</div>
                        </div>
                    </div>

                    <div className="space-y-12 text-center relative z-10">
                        <div className="space-y-4">
                            <h2 className="text-[10px] font-black text-[#00F3FF] uppercase tracking-[0.6em]">Certificate of Excellence</h2>
                            <div className="h-px w-24 bg-white/10 mx-auto" />
                        </div>
                        
                        <div className="space-y-2">
                            <p className="text-white/20 text-[9px] uppercase tracking-[0.3em] font-black">This document certifies that</p>
                            <h3 className="text-7xl font-black italic text-white uppercase tracking-tighter">
                                {profile.displayName}
                            </h3>
                        </div>
                        
                        <div className="max-w-md mx-auto">
                            <p className="text-white/40 text-[9px] uppercase font-bold tracking-[0.2em] leading-relaxed">
                                Has demonstrated exceptional neural velocity and precision, 
                                achieving a verified performance index on the Typogram global grid.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-0 relative z-10">
                        <div className="text-center space-y-3 border-r border-white/5 py-4">
                            <div className="text-[8px] font-black text-white/20 uppercase tracking-[0.4em]">Pulse Velocity</div>
                            <div className="text-6xl font-black italic text-white">{wpm} <span className="text-xs not-italic text-white/20">WPM</span></div>
                        </div>
                        <div className="text-center space-y-3 py-4">
                            <div className="text-[8px] font-black text-white/20 uppercase tracking-[0.4em]">Neural Precision</div>
                            <div className="text-6xl font-black italic text-[#00FF95]">{accuracy}<span className="text-xs not-italic text-white/20">%</span></div>
                        </div>
                    </div>

                    <div className="flex justify-between items-end relative z-10">
                        <div className="flex items-center gap-4 bg-white/5 px-6 py-4 rounded-2xl border border-white/10">
                            <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                                <ShieldCheck className="w-6 h-6 text-[#00F3FF]" />
                            </div>
                            <div>
                                <div className="text-[7px] font-black text-white/30 uppercase tracking-widest">Protocol Architect</div>
                                <div className="text-[10px] font-black text-white uppercase tracking-widest italic">Md Moshiur Rahaman Riat</div>
                                <div className="text-[6px] font-bold text-white/20 uppercase tracking-widest">M-Square Devs / MiraCore Logix</div>
                            </div>
                        </div>
                        
                        <div className="text-right space-y-1">
                            <div className="text-[8px] font-black text-white/20 uppercase tracking-[0.4em]">Neural Sync Date</div>
                            <div className="text-xs font-black text-white uppercase tracking-[0.2em]">{new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }).toUpperCase()}</div>
                        </div>
                    </div>
                </div>

                {/* Download Overlay on Hover */}
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all rounded-3xl">
                    <button 
                        onClick={downloadCertificate}
                        className="px-8 py-4 bg-[#00F3FF] text-[#0B0F19] rounded-2xl font-black uppercase tracking-widest flex items-center gap-3 shadow-[0_0_40px_rgba(0,243,255,0.4)]"
                    >
                        <Download className="w-5 h-5" /> Download PDF
                    </button>
                </div>
            </div>

            <p className="text-white/20 text-[10px] uppercase font-black tracking-widest max-w-lg text-center leading-relaxed">
                * This certificate displays your life-time highest WPM and Accuracy captured in any arena instance. Update your metrics by competing in new arenas.
            </p>
        </div>
    );
};
