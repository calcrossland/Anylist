'use client';

import { motion } from 'framer-motion';

interface LoadingStateProps {
  statusMessage: string;
}

export default function LoadingState({ statusMessage }: LoadingStateProps) {
  return (
    <motion.div
      className="text-white/70 text-sm pl-4 flex items-center gap-2 w-full justify-start"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
    >
      <motion.div
        className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
      />
      <span>{statusMessage}</span>
    </motion.div>
  );
}
