# 10 — GIS map and POI workspace

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX07 / UX14
Desktop split: left layer/filter panel, central MapLibre canvas, right selected feature inspector. Mobile full map with bottom sheet and list alternative. Tools: locate (explicit permission), manual pin, draw polygon, edit vertices, undo local change, clear draft, save version. Coordinates longitude/latitude WGS84; numeric entry alternative; invalid shapes rejected, no silent repair. Polygon normalized to MultiPolygon server-side. Proposed vertex cap 5,000. Show declared area and computed area separately; discrepancy warning threshold pending business approval.

| Layer | Default | Access |
|---|---|---|
| Parcel geometry | selected property only | property.read; exact geometry field policy |
| Manual POI | private | scope; poi.edit to add |
| Administrative offices | off until enabled | reference.read; source/date label |
| Shared public POI | optional | approved publication/licensed reference only |

POI editor: category, name, coordinates, source, captured date, precision, private default. Public candidate is not published automatically. Radius query returns scoped results, metres; do not imply road distance/travel time. Office links show source and verification; user-marked locations not official. Tile licensing and provider selection unresolved. Tile fail: list and numeric coordinates available. No third-party precise property coordinate transmission without reviewed policy. Acceptance T04,T13,S22,UX-Q07/Q09.
