'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';
import AnimatedBackground from '../../components/AnimatedBackground';
import MenuIcon from '../../components/MenuIcon';
import MobileMenu from '../../components/MobileMenu';

export default function FeedbackPage() {
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: '',
  });
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('loading');
    setErrorMessage('');

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send feedback');
      }

      setStatus('success');
      setFormData({ name: '', email: '', message: '' });
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to send feedback');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  return (
    <div className="min-h-screen bg-[#0c0c0c] flex flex-col items-center p-4 md:p-6 relative overflow-hidden">
      <AnimatedBackground />

      {/* Mobile Menu Overlay */}
      <MobileMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />

      {/* Main content wrapper - fades when menu opens */}
      <motion.div
        className="flex flex-col items-center w-full flex-1"
        animate={{
          opacity: menuOpen ? 0 : 1,
        }}
        transition={{ duration: 0.25 }}
      >
        {/* Mobile Navbar */}
        <motion.nav
          className="flex md:hidden items-center justify-between w-full h-10 relative z-10"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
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

        {/* Main content */}
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-md relative z-10 py-8">
          <motion.div
            className="w-full"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
          >
            <h1 className="text-white text-4xl font-normal mb-4 text-center">Feedback</h1>
            <p className="text-white/70 text-lg mb-8 text-center">
              We&apos;d love to hear from you! Send us your thoughts, suggestions, or bug reports.
            </p>

            {status === 'success' ? (
              <motion.div
                className="backdrop-blur-xl bg-white/5 rounded-[20px] border border-[#1ed75f]/50 p-6 text-center"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <div className="text-[#1ed75f] text-5xl mb-4">&#10003;</div>
                <h2 className="text-white text-xl font-medium mb-2">Thank you!</h2>
                <p className="text-white/70 mb-4">Your feedback has been sent successfully.</p>
                <button
                  type="button"
                  onClick={() => setStatus('idle')}
                  className="text-[#1ed75f] hover:text-[#1bc954] transition-colors"
                >
                  Send another message
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-white/70 text-sm mb-2">
                    Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-[#1ed75f] transition-colors"
                    placeholder="Your name"
                  />
                </div>

                <div>
                  <label htmlFor="email" className="block text-white/70 text-sm mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-[#1ed75f] transition-colors"
                    placeholder="your@email.com"
                  />
                </div>

                <div>
                  <label htmlFor="message" className="block text-white/70 text-sm mb-2">
                    Message
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    value={formData.message}
                    onChange={handleChange}
                    required
                    rows={5}
                    className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-[#1ed75f] transition-colors resize-none"
                    placeholder="Your feedback, suggestions, or bug reports..."
                  />
                </div>

                {status === 'error' && (
                  <motion.div
                    className="text-red-400 text-sm p-3 bg-red-400/10 rounded-xl border border-red-400/20"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    {errorMessage}
                  </motion.div>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="w-full bg-[#1ed75f] text-black font-medium text-base px-6 py-3 rounded-full hover:bg-[#1bc954] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {status === 'loading' ? 'Sending...' : 'Send Feedback'}
                </button>
              </form>
            )}

            <div className="mt-6 text-center">
              <Link
                href="/"
                className="text-[#1ed75f] hover:text-[#1bc954] transition-colors text-base"
              >
                &larr; Back to home
              </Link>
            </div>
          </motion.div>
        </main>

        {/* Footer - hidden on mobile */}
        <motion.footer
          className="hidden md:flex items-center justify-center gap-5 w-full pt-10 text-white/50 text-xs font-light relative z-10"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.6 }}
        >
          <a href="/blog" className="hover:text-white transition-colors">
            Blog
          </a>
          <span className="text-white/30">Feedback</span>
          <a href="/privacy" className="hover:text-white transition-colors">
            Privacy Policy
          </a>
          <a href="/terms" className="hover:text-white transition-colors">
            Terms &amp; Conditions
          </a>
        </motion.footer>
      </motion.div>
    </div>
  );
}
