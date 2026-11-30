-- Proposed smoke probe; disposable cluster only; run after baseline as migration owner.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO iam.tenants(id,kind,name) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','personal','Synthetic A'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','enterprise','Synthetic B');
INSERT INTO property.records(tenant_id,id,name,kind) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','A parcel','residential'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','B parcel','residential');
SET LOCAL ROLE bpp_runtime;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM property.records) THEN RAISE EXCEPTION 'Missing context leaked rows'; END IF;
END $$;
SELECT set_config('bpp.tenant_id','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM property.records) <> 1 THEN RAISE EXCEPTION 'Tenant A visibility failed'; END IF;
 IF EXISTS (SELECT 1 FROM property.records WHERE name='B parcel') THEN RAISE EXCEPTION 'Tenant B leaked'; END IF;
 BEGIN
 INSERT INTO property.records(tenant_id,name,kind) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Forbidden','residential');
 RAISE EXCEPTION 'Cross-tenant insert succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 INSERT INTO property.buildings(tenant_id,property_id,kind) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','house');
 RAISE EXCEPTION 'Cross-tenant FK succeeded';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
