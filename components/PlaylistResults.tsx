'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

interface Track {
  position: number;
  artist: string;
  title: string;
  spotifyUri?: string;
  found?: boolean;
}

interface PlaylistResultsProps {
  tracks: Track[];
  playlistName?: string;
  onCreatePlaylist: () => void;
  isAuthenticated: boolean;
  loading: boolean;
}

export default function PlaylistResults({
  tracks,
  playlistName,
  onCreatePlaylist,
  isAuthenticated,
  loading,
}: PlaylistResultsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const actionButtonRef = useRef<HTMLDivElement>(null);
  const tracksFoundCount = tracks.filter((t) => t.found).length;

  // Animation state tracking
  const [animatedItems, setAnimatedItems] = useState<number[]>([]);
  const [validationAnimatedItems, setValidationAnimatedItems] = useState<number[]>([]);
  const [hasAnimatedInitialTracks, setHasAnimatedInitialTracks] = useState(false);

  // Sequential item animation effect - only runs once when tracks first appear
  useEffect(() => {
    if (tracks.length > 0 && !hasAnimatedInitialTracks) {
      setHasAnimatedInitialTracks(true);
      setAnimatedItems([]);
      setValidationAnimatedItems([]);

      const trackCount = tracks.length;

      // STEP 1: Animate header first (index -1)
      setTimeout(() => {
        setAnimatedItems([-1]);
      }, 100);

      // STEP 2: Animate each track with 200ms stagger
      for (let index = 0; index < trackCount; index++) {
        setTimeout(() => {
          setAnimatedItems((prev) => [...prev, index]);
        }, 300 + index * 200);
      }

      // STEP 3: Animate the action button last
      setTimeout(() => {
        setAnimatedItems((prev) => [...prev, trackCount]);
      }, 500 + trackCount * 200);
    }

    // Reset animation state if tracks are cleared
    if (tracks.length === 0 && hasAnimatedInitialTracks) {
      setHasAnimatedInitialTracks(false);
      setAnimatedItems([]);
      setValidationAnimatedItems([]);
    }
  }, [tracks.length, hasAnimatedInitialTracks]);

  // Validation checkmark animation effect - triggers when track.found becomes defined
  // Uses 50ms stagger for quick sequential reveal
  useEffect(() => {
    tracks.forEach((track, index) => {
      if (track.found !== undefined && !validationAnimatedItems.includes(index)) {
        setTimeout(() => {
          setValidationAnimatedItems((prev) =>
            prev.includes(index) ? prev : [...prev, index]
          );
        }, index * 50); // 50ms stagger between checkmarks
      }
    });
  }, [tracks, validationAnimatedItems]);

  // Smooth auto-scroll that tracks animation speed
  useEffect(() => {
    if (!containerRef.current) return;

    // Get the highest track index that has animated
    const animatedTrackIndices = animatedItems.filter(i => i >= 0 && i < tracks.length);
    const lastAnimatedTrackIndex = animatedTrackIndices.length > 0
      ? Math.max(...animatedTrackIndices)
      : -1;

    // Scroll when action button becomes visible (final scroll)
    if (animatedItems.includes(tracks.length) && actionButtonRef.current) {
      setTimeout(() => {
        actionButtonRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 200);
    }
    // Progressive scroll as each track animates in
    else if (lastAnimatedTrackIndex >= 0) {
      // Start scrolling after a few tracks are visible to avoid premature scroll
      if (lastAnimatedTrackIndex >= 2) {
        setTimeout(() => {
          // Scroll to keep the bottom of the container in view
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            const bottomOffset = rect.bottom - window.innerHeight;

            // If container extends beyond viewport, scroll to keep bottom visible
            if (bottomOffset > -50) {
              containerRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'end',
              });
            }
          }
        }, 150);
      }
    }
  }, [animatedItems, tracks.length]);

  // Calculate container max height based on animated items
  const calculateMaxHeight = () => {
    if (animatedItems.length === 0) return '0px';

    // Header visible only
    if (animatedItems.includes(-1) && !animatedItems.some(i => i >= 0 && i < tracks.length)) {
      return '180px';
    }

    // Calculate based on visible tracks
    const visibleTrackCount = animatedItems.filter((i) => i >= 0 && i < tracks.length).length;
    const buttonVisible = animatedItems.includes(tracks.length);

    return `${180 + visibleTrackCount * 72 + (buttonVisible ? 100 : 0)}px`;
  };

  return (
    <div
      ref={containerRef}
      className="w-full backdrop-blur-xl bg-white/5 rounded-[20px] border border-white/30 overflow-hidden transition-all duration-500 ease-out"
      style={{
        maxHeight: calculateMaxHeight(),
        opacity: animatedItems.length === 0 ? 0 : 1,
      }}
    >
      <div className="p-6 flex flex-col gap-4">
        {/* Header - animates with index -1 */}
        {playlistName && (
          <div
            className={`flex flex-col gap-2 opacity-0 ${
              animatedItems.includes(-1) ? 'animate-fade-in-up' : ''
            }`}
          >
            <h2 className="text-white text-2xl font-normal">{playlistName}</h2>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#1ed75f] font-medium">
                {tracks.length} tracks found
              </span>
              <span className="text-white/70">Available on Spotify</span>
            </div>
          </div>
        )}

        {/* Track list */}
        <div className="flex flex-col">
          {tracks.map((track, index) => (
            <div
              key={`${track.position}-${track.title}`}
              className={`opacity-0 ${
                animatedItems.includes(index) ? 'animate-fade-in-up' : ''
              }`}
            >
              <div className="flex items-center justify-between py-3 px-4 rounded-lg hover:bg-white/5 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="text-white font-medium truncate">{track.title}</div>
                  <div className="text-white/50 text-sm truncate">{track.artist}</div>
                </div>

                {/* Validation checkmark - separate animation */}
                <div
                  className={`w-6 h-6 flex items-center justify-center shrink-0 transition-all duration-300 ${
                    validationAnimatedItems.includes(index)
                      ? 'opacity-100 scale-100'
                      : 'opacity-0 scale-50'
                  }`}
                >
                  {track.found === true && (
                    <Image
                      src="/track-status-tick.svg"
                      alt="Found"
                      width={20}
                      height={20}
                      className="w-5 h-5"
                    />
                  )}
                  {track.found === false && (
                    <Image
                      src="/track-status-cross.svg"
                      alt="Not found"
                      width={20}
                      height={20}
                      className="w-5 h-5"
                    />
                  )}
                </div>
              </div>
              {index < tracks.length - 1 && (
                <div className="h-px bg-white/10 mx-4" />
              )}
            </div>
          ))}
        </div>

        {/* Action button - animates with index = tracks.length */}
        {tracks.length > 0 && (
          <div
            ref={actionButtonRef}
            className={`pt-4 border-t border-white/10 space-y-4 opacity-0 ${
              animatedItems.includes(tracks.length) ? 'animate-fade-in-up' : ''
            }`}
          >
            <div className="text-center text-sm text-[#1ed75f] font-medium">
              {tracksFoundCount} of {tracks.length} tracks available
            </div>

            <button
              type="button"
              onClick={onCreatePlaylist}
              disabled={loading || tracksFoundCount === 0}
              className="w-full bg-[#1ed75f] text-black font-medium text-base px-6 py-3 rounded-full transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] hover:bg-[#1bc954] active:scale-[0.98]"
            >
              <span className="flex items-center justify-center gap-2">
                {isAuthenticated ? (
                  <>
                    Build playlist
                    <Image
                      src="/tooltips-commandenter-dark.svg"
                      alt="⌘↵"
                      width={36}
                      height={16}
                      className="hidden md:block h-4 w-auto"
                    />
                  </>
                ) : (
                  <>
                    Log in with
                    <Image
                      src="/spotify-logo-black.svg"
                      alt="Spotify"
                      width={16}
                      height={16}
                      className="w-4 h-4"
                    />
                    to build playlist
                    <Image
                      src="/tooltips-commandenter-dark.svg"
                      alt="⌘↵"
                      width={36}
                      height={16}
                      className="hidden md:block h-4 w-auto"
                    />
                  </>
                )}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
