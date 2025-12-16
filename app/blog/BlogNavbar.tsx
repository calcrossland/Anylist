'use client';

import Link from 'next/link';
import Image from 'next/image';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import MenuIcon from '../../components/MenuIcon';
import MobileMenu from '../../components/MobileMenu';

export default function BlogNavbar() {
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  // Prevent body scroll when menu is open
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  // Close menu on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return (
    <>
      {/* Mobile Menu Overlay */}
      <MobileMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />

      {/* Mobile Navbar */}
      <motion.nav
        className="flex md:hidden items-center justify-between w-full h-10 relative z-10"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: menuOpen ? 0 : 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <Link
          href="/"
          className="flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <Image
            src="/Makelist-logo.svg"
            alt="MakeList logo"
            width={151}
            height={40}
            className="h-10 w-auto"
          />
        </Link>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          <MenuIcon
            isOpen={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          />
        </motion.div>
      </motion.nav>

      {/* Desktop Navbar */}
      <motion.nav
        className="hidden md:flex items-center justify-between w-full max-w-[1232px] relative z-10"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <Link
          href="/"
          className="text-white font-bold text-2xl flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <Image
            src="/Makelist-logo.svg"
            alt="MakeList logo"
            width={151}
            height={40}
            className="h-8 w-auto"
          />
        </Link>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          {session ? (
            <button
              type="button"
              onClick={() => signOut()}
              className="bg-[#1ed75f] text-black font-medium text-base px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors"
            >
              Log out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => signIn('spotify')}
              className="bg-[#1ed75f] text-black font-medium text-base px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors flex items-center gap-2"
            >
              Log in with
              <Image
                src="/spotify-logo-black.svg"
                alt="Spotify"
                width={20}
                height={20}
                className="w-5 h-5"
              />
            </button>
          )}
        </motion.div>
      </motion.nav>
    </>
  );
}
