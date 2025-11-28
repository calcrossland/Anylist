'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { signIn, signOut, useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';

import AnimatedBackground from '../components/AnimatedBackground';
import LoadingState from '../components/LoadingState';
import PlaylistResults from '../components/PlaylistResults';
import URLInput from '../components/URLInput';

export default function Home() {
  const { data: session } = useSession();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [tracks, setTracks] = useState<Array<{
    position: number;
    artist: string;
    title: string;
    spotifyUri?: string;
    found?: boolean;
  }>>([]);
  const [pageTitle, setPageTitle] = useState('');

  const handleExtract = useCallback(async () => {
    if (!url.trim()) {
      setError('Please enter a URL');
      return;
    }

    setLoading(true);
    setError('');
    setTracks([]);
    setStatusMessage('Spinning up browser...');

    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      setStatusMessage('Detecting track entries...');

      const extractRes = await fetch('/api/extract-tracklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      const extractData = await extractRes.json();

      if (!extractData.success) {
        throw new Error(extractData.error || 'Failed to extract tracklist');
      }

      await new Promise(resolve => setTimeout(resolve, 300));
      setStatusMessage('Analyzing tracklist structure...');
      await new Promise(resolve => setTimeout(resolve, 400));

      // Store the page title for playlist naming
      setPageTitle(extractData.data.pageTitle || '');

      // First, add all tracks without Spotify data
      const allTracks = extractData.data.tracks.map((track: { position: number; artist: string; title: string }) => ({
        ...track,
        spotifyUri: undefined,
        found: undefined,
      }));
      setTracks(allTracks);

      await new Promise(resolve => setTimeout(resolve, 500));

      // Then, validate each track on Spotify - update in place to preserve animation
      for (let i = 0; i < extractData.data.tracks.length; i++) {
        const track = extractData.data.tracks[i];
        setStatusMessage(`Querying Spotify for '${track.artist} - ${track.title}'...`);

        const searchRes = await fetch('/api/spotify/search-track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artist: track.artist, title: track.title }),
        });

        const searchData = await searchRes.json();

        // Update the specific track in place rather than replacing the whole array
        setTracks(prevTracks =>
          prevTracks.map((t, idx) =>
            idx === i
              ? { ...t, spotifyUri: searchData.data?.spotifyUri, found: searchData.data?.found }
              : t
          )
        );
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      setStatusMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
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
      .filter((t): t is typeof t & { spotifyUri: string } => Boolean(t.spotifyUri))
      .map(t => t.spotifyUri);

    if (trackUris.length === 0) {
      setError('No tracks found on Spotify');
      return;
    }

    // Debug: Log tracks being sent
    console.log('Creating playlist with tracks:', tracks.map(t => ({
      title: t.title,
      artist: t.artist,
      spotifyUri: t.spotifyUri,
      found: t.found
    })));
    console.log('Track URIs being sent:', trackUris);

    setLoading(true);
    setError('');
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
        throw new Error(data.error || 'Failed to create playlist');
      }

      // Auto-open Spotify when playlist is created
      window.open(data.data.playlistUrl, '_blank');

      setStatusMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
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
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [url, tracks, handleExtract, handleCreatePlaylist]);

  return (
    <div className="min-h-screen bg-[#0c0c0c] flex flex-col items-center justify-between p-6 relative overflow-hidden">
      <AnimatedBackground />

      {/* Navbar */}
      <motion.nav
        className="flex items-center justify-between w-full max-w-[1232px] relative z-10"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="text-white font-bold text-2xl flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <Image src="/Makelist-logo.svg" alt="MakeList logo" width={151} height={40} className="h-8 w-auto" />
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
              className="bg-[#1ed75f] text-black font-medium text-base px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors"
            >
              Log in
            </button>
          )}
        </motion.div>
      </motion.nav>

      {/* Main content */}
      <main className="flex flex-col items-center justify-center flex-1 w-full max-w-[820px] gap-6 relative z-10">
        {/* Hero */}
        <motion.div
          className="flex flex-wrap items-end justify-center gap-3 text-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6 }}
        >
          <span className="text-white text-5xl font-normal whitespace-nowrap">Convert</span>
          <div className="h-[52px] overflow-visible">
            <Image src="/any.svg" alt="Any" width={111} height={70} className="h-[70px] w-auto" />
          </div>
          <span className="text-white text-5xl font-normal whitespace-nowrap">tracklist to</span>
          <Image src="/spotify-logo.svg" alt="Spotify" width={48} height={48} className="w-12 h-12" />
          <span className="text-white text-5xl font-normal whitespace-nowrap">playlist</span>
        </motion.div>

        {/* Subtitle */}
        <motion.p
          className="text-white/70 text-xl font-normal text-center"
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

      {/* Footer */}
      <motion.footer
        className="flex items-center justify-center gap-5 w-full pt-10 text-white/50 text-xs font-light relative z-10"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9, duration: 0.6 }}
      >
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
    </div>
  );
}
