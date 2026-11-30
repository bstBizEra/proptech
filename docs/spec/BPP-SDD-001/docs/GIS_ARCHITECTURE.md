# 14 — GIS and spatial architecture

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Spatial model
PostGIS geometry(Point,4326) for pins and POIs; geometry(MultiPolygon,4326) for parcel boundaries. GeoJSON longitude/latitude; validate SRID, nonempty shape, coordinate bounds, polygon validity and vertex limit (proposed 5,000; tune at G0). Normalize Polygon to MultiPolygon explicitly; do not silently repair self-intersections. Preserve original source, capture date, accuracy, method and versions. Declared legal/document area distinct from computed area. Compute area in square metres with `ST_Area(boundary::geography)`; proximity in metres with `ST_DWithin(point::geography, ST_SetSRID(ST_MakePoint(:lon,:lat),4326)::geography,:radius_m)`. GiST index on geography expression; include tenant and scope in query before returning counts/results. Use parameterized values; limit radius and results.

## Reference directory and POIs
Province → district → village; versioned code, names in Lao/English, source and effective dates. Validate parent kind, cycles, overlapping effective intervals in application (not fully enforced in baseline SQL). Administrative offices are sourced reference points with verification date; manual POI private by default, publication candidate not public until policy approval. Exact private geometry never used in shared map layer without explicit policy. Public precision options village centroid/generalized grid or approved exact pin; coarse location also reviewed for reidentification. No legal boundary claim based on user-drawn map.

## UX and future integration
MapLibre proposed; map tile/imagery provider license unresolved. Manual pin/polygon, location permission, offline draft without sensitive evidence in shared cache, source labels, area discrepancy warning. Phase 2 comparable radius and road accessibility; Phase 4 licensed POI enrichment and market heatmaps; Phase 5 flood/elevation features subject to data quality and rights. Road-network distance differs from straight-line; do not infer travel time. Acceptance: wrong SRID, invalid polygon, axis swap, missing accuracy, area discrepancy, private POI isolation, historical geometry version and permission-filtered map tiles.
