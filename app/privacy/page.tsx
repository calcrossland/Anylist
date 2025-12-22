'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';
import AnimatedBackground from '../../components/AnimatedBackground';
import MenuIcon from '../../components/MenuIcon';
import MobileMenu from '../../components/MobileMenu';

export default function PrivacyPolicy() {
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
        <main className="flex-1 w-full max-w-3xl py-8 md:py-12 relative z-10">
          <motion.div
            className="backdrop-blur-xl bg-white/5 rounded-[20px] border border-white/30 p-6 md:p-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
          >
            <Link
              href="/"
              className="text-white/50 text-sm hover:text-white transition-colors mb-8 inline-block"
            >
              &larr; Back to Makelist
            </Link>

            <h1 className="text-2xl font-semibold mb-2 text-white">Privacy Policy</h1>
            <p className="text-white/50 text-sm mb-8">Last updated: 1 December 2025</p>

            <div className="space-y-8 text-white/70 text-sm leading-relaxed">
              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Introduction</h2>
                <p className="mb-4">
                  Makelist (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) operates a web application that extracts tracklists from YouTube videos and creates Spotify playlists. This Privacy Policy explains how we collect, use, and protect your information when you use our service.
                </p>
                <p>
                  By using Makelist, you agree to the collection and use of information in accordance with this policy.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Information We Collect</h2>
                <p className="mb-4">We collect the following types of information:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>
                    <strong className="text-white">Spotify Account Data:</strong> When you connect your Spotify account, we access your display name, email address, and user ID through Spotify&apos;s OAuth authentication.
                  </li>
                  <li>
                    <strong className="text-white">YouTube Content:</strong> We process YouTube video URLs, comments, and descriptions to extract tracklist information. This data is processed in real-time and is not permanently stored.
                  </li>
                  <li>
                    <strong className="text-white">Usage Data:</strong> We may collect basic usage information such as pages visited and features used to improve our service.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">How We Use Your Information</h2>
                <p className="mb-4">We use the information we collect to:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>Create Spotify playlists on your behalf</li>
                  <li>Search the Spotify catalogue for tracks matching extracted tracklists</li>
                  <li>Extract and process tracklist information from YouTube content</li>
                  <li>Improve and maintain our service</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Third-Party Services</h2>
                <p className="mb-4">
                  Makelist uses the following third-party services to provide its functionality:
                </p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>
                    <strong className="text-white">Spotify API:</strong> We use Spotify&apos;s API to authenticate users and create playlists. Your use of Spotify features is subject to{' '}
                    <a
                      href="https://www.spotify.com/legal/privacy-policy/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Spotify&apos;s Privacy Policy
                    </a>
                    .
                  </li>
                  <li>
                    <strong className="text-white">YouTube API Services:</strong> We use YouTube API Services to access video content. Your use of YouTube features is subject to{' '}
                    <a
                      href="http://www.google.com/policies/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Google&apos;s Privacy Policy
                    </a>
                    .
                  </li>
                </ul>
                <p className="mt-4">
                  <strong className="text-white">Important:</strong> Spotify is a third-party beneficiary of this Privacy Policy and is entitled to directly enforce it.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Data Storage and Retention</h2>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>Authentication tokens are stored only for the duration of your session and are not permanently retained.</li>
                  <li>Tracklist data extracted from YouTube is processed in memory and is not stored after your session ends.</li>
                  <li>We do not maintain long-term storage of your personal data.</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Your Rights and Choices</h2>
                <p className="mb-4">You have the following rights regarding your data:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>
                    <strong className="text-white">Revoke Spotify Access:</strong> You can disconnect Makelist from your Spotify account at any time through your{' '}
                    <a
                      href="https://www.spotify.com/account/apps/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Spotify Account Settings
                    </a>
                    .
                  </li>
                  <li>
                    <strong className="text-white">Revoke Google/YouTube Access:</strong> You can revoke access through your{' '}
                    <a
                      href="https://security.google.com/settings/security/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Google Security Settings
                    </a>
                    .
                  </li>
                  <li>
                    <strong className="text-white">Request Data Deletion:</strong> You can request deletion of any data we hold by contacting us at{' '}
                    <a
                      href="mailto:makelist.co@gmail.com"
                      className="text-[#1ed75f] hover:underline"
                    >
                      makelist.co@gmail.com
                    </a>
                    .
                  </li>
                </ul>
                <p className="mt-4">
                  Upon revocation of access or deletion request, we will delete all associated data within 7 calendar days.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Data Security</h2>
                <p className="mb-4">We implement appropriate security measures to protect your information:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>All data transmission is encrypted using HTTPS</li>
                  <li>We do not store sensitive credentials or access tokens permanently</li>
                  <li>We use industry-standard security practices to protect our systems</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Cookies and Tracking</h2>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>We use session cookies to maintain your authentication state</li>
                  <li>We do not use third-party advertising or tracking cookies</li>
                  <li>We do not engage in behavioural tracking or profiling</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Children&apos;s Privacy</h2>
                <p>
                  Makelist is not intended for use by children under the age of 13. We do not knowingly collect personal information from children under 13. If you are a parent or guardian and believe your child has provided us with personal information, please contact us so we can take appropriate action.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Changes to This Policy</h2>
                <p>
                  We may update this Privacy Policy from time to time. We will notify you of any material changes by updating the &quot;Last updated&quot; date at the top of this page. Your continued use of Makelist after any changes constitutes your acceptance of the updated policy.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">Contact Us</h2>
                <p>
                  If you have any questions about this Privacy Policy or our data practices, please contact us at{' '}
                  <a
                    href="mailto:makelist.co@gmail.com"
                    className="text-[#1ed75f] hover:underline"
                  >
                    makelist.co@gmail.com
                  </a>
                  .
                </p>
              </section>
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
          <a href="/feedback" className="hover:text-white transition-colors">
            Feedback
          </a>
          <span className="text-white/30">Privacy Policy</span>
          <a href="/terms" className="hover:text-white transition-colors">
            Terms &amp; Conditions
          </a>
        </motion.footer>
      </motion.div>
    </div>
  );
}
