# MakeList Design System Rules

> Design system documentation for Figma MCP integration with Claude Code

## Overview

**MakeList** (AnyList) is a Next.js 16 application that converts music tracklists into Spotify playlists. The design system follows a minimalist dark theme with Spotify brand integration.

---

## 1. Design Tokens

### Color Palette

```css
/* Core Colors */
--background: #0c0c0c;        /* Primary dark background */
--foreground: #ffffff;         /* Primary text color */
--spotify-green: #1ed75f;      /* Accent/CTA color */

/* Extended Palette */
--spotify-hover: #1bc954;      /* Darker green for hover states */
--error: #ef4444;              /* Error states (red) */
```

#### Opacity Variants (White)
| Token | Value | Usage |
|-------|-------|-------|
| `white/70` | rgba(255,255,255,0.7) | Secondary text, subtitles |
| `white/50` | rgba(255,255,255,0.5) | Tertiary text, borders |
| `white/30` | rgba(255,255,255,0.3) | Disabled states, scrollbar |
| `white/10` | rgba(255,255,255,0.1) | Dividers, subtle borders |
| `white/5` | rgba(255,255,255,0.05) | Card backgrounds, hover states |

### Typography

**Font Family**: Space Grotesk (Google Font)
- Variable: `--font-space-grotesk`
- Weights: 300 (light), 400 (regular), 500 (medium), 600 (semibold), 700 (bold)

#### Type Scale
| Level | Class | Size | Weight | Usage |
|-------|-------|------|--------|-------|
| H1 | `text-5xl` | 3rem (48px) | 400 | Hero headings |
| H2 | `text-2xl` | 1.5rem (24px) | 400 | Section titles, playlist names |
| Body Large | `text-xl` | 1.25rem (20px) | 400 | Subtitles, descriptions |
| Body | `text-base` | 1rem (16px) | 400-500 | Buttons, standard text |
| Body Small | `text-sm` | 0.875rem (14px) | 400 | Secondary info, track artists |
| Caption | `text-xs` | 0.75rem (12px) | 300-400 | Footer, metadata |

### Spacing Scale

```
4px  (0.25rem) — p-1, gap-1
8px  (0.5rem)  — p-2, gap-2
12px (0.75rem) — p-3, gap-3
16px (1rem)    — p-4, gap-4
20px (1.25rem) — p-5, gap-5
24px (1.5rem)  — p-6, gap-6
```

### Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `rounded-full` | 9999px | Buttons, inputs (pill shape) |
| `rounded-[23px]` | 23px | Cards, containers |
| `rounded-lg` | 8px | List items, smaller elements |

---

## 2. Component Library

### Component Architecture

Location: `/components/`

```
components/
├── AnimatedBackground.tsx   # Background gradient layer
├── URLInput.tsx             # URL input with states
├── LoadingState.tsx         # Loading spinner
└── PlaylistResults.tsx      # Track list display
```

### Component Patterns

#### Button (Primary CTA)
```tsx
<button className="bg-[#1ed75f] text-black font-medium text-base px-5 py-2.5 rounded-full hover:bg-[#1bc954] transition-colors">
  Button Text
</button>
```

#### Glass Card
```tsx
<div className="w-full bg-white/5 backdrop-blur-xl rounded-[23px] p-6 border border-white/10">
  {/* Content */}
</div>
```

#### Input Field (Pill)
```tsx
<div className="w-full border border-white/50 rounded-full flex items-center justify-between p-1 bg-transparent">
  <input className="flex-1 bg-transparent outline-none text-white px-4" />
</div>
```

#### Track List Item
```tsx
<div className="flex items-center gap-3 py-3 px-2 rounded-lg hover:bg-white/5 transition-colors">
  <span className="text-white/50 text-sm w-6">{position}</span>
  <div className="flex-1 min-w-0">
    <p className="text-white font-medium truncate">{title}</p>
    <p className="text-white/50 text-sm truncate">{artist}</p>
  </div>
</div>
```

---

## 3. Framework & Libraries

### Tech Stack

| Category | Technology | Version |
|----------|------------|---------|
| Framework | Next.js | 16.0.3 |
| React | react | 19.2.0 |
| Styling | Tailwind CSS | v4 |
| Animation | Framer Motion | 12.23.24 |
| Auth | NextAuth.js | 4.24.11 |
| Language | TypeScript | 5.x |

### Tailwind CSS v4 Configuration

Configuration via CSS in `globals.css` (no `tailwind.config.js`):

```css
@import "tailwindcss";

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-spotify-green: var(--spotify-green);
  --font-sans: var(--font-space-grotesk);
}
```

---

## 4. Asset Management

### Asset Location
All assets in `/public/`

### Image Implementation
```tsx
import Image from 'next/image';

<Image
  src="/asset-name.svg"
  alt="Description"
  width={48}
  height={48}
  className="h-8 w-auto"
/>
```

### Asset Inventory

| Asset | File | Dimensions | Usage |
|-------|------|------------|-------|
| Logo | `Makelist-logo.svg` | 151×40 | Header branding |
| Spotify | `spotify-logo.svg` | 48×48 | Platform indicator |
| Success | `track-status-tick.svg` | 16×16 | Track found |
| Error | `track-status-cross.svg` | 16×16 | Track not found |

---

## 5. Icon System

### Icon Specifications

- **Format**: SVG
- **Default Size**: 16×16px (status), 24×24px (navigation)
- **Colors**:
  - Success: #1ed75f (Spotify green)
  - Primary: #ffffff (white)

### Naming Convention
```
{category}-{variant}.svg

Examples:
- track-status-tick.svg
- track-status-cross.svg
- tooltip-paste.svg
```

### Implementation
```tsx
// Status icons with animation
<motion.div animate={{ scale: found ? 1 : 0 }}>
  <Image
    src={found ? "/track-status-tick.svg" : "/track-status-cross.svg"}
    alt={found ? "Found" : "Not found"}
    width={16}
    height={16}
  />
</motion.div>
```

---

## 6. Styling Approach

### Methodology: Utility-First (Tailwind CSS)

All styles composed via Tailwind utility classes in component `className` attributes.

### Common Patterns

#### Layout
```tsx
// Centered container
className="max-w-[1232px] w-full mx-auto px-4"

// Flexbox row
className="flex items-center justify-between gap-4"

// Absolute positioning
className="absolute inset-0 pointer-events-none"
```

#### Visual Effects
```tsx
// Glass-morphism
className="bg-white/5 backdrop-blur-xl"

// Glow effect (via Framer Motion)
style={{ boxShadow: '0 0 20px rgba(255, 255, 255, 0.3)' }}

// Gradient (via Framer Motion)
style={{ background: 'radial-gradient(circle, rgba(30, 215, 95, 0.25) 0%, transparent 70%)' }}
```

#### Interactive States
```tsx
// Hover
className="hover:bg-white/5 hover:opacity-80 transition-colors"

// Focus (via Framer Motion animate)
animate={{ borderColor: isFocused ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.5)' }}
```

### Responsive Design
- Mobile-first approach
- Max-width containers: 1232px
- Flexbox for fluid layouts
- `truncate` for text overflow

### Accessibility
- WCAG AA color contrast maintained
- Semantic HTML structure
- Alt text on all images
- Keyboard navigation support
- Visible focus indicators

---

## 7. Project Structure

```
makelist/
├── app/
│   ├── api/                    # API routes
│   │   ├── auth/[...nextauth]/ # OAuth
│   │   ├── extract-tracklist/  # Tracklist extraction
│   │   └── spotify/            # Spotify API
│   ├── layout.tsx              # Root layout
│   ├── page.tsx                # Main page
│   ├── providers.tsx           # Auth provider
│   └── globals.css             # Styles & tokens
├── components/                 # UI components
├── lib/                        # Utilities
├── types/                      # TypeScript types
└── public/                     # Static assets
```

### Component Hierarchy
```
RootLayout
└── Providers (SessionProvider)
    └── Home
        ├── AnimatedBackground
        ├── Navigation
        ├── Hero Section
        ├── URLInput
        ├── LoadingState (conditional)
        └── PlaylistResults (conditional)
```

---

## 8. Animation Guidelines

### Framer Motion Defaults

| Property | Value | Usage |
|----------|-------|-------|
| Duration | 200-400ms | State transitions |
| Stagger | 50ms | List item reveals |
| Page Load | 300-900ms | Cascading elements |
| Infinite | 8s | Background pulse |
| Spinner | 1s | Loading rotation |

### Animation Patterns

```tsx
// Page load fade-in
initial={{ opacity: 0, y: 20 }}
animate={{ opacity: 1, y: 0 }}
transition={{ duration: 0.6, delay: 0.3 }}

// Staggered list
transition={{ delay: index * 0.05 }}

// Infinite pulse
animate={{ scale: [1, 1.1, 1], opacity: [0.2, 0.3, 0.2] }}
transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}

// Spring reveal
transition={{ type: 'spring', stiffness: 500, damping: 30 }}
```

---

## 9. Figma Integration Notes

### When implementing Figma designs:

1. **Colors**: Map Figma colors to CSS variables (`--background`, `--spotify-green`, etc.)
2. **Typography**: Use Space Grotesk with the defined type scale
3. **Spacing**: Use Tailwind spacing utilities (p-6, gap-3, etc.)
4. **Radius**: Use `rounded-full` for pills, `rounded-[23px]` for cards
5. **Effects**: Implement blur with `backdrop-blur-xl`, shadows via Framer Motion
6. **Icons**: Export as 16×16 SVGs in Spotify green or white
7. **Images**: Place in `/public/`, use `next/image` with defined dimensions
8. **Animation**: Use Framer Motion for all transitions and interactions

### Component Creation Checklist
- [ ] Use TypeScript interfaces for props
- [ ] Apply Tailwind utilities (no custom CSS)
- [ ] Add Framer Motion for state transitions
- [ ] Include hover/focus states
- [ ] Test keyboard navigation
- [ ] Verify color contrast
- [ ] Add descriptive alt text for images
