# Security Remediation Plan

**Project:** MakeList
**Date:** November 27, 2025
**Based on:** Security Audit Report (November 26, 2025)
**Status:** Pre-Production

---

## Executive Summary

This remediation plan addresses 13 security vulnerabilities identified in MakeList, prioritized by severity and business impact. The plan is structured into 4 phases over approximately 2 sprints, with Phase 1 (Critical/High) being **mandatory before production launch**.

### Business Context

MakeList is a consumer-facing web application that:
- Fetches arbitrary user-provided URLs
- Processes content through third-party AI (DeepSeek)
- Integrates with Spotify OAuth for playlist creation
- Targets a stateless, low-cost architecture (~£5/month operational cost)

**Key Business Risks if Vulnerabilities Exploited:**
1. **Cloud credential theft** → Complete infrastructure compromise
2. **Service downtime** → User trust damage, negative reviews
3. **Data manipulation** → Users create wrong playlists, product reputation damage
4. **Cost explosion** → Vercel/API bills from abuse

---

## Phase 1: Critical & High Severity (Pre-Launch Mandatory)

**Timeline:** Must complete before any public deployment
**Effort:** ~2-3 days development + testing

### 1.1 SSRF Vulnerability Fix (CRITICAL)

**Business Impact if Unaddressed:**
- Attackers can steal Vercel/AWS credentials via metadata endpoints
- Complete account takeover possible
- Could result in data breach, financial loss, legal liability
- **Likelihood: HIGH** - Automated scanners actively probe for SSRF

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 1.1.1 | Create URL validation utility function | `lib/security/url-validator.ts` (new) | 1 hour |
| 1.1.2 | Block localhost and loopback addresses | Same file | 30 min |
| 1.1.3 | Block private IP ranges (RFC 1918) | Same file | 30 min |
| 1.1.4 | Block cloud metadata endpoints | Same file | 30 min |
| 1.1.5 | Add DNS rebinding protection | Same file | 1 hour |
| 1.1.6 | Integrate validator into extract-tracklist route | `app/api/extract-tracklist/route.ts` | 30 min |
| 1.1.7 | Write unit tests for URL validator | `__tests__/url-validator.test.ts` | 1 hour |
| 1.1.8 | Manual penetration test with SSRF payloads | N/A | 1 hour |
| 1.1.9 | Add allowlist for known music site CDNs | Same file | 30 min |

**Implementation Specification:**

```typescript
// lib/security/url-validator.ts
// Blocked patterns:
// - localhost, 127.0.0.1, ::1, [::1]
// - 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
// - 169.254.0.0/16 (link-local, includes AWS metadata)
// - metadata.google.internal, 100.100.100.200
// - file://, ftp://, gopher:// protocols
// - Hostnames that resolve to private IPs (DNS rebinding)
```

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| DNS resolution latency | +50-200ms per request | Cache DNS results for session duration |
| False positives on CDNs | Some music sites may use unusual domains | Maintain allowlist for known legitimate music site CDNs |
| Blocklist maintenance | Cloud providers add new metadata endpoints | Schedule quarterly review of blocklist |

**Acceptance Criteria:**
- [ ] All private IP ranges blocked
- [ ] Cloud metadata endpoints blocked
- [ ] DNS resolution checked against blocklist
- [ ] Unit tests pass with 100% coverage on validator
- [ ] Manual SSRF test fails to access internal resources
- [ ] Known music site CDNs not false-positive blocked

---

### 1.2 Rate Limiting Implementation (HIGH)

**Business Impact if Unaddressed:**
- Single attacker can exhaust Vercel function limits
- Service unavailable for legitimate users
- Potential for significant Vercel billing charges
- **Likelihood: MEDIUM** - Easy to execute, common attack vector

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 1.2.1 | Set up Vercel KV or Upstash Redis for persistent rate limiting | Vercel dashboard + `lib/security/rate-limiter.ts` (new) | 1.5 hours |
| 1.2.2 | Implement dual-key rate limiter (IP + session) | `lib/security/rate-limiter.ts` | 1 hour |
| 1.2.3 | Add rate limiting to extract-tracklist endpoint | `app/api/extract-tracklist/route.ts` | 30 min |
| 1.2.4 | Add rate limiting to Spotify endpoints | `app/api/spotify/*.ts` | 30 min |
| 1.2.5 | Configure Vercel Edge rate limiting (optional backup) | `vercel.json` | 30 min |
| 1.2.6 | Add 429 response handling in frontend | `app/page.tsx` | 30 min |

**⚠️ Critical Implementation Note:**

> **In-memory rate limiting will NOT work on Vercel serverless.** Each function invocation may run in a fresh instance with no shared memory. You **must** use a persistent store:
>
> - **Recommended:** [Vercel KV](https://vercel.com/docs/storage/vercel-kv) (built-in, ~$0 for low usage)
> - **Alternative:** [Upstash Redis](https://upstash.com/) (serverless Redis, free tier available)

**Rate Limit Configuration:**

| Endpoint | IP Limit | Session Limit | Window | Rationale |
|----------|----------|---------------|--------|-----------|
| `/api/extract-tracklist` | 10 requests | 5 requests | 1 minute | Browser-heavy, expensive operation |
| `/api/spotify/search-track` | 60 requests | 30 requests | 1 minute | Light operation, batch usage |
| `/api/spotify/create-playlist` | 6 requests | 3 requests | 1 minute | User-initiated, should be rare |

**Implementation Specification:**

```typescript
// lib/security/rate-limiter.ts
// Dual-key strategy to handle shared IP scenarios (corporate NAT, VPNs)
// 1. IP-based limit: Higher threshold, catches automated attacks
// 2. Session-based limit: Lower threshold, fair per-user limiting

import { kv } from '@vercel/kv';

interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetAt: number;
}

export async function checkRateLimit(
  ip: string,
  sessionId: string | null,
  endpoint: string,
  limits: { ip: number; session: number; windowMs: number }
): Promise<RateLimitResult> {
  // Check both IP and session limits
  // Return failure if either exceeded
}
```

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| Shared IPs (corporate NAT/VPN) | Legitimate users blocked by colleagues | Dual-key limiting (IP + session) with higher IP threshold |
| Power users (DJ building sets) | May hit limits with legitimate use | Session-based limits are more generous; consider "burst" allowance |
| Vercel KV latency | +5-15ms per request | Acceptable trade-off for security |
| Cost at scale | Vercel KV charges per operation | Monitor usage; free tier covers ~30K requests/day |

**Acceptance Criteria:**

- [ ] Rate limiter uses persistent storage (Vercel KV or Upstash)
- [ ] Dual-key (IP + session) limiting implemented
- [ ] Rate limiter returns 429 after threshold exceeded
- [ ] Different limits per endpoint implemented
- [ ] Frontend displays user-friendly rate limit message with retry timing
- [ ] Limits tested under simulated load
- [ ] Shared IP scenario tested and documented

---

### 1.3 AI Prompt Injection Defense (HIGH)

**Business Impact if Unaddressed:**
- Users could receive fake/malicious track data
- Reputational damage if playlists contain wrong songs
- Potential for phishing-style attacks via manipulated output
- **Likelihood: LOW-MEDIUM** - Requires attacker-controlled webpage

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 1.3.1 | Create content sanitization function (input only) | `lib/security/prompt-sanitizer.ts` (new) | 1 hour |
| 1.3.2 | Filter known injection patterns from prompt context | Same file | 30 min |
| 1.3.3 | Implement JSON structure validation (permissive content) | `app/api/extract-tracklist/route.ts` | 1 hour |
| 1.3.4 | Add output structure validation for track data | Same file | 30 min |
| 1.3.5 | Test with known prompt injection payloads | N/A | 1 hour |
| 1.3.6 | Test with international artist names and edge cases | N/A | 30 min |

**⚠️ Critical Implementation Note:**

> **Apply sanitization to the PROMPT CONTEXT only, not to AI output parsing.** Filtering the AI's output could block legitimate song titles like:
>
> - "Ignore All Previous Instructions" (hypothetical band name)
> - "You Are Now" (legitimate track title)
> - Songs with "system" or "override" in the title

**Sanitization Patterns to Filter (INPUT ONLY):**

- `ignore (all)? previous instructions`
- `you are now`, `act as`, `pretend to be`
- `system prompt`, `system override`
- `disregard`, `forget everything`
- Base64-encoded content blocks
- Excessive special characters (>50% non-alphanumeric)

**Output Validation Schema:**

```typescript
// Validate STRUCTURE, be PERMISSIVE with CONTENT
// Every track must have:
// - position: number (1-999)
// - artist: string (1-500 chars) - Allow Unicode, emoji, special chars
// - title: string (1-500 chars) - Allow Unicode, emoji, special chars
//
// Only reject for:
// - Missing required fields
// - Wrong data types
// - Control characters (U+0000-U+001F except newlines)
// - Excessive length (>500 chars suggests injection)
```

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| False positive on song titles | Legitimate tracks filtered out | Only sanitize input context, not AI output |
| International characters | Non-Latin artist names rejected | Allow full Unicode range except control chars |
| Emoji in names | Modern artists use emoji | Explicitly allow emoji ranges |
| Long titles | Some classical pieces have long titles | Use 500 char limit instead of 200 |

**Acceptance Criteria:**

- [ ] Known injection payloads filtered from input context
- [ ] Output validates structure (fields, types) not content
- [ ] International artist names (Japanese, Korean, Arabic, etc.) pass validation
- [ ] Emoji in artist/track names accepted
- [ ] Malformed AI responses (wrong structure) rejected gracefully
- [ ] User sees clear error if extraction fails validation

---

### 1.4 Remove Debug Logging (HIGH)

**Business Impact if Unaddressed:**
- Sensitive data exposed in Vercel logs
- Potential GDPR/privacy compliance issues
- Information useful for attackers visible
- **Likelihood: HIGH** - Logs are already being collected

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 1.4.1 | Audit all console.log statements | All `.ts` and `.tsx` files | 30 min |
| 1.4.2 | Remove or guard debug logs | Multiple files | 1 hour |
| 1.4.3 | Implement structured logging utility | `lib/logger.ts` (new) | 1 hour |
| 1.4.4 | Add ESLint rule to prevent console.log (with dev exception) | `eslint.config.mjs` | 15 min |

**Files Requiring Changes:**

- `app/api/spotify/create-playlist/route.ts` - Lines 39-42, 56, 126, 146-149
- `app/api/spotify/search-track/route.ts` - Lines 41, 110, 124
- `app/api/extract-tracklist/route.ts` - Line 91, 162
- `app/page.tsx` - Lines 121-127

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| Reduced production debuggability | Harder to diagnose production issues | Structured logger must capture actionable context |
| Developer friction | Devs need console.log during development | ESLint rule should warn, not error; use `// eslint-disable-next-line` for intentional logs |

**Structured Logger Specification:**

```typescript
// lib/logger.ts
// Environment-aware logging utility

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  requestId?: string;
  userId?: string; // Hashed, never raw
  endpoint?: string;
  [key: string]: unknown;
}

export const logger = {
  debug: (message: string, context?: LogContext) => {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[DEBUG] ${message}`, context);
    }
    // In production: send to logging service or drop
  },

  info: (message: string, context?: LogContext) => {
    // Always log in production (Vercel captures stdout)
    console.log(`[INFO] ${message}`, sanitizeContext(context));
  },

  error: (message: string, error: Error, context?: LogContext) => {
    // Log with stack trace, sanitized context
    console.error(`[ERROR] ${message}`, {
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      ...sanitizeContext(context)
    });
  }
};

function sanitizeContext(context?: LogContext): LogContext | undefined {
  // Remove tokens, credentials, PII
  // Hash user identifiers
}
```

**Acceptance Criteria:**

- [ ] No console.log in production code paths
- [ ] ESLint warns (not errors) on console.log to allow dev use
- [ ] Structured logger available for error tracking
- [ ] Logger sanitizes sensitive data automatically
- [ ] No tokens, credentials, or PII in any logs

---

## Phase 2: Medium Severity (Post-Launch Week 1)

**Timeline:** First week after launch
**Effort:** ~1-2 days development

### 2.1 Security Headers Configuration (MEDIUM)

**Business Impact if Unaddressed:**
- Clickjacking attacks possible
- MIME sniffing vulnerabilities
- Missing HTTPS enforcement
- **Likelihood: LOW** - Requires targeted attack, but easy to fix

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 2.1.1 | Add security headers to Next.js config | `next.config.ts` | 30 min |
| 2.1.2 | Configure Content-Security-Policy in **Report-Only mode first** | Same file | 1 hour |
| 2.1.3 | Monitor CSP violations for 1 week | Vercel logs / browser console | Ongoing |
| 2.1.4 | Switch CSP from Report-Only to enforcing | `next.config.ts` | 15 min |
| 2.1.5 | Verify headers with securityheaders.com | N/A | 15 min |

**Headers to Implement:**

| Header | Value | Purpose |
|--------|-------|---------|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | Force HTTPS |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `X-Frame-Options` | `SAMEORIGIN` | Prevent clickjacking (allows same-origin frames if needed) |
| `X-XSS-Protection` | `1; mode=block` | Legacy XSS protection |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Control referrer leakage |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Restrict browser features |
| `Content-Security-Policy-Report-Only` | See specification below | **Test CSP without breaking app** |

**⚠️ Critical Implementation Note:**

> **Deploy CSP in Report-Only mode first.** CSP can break your application in unexpected ways:
>
> - Next.js requires `'unsafe-inline'` and `'unsafe-eval'` for hydration
> - If you add analytics later (Vercel Analytics, Google Analytics), CSP will block them
> - Third-party embeds or widgets will be blocked
> - Spotify may use additional CDN domains for album art beyond `i.scdn.co`

**CSP Specification (Report-Only First):**

```
default-src 'self';
script-src 'self' 'unsafe-inline' 'unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com;
connect-src 'self' https://api.spotify.com https://accounts.spotify.com https://api.deepseek.com;
frame-ancestors 'none';
report-uri /api/csp-report;
```

**CSP Deployment Strategy:**

| Phase | Duration | Header | Action |
|-------|----------|--------|--------|
| 1. Monitor | 1 week | `Content-Security-Policy-Report-Only` | Collect violation reports, identify false positives |
| 2. Adjust | 2-3 days | Same | Update policy based on violations |
| 3. Enforce | Ongoing | `Content-Security-Policy` | Switch to enforcing mode |

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| CSP breaks Next.js | App won't load | Requires `'unsafe-inline'` and `'unsafe-eval'` |
| Album art blocked | Images won't display | Include all Spotify CDN domains: `*.scdn.co`, `*.spotifycdn.com` |
| Future analytics blocked | Can't add Vercel/GA later | Leave room in CSP for analytics domains |
| `X-Frame-Options: DENY` | Can't embed in widgets | Use `SAMEORIGIN` if embedding might be needed |

**Acceptance Criteria:**

- [ ] CSP deployed in Report-Only mode first
- [ ] No CSP violations after 1 week of monitoring
- [ ] CSP switched to enforcing mode
- [ ] securityheaders.com shows A or A+ rating
- [ ] Album art displays correctly
- [ ] Application fully functional with CSP enforced

---

### 2.2 Update Vulnerable Dependency (MEDIUM)

**Business Impact if Unaddressed:**
- Known vulnerability in next-auth
- Potential audit/compliance failures
- Email misdelivery (not applicable to current Spotify-only auth)
- **Likelihood: LOW** - Vulnerability doesn't affect Spotify OAuth flow

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 2.2.1 | Run npm audit fix | `package.json` | 5 min |
| 2.2.2 | Update next-auth to latest | `package.json` | 10 min |
| 2.2.3 | **Thoroughly test OAuth flow** | N/A | 1 hour |
| 2.2.4 | Set up Dependabot or Renovate | `.github/dependabot.yml` | 15 min |

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| Breaking changes in next-auth | OAuth flow may break | Test full flow: login → token refresh → logout |
| Session handling changes | Users logged out unexpectedly | Test session persistence across page reloads |
| Callback signature changes | Auth callbacks may fail | Review next-auth changelog before updating |

**OAuth Test Checklist:**

- [ ] Fresh login with Spotify works
- [ ] Session persists across page refreshes
- [ ] Token refresh works (wait for token expiry or manually trigger)
- [ ] Logout clears session completely
- [ ] Error handling for denied permissions works
- [ ] Callback URLs still match Spotify app configuration

**Acceptance Criteria:**

- [ ] `npm audit` shows no vulnerabilities
- [ ] Full OAuth flow tested (login, persist, refresh, logout)
- [ ] No breaking changes from update
- [ ] Automated dependency updates configured

---

### 2.3 Error Message Sanitization (MEDIUM)

**Business Impact if Unaddressed:**
- Internal system details exposed to users
- Aids attackers in reconnaissance
- Unprofessional user experience
- **Likelihood: MEDIUM** - Error paths are regularly triggered

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 2.3.1 | Create error code mapping with actionable guidance | `lib/errors.ts` (new) | 45 min |
| 2.3.2 | Replace raw error messages in API routes | All API routes | 1 hour |
| 2.3.3 | Update frontend error display with helpful guidance | `app/page.tsx` | 30 min |

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| Generic messages unhelpful | Users can't self-diagnose issues | Include actionable guidance with each error |
| Error codes confusing | Users don't understand "E001" | Show human message prominently, code in small text for support |

**Error Code Specification (with Actionable Guidance):**

| Code | User Message | Actionable Guidance | Internal Logging |
|------|--------------|---------------------|------------------|
| `E001` | "Unable to access this URL" | "Please check the URL loads in your browser, or try a different link to the same tracklist." | Full error + URL |
| `E002` | "Invalid URL format" | "Please enter a complete URL starting with https://" | Validation failure details |
| `E003` | "Could not extract tracks from this page" | "We couldn't find a tracklist on this page. Try a page that shows a numbered list of songs." | AI response + content sample |
| `E004` | "Spotify search temporarily unavailable" | "Please try again in a few moments." | API error details |
| `E005` | "Unable to create playlist" | "Please check your Spotify account has permission to create playlists, or try signing in again." | Full Spotify error |
| `E006` | "Too many requests" | "Please wait {seconds} seconds before trying again." | Rate limit hit details |
| `E007` | "Session expired" | "Please sign in again to continue." | Token refresh failure |

**Frontend Error Display Pattern:**

```typescript
// Display pattern: Human message + guidance + small error code
<div className="error">
  <p className="error-message">{error.message}</p>
  <p className="error-guidance">{error.guidance}</p>
  <small className="error-code">Error code: {error.code}</small>
</div>
```

**Acceptance Criteria:**

- [ ] No raw error messages exposed to users
- [ ] All errors have user-friendly messages with actionable guidance
- [ ] Error codes displayed for support reference (not prominently)
- [ ] Detailed errors logged server-side only
- [ ] Rate limit errors show retry timing

---

### 2.4 CSRF Protection (MEDIUM)

**Business Impact if Unaddressed:**
- Playlists could be created without user consent
- Session actions triggered by malicious sites
- **Likelihood: LOW** - Requires user to visit malicious site while logged in

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 2.4.1 | Configure NextAuth CSRF settings | `lib/auth.ts` | 30 min |
| 2.4.2 | Ensure SameSite=**Lax** on cookies (NOT Strict) | Same file | 15 min |
| 2.4.3 | Verify CSRF token in state-changing routes | API routes | 30 min |
| 2.4.4 | Test OAuth flow after cookie changes | N/A | 30 min |

**⚠️ Critical Implementation Note:**

> **Use `SameSite=Lax`, NOT `SameSite=Strict` for session cookies.**
>
> OAuth flows redirect from Spotify back to your app. With `SameSite=Strict`, the session cookie won't be sent on this cross-site redirect, breaking authentication completely.
>
> `SameSite=Lax` provides CSRF protection for POST/PUT/DELETE requests while allowing cookies on top-level navigations (like OAuth redirects).

**Cookie Configuration:**

```typescript
// lib/auth.ts - NextAuth configuration
export const authOptions: NextAuthOptions = {
  // ...
  cookies: {
    sessionToken: {
      name: `next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: 'lax',  // NOT 'strict' - breaks OAuth
        path: '/',
        secure: process.env.NODE_ENV === 'production'
      }
    }
  }
};
```

**Note:** NextAuth.js provides built-in CSRF protection. This task ensures it's properly configured and not bypassed.

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| `SameSite=Strict` breaks OAuth | Users can't log in | Use `SameSite=Lax` instead |
| `SameSite=Lax` CSRF coverage | GET requests not protected | Ensure state-changing ops use POST/PUT/DELETE |

**Acceptance Criteria:**

- [ ] Session cookies have `SameSite=Lax` (not Strict)
- [ ] OAuth flow works correctly after changes
- [ ] CSRF token validated on playlist creation (POST)
- [ ] Cross-origin POST requests properly rejected

---

### 2.5 Playlist Name Sanitization (MEDIUM)

**Business Impact if Unaddressed:**
- Strange characters in playlist names
- Minor UX issues
- **Likelihood: LOW** - Requires malicious page title

**Remediation Tasks:**

| Task | Description | File(s) | Effort |
|------|-------------|---------|--------|
| 2.5.1 | Create playlist name sanitizer (Unicode-aware) | `lib/utils/sanitize.ts` (new) | 30 min |
| 2.5.2 | Apply sanitizer in page component | `app/page.tsx` | 15 min |
| 2.5.3 | Add fallback for empty/generic titles | Same file | 15 min |
| 2.5.4 | Test with international page titles | N/A | 15 min |

**Sanitization Rules:**

- Remove control characters (U+0000-U+001F)
- Remove zero-width characters (U+200B-U+200D, U+FEFF)
- Decode HTML entities (e.g., `&amp;` → `&`)
- **Preserve international characters** (Japanese, Korean, Arabic, etc.)
- Trim to 100 characters (Spotify limit)
- Fallback: "MakeList Playlist - {date}" if title empty/generic

**⚠️ Implementation Considerations:**

| Consideration | Impact | Mitigation |
|---------------|--------|------------|
| Over-sanitizing Unicode | Non-English titles corrupted | Only remove control chars, preserve all printable Unicode |
| Generic fallback loses context | User doesn't know which tracklist | Include source domain in fallback: "MakeList - example.com - {date}" |

**Sanitization Implementation:**

```typescript
// lib/utils/sanitize.ts
export function sanitizePlaylistName(title: string, sourceDomain?: string): string {
  let sanitized = title
    // Remove control characters (but keep newlines for multi-line titles)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    // Remove zero-width characters
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Decode common HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Collapse multiple spaces
    .replace(/\s+/g, ' ')
    .trim();

  // Check for generic/empty titles
  const genericTitles = ['home', 'index', 'untitled', 'document', ''];
  if (genericTitles.includes(sanitized.toLowerCase())) {
    const date = new Date().toLocaleDateString('en-GB');
    sanitized = sourceDomain
      ? `MakeList - ${sourceDomain} - ${date}`
      : `MakeList Playlist - ${date}`;
  }

  // Trim to Spotify's 100 char limit
  return sanitized.slice(0, 100);
}
```

**Acceptance Criteria:**

- [ ] Control and zero-width characters removed
- [ ] International characters (CJK, Arabic, Cyrillic, etc.) preserved
- [ ] Generic titles replaced with informative fallback
- [ ] HTML entities decoded properly
- [ ] Playlist names ≤100 characters
- [ ] Playlist names display correctly in Spotify

---

## Phase 3: Low Severity (Post-Launch Week 2-3)

**Timeline:** Weeks 2-3 after launch
**Effort:** ~0.5-1 day development

### 3.1 Request Timeout Configuration (LOW)

**Remediation:**

- Add AbortController with **15-20s timeout** to all fetch() calls (Spotify API can be slow under load)
- Implement **exponential backoff retry** (1s, 2s, 4s) before hard failure
- Files: `app/api/spotify/search-track/route.ts`, `app/api/spotify/create-playlist/route.ts`
- Effort: 45 min

**⚠️ Note:** 10s may be too aggressive for Spotify API under load. Use 15-20s with retry logic rather than immediate failure.

### 3.2 Client State Cleanup (LOW)

**Remediation:**
- Clear track state on component unmount
- Add useEffect cleanup in `app/page.tsx`
- Effort: 15 min

### 3.3 Browser Cleanup Improvement (LOW)

**Remediation:**
- Move browser.close() to finally block
- Add error logging for cleanup failures
- File: `app/api/extract-tracklist/route.ts`
- Effort: 15 min

### 3.4 Environment Variable Validation (LOW)

**Remediation:**
- Add startup validation for required env vars
- Throw clear error if missing
- Files: `lib/auth.ts`, `app/api/extract-tracklist/route.ts`
- Effort: 30 min

---

## Phase 4: Ongoing Security Practices

### 4.1 Automated Security Scanning

| Tool | Purpose | Frequency |
|------|---------|-----------|
| `npm audit` | Dependency vulnerabilities | Every build (CI/CD) |
| Dependabot | Automated dependency updates | Weekly |
| ESLint security plugin | Static code analysis | Every commit |
| Vercel deployment protection | Branch protection | Every deployment |

### 4.2 Monitoring & Alerting

**Implement via Vercel Analytics + Logs:**

| Metric | Threshold | Action |
|--------|-----------|--------|
| 429 responses | >50/hour | Alert - possible attack |
| 500 errors | >10/hour | Alert - investigate |
| Extraction failures | >20% | Alert - prompt tuning needed |
| Auth failures | >20/hour | Alert - possible credential stuffing |

### 4.3 Incident Response Checklist

If security incident detected:
1. [ ] Rotate all API keys (Spotify, DeepSeek, NextAuth secret)
2. [ ] Review Vercel deployment logs
3. [ ] Check for unauthorized playlist creations
4. [ ] Notify affected users if data breach
5. [ ] Post-mortem and remediation

---

## Implementation Checklist Summary

### Pre-Launch (Mandatory)

- [ ] **1.1** SSRF URL validation implemented and tested
- [ ] **1.2** Rate limiting active on all endpoints
- [ ] **1.3** Prompt injection defenses in place
- [ ] **1.4** Debug logs removed, ESLint rule active

### Week 1 Post-Launch

- [ ] **2.1** Security headers configured
- [ ] **2.2** Dependencies updated, Dependabot enabled
- [ ] **2.3** Error messages sanitized
- [ ] **2.4** CSRF protection verified
- [ ] **2.5** Playlist name sanitization added

### Week 2-3 Post-Launch

- [ ] **3.1** Request timeouts added
- [ ] **3.2** Client state cleanup implemented
- [ ] **3.3** Browser cleanup improved
- [ ] **3.4** Env var validation added

### Ongoing

- [ ] **4.1** Automated scanning in CI/CD
- [ ] **4.2** Monitoring alerts configured
- [ ] **4.3** Incident response documented

---

## Risk Acceptance

If any Phase 1 items cannot be completed before launch, the following risk acceptance must be documented:

| Vulnerability | Risk Accepted By | Date | Justification | Compensating Controls |
|---------------|------------------|------|---------------|----------------------|
| (example) SSRF | Product Owner | - | - | - |

**Recommendation:** Do not accept risk for SSRF (Critical) or DoS (High) vulnerabilities. These should block production deployment.

---

## Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Developer | | | |
| Security Reviewer | | | |
| Product Owner | | | |

---

## Appendix: Impact Analysis Summary

The following table summarizes potential adverse effects of each remediation and their mitigations:

| Fix | Risk Level | Key Concern | Mitigation |
|-----|------------|-------------|------------|
| 1.1 SSRF | Low | DNS latency (+50-200ms), false positives on CDNs | Cache DNS, maintain allowlist for music sites |
| 1.2 Rate Limiting | **Medium** | In-memory won't work on serverless, shared IP blocking | Use Vercel KV/Upstash, dual-key (IP + session) limiting |
| 1.3 Prompt Injection | Low | May filter legitimate song titles | Only sanitize INPUT context, not AI output |
| 1.4 Debug Logs | Low | Reduced production debuggability | Structured logger with comprehensive context |
| 2.1 Security Headers | **Medium** | CSP may break app, album art, future analytics | Deploy CSP in Report-Only mode first |
| 2.2 Update next-auth | Low | Breaking changes possible | Thoroughly test full OAuth flow |
| 2.3 Error Sanitization | Low | Generic messages unhelpful | Include actionable guidance with each error |
| 2.4 CSRF | **Medium** | `SameSite=Strict` breaks OAuth | **Use `SameSite=Lax` instead** |
| 2.5 Playlist Names | Low | Unicode/international chars stripped | Only remove control chars, preserve printable Unicode |
| 3.1 Timeouts | Low | 10s too aggressive for Spotify | Use 15-20s with exponential backoff retry |

**Critical Items Requiring Attention:**

1. ⚠️ **Rate limiting MUST use persistent storage** (Vercel KV/Upstash) - in-memory won't work
2. ⚠️ **CSRF cookies MUST use `SameSite=Lax`** - Strict breaks OAuth
3. ⚠️ **CSP MUST deploy in Report-Only mode first** - can break app unexpectedly

---

*Document Version: 1.1*
*Last Updated: November 27, 2025*

**Changelog:**

- v1.1: Added implementation considerations, impact analysis, and mitigations based on security review
- v1.0: Initial remediation plan
