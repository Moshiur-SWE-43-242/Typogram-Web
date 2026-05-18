import React from 'react';
import { Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

export const TypogramLogo: React.FC<{ className?: string, iconOnly?: boolean, customUrl?: string | null }> = ({ className, iconOnly, customUrl }) => {
  return (
    <div className={cn("flex items-center gap-3 group select-none", className)}>
      <div className="relative">
        {/* Pulsing Neon Glow Layers */}
        <motion.div 
          animate={{ 
            opacity: [0.1, 0.3, 0.1],
            scale: [1, 1.2, 1]
          }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 bg-[#00F3FF] blur-2xl rounded-full"
        />
        <motion.div 
          animate={{ 
            opacity: [0.2, 0.4, 0.2],
            scale: [1, 1.1, 1]
          }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
          className="absolute inset-0 bg-[#8B5CF6] blur-xl rounded-full"
        />
        
        <div className="relative w-10 h-10 bg-gradient-to-br from-[#00F3FF] via-[#0077FF] to-[#8B5CF6] rounded-xl flex items-center justify-center border border-white/20 shadow-[0_0_20px_rgba(0,243,255,0.4)] transform group-hover:rotate-12 transition-transform duration-500 overflow-hidden z-10">
          {customUrl ? (
            <img src={customUrl} alt="Logo" className="w-full h-full object-cover" />
          ) : (
            <motion.div
              animate={{ opacity: [1, 0.8, 1, 0.9, 1] }}
              transition={{ duration: 0.2, repeat: Infinity, repeatDelay: Math.random() * 5 }}
            >
              <Zap className="w-6 h-6 text-[#0B0F19] fill-current" />
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-white rounded-full animate-pulse blur-[1px]" />
            </motion.div>
          )}
        </div>
      </div>
      {!iconOnly && (
        <motion.span 
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-2xl font-black tracking-tighter text-white uppercase italic"
        >
          {/* Animated Lettering */}
          {'TYPOGRAM'.split('').map((char, i) => (
             <motion.span
                key={i}
                initial={{ opacity: 0.5 }}
                animate={{ opacity: [1, 0.4, 1] }}
                transition={{ duration: 4, repeat: Infinity, delay: i * 0.1 }}
                className={i >= 4 ? "text-[#00F3FF] drop-shadow-[0_0_10px_rgba(0,243,255,0.3)]" : ""}
             >
                {char}
             </motion.span>
          ))}
        </motion.span>
      )}
    </div>
  );
};
