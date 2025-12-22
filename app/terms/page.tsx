'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';
import AnimatedBackground from '../../components/AnimatedBackground';
import MenuIcon from '../../components/MenuIcon';
import MobileMenu from '../../components/MobileMenu';

export default function TermsAndConditions() {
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

            <h1 className="text-2xl font-semibold mb-2 text-white">Terms &amp; Conditions</h1>
            <p className="text-white/50 text-sm mb-8">Last updated: 1 December 2025</p>

            <div className="space-y-8 text-white/70 text-sm leading-relaxed">
              <section>
                <h2 className="text-lg font-medium mb-4 text-white">1. Acceptance of Terms</h2>
                <p className="mb-4">
                  By accessing or using Makelist (&quot;the Service&quot;), you agree to be bound by these Terms and Conditions. If you do not agree to these terms, please do not use the Service.
                </p>
                <p>
                  We reserve the right to modify these terms at any time. Continued use of the Service after any changes constitutes acceptance of the modified terms.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">2. Service Description</h2>
                <p className="mb-4">
                  Makelist is a free web application that:
                </p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>Extracts tracklist information from YouTube video content</li>
                  <li>Searches the Spotify catalogue for matching tracks</li>
                  <li>Creates Spotify playlists on behalf of authenticated users</li>
                </ul>
                <p className="mt-4">
                  The Service is provided free of charge. We make no guarantees regarding availability, uptime, or uninterrupted access.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">3. Eligibility</h2>
                <p className="mb-4">To use Makelist, you must:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>Be at least 13 years of age</li>
                  <li>Have a valid Spotify account to create playlists</li>
                  <li>Comply with Spotify&apos;s and YouTube&apos;s terms of service</li>
                  <li>Have the legal capacity to enter into a binding agreement</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">4. User Responsibilities</h2>
                <p className="mb-4">When using the Service, you agree to:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>Provide accurate information when connecting your accounts</li>
                  <li>Maintain the security of your Spotify and Google accounts</li>
                  <li>Use the Service only for lawful purposes</li>
                  <li>Not attempt to circumvent, disable, or interfere with the Service</li>
                  <li>Not use the Service to infringe upon intellectual property rights</li>
                  <li>Not use automated systems or bots to access the Service</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">5. Third-Party Services</h2>
                <p className="mb-4">
                  Makelist relies on third-party services to function. By using Makelist, you also agree to comply with:
                </p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>
                    <a
                      href="https://www.spotify.com/legal/end-user-agreement/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Spotify Terms of Use
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.youtube.com/t/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      YouTube Terms of Service
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://policies.google.com/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1ed75f] hover:underline"
                    >
                      Google Terms of Service
                    </a>
                  </li>
                </ul>
                <p className="mt-4">
                  We are not responsible for changes to third-party services that may affect the functionality of Makelist. If Spotify or YouTube modify their APIs or terms, the Service may be affected or discontinued without notice.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">6. Intellectual Property</h2>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>We do not claim ownership of any content from Spotify or YouTube</li>
                  <li>You retain all rights to playlists created using our Service</li>
                  <li>The Makelist name, logo, and service design are our property</li>
                  <li>Spotify and YouTube are trademarks of their respective owners</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">7. Disclaimer of Warranties</h2>
                <p className="mb-4">
                  <strong className="text-white">The Service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind, either express or implied.</strong>
                </p>
                <p className="mb-4">We do not warrant that:</p>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>The Service will be uninterrupted, secure, or error-free</li>
                  <li>Track matching will be 100% accurate</li>
                  <li>All tracks from extracted tracklists will be available on Spotify</li>
                  <li>The Service will meet your specific requirements</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">8. Limitation of Liability</h2>
                <p className="mb-4">
                  To the fullest extent permitted by law, Makelist shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of the Service.
                </p>
                <p>
                  As the Service is provided free of charge, our maximum liability for any claim is limited to zero pounds sterling (£0).
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">9. Indemnification</h2>
                <p>
                  You agree to indemnify and hold harmless Makelist from any claims, damages, losses, or expenses arising from your use of the Service, your violation of these terms, or your infringement of any third-party rights.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">10. Termination</h2>
                <ul className="list-disc list-inside space-y-2 ml-4">
                  <li>We may suspend or terminate your access to the Service at any time, for any reason, without notice</li>
                  <li>You may stop using the Service at any time by disconnecting your Spotify account</li>
                  <li>Upon termination, any data associated with your use will be deleted in accordance with our Privacy Policy</li>
                </ul>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">11. Governing Law</h2>
                <p className="mb-4">
                  These Terms shall be governed by and construed in accordance with the laws of England and Wales, without regard to conflict of law principles.
                </p>
                <p>
                  Any disputes arising from these terms or your use of the Service shall be subject to the exclusive jurisdiction of the courts of England and Wales.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">12. Severability</h2>
                <p>
                  If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions shall continue in full force and effect.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">13. Entire Agreement</h2>
                <p>
                  These Terms, together with our{' '}
                  <Link href="/privacy" className="text-[#1ed75f] hover:underline">
                    Privacy Policy
                  </Link>
                  , constitute the entire agreement between you and Makelist regarding the use of the Service.
                </p>
              </section>

              <section>
                <h2 className="text-lg font-medium mb-4 text-white">14. Contact Us</h2>
                <p>
                  If you have any questions about these Terms, please contact us at{' '}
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
          <a href="/privacy" className="hover:text-white transition-colors">
            Privacy Policy
          </a>
          <span className="text-white/30">Terms &amp; Conditions</span>
        </motion.footer>
      </motion.div>
    </div>
  );
}
