'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import Image from 'next/image';
import Link from 'next/link';

import MenuIcon from './MenuIcon';

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

const menuItems = [
  { label: 'Blog', href: '/blog' },
  { label: 'Feedback', href: '/feedback' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
];

export default function MobileMenu({ isOpen, onClose }: MobileMenuProps) {
  const { data: session } = useSession();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-40 flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {/* Darkened backdrop over the animated background */}
          <motion.div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          />

          {/* Menu content */}
          <div className="relative z-10 flex flex-col flex-1 p-4">
            {/* Header with logo and close button */}
            <div className="flex items-center justify-between h-10">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-2 hover:opacity-80 transition-opacity"
              >
                <Image
                  src="/Makelist-logo.svg"
                  alt="MakeList logo"
                  width={151}
                  height={40}
                  className="h-10 w-auto"
                />
              </button>
              <MenuIcon isOpen={true} onClick={onClose} />
            </div>

            {/* Menu items - centered */}
            <div className="flex-1 flex flex-col items-center justify-center gap-6">
              {menuItems.map((item, index) => (
                <motion.div
                  key={item.href}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{
                    delay: 0.1 + index * 0.05,
                    duration: 0.4,
                    ease: [0.25, 0.46, 0.45, 0.94],
                  }}
                >
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="text-white text-lg font-normal leading-[1.4] hover:text-white/80 transition-colors text-center"
                  >
                    {item.label}
                  </Link>
                </motion.div>
              ))}

              {/* Login/Logout button */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{
                  delay: 0.1 + menuItems.length * 0.05,
                  duration: 0.4,
                  ease: [0.25, 0.46, 0.45, 0.94],
                }}
              >
                {session ? (
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      onClose();
                    }}
                    className="bg-[#1ed75f] text-black font-medium text-lg px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors"
                  >
                    Log out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => signIn('spotify')}
                    className="bg-[#1ed75f] text-black font-medium text-lg px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors flex items-center gap-2"
                  >
                    Log in with
                    <Image
                      src="/spotify-logo-black.svg"
                      alt="Spotify"
                      width={16}
                      height={16}
                      className="w-4 h-4"
                    />
                  </button>
                )}
              </motion.div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
