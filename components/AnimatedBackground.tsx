'use client';

import { motion } from 'framer-motion';

export default function AnimatedBackground() {
  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden pointer-events-none">
      {/* Layer 1 (back): Black background */}
      <div className="absolute inset-0 bg-black" />

      {/* Layer 2 (middle): Breathing green circle - 1480x1480 */}
      <motion.div
        className="absolute left-1/2 -translate-x-1/2 rounded-full"
        style={{
          top: '600px',
          width: '1480px',
          height: '1480px',
          background: 'radial-gradient(circle, #1ED75F 0%, #1ED75F 81%, #A8FFC7 100%)',
          filter: 'blur(200px)',
          opacity: 0.5,
        }}
        animate={{
          scale: [1, 1.2, 1],
        }}
        transition={{
          duration: 10,
          times: [0, 0.4, 1],
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      />

      {/* Layer 3 (top): Fine film grain noise effect */}
      <div
        className="absolute inset-0"
        style={{
          mixBlendMode: 'overlay',
          opacity: 0.4,
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' fill='%23ffffff' filter='url(%23noise)'/%3E%3C/svg%3E")`,
          backgroundSize: '128px 128px',
        }}
      />
    </div>
  );
}
