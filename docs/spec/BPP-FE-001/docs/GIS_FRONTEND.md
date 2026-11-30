# FE-12 — GIS frontend

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Map architecture
MapLibre GL JS candidate, lazy-loaded client-only after approved tile provider; no private coordinates sent to analytics or unapproved geocoder. WGS84 GeoJSON longitude, latitude order; allow Point and MultiPolygon as defined by rc.3, validate coordinate bounds and ring closure; server PostGIS validates topology, area and consistency. Display declared area separately from computed area and preserve provenance. Explicit user action for geolocation, record accuracy/time when supported by contract; permission refusal offers manual pin. No offline persistence; do not auto-upload location.

## Interactions
Read GAP_21; edit SDD_10 with current geometry version; initial create precondition unresolved, block save until approved. POI search SDD_13 scoped; create SDD_14, edit/archive GAP_22/23 only on grant. Directory SDD_11/12 source/date; manual pins private default. Search uses bounded radius and server limits; no leaked counts; abort on viewport/tenant change. Map attribution, licensing and tile privacy require G0 review. Accessible coordinate fields and list alternative, keyboard pan/zoom controls, textual errors.

## Acceptance FE-A12
Test swapped/out-of-range coordinates, invalid ring, stale version, denied geolocation, foreign POI, tile failure, keyboard-only editing, switch mid-query; no external request includes private coordinates unless authorized.
