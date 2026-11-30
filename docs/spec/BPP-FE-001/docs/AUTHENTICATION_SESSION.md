# FE-04 — Secure OIDC session

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Flow
1. Server initiates OIDC Authorization Code + PKCE S256; store state, nonce, verifier and allowlisted return path in short-lived server transaction.
2. Callback consumes transaction once; validate issuer, signature, audience, nonce, expiration and state using approved OIDC library; exchange code server-side. Reject replay and redirect mismatches.
3. Rotate opaque session identifier at login/privilege change. Secure, HttpOnly, SameSite=Lax cookie (production HTTPS); local exception documented. Token and refresh credentials encrypted server-side; never localStorage, URL, JS props or logs.
4. Every private request validates session; use anti-CSRF token and exact Origin checks for state-changing BFF operations, including logout. Do not accept wildcard CORS. Refresh single-flight server-side, rotate tokens per provider; revoke session on failure.
5. Sign-out invalidates session, clears caches, and optionally initiates approved provider logout. Session expiry and membership revocation recheck on navigation and mutations; no silent retry after logout.

OIDC endpoints, issuer/audience, session storage, idle/absolute expiry, MFA and revocation SLA pending G0. SDD_01, SDD_02, GAP_02 and GAP_01 are distinct from protocol endpoints. No implicit account linking by email.

## Acceptance FE-A04
Reject state/nonce mismatch, stale code, issuer mismatch, unsafe redirect, CSRF and revoked session. Browser inspection confirms bearer/refresh tokens absent. Test parallel refresh and logout during in-flight request.
