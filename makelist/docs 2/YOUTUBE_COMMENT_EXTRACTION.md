# YouTube Comment Tracklist Extraction

## Overview

This document outlines the implementation plan for extracting tracklists from YouTube video comments - a common use case where DJs, radio shows, and mix creators post tracklists in the comment section of their videos.

**Status**: Planning Complete - Ready for Implementation

---

## The Problem

YouTube comments are **dynamically loaded** and require special handling:
- Comments load via JavaScript (not in initial HTML)
- Require scrolling/clicking to load more
- YouTube actively blocks basic scraping
- Current Playwright approach cannot reliably access comments
- `WebFetch` tool is blocked from accessing `www.youtube.com`

---

## Recommended Solution: YouTube Data API v3

Use the official [YouTube Data API v3](https://developers.google.com/youtube/v3/docs/commentThreads/list) for reliable comment access.

### Architecture

```
YouTube URL → Extract Video ID →
  ├─ YouTube API: Fetch comments (prioritize pinned/uploader)
  ├─ YouTube API: Fetch video description
  └─ Combine text → DeepSeek extraction → Spotify matching
```

### API Endpoint

```
GET https://www.googleapis.com/youtube/v3/commentThreads
```

**Key Parameters:**
- `part`: `snippet` (required)
- `videoId`: The video ID extracted from URL
- `maxResults`: 1-100 (default 20)
- `pageToken`: For pagination
- `searchTerms`: Can filter for "tracklist" keywords

### Quota & Limits

- **Free tier**: 10,000 units/day
- **commentThreads.list**: ~3 units per call
- **Estimated capacity**: ~3,000+ tracklist extractions/day
- **Rate limit**: Standard Google API limits apply

---

## Implementation Plan

### Phase 1: YouTube Handler (Priority)

#### 1.1 Create URL Detector Utility

**File**: `/lib/utils/url-detector.ts`

```typescript
export interface URLInfo {
  platform: 'youtube' | 'soundcloud' | 'generic';
  videoId?: string;
  originalUrl: string;
}

export function detectPlatform(url: string): URLInfo {
  const youtubePatterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of youtubePatterns) {
    const match = url.match(pattern);
    if (match) {
      return {
        platform: 'youtube',
        videoId: match[1],
        originalUrl: url,
      };
    }
  }

  // Add other platform detection here...

  return {
    platform: 'generic',
    originalUrl: url,
  };
}
```

#### 1.2 Create YouTube Handler

**File**: `/lib/handlers/youtube.ts`

```typescript
export interface YouTubeVideoData {
  title: string;
  description: string;
  channelTitle: string;
  comments: YouTubeComment[];
}

export interface YouTubeComment {
  text: string;
  authorDisplayName: string;
  likeCount: number;
  isUploader: boolean;
  isPinned: boolean;
}

export async function fetchYouTubeData(videoId: string): Promise<YouTubeVideoData> {
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey) {
    throw new Error('YouTube API key not configured');
  }

  // Fetch video details (title, description)
  const videoResponse = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?` +
    `part=snippet&id=${videoId}&key=${apiKey}`
  );

  if (!videoResponse.ok) {
    throw new Error('Failed to fetch video details');
  }

  const videoData = await videoResponse.json();
  const snippet = videoData.items?.[0]?.snippet;

  if (!snippet) {
    throw new Error('Video not found');
  }

  // Fetch comments
  const commentsResponse = await fetch(
    `https://www.googleapis.com/youtube/v3/commentThreads?` +
    `part=snippet&videoId=${videoId}&maxResults=100&order=relevance&key=${apiKey}`
  );

  let comments: YouTubeComment[] = [];

  if (commentsResponse.ok) {
    const commentsData = await commentsResponse.json();
    comments = commentsData.items?.map((item: any) => {
      const comment = item.snippet.topLevelComment.snippet;
      return {
        text: comment.textDisplay || comment.textOriginal,
        authorDisplayName: comment.authorDisplayName,
        likeCount: comment.likeCount || 0,
        isUploader: comment.authorChannelId?.value === snippet.channelId,
        isPinned: item.snippet.isPublic === false, // Pinned comments have special handling
      };
    }) || [];
  }

  return {
    title: snippet.title,
    description: snippet.description,
    channelTitle: snippet.channelTitle,
    comments,
  };
}

export function buildTracklistContent(data: YouTubeVideoData): string {
  const parts: string[] = [];

  // Add description first (often contains tracklist)
  if (data.description) {
    parts.push('=== VIDEO DESCRIPTION ===');
    parts.push(data.description);
  }

  // Prioritize uploader comments (likely to have tracklist)
  const uploaderComments = data.comments.filter(c => c.isUploader);
  if (uploaderComments.length > 0) {
    parts.push('\n=== UPLOADER COMMENTS ===');
    uploaderComments.forEach(c => parts.push(c.text));
  }

  // Add highly-liked comments (community tracklists)
  const popularComments = data.comments
    .filter(c => !c.isUploader && c.likeCount > 10)
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 5);

  if (popularComments.length > 0) {
    parts.push('\n=== POPULAR COMMENTS ===');
    popularComments.forEach(c => parts.push(c.text));
  }

  // Add comments containing tracklist keywords
  const tracklistKeywords = ['tracklist', 'track list', 'songs:', 'tracks:', '00:00', '0:00'];
  const tracklistComments = data.comments
    .filter(c => !c.isUploader && c.likeCount <= 10)
    .filter(c => tracklistKeywords.some(kw => c.text.toLowerCase().includes(kw)))
    .slice(0, 3);

  if (tracklistComments.length > 0) {
    parts.push('\n=== TRACKLIST COMMENTS ===');
    tracklistComments.forEach(c => parts.push(c.text));
  }

  return parts.join('\n\n');
}
```

#### 1.3 Modify Extract Tracklist Route

**File**: `/app/api/extract-tracklist/route.ts`

Add YouTube detection and routing at the start of the POST handler:

```typescript
import { detectPlatform } from '@/lib/utils/url-detector';
import { fetchYouTubeData, buildTracklistContent } from '@/lib/handlers/youtube';

export async function POST(request: NextRequest): Promise<NextResponse> {
  let browser: Browser | null = null;

  try {
    const { url } = await request.json();

    // ... existing validation ...

    // Detect platform
    const urlInfo = detectPlatform(url);

    let textContent: string;
    let pageTitle: string;

    if (urlInfo.platform === 'youtube' && urlInfo.videoId) {
      // Use YouTube API
      console.log('🎬 Detected YouTube URL, using API...');

      const youtubeData = await fetchYouTubeData(urlInfo.videoId);
      textContent = buildTracklistContent(youtubeData);
      pageTitle = youtubeData.title;

    } else {
      // Use existing Playwright approach
      // ... existing browser code ...
    }

    // Continue with DeepSeek extraction (same as before)
    // ...
  }
}
```

#### 1.4 Update Environment Variables

**File**: `.env.example`

```bash
# YouTube Data API
YOUTUBE_API_KEY=your_youtube_api_key
```

### Phase 2: Frontend Updates

#### 2.1 YouTube-Specific Status Messages

**File**: `/app/page.tsx`

```typescript
const handleExtract = async () => {
  // ... existing code ...

  const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');

  if (isYouTube) {
    setStatusMessage('Fetching video description and comments...');
  } else {
    setStatusMessage('Spinning up browser...');
  }

  // ... rest of extraction ...
};
```

### Phase 3: Enhanced Playwright Fallback

If YouTube API key is not configured or quota is exhausted, fall back to enhanced Playwright scraping:

```typescript
// YouTube-specific expand buttons
const youtubeExpandButtons = [
  'tp-yt-paper-button#more',  // Description "Show more"
  'ytd-button-renderer#more-replies',  // Load more replies
  'yt-formatted-string.more-button',  // Comment "Read more"
  '#contents ytd-continuation-item-renderer',  // Load more comments
];
```

### Phase 4: Manual Text Input Option

Add a fallback UI option for users to paste tracklist text directly when scraping fails.

---

## File Structure After Implementation

```
makelist/
├── app/
│   ├── api/
│   │   ├── extract-tracklist/
│   │   │   └── route.ts          # Modified: Add YouTube routing
│   │   └── spotify/
│   │       ├── search-track/
│   │       └── create-playlist/
│   ├── page.tsx                  # Modified: YouTube-specific messages
│   └── ...
├── lib/
│   ├── auth.ts
│   ├── handlers/
│   │   └── youtube.ts            # NEW: YouTube API handler
│   └── utils/
│       └── url-detector.ts       # NEW: Platform detection
├── .env.example                  # Modified: Add YOUTUBE_API_KEY
└── .env.local                    # Add actual API key
```

---

## Setup Instructions

### 1. Get YouTube API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable "YouTube Data API v3"
4. Go to Credentials → Create Credentials → API Key
5. (Optional) Restrict the key to YouTube Data API v3

### 2. Add to Environment

```bash
# .env.local
YOUTUBE_API_KEY=AIza...your_key_here
```

### 3. Test the Integration

```bash
npm run dev
# Paste a YouTube URL with tracklist in comments
```

---

## Future Enhancements

### Multi-Platform Comment Support

| Platform | API Available | Priority |
|----------|---------------|----------|
| YouTube | Yes | High (implemented) |
| SoundCloud | Yes | Medium |
| Reddit | Yes | Medium |
| Mixcloud | Limited | Low |

### Smart Comment Filtering

- Machine learning to identify tracklist-containing comments
- Timestamp pattern detection (00:00 format)
- Community voting on best tracklist

### Caching Layer

- Cache YouTube API responses (video data rarely changes)
- Reduce quota usage for repeated requests
- Redis or in-memory cache

---

## Testing Checklist

- [ ] YouTube video with tracklist in description
- [ ] YouTube video with tracklist in pinned comment
- [ ] YouTube video with tracklist in uploader comment
- [ ] YouTube video with tracklist in popular community comment
- [ ] YouTube video with no tracklist (graceful failure)
- [ ] YouTube Shorts URL format
- [ ] youtu.be short URL format
- [ ] API quota exceeded handling
- [ ] Missing API key handling
- [ ] Fallback to Playwright when API fails

---

## References

- [YouTube Data API v3 Documentation](https://developers.google.com/youtube/v3/docs)
- [CommentThreads: list](https://developers.google.com/youtube/v3/docs/commentThreads/list)
- [Videos: list](https://developers.google.com/youtube/v3/docs/videos/list)
- [API Quota Calculator](https://developers.google.com/youtube/v3/determine_quota_cost)
