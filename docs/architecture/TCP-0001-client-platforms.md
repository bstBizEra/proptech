# TCP-0001 — Client Platforms: Web, Android, iOS

**TECH_CHANGE_PROPOSAL** per TF-001 §18 · WP-0009 · 2026-10-28 · Status: **APPROVED_WITH_CONDITIONS** (BALLOT-0008, R2)

```yaml
change_id: TCP-0001
requested_component: Client applications (TF-001 §2 "Web application"; §16 "Native mobile application" — deferred)
current_decision: Web = Next.js + React + TypeScript, Tailwind + shadcn/ui, MapLibre GL JS. Native mobile deferred.
proposed_decision: >
  Web unchanged. Add Android + iOS via ONE cross-platform codebase:
  Expo (React Native) + TypeScript + Expo Router, MapLibre React Native for maps,
  sharing the OpenAPI-generated client, validation schemas, i18n catalogs and
  design tokens with the web app in a pnpm monorepo.
business_driver: Operator directive 2026-10-28 (Android & iOS). Lao PDR users are smartphone-first; asset capture needs camera (deed photos), GPS (map pick) and patchy-network tolerance.
technical_driver: Camera, GPS, offline drafts and push are poor or unavailable in mobile web; one React/TypeScript skill set already frozen for web.
alternatives_considered: see table below
data_migration_impact: none (new clients over the existing API)
security_impact: new public clients → OIDC Authorization Code + PKCE (C-2), tokens in Keychain/Keystore (expo-secure-store), certificate-validated TLS only, no secrets in app bundles, signed builds
tenant_isolation_impact: none — authorization stays server-side (TF-001 §9)
operational_impact: two store listings; EAS build/submit pipeline; OTA updates limited to JS/assets and gated like releases
cost_impact: Apple Developer Program + Google Play fees; EAS plan optional (local builds possible)
rollback_plan: mobile is additive; withdraw store builds; web remains complete
proof_of_concept: required before VS-5 mobile slice (condition TCP-C1)
benchmark_evidence: required — cold start and map render on a low-end Android device (condition TCP-C2)
compatibility_evidence: Lao script shaping in RN Text and in MapLibre labels (condition TCP-C3; SPK-1 extended)
decision_authority: Architecture ballot (R2); operator issued the business driver
```

## Alternatives

| Option | Shares code with web | Maps (MapLibre) | Lao text | Team skills | Verdict |
| --- | --- | --- | --- | --- | --- |
| **Expo / React Native (TypeScript)** | High: TS types, API client, zod schemas, i18n, tokens, React patterns | `@maplibre/maplibre-react-native` (native SDKs) | System shaping (HarfBuzz on Android, CoreText on iOS) | Same as web | **Selected** |
| Flutter (Dart) | Low: second language and toolchain | `maplibre_gl` plugin | Good | New stack | Rejected: duplicates every shared layer |
| Native Kotlin + Swift | None; two codebases | Native SDKs | Excellent | Two new stacks | Rejected: 2–3× cost for an MVP |
| PWA only (Next.js) | Total | MapLibre GL JS | Browser | Same | Kept as **fallback/first channel**; insufficient for camera/offline/push quality on iOS |
| Capacitor wrapper of the web app | High | WebView MapLibre | Browser | Same | Rejected: WebView map performance on low-end Android |

## Resulting stack

| Layer | Web (customer + admin portal) | Mobile (Android + iOS) |
| --- | --- | --- |
| Framework | Next.js (App Router) + React + TypeScript | Expo (React Native) + Expo Router + TypeScript |
| UI | Tailwind CSS + shadcn/ui | Shared design tokens; RN component layer (e.g. Tamagui or NativeWind; selected at PoC) |
| Maps | MapLibre GL JS | MapLibre React Native |
| Base-map tiles | OSM-based vector tiles from a provider, or a self-hosted Lao extract (PMTiles/OpenMapTiles). Never the volunteer `tile.openstreetmap.org` servers in production | same tile source |
| API client | Generated from OpenAPI 3.1 (`openapi-typescript`) + TanStack Query | same package |
| Validation | zod schemas generated from or checked against OpenAPI | same package |
| i18n | Lao (default) + English catalogs; Noto Sans Lao / Phetsarath OT fonts | same catalogs and fonts |
| Auth | OIDC Auth Code + PKCE (provider per C-2) | same, via `expo-auth-session` + `expo-secure-store` |
| Device features | upload via signed URLs (FR-DOC-02) | camera (deed/photos), GPS, offline draft queue, push |
| Testing | Playwright (frozen) | Jest + React Native Testing Library; Maestro E2E |
| Build/release | GitHub Actions → OCI image | GitHub Actions + EAS Build/Submit; signed store builds |

**Monorepo layout (extends TF-001 §13):**

```text
apps/web        Next.js
apps/mobile     Expo
packages/api-client   generated OpenAPI client + query hooks
packages/schemas      zod validation shared by both
packages/i18n         lo / en catalogs
packages/tokens       design tokens (colors, spacing, type)
```

**Version pinning:** exact versions are chosen at scaffold time and must be at least
two weeks old. Current releases on 2026-10-28 for reference: Expo SDK 58,
React Native 0.88, Next.js 16.4, React 19.3, MapLibre GL JS 6.16, MapLibre RN 11.5.

**Invariant kept:** valuation rules never live in client code (TF-001 §17). Clients
display server results, with the indicative-only disclaimer, and only collect input.

## Conditions

**Status (2026-10-28, ROUND-0008):**

| Condition | Status | Evidence |
| --- | --- | --- |
| TCP-C1 | **PARTIAL.** Web PoC is done. Mobile is proven up to production JS bundles and screen tests | Playwright 8/8 against the real API + PostGIS (desktop and Pixel 7 viewports). Expo screen tests 4/4. Android and iOS Hermes bundles build. **Open:** physical Android device and iOS simulator run (needs a device or macOS runner) |
| TCP-C2 | OPEN | Needs a low-end Android device |
| TCP-C3 | **PARTIAL.** Web is done | Lao UI renders and shapes correctly in Chromium (`docs/design/screens/`). Native rendering is open, and so is a native-speaker review of the UI strings |
| TCP-C4 | OPEN (external credential) | Operator's store accounts |

**Version note:** the PoC pins **Expo SDK 57.0.29 (React Native 0.86.3, React 19.2.3)**.
SDK 58 was rejected for now because its bundled module map pins `react-native 0.88.0-rc.4`,
a release candidate. The web app uses the same React version, so the monorepo has one React.
Pinned exact versions: Next.js 16.4.1, MapLibre GL JS 6.14.0, MapLibre RN 11.5.0,
TypeScript 5.9.3. All were published at least two weeks before adoption.

**Integration findings (PoC value):**
- MapLibre GL JS 6 loads its web worker by URL, and the Next.js bundler does not emit it. A build step copies the worker into `public/`, and `setWorkerUrl` points at it. Without this, maps never render in production builds.
- pnpm's default `auto-install-peers` pulled React Native 0.88-era packages next to RN 0.86. It is now disabled, and the needed peers are pinned explicitly.

### Original conditions


- **TCP-C1:** proof-of-concept screen. Map pick → `/reference/locate` → confirmation, on a physical Android device and an iOS simulator.
- **TCP-C2:** cold start ≤ 3 s and first map render ≤ 2 s on a low-end Android device (2 GB RAM class).
- **TCP-C3:** Lao text renders correctly (shaping and line-break) in UI text and map labels on both platforms.
- **TCP-C4:** operator provides Apple Developer and Google Play accounts. This is an **external credential** that blocks store release, not the build.
