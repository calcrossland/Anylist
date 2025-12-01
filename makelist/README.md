# MakeList

**Turn any tracklist URL into a Spotify playlist in seconds.**

MakeList is a Next.js web application that uses AI-powered extraction to convert music tracklists from any webpage into Spotify playlists. Whether it's a DJ mix, radio show, or music blog, just paste the URL and let MakeList handle the rest.

## Features

- **Universal URL Support** - Works with any webpage containing a tracklist
- **AI-Powered Extraction** - DeepSeek AI intelligently identifies and structures track data from messy webpage content
- **Smart Page Rendering** - Playwright browser automation handles JavaScript-rendered content and expands hidden "show more" sections
- **Spotify Integration** - OAuth authentication with automatic token refresh
- **Progressive Results** - Watch tracks appear in real-time with validation status (found/not found)
- **Batch Processing** - Creates playlists with up to 100 tracks per batch with rate limiting
- **Keyboard Shortcuts** - `Cmd/Ctrl+V` to paste, `Enter` to submit, `Cmd/Ctrl+Enter` to create playlist

## Demo

```text
┌─────────────────────────────────────────────────────────────┐
│  MakeList                           [Sign in with Spotify]  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│     Turn any tracklist into a Spotify playlist              │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ https://example.com/dj-mix-tracklist              │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─ DJ Mix February 2024 ──────────────────────────────┐   │
│  │  1. Bicep - Glue                              ✓     │   │
│  │  2. Four Tet - Baby                           ✓     │   │
│  │  3. Floating Points - Silurian Blue           ✓     │   │
│  │  4. Unknown Artist - Mystery Track            ✗     │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│           [ Create Spotify Playlist ]                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Framework** | Next.js 16 (App Router) |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Framer Motion |
| **Authentication** | NextAuth.js 4 with Spotify OAuth |
| **AI Extraction** | DeepSeek API |
| **Browser Automation** | Playwright (Chromium) |
| **APIs** | Spotify Web API |

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- [Spotify Developer Account](https://developer.spotify.com/dashboard)
- [DeepSeek API Key](https://platform.deepseek.com/)

### 1. Clone and Install

```bash
git clone https://github.com/yourusername/makelist.git
cd makelist
npm install

# Install Playwright browser (required)
npx playwright install chromium
```

### 2. Configure Environment

Create `.env.local` in the project root:

```bash
# DeepSeek API
DEEPSEEK_API_KEY=your_deepseek_api_key

# Spotify Developer Dashboard
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret

# NextAuth Configuration
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your_32_char_secret_here
```

Generate `NEXTAUTH_SECRET`:
```bash
openssl rand -base64 32
```

### 3. Configure Spotify App

1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new app
3. Add redirect URI: `http://localhost:3000/api/auth/callback/spotify`
4. Copy Client ID and Secret to `.env.local`

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Development

### Commands

```bash
npm run dev       # Start development server
npm run build     # Build for production
npm run start     # Start production server
npm run lint      # Run ESLint
```

### Project Structure

```text
makelist/
├── app/
│   ├── api/
│   │   ├── auth/[...nextauth]/    # NextAuth handler
│   │   ├── extract-tracklist/      # Playwright + DeepSeek extraction
│   │   └── spotify/
│   │       ├── search-track/       # Track validation (client creds)
│   │       └── create-playlist/    # Playlist creation (user auth)
│   ├── layout.tsx                  # Root layout
│   ├── page.tsx                    # Main UI
│   └── providers.tsx               # SessionProvider
├── components/
│   ├── AnimatedBackground.tsx      # Gradient background
│   ├── URLInput.tsx                # URL input with states
│   ├── LoadingState.tsx            # Loading spinner
│   └── PlaylistResults.tsx         # Track results display
├── lib/
│   └── auth.ts                     # Spotify OAuth config
├── Docs/                           # Project documentation
└── public/                         # Static assets
```

## How It Works

```text
┌──────────┐    ┌────────────┐    ┌─────────────┐    ┌─────────┐
│  Paste   │───▶│ Playwright │───▶│  DeepSeek   │───▶│ Spotify │
│   URL    │    │  renders   │    │  extracts   │    │ search  │
└──────────┘    │  & expands │    │   tracks    │    │ & match │
                └────────────┘    └─────────────┘    └─────────┘
                                                           │
                ┌────────────┐    ┌─────────────┐          ▼
                │  Playlist  │◀───│   Create    │◀────────────
                │  Created!  │    │   Playlist  │
                └────────────┘    └─────────────┘
```

1. **URL Input**: User pastes a URL containing a tracklist
2. **Page Rendering**: Playwright launches headless Chromium, waits for content, clicks "show more" buttons
3. **AI Extraction**: DeepSeek analyzes page text and returns structured track data
4. **Spotify Validation**: Each track is searched on Spotify with confidence scoring
5. **Playlist Creation**: User authenticates, playlist created with matched tracks

## API Endpoints

### POST `/api/extract-tracklist`

Extracts tracklist from a URL using Playwright + DeepSeek.

**Request:**

```json
{ "url": "https://example.com/tracklist" }
```

**Response:**

```json
{
  "success": true,
  "data": {
    "sourceUrl": "https://example.com/tracklist",
    "pageTitle": "DJ Mix February 2024",
    "tracks": [
      { "position": 1, "artist": "Bicep", "title": "Glue" }
    ]
  }
}
```

### POST `/api/spotify/search-track`

Searches Spotify for a track (no auth required).

**Request:**

```json
{ "artist": "Bicep", "title": "Glue" }
```

### POST `/api/spotify/create-playlist`

Creates a Spotify playlist (requires authentication).

**Request:**

```json
{
  "name": "DJ Mix February 2024",
  "trackUris": ["spotify:track:xxx", "spotify:track:yyy"]
}
```

## Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import project in [Vercel](https://vercel.com)
3. Add environment variables
4. Update `NEXTAUTH_URL` to production URL
5. Update Spotify redirect URI in Dashboard

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm install
RUN npx playwright install chromium --with-deps
RUN npm run build
CMD ["npm", "start"]
```

### Local OAuth Testing

For local development with HTTPS (required for Spotify OAuth):

```bash
# Install ngrok
brew install ngrok

# Expose local server
ngrok http 3000
```

Update `.env.local` with ngrok URL:
```bash
NEXTAUTH_URL=https://xxxx.ngrok.io
```

## Troubleshooting

### "Invalid Redirect URI"

- Spotify redirect URIs must match exactly
- Check for trailing slashes
- HTTPS required for production

### Only 3 tracks extracted

- Playwright may not be clicking expand buttons
- Check browser selectors in `extract-tracklist/route.ts`
- Some sites may need custom selectors

### Token refresh errors

- Check `lib/auth.ts` refresh logic
- Verify Spotify credentials
- Clear browser session and re-authenticate

### Playwright timeout

- Increase timeout in extraction route
- Check if site blocks headless browsers
- Some sites may require additional wait time

## Documentation

See the `/Docs` folder for detailed documentation:

- [Design System](Docs/DESIGN_SYSTEM.md) - UI components and tokens
- [Security Audit](Docs/SECURITY_AUDIT.md) - Security assessment
- [Security Remediation](Docs/SECURITY_REMEDIATION_PLAN.md) - Vulnerability fixes
- [Product Plan](Docs/ProductPlan.md) - Roadmap and features
- [Animation Plan](Docs/animation-plan.md) - Animation specifications

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT License - see [LICENSE](LICENSE) for details.

---

Built with Next.js, Spotify API, DeepSeek AI, and Playwright.
