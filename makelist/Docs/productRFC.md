[WIP RFC] makelist.co - Instantly turn any tracklist on the web into a Spotify playlist

## 1 Executive summary

Automate Spotify playlist creation from any website containing a tracklist by using DeepSeek API to extract and structure track information, then match and add tracks via Spotify's API. User submits URL, app creates playlist, Spotify app opens with new playlist ready.

## 2 Motivation

Current workflow for building Spotify playlists from web sources (radio show tracklists, DJ mixes, festival lineups) is manual and time-intensive. Users must:
- Copy/paste individual tracks
- Search each track in Spotify
- Handle variations in formatting (feat. vs ft., & vs and)
- Deal with incomplete information (missing artists, misspellings)

This project eliminates manual work whilst handling the messy, unstructured nature of real-world tracklists.

## 3 Proposed implementation

### Architecture overview

```
User input (URL) → Fetch webpage content → DeepSeek API parsing → 
Spotify track search → Playlist creation → Opens Spotify app with new playlist
```

### Tech stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Authentication**: NextAuth.js 4 (Spotify OAuth)
- **AI parsing**: DeepSeek API (~$0.14 per million input tokens)
- **Music API**: Spotify Web API (track search and playlist creation)
- **Deployment**: Vercel
- **Architecture**: Stateless (no database)

### Core components

**1. Web content fetcher**
- Accept URL input from user via web interface
- Fetch HTML content with browser-like headers
- Strip scripts, styles, and navigation elements
- Truncate to ~15k characters for LLM processing
- Extract page title for playlist naming
- 30-second timeout for fetch operations

**2. DeepSeek tracklist parser**
- Send cleaned webpage content to DeepSeek API
- Structured prompt engineering for consistent JSON output
- Return format:
  ```typescript
  interface ExtractedTrack {
    position: number;      // Sequential track number
    artist: string;        // Artist name(s), comma-separated if multiple
    title: string;         // Track title, cleaned of prefixes/timestamps
  }
  ```
- Handle multiple tracklist formats (numbered lists, timestamped, prose)
- Temperature: 0.1 (deterministic output)
- Max tokens: 4000 (output limit)

**3. Spotify integration**
- **Track validation**: Client credentials flow for search (no user auth required)
- **Search strategies**: Try multiple query formats for better matching
  - `track:{title} artist:{artist}`
  - `{artist} {title}`
  - `{title} {artist}`
- **Confidence scoring**: Basic matching algorithm (0.0-1.0 score)
- **Playlist creation**: User OAuth flow via NextAuth.js
- **Batch operations**: Add tracks in batches of 100 with rate limit protection
- Handle tracks not found gracefully (continue with successful matches)

**4. User interface**
- Web application (single page)
- URL input form
- Progress indicator during extraction
- Results preview showing matched tracks with confidence scores
- Option to review/edit before creating playlist
- Spotify OAuth sign-in when ready to create
- Success state with "Open in Spotify" button

### Data flow example

```
Input: "https://example.com/dj-set"
↓
Fetch & clean HTML (15k character limit)
Page title: "Summer Mix 2024"
↓
DeepSeek extracts:
[
  {position: 1, artist: "Bicep", title: "Glue"},
  {position: 2, artist: "Four Tet", title: "Baby"}
]
↓
Spotify search (client credentials):
- "track:Glue artist:Bicep" → spotify:track:xyz (confidence: 0.95)
- "track:Baby artist:Four Tet" → spotify:track:abc (confidence: 0.88)
↓
User reviews matches and authenticates with Spotify
↓
Create playlist "Summer Mix 2024" with 2/2 tracks
↓
Redirect to Spotify app with new playlist
```

### Error handling strategy

**URL validation**
- Validate URL protocol (HTTP/HTTPS only)
- 30-second timeout on fetch operations
- Abort controller for request cancellation

**HTML fetching failures**
- 4xx errors: Return user-friendly error (invalid URL, access denied)
- 5xx errors: Retry once, then fail gracefully
- Timeout: Inform user page took too long to load

**DeepSeek API failures**
- Parse error: Extract JSON from markdown code blocks if wrapped
- Empty result: Return "No tracks found" error
- API error: Return specific error message from API response
- Rate limit: Queue request or inform user to retry

**Spotify search failures**
- Track not found: Continue with remaining tracks, log missing items
- Multiple high-confidence matches: Auto-select highest, log for analysis
- API errors: Handle 401 (token refresh), 429 (rate limit backoff)

**Playlist creation failures**
- Auth failure: Redirect to sign-in flow
- First batch fails: Delete empty playlist, return error
- Partial batch fails: Create playlist with successful tracks, inform user of failures
- Rate limit protection: 100ms delay between batches

## 4 Metrics and dashboards

## 4 Metrics and dashboards

**Primary metrics:**
- Extraction success rate (target: >95%)
- Track match success rate (target: >90%)
- Average processing time per tracklist
- DeepSeek API cost per extraction (~$0.001-0.003)
- Tracks matched per playlist (average and distribution)

**Secondary metrics:**
- Common source domains (to identify popular use cases)
- Average tracks per extraction
- Confidence score distribution
- Failed extraction patterns (for prompt refinement)

**Monitoring (via Vercel Analytics + logs):**
- API error rates by type (DeepSeek, Spotify)
- Function timeout occurrences
- Token refresh failures
- Playlist creation success/failure ratio

**Cost tracking:**
- DeepSeek API usage (monthly)
- Vercel function execution time
- Spotify API quota usage

Note: Stateless architecture means no historical data storage. Metrics collected via logs and analytics services only.

## 5 Drawbacks

## 5 Drawbacks

**Cost structure**: DeepSeek API costs ~$0.001-0.003 per extraction (15k input + 2k output tokens). At scale (1000 extractions/month), this is £1-3/month. Low but non-zero operational cost.

**Accuracy limitations**: 
- DeepSeek may misparse ambiguous formats or hallucinate tracks
- Spotify search may return wrong version (remix vs original, different release)
- No human verification step in automated flow
- Complex tracklists (DJ mixes with overlapping tracks) may confuse parser

**Dependency risk**: 
- DeepSeek API downtime blocks core functionality
- Spotify API changes require immediate updates
- No fallback parsing mechanism if DeepSeek fails

**Rate limiting constraints**:
- Spotify search: ~180 requests/minute (may hit with large tracklists)
- DeepSeek: Tier-dependent limits
- Need backoff strategies and user communication

**Stateless architecture trade-offs**:
- No caching of parsed results (re-parse on every request)
- No historical data for improving accuracy over time
- Can't track user behaviour or preferences
- Higher API costs (no cache hits)

**URL input vulnerability**: 
- Potential for SSRF attacks if URL validation insufficient
- Malicious pages could contain prompt injection attempts
- Large pages (>15k chars) get truncated, may miss tracks

## 6 Alternatives

## 6 Alternatives

**Site-specific scraping (original approach)**
- Use Cheerio selectors for specific sites (e.g., NTS Radio)
- Pros: Zero API cost, faster execution, higher accuracy for known sites
- Cons: Brittle, requires maintenance per site, doesn't scale to new sources
- Decision: Rejected in favour of universal solution

**Other LLM providers**
- Claude Sonnet: ~$3/million input tokens (21x more expensive)
- GPT-4: ~$2.50/million input tokens (18x more expensive)
- Gemini: Competitive pricing but less proven for structured extraction
- Decision: DeepSeek chosen for cost optimisation (good enough accuracy at lowest price)

**Database-backed architecture**
- Add Supabase/Postgres for caching and user tracking
- Pros: Can cache parsed results, track user behaviour, reduce API costs over time
- Cons: Added complexity, hosting costs, data privacy considerations
- Decision: Start stateless, add database if usage justifies complexity

**Browser extension approach**
- Chrome extension to parse DOM directly
- Pros: Better structured data access, no server costs
- Cons: Limited distribution, maintenance overhead, requires user installation
- Decision: Web app provides better reach and simpler deployment

**Manual curation with AI assist**
- Human-in-the-loop: AI suggests tracks, user confirms
- Pros: Maximum accuracy, handles edge cases
- Cons: Defeats automation goal, adds friction
- Decision: Automate fully, allow manual correction post-creation if needed

**Hybrid scraping + AI**
- Try structured scraping first, fall back to AI
- Pros: Lower cost for common sites, universal fallback
- Cons: Complex logic, maintenance burden
- Decision: Keep architecture simple, optimise AI prompts instead

## 7 Potential impact and dependencies

## 7 Potential impact and dependencies

**Affected systems:**
- Spotify user account (playlist quota, API rate limits)
- DeepSeek API account and billing
- Vercel hosting (function execution time, bandwidth)
- NextAuth.js session management

**Security considerations:**

*URL input validation*
- Whitelist HTTP/HTTPS protocols only
- Validate URL format before fetching
- Block internal/private IP ranges (SSRF prevention)
- Set reasonable content size limits
- Implement per-IP rate limiting on extraction endpoint

*API key protection*
- All keys in environment variables only
- Never expose DeepSeek or Spotify credentials client-side
- Rotate keys if compromised
- Use Vercel environment secrets

*Spotify OAuth security*
- Implement CSRF protection via NextAuth
- Token stored server-side in encrypted session
- Automatic token refresh mechanism
- Scope limited to playlist creation only

*Prompt injection defence*
- Truncate HTML content to 15k characters
- System prompt explicitly restricts output format
- Parse response as JSON only (ignore other content)
- Temperature set to 0.1 for deterministic output

*Rate limiting*
- Per-IP limits on extraction endpoint
- Exponential backoff for Spotify API calls
- 100ms delay between batch operations
- Monitor for abuse patterns

**User impact:**
- Positive: 10-30 minute task reduced to seconds
- Positive: Discover new music from diverse sources
- Negative: Requires Spotify Premium (free users can't create playlists)
- Negative: No control over track selection (automated matching)
- Privacy: No user data stored (stateless), OAuth tokens in session only

## 8 Unresolved questions

## 8 Unresolved questions

### Resolved by build plan:
- ~~LLM provider~~ → DeepSeek (cost optimised)
- ~~Architecture~~ → Stateless, no database
- ~~Tech stack~~ → Next.js 15 + React 19 + TypeScript
- ~~Authentication~~ → NextAuth.js with Spotify OAuth (web-based flow)
- ~~Interface~~ → Web application (single page)
- ~~Deployment~~ → Vercel

### Still to resolve:

**1. Confidence threshold strategy**
- Auto-add all matches regardless of confidence?
- Show low-confidence matches for user review?
- What constitutes "high" vs "low" confidence (current: 0.5 threshold)?

**2. Domain name**
- Options evaluated: tracklist.to, spotlist.fm, makelist.com, makelist.co
- Need to verify availability and purchase
- SSL certificate handling via Vercel

**3. Duplicate track handling**
- If same track appears multiple times in source (DJ transitions, extended mixes)
- Add once or preserve duplicates?
- How to detect duplicates (exact match vs fuzzy)?

**4. Playlist naming convention**
- Use page title as default?
- Allow user override before creation?
- Fallback if page title is generic ("Home", "Mix", etc.)?

**5. Results preview interface**
- Show all matched tracks before creating playlist?
- Allow manual editing/removal of tracks?
- Or streamline: extract → create → done?

**6. Track matching edge cases**
- When artist has multiple versions (original, remix, radio edit)
- How to handle featuring artists (variations in formatting)
- Region-specific releases (UK vs US versions)

**7. Error messaging and UX**
- How much technical detail to show users?
- Retry mechanism for failed extractions?
- "Report incorrect match" feature?

**8. Launch scope**
- Soft launch with limited URLs for testing?
- Public launch immediately?
- Beta access vs open access?

## 9 Conclusion

## 9 Conclusion

This RFC documents the pivot from site-specific scraping to universal LLM-powered parsing for Spotify playlist creation. The approach is validated by:

**Technical viability**: DeepSeek API provides reliable structured extraction at ~£1-3 per 1000 playlists. Spotify API handles the rest.

**User value**: Eliminates 10-30 minute manual work per playlist. Works with any website, not just specific sources.

**Risk profile**: Low financial risk (minimal API costs), moderate technical risk (API dependencies), high user value (solves real friction point).

**Architecture decisions**: Stateless design keeps complexity low and deployment simple. Can add database later if usage justifies it.

The remaining unresolved questions are UX decisions that can be iterated on post-launch. Core technical architecture is sound.

## Next steps

**Phase 1: Prototype validation (Week 1)**
1. Set up Next.js 15 project with TypeScript
2. Implement DeepSeek extraction with 10 diverse test URLs
3. Test prompt engineering for consistent JSON output
4. Measure extraction accuracy and cost

**Phase 2: Spotify integration (Week 1-2)**
1. Set up Spotify Developer App
2. Implement NextAuth.js OAuth flow
3. Build track search with confidence scoring
4. Test playlist creation with sample data

**Phase 3: Web interface (Week 2)**
1. Build single-page UI with URL input
2. Add progress indicators and error states
3. Implement results preview (if including in scope)
4. Design success state with Spotify redirect

**Phase 4: Deploy and test (Week 2-3)**
1. Purchase domain (finalise: makelist.co vs alternatives)
2. Configure Vercel deployment
3. Set up environment variables and secrets
4. Private beta testing with 5-10 users
5. Monitor metrics and refine prompts

**Phase 5: Launch (Week 3-4)**
1. Public launch
2. Monitor API costs and usage patterns
3. Iterate on unresolved UX questions based on real usage
4. Document common failure patterns for future improvements

**Success criteria:**
- >90% extraction success rate
- >85% track match success rate  
- <10 second average processing time
- <£5/month operational cost (1000 playlists)
- Positive user feedback on time savings