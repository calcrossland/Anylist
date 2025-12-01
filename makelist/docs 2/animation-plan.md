# Playlist Animation Design Specification

## Prompt for Claude Code: Recreating the NTS-to-Spotify Playlist Animation

Use this specification to implement a polished, animated playlist/tracklist display with sequential item animations, validation checkmarks, and expanding container effects.

---

## 1. CSS KEYFRAMES (Add to globals.css)

```css
/* Sequential fade-in animation for tracklist items */
@keyframes fade-in-up {
  0% {
    opacity: 0;
    transform: translateY(20px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

.animate-fade-in-up {
  animation: fade-in-up 0.4s ease-out forwards;
}

/* Loading spinner animation */
@keyframes spinner-rotate {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

.spinner-rotate {
  animation: spinner-rotate 0.7s infinite linear;
  transform-origin: center;
}
```

**Key Details:**
- `fade-in-up`: 0.4s duration, ease-out timing, `forwards` fill mode (keeps final state)
- Items start 20px below final position and opacity 0
- `spinner-rotate`: 0.7s per rotation, linear timing for smooth continuous spin

---

## 2. REACT STATE MANAGEMENT

```tsx
// Track which items have animated in
const [animatedItems, setAnimatedItems] = useState<number[]>([]);

// Track which validation checkmarks have animated in (separate from items)
const [validationAnimatedItems, setValidationAnimatedItems] = useState<number[]>([]);
```

**Why two separate arrays?**
- `animatedItems`: Controls the main fade-in-up animation for track rows
- `validationAnimatedItems`: Controls the scale/opacity animation for checkmarks
- They animate at different times with different stagger intervals

---

## 3. SEQUENTIAL ITEM ANIMATION (useEffect)

```tsx
useEffect(() => {
  if (tracklistData && tracklistData.tracks.length > 0) {
    // Reset animation state
    setAnimatedItems([]);

    // STEP 1: Animate show info first (use index -1 to represent header)
    setTimeout(() => {
      setAnimatedItems([-1]);
    }, 100);

    // STEP 2: Animate each track with 200ms stagger
    tracklistData.tracks.forEach((_, index) => {
      setTimeout(() => {
        setAnimatedItems((prev) => [...prev, index]);
      }, 300 + index * 200);  // First track at 300ms, then +200ms each
    });

    // STEP 3: Animate the action button last
    setTimeout(() => {
      setAnimatedItems((prev) => [...prev, tracklistData.tracks.length]);
    }, 500 + tracklistData.tracks.length * 200);
  }
}, [tracklistData]);
```

**Animation Timeline Example (10 tracks):**
| Element | Delay | Time |
|---------|-------|------|
| Show header | 100ms | 0.1s |
| Track 0 | 300ms | 0.3s |
| Track 1 | 500ms | 0.5s |
| Track 2 | 700ms | 0.7s |
| ... | +200ms each | ... |
| Track 9 | 2100ms | 2.1s |
| Action button | 2500ms | 2.5s |

---

## 4. VALIDATION CHECKMARK ANIMATION

```tsx
// After validation completes, animate checkmarks with tighter stagger
setValidationAnimatedItems([]);
validationResults.forEach((_, index) => {
  setTimeout(() => {
    setValidationAnimatedItems((prev) => [...prev, index]);
  }, 100 + index * 100);  // 100ms stagger (faster than item animation)
});
```

**Key Difference from Item Animation:**
- Checkmarks use 100ms stagger (tighter/faster)
- Items use 200ms stagger (more dramatic entrance)

---

## 5. CONTAINER WITH EXPANDING HEIGHT

```tsx
<div
  className="backdrop-blur-[150px] backdrop-filter bg-[rgba(255,255,255,0.05)]
             box-border flex flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6
             rounded-[20px] w-full overflow-hidden
             transition-all duration-500 ease-out"
  style={{
    maxHeight: animatedItems.length === 0
      ? '0px'
      : animatedItems.includes(-1) && !animatedItems.includes(0)
        ? '180px'  // Just header visible
        : `${180 + animatedItems.filter((i) => i >= 0 && i < tracks.length).length * 80
            + (animatedItems.includes(tracks.length) ? 80 : 0)}px`,
    opacity: animatedItems.length === 0 ? 0 : 1,
    padding: animatedItems.length === 0 ? '0 16px' : '',
  }}
>
```

**Height Calculation:**
- Base height (header): 180px
- Per track: 80px
- Action button: 80px
- Formula: `180 + (visibleTracks * 80) + (buttonVisible ? 80 : 0)`

**Container Styling:**
- `backdrop-blur-[150px]`: Heavy frosted glass effect
- `bg-[rgba(255,255,255,0.05)]`: Very subtle white tint
- `rounded-[20px]`: Rounded corners
- `transition-all duration-500 ease-out`: Smooth height expansion
- `overflow-hidden`: Clips content during height animation

---

## 6. TRACK ITEM MARKUP

```tsx
{tracks.map((track, index) => (
  <div
    key={track.id || index}
    className={`flex items-center gap-3 py-2
                border-b border-[rgba(255,255,255,0.1)] last:border-0
                opacity-0
                ${animatedItems.includes(index) ? 'animate-fade-in-up' : ''}`}
  >
    {/* Track info */}
    <div className="flex flex-col gap-1 flex-1">
      <div className="font-medium text-white text-[14px] sm:text-[16px]">
        {track.title}
      </div>
      <div className="font-normal text-white text-[12px] sm:text-[14px] opacity-70">
        {track.artist}
      </div>
    </div>

    {/* Validation checkmark - separate animation */}
    <div
      className={`flex items-center justify-center w-6 h-6 shrink-0
                  transition-all duration-300
                  ${validationAnimatedItems.includes(index)
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-50'}`}
    >
      {track.isAvailable ? (
        <svg className="w-5 h-5 text-[#1ed75f]" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
            clipRule="evenodd"
          />
        </svg>
      ) : (
        <svg className="w-5 h-5 text-[rgba(255,255,255,0.3)]" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      )}
    </div>
  </div>
))}
```

**Critical Details:**
- Items start with `opacity-0` (invisible)
- Animation class `animate-fade-in-up` is conditionally applied when index is in `animatedItems`
- `last:border-0` removes border from final item
- Checkmarks use `transition-all duration-300` with scale from 50% → 100%

---

## 7. HEADER SECTION (Animates First)

```tsx
<div
  className={`flex flex-col gap-2 relative opacity-0
              ${animatedItems.includes(-1) ? 'animate-fade-in-up' : ''}`}
>
  <h2 className="font-medium text-white text-[20px] sm:text-[24px]">
    {showTitle}
  </h2>
  <p className="font-normal text-white text-[12px] sm:text-[14px] opacity-70">
    {showDate}
  </p>
  <div className="flex items-center justify-between w-full">
    <p className="font-normal text-[#1ed75f] text-[12px] sm:text-[14px]">
      {tracks.length} tracks found
    </p>
    <p className="font-normal text-[#1ed75f] text-[12px] sm:text-[14px]">
      Available on Spotify
    </p>
  </div>
</div>
```

**Note:** Uses index `-1` for the header to distinguish from track indices.

---

## 8. ACTION BUTTON (Animates Last)

```tsx
<div
  className={`flex flex-col gap-3 opacity-0
              ${animatedItems.includes(tracks.length) ? 'animate-fade-in-up' : ''}`}
>
  <button
    className="bg-[#1ed75f] flex items-center justify-center gap-2.5
               px-4 py-2.5 sm:px-5 sm:py-3 rounded-[100px]
               hover:opacity-90 transition-all duration-300"
  >
    <span className="font-medium text-white text-[14px] sm:text-[16px]">
      Create Playlist
    </span>
  </button>
</div>
```

**Note:** Uses `tracks.length` as index (one beyond last track index).

---

## 9. COLOR PALETTE

| Element | Color | Usage |
|---------|-------|-------|
| Primary accent | `#1ed75f` | Spotify green - buttons, checkmarks, status text |
| Success checkmark | `#1ed75f` | Available tracks |
| Unavailable | `rgba(255,255,255,0.3)` | Gray X for unavailable tracks |
| Text primary | `#ffffff` | Main text |
| Text secondary | `#ffffff` with `opacity-70` | Subtitles, artist names |
| Container bg | `rgba(255,255,255,0.05)` | Subtle white tint |
| Border | `rgba(255,255,255,0.1)` | Track separators |
| Container border | `rgba(255,255,255,0.3)` | Outer container border |

---

## 10. BORDER STYLING

```tsx
{/* Decorative border overlay */}
<div
  aria-hidden="true"
  className="absolute border-[0.5px] border-[rgba(255,255,255,0.3)] border-solid
             inset-0 pointer-events-none rounded-[20px]"
/>
```

**Key:** Use `aria-hidden="true"` and `pointer-events-none` for decorative borders.

---

## 11. RESPONSIVE BREAKPOINTS

```
Mobile: text-[14px], px-4 py-4, gap-3
Desktop (sm:): text-[16px], px-6 py-6, gap-4
```

---

## 12. LOADING SPINNER SVG

```tsx
<svg
  xmlns="http://www.w3.org/2000/svg"
  width="20"
  height="20"
  viewBox="0 0 48 48"
  className="spinner-rotate"
>
  <g fill="#FFFFFF" strokeLinecap="square" strokeLinejoin="miter" strokeMiterlimit="10">
    <path
      d="M44.081 33A22.011 22.011 0 1 1 46 24"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="4"
    />
  </g>
</svg>
```

---

## SUMMARY: Animation Orchestration

1. **User triggers data load** → Reset all animation states
2. **Data arrives** → Start sequential animation
3. **100ms**: Header fades in (index -1)
4. **300ms + (i * 200)**: Each track fades in from bottom
5. **After all tracks**: Action button fades in
6. **Validation starts** (can run in parallel)
7. **100ms + (i * 100)**: Each checkmark scales in from 50% to 100%
8. **Container** smoothly expands via `maxHeight` transition as items appear

The key to the polished feel is:
- **Staggered timing** (200ms between tracks, 100ms between checkmarks)
- **Ease-out timing** (fast start, smooth deceleration)
- **Scale + opacity** for checkmarks (more dynamic than just opacity)
- **Container height animation** (content reveals as it grows)
- **Separate animation tracks** (items vs checkmarks animate independently)
