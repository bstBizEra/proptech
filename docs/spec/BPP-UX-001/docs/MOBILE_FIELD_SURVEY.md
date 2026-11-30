# 11 — Mobile field survey

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX15
Responsive web first (native/offline sync future). Flow: select assigned property → confirm workspace → capture pin/accuracy or manual entry → draw/enter geometry → dimensions and building condition → photo/evidence → review → save. Mobile touch targets 44px, large numeric inputs, bottom action bar, no hover-only actions. Camera/GPS only on deliberate request; denial offers manual input/file picker.

| Connectivity | Behavior |
|---|---|
| Online | server draft and mutation confirmation |
| Upload interrupted | show failed/pending; reinitiate expired slot; no blind retry |
| Offline | no claim of saved server state; in-memory nonsensitive draft only |
| Session revoked | clear transient data; return chooser |

No persistent local evidence, raw deeds, owner names, private coordinates or tokens in shared browser cache. Service worker must exclude restricted routes. Photos may contain EXIF; sanitize public derivatives and review metadata. Quarantine status until scan. Timestamp/accuracy/source explicit; no assumed legal measurement. Offline encrypted queue requires separate device security design and approval. Acceptance T04,T07,T18,UX-Q03/Q09.
