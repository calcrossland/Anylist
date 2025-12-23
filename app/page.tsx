'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';

import MenuIcon from '../components/MenuIcon';
import URLInput from '../components/URLInput';

// Lazy-load heavy components to improve LCP/FCP
// AnimatedBackground: Expensive blur filter, defer until after main content paints
// Static fallback shows immediately while animated version loads
const AnimatedBackground = dynamic(
  () => import('../components/AnimatedBackground'),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 w-screen h-screen overflow-hidden pointer-events-none">
        {/* Static black background */}
        <div className="absolute inset-0 bg-black" />
        {/* Static green glow - no animation, no expensive blur */}
        <div
          className="absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            top: '600px',
            width: '1480px',
            height: '1480px',
            background: 'radial-gradient(circle, #1ED75F 0%, #1ED75F 81%, #A8FFC7 100%)',
            filter: 'blur(200px)',
            opacity: 0.5,
          }}
        />
      </div>
    ),
  }
);

// LoadingState: Only shown during extraction, not needed on initial load
const LoadingState = dynamic(
  () => import('../components/LoadingState'),
  { ssr: false }
);

// MobileMenu: Only used on mobile when hamburger is clicked
const MobileMenu = dynamic(
  () => import('../components/MobileMenu'),
  { ssr: false }
);

// PlaylistResults: Only shown after tracks are extracted
const PlaylistResults = dynamic(
  () => import('../components/PlaylistResults'),
  { ssr: false }
);

// Error response type from API
interface ApiError {
  code: string;
  message: string;
  guidance: string;
  retryAfter?: number;
}

// Parse API error response (outside component to avoid dependency issues)
function parseApiError(data: { error?: ApiError | string }): { message: string; guidance: string } {
  if (typeof data.error === 'object' && data.error !== null) {
    return {
      message: data.error.message,
      guidance: data.error.guidance || '',
    };
  }
  return {
    message: typeof data.error === 'string' ? data.error : 'An error occurred',
    guidance: '',
  };
}

export default function Home() {
  const { data: session } = useSession();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorGuidance, setErrorGuidance] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [tracks, setTracks] = useState<
    Array<{
      position: number;
      artist: string;
      title: string;
      spotifyUri?: string;
      found?: boolean;
    }>
  >([]);
  const [pageTitle, setPageTitle] = useState('');

  // Clean up state on unmount
  useEffect(() => {
    return () => {
      setTracks([]);
      setPageTitle('');
      setUrl('');
    };
  }, []);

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

  const handleExtract = useCallback(async () => {
    if (!url.trim()) {
      setError('Please enter a URL');
      setErrorGuidance('');
      return;
    }

    setLoading(true);
    setError('');
    setErrorGuidance('');
    setTracks([]);

    // Detect if it's a YouTube URL for appropriate status messages
    const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');

    if (isYouTube) {
      setStatusMessage('Fetching video description and comments...');
    } else {
      setStatusMessage('Fetching page content...');
    }

    try {
      await new Promise((resolve) => setTimeout(resolve, 500));

      if (isYouTube) {
        setStatusMessage('Analyzing video content...');
      } else {
        setStatusMessage('Detecting track entries...');
      }

      const extractRes = await fetch('/api/extract-tracklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      const extractData = await extractRes.json();

      if (!extractData.success) {
        const { message, guidance } = parseApiError(extractData);
        throw new Error(message + (guidance ? `|${guidance}` : ''));
      }

      await new Promise((resolve) => setTimeout(resolve, 300));
      setStatusMessage('Analyzing tracklist structure...');
      await new Promise((resolve) => setTimeout(resolve, 400));

      // Store the page title for playlist naming
      setPageTitle(extractData.data.pageTitle || '');

      // First, add all tracks without Spotify data
      const allTracks = extractData.data.tracks.map(
        (track: { position: number; artist: string; title: string }) => ({
          ...track,
          spotifyUri: undefined,
          found: undefined,
        })
      );
      setTracks(allTracks);

      await new Promise((resolve) => setTimeout(resolve, 500));

      // Validate all tracks on Spotify in parallel for speed
      setStatusMessage('Validating tracks on Spotify...');

      const trackValidationPromises = extractData.data.tracks.map(
        (track: { artist: string; title: string }) =>
          fetch('/api/spotify/search-track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ artist: track.artist, title: track.title }),
          }).then((res) => res.json())
      );

      const validationResults = await Promise.all(trackValidationPromises);

      // Apply results with staggered visual animation
      for (let i = 0; i < validationResults.length; i++) {
        const searchData = validationResults[i];
        setTracks((prevTracks) =>
          prevTracks.map((t, idx) =>
            idx === i
              ? {
                  ...t,
                  spotifyUri: searchData.data?.spotifyUri,
                  found: searchData.data?.found,
                }
              : t
          )
        );
        // Short delay between visual updates for smooth animation
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      setStatusMessage('');
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'An error occurred';
      // Parse guidance from error message if present
      const [message, guidance] = errorMessage.split('|');
      setError(message);
      setErrorGuidance(guidance || '');
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  }, [url]);

  const handleCreatePlaylist = useCallback(async () => {
    if (!session) {
      signIn('spotify');
      return;
    }

    const trackUris = tracks
      .filter(
        (t): t is typeof t & { spotifyUri: string } => Boolean(t.spotifyUri)
      )
      .map((t) => t.spotifyUri);

    if (trackUris.length === 0) {
      setError('No tracks found on Spotify');
      setErrorGuidance(
        'Try a different tracklist source or check if the songs are available on Spotify.'
      );
      return;
    }

    setLoading(true);
    setError('');
    setErrorGuidance('');
    setStatusMessage('Creating playlist...');

    try {
      // Generate intelligent playlist name from page title
      const generatePlaylistName = (title: string): string => {
        if (!title) return `Makelist - ${new Date().toLocaleDateString()}`;

        // Remove common suffixes/prefixes
        let cleanTitle = title
          .replace(/\s*-\s*(Tracklist|Track List|Playlist|Mix)\s*$/i, '')
          .replace(/^(Tracklist|Track List|Playlist|Mix)\s*-\s*/i, '')
          .replace(/\s*\|\s*.*$/, '') // Remove everything after pipe
          .trim();

        // Limit length to 100 characters (Spotify limit is 100)
        if (cleanTitle.length > 100) {
          cleanTitle = `${cleanTitle.substring(0, 97)}...`;
        }

        return cleanTitle || `Makelist - ${new Date().toLocaleDateString()}`;
      };

      const playlistName = generatePlaylistName(pageTitle);

      const res = await fetch('/api/spotify/create-playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: playlistName,
          description: `Created from ${url}`,
          trackUris,
        }),
      });

      const data = await res.json();

      if (!data.success) {
        const { message, guidance } = parseApiError(data);
        throw new Error(message + (guidance ? `|${guidance}` : ''));
      }

      // Auto-open Spotify when playlist is created
      // On mobile, try to open native app first via Spotify URI
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      const spotifyUri = `spotify:playlist:${data.data.playlistId}`;
      const webUrl = data.data.playlistUrl;

      if (isMobile) {
        // Try native app first, fall back to web after short delay
        const webFallbackTimeout = setTimeout(() => {
          window.location.href = webUrl;
        }, 1500);

        // Attempt to open native app
        window.location.href = spotifyUri;

        // If page visibility changes (app opened), cancel fallback
        const handleVisibilityChange = () => {
          if (document.hidden) {
            clearTimeout(webFallbackTimeout);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
          }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Clean up after timeout period
        setTimeout(() => {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
        }, 2000);
      } else {
        // Desktop: open web URL in new tab
        window.open(webUrl, '_blank');
      }

      setStatusMessage('');
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'An error occurred';
      const [message, guidance] = errorMessage.split('|');
      setError(message);
      setErrorGuidance(guidance || '');
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  }, [session, tracks, url, pageTitle]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        if (tracks.length > 0) {
          handleCreatePlaylist();
        } else if (url.trim()) {
          handleExtract();
        }
      }
      // Close menu on Escape
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [url, tracks, handleExtract, handleCreatePlaylist, menuOpen]);

  return (
    <div className="h-[100dvh] bg-[#0c0c0c] flex flex-col items-center justify-between p-4 md:p-6 relative overflow-y-auto">
      <AnimatedBackground />

      {/* Mobile Menu Overlay */}
      <MobileMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />

      {/* Main content wrapper - fades when menu opens */}
      <motion.div
        className="flex flex-col items-center justify-center md:justify-between w-full flex-1 relative"
        animate={{
          opacity: menuOpen ? 0 : 1,
        }}
        transition={{ duration: 0.25 }}
      >
        {/* Mobile Navbar - absolute positioned so main content centers on full screen */}
        <motion.nav
          className="flex md:hidden items-center justify-between h-10 absolute top-4 left-4 right-4 z-10"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
          >
            <Image
              src="/Makelist-logo.svg"
              alt="MakeList logo"
              width={151}
              height={40}
              className="h-10 w-auto"
              priority
            />
          </button>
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
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="text-white font-bold text-2xl flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
          >
            <Image
              src="/Makelist-logo.svg"
              alt="MakeList logo"
              width={151}
              height={40}
              className="h-8 w-auto"
              priority
            />
          </button>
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

        {/* Main content - pb on mobile shifts content up so button is at screen center */}
        <main className="flex flex-col items-center justify-center w-full max-w-[820px] gap-6 relative z-10 pb-32 md:pb-0 md:flex-1">
          {/* Mobile Hero - Stacked layout */}
          <motion.div
            className="flex md:hidden flex-col gap-4 items-start w-full"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
          >
            {/* Line 1: Convert + Any */}
            <div className="flex items-center justify-center gap-3 w-full">
              <span className="text-white text-5xl font-normal">Convert</span>
              <div className="h-[52px] overflow-visible">
                <Image
                  src="/any.svg"
                  alt="Any"
                  width={111}
                  height={70}
                  className="h-[70px] w-auto"
                  priority
                />
              </div>
            </div>
            {/* Line 2: tracklist to */}
            <div className="flex items-center justify-center w-full">
              <span className="text-white text-5xl font-normal">tracklist to</span>
            </div>
            {/* Line 3: Spotify + playlist */}
            <div className="flex items-center justify-center gap-3 w-full">
              <Image
                src="/spotify-logo.svg"
                alt="Spotify"
                width={48}
                height={48}
                className="w-12 h-12"
                priority
              />
              <span className="text-white text-5xl font-normal">playlist</span>
            </div>
          </motion.div>

          {/* Desktop Hero - Inline layout */}
          <motion.div
            className="hidden md:flex flex-wrap items-end justify-center gap-3 text-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
          >
            <span className="text-white text-5xl font-normal whitespace-nowrap">
              Convert
            </span>
            <div className="h-[52px] overflow-visible">
              <Image
                src="/any.svg"
                alt="Any"
                width={111}
                height={70}
                className="h-[70px] w-auto"
                priority
              />
            </div>
            <span className="text-white text-5xl font-normal whitespace-nowrap">
              tracklist to
            </span>
            <Image
              src="/spotify-logo.svg"
              alt="Spotify"
              width={48}
              height={48}
              className="w-12 h-12"
              priority
            />
            <span className="text-white text-5xl font-normal whitespace-nowrap">
              playlist
            </span>
          </motion.div>

          {/* Subtitle */}
          <motion.p
            className="text-white text-lg md:text-xl font-normal text-center leading-[1.4]"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6 }}
          >
            Add any URL with a tracklist to instantly create a Spotify playlist.
          </motion.p>

          {/* URL Input */}
          <motion.div
            className="w-full"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 0.6 }}
          >
            <URLInput
              value={url}
              onChange={setUrl}
              onSubmit={handleExtract}
              loading={loading}
              error={error}
            />
            {/* Error guidance display */}
            {errorGuidance && (
              <motion.p
                className="text-white/60 text-sm mt-2 text-center"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {errorGuidance}
              </motion.p>
            )}
          </motion.div>

          {/* Loading State */}
          <AnimatePresence>
            {loading && statusMessage && (
              <LoadingState statusMessage={statusMessage} />
            )}
          </AnimatePresence>

          {/* Tracks list */}
          <AnimatePresence mode="wait">
            {tracks.length > 0 && (
              <PlaylistResults
                tracks={tracks}
                playlistName={pageTitle}
                onCreatePlaylist={handleCreatePlaylist}
                isAuthenticated={!!session}
                loading={loading}
              />
            )}
          </AnimatePresence>
        </main>

        {/* Footer - hidden on mobile */}
        <motion.footer
          className="hidden md:flex items-center justify-center gap-5 w-full pt-10 text-white/50 text-xs font-light relative z-10"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.6 }}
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
          <a href="/terms" className="hover:text-white transition-colors">
            Terms & Conditions
          </a>
        </motion.footer>
      </motion.div>
    </div>
  );
}
