'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect, useRef, type KeyboardEvent } from 'react';
import Image from 'next/image';

interface URLInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string;
}

export default function URLInput({ value, onChange, onSubmit, loading, error }: URLInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [localError, setLocalError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isValidUrl = value.trim().length > 0 && (value.startsWith('http://') || value.startsWith('https://'));

  const handleInputChange = (newValue: string) => {
    onChange(newValue);
    // Clear local error when user starts typing a valid URL
    const newIsValid = newValue.trim().length > 0 && (newValue.startsWith('http://') || newValue.startsWith('https://'));
    if (newIsValid && localError) {
      setLocalError('');
    }
  };

  const handleButtonClick = () => {
    if (loading) return;

    if (!isValidUrl) {
      setLocalError('Enter a valid URL');
      inputRef.current?.focus();
      return;
    }

    setLocalError('');
    onSubmit();
  };

  useEffect(() => {
    const handleKeyDown = async (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'v') {
        try {
          const text = await navigator.clipboard.readText();
          if (text && (text.startsWith('http://') || text.startsWith('https://'))) {
            onChange(text);
            inputRef.current?.focus();
          }
        } catch (err) {
          console.error('Failed to read clipboard:', err);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onChange]);

  const handleKeyPress = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && isValidUrl && !loading) {
      onSubmit();
    }
  };

  return (
    <div className="w-full space-y-2">
      {/* Desktop Layout - Inline input with button */}
      <div className="hidden md:block">
        <motion.div
          className="w-full border rounded-full flex items-center justify-between p-1 relative"
          style={{
            backgroundColor: 'transparent',
          }}
          animate={{
            borderColor: error
              ? 'rgba(239, 68, 68, 0.5)'
              : isFocused
              ? 'rgba(255, 255, 255, 0.8)'
              : isHovered
              ? 'rgba(255, 255, 255, 0.7)'
              : 'rgba(255, 255, 255, 0.5)',
            boxShadow: isFocused
              ? '0 0 20px rgba(255, 255, 255, 0.3)'
              : isHovered
              ? '0 0 15px rgba(255, 255, 255, 0.1)'
              : '0 0 0 rgba(0, 0, 0, 0)',
          }}
          transition={{ duration: 0.2 }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <div className="flex-1 relative">
            <AnimatePresence mode="wait">
              {!isFocused && !value && (
                <motion.div
                  key="placeholder"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none flex items-center gap-2"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <span className="text-lg">Paste your url with visible tracklist here</span>
                  <Image src="/tooltip-paste.svg" alt="⌘V" width={36} height={16} className="h-4 w-auto" />
                </motion.div>
              )}
            </AnimatePresence>

            <motion.input
              ref={inputRef}
              type="url"
              value={value}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onKeyPress={handleKeyPress}
              className="w-full bg-transparent text-white outline-none px-3 py-3"
              animate={{
                fontSize: isFocused || value ? '16px' : '18px',
              }}
              transition={{ duration: 0.2 }}
            />
          </div>

          <div className="relative">
            <motion.button
              type="button"
              onClick={handleButtonClick}
              disabled={loading}
              className="bg-[#1ed75f] text-black font-medium text-base px-6 py-2.5 rounded-full relative overflow-hidden flex items-center justify-center gap-2"
              whileHover={{
                scale: !loading ? 1.02 : 1,
                backgroundColor: !loading ? '#1bc954' : '#1ed75f'
              }}
              whileTap={{ scale: !loading ? 0.98 : 1 }}
            >
              {loading ? (
                <motion.div
                  className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                />
              ) : (
                <>
                  <span>Build playlist</span>
                  {isValidUrl && <Image src="/tooltips-enter-dark.svg" alt="↵" width={16} height={16} className="h-4 w-auto" />}
                </>
              )}
            </motion.button>
          </div>
        </motion.div>
      </div>

      {/* Mobile Layout - Stacked input and button */}
      <div className="flex md:hidden flex-col gap-2">
        {/* Input field */}
        <motion.div
          className="w-full border border-white/50 rounded-[23px] relative backdrop-blur-[150px]"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
          }}
          animate={{
            borderColor: error
              ? 'rgba(239, 68, 68, 0.5)'
              : isFocused
              ? 'rgba(255, 255, 255, 0.8)'
              : 'rgba(255, 255, 255, 0.5)',
            boxShadow: isFocused
              ? '0 0 20px rgba(255, 255, 255, 0.2)'
              : '0 0 0 rgba(0, 0, 0, 0)',
          }}
          transition={{ duration: 0.2 }}
        >
          <AnimatePresence mode="wait">
            {!isFocused && !value && (
              <motion.div
                key="mobile-placeholder"
                className="absolute inset-0 flex items-center justify-center pointer-events-none px-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <span className="text-white/75 text-base font-light text-center">
                  Paste your url with visible tracklist here
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <input
            type="url"
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onKeyPress={handleKeyPress}
            className="w-full bg-transparent text-white text-base font-light outline-none text-center px-3 py-3"
            style={{
              textOverflow: 'ellipsis',
            }}
          />
        </motion.div>

        {/* Full-width button */}
        <motion.button
          type="button"
          onClick={handleButtonClick}
          disabled={loading}
          className="w-full bg-[#1ed75f] text-black font-medium text-lg px-5 py-2.5 rounded-full relative overflow-hidden flex items-center justify-center"
          whileHover={{
            backgroundColor: !loading ? '#1bc954' : '#1ed75f'
          }}
          whileTap={{ scale: !loading ? 0.98 : 1 }}
        >
          {loading ? (
            <motion.div
              className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            />
          ) : (
            <span>Build playlist</span>
          )}
        </motion.button>
      </div>

      {/* Error messages - shared between layouts */}
      <AnimatePresence>
        {(error || localError) && (
          <motion.div
            className="text-red-500 text-sm px-4 md:px-4"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            {error || localError}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
