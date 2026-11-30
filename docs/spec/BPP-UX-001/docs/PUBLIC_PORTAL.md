# 06 — Public portal

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX13 — Landing and service discovery
Header: logo, Services, How it works, language, Sign in, Get started. Hero: “Manage your property. Understand its value.” Avoid official registry or AI valuation claims in Phase 1. Sections: personal/professional/business use cases, Property 360, secure sharing, tax tracking, FAQ, privacy and terms placeholders pending legal approval. Future phases explicitly marked planned; no paid checkout until entitlement contracts and commercial approval.

| Layout | Desktop | Mobile |
|---|---|---|
| Hero | two columns, copy + synthetic property preview | copy then preview |
| Service cards | 3-column grid | stacked |
| CTA | sign-in or workspace onboarding | full width |

Anonymous landing is static; no tenant data requests. Public property snapshot uses separate route UX10. Registration uses OIDC redirect, not a custom credential form. Error states: sign-in unavailable, offline, expired session. Accessibility: skip link, heading hierarchy, keyboard navigation, alt descriptions. Acceptance UX-Q01–Q03; no unsupported promises or real records.
