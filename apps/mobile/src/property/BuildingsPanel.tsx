import {
  BUILDING_CONDITIONS, BUILDING_NUMBERS, BUILDING_TYPES, buildingDraft, buildingPayload, emptyBuilding, errorKeyOf, submitKeys,
  type Building, type BuildingDraft, type BuildingKey,
} from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Text } from "../BrandText";

import { Button, Card, Choice, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** WP-0084, as the web panel: the asset's buildings; unknown values left empty; removal keeps history. */
export function BuildingsPanel({ assetId, readOnly }: { assetId: string; readOnly: boolean }) {
  const { api, m } = useCustomer();
  const [list, setList] = useState<Building[] | null>(null);
  const [failed, setFailed] = useState<MessageKey | null>(null);
  const [editing, setEditing] = useState<Building | "new" | null>(null);
  const [removing, setRemoving] = useState<Building | null>(null);
  const [draft, setDraft] = useState<BuildingDraft>(emptyBuilding);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const keys = useRef(submitKeys()).current;   // WP-0100: a retried "add" cannot add the building twice

  const load = useCallback(async () => {
    try { setList(await api.buildings(assetId)); setFailed(null); } catch (e) { setFailed(errorKeyOf(e)); }
  }, [api, assetId]);
  useEffect(() => { void load(); }, [load]);

  const close = () => { setEditing(null); setRemoving(null); setError(null); setReason(""); };
  // A conflict means the list is stale: reload it and close the form, so the next try uses the latest version.
  const run = async (call: () => Promise<unknown>) => {
    setBusy(true); setError(null); setNotice(null);
    try { await call(); close(); await load(); }
    catch (e) {
      const key = errorKeyOf(e);
      if (key === "errVersionConflict") { close(); setNotice(key); await load(); } else setError(key);
    } finally { setBusy(false); }
  };
  const save = () => run(() => editing === "new"
    ? api.addBuilding(assetId, buildingPayload(draft), keys.keyFor(buildingPayload(draft))).then((b) => { keys.succeeded(); return b; })
    : api.saveBuilding(assetId, (editing as Building).id, buildingPayload(draft), (editing as Building).record_version));
  const remove = () => run(() => api.removeBuilding(assetId, removing!.id, reason.trim(), removing!.record_version));

  const fmt = (v: unknown) => v === null || v === undefined ? m("notKnown") : Number(v).toLocaleString();
  const set = (k: BuildingKey, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const label = (k: BuildingKey) => m(`bld_${k}` as MessageKey);

  return (
    <Card testID="buildings">
      <Text style={styles.h2} accessibilityRole="header">{m("buildingsTitle")}</Text>
      {failed && (
        <>
          <Notice kind="error" testID="buildings-load-error">{m(failed)}</Notice>
          <Button testID="buildings-retry" kind="secondary" title={m("retry")} onPress={() => void load()} />
        </>
      )}
      {notice && <Notice kind="error" testID="buildings-notice">{m(notice)}</Notice>}
      {list?.length === 0 && !editing && <Text testID="no-buildings" style={styles.small}>{m("noBuildings")}</Text>}

      {!editing && list?.map((b) => (
        <View key={b.id} testID={`building-${b.id}`} style={{ gap: 4, borderTopWidth: 1, borderTopColor: "#d8e4e0", paddingTop: 8 }}>
          <Text style={styles.label}>{m(`btype_${b.building_type}` as MessageKey)}{b.name ? ` · ${b.name}` : ""}</Text>
          <Text style={styles.small}>
            {label("floor_count")}: {fmt(b.floor_count)} · {label("gross_floor_area_sqm")}: {fmt(b.gross_floor_area_sqm)} ·{" "}
            {label("construction_year")}: {b.construction_year ?? m("notKnown")} ·{" "}
            {label("condition")}: {b.condition ? m(`bcond_${b.condition}` as MessageKey) : m("notKnown")}
          </Text>
          {!readOnly && !removing && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button testID={`edit-building-${b.id}`} kind="secondary" title={m("edit")}
                onPress={() => { setDraft(buildingDraft(b)); setEditing(b); }} />
              <Button testID={`remove-building-${b.id}`} kind="secondary" title={m("removeBuilding")} onPress={() => setRemoving(b)} />
            </View>
          )}
        </View>
      ))}

      {removing && (
        <>
          <Field testID="building-remove-reason" label={`${m("removeBuildingReason")} *`} value={reason} onChangeText={setReason}
            maxLength={500} multiline />
          {error && <Notice kind="error" testID="buildings-error">{m(error)}</Notice>}
          <Button testID="confirm-remove-building" title={m("removeBuilding")} disabled={busy || !reason.trim()} onPress={() => void remove()} />
          <Button testID="cancel-remove-building" kind="secondary" title={m("cancel")} onPress={close} />
        </>
      )}

      {editing && (
        <>
          <Text style={styles.small}>{m("buildingsHint")}</Text>
          <Choice testID="bld-type" label={`${label("building_type")} *`} value={draft.building_type} onChange={(v) => set("building_type", v)}
            options={BUILDING_TYPES.map((t) => ({ value: t, label: m(`btype_${t}` as MessageKey) }))} />
          <Field testID="bld-name" label={label("name")} value={draft.name} maxLength={120} onChangeText={(v) => set("name", v)} />
          <Choice testID="bld-condition" label={label("condition")} value={draft.condition} onChange={(v) => set("condition", v)}
            options={[{ value: "", label: m("notKnown") }, ...BUILDING_CONDITIONS.map((c) => ({ value: c, label: m(`bcond_${c}` as MessageKey) }))]} />
          {BUILDING_NUMBERS.map((k) => (
            <Field key={k} testID={`bld-${k}`} label={label(k)} value={draft[k]} onChangeText={(v) => set(k, v)}
              keyboardType={k.endsWith("_sqm") || k === "completion_percent" ? "decimal-pad" : "number-pad"} />
          ))}
          {error && <Notice kind="error" testID="buildings-error">{m(error)}</Notice>}
          <Button testID="save-building" title={m("save")} disabled={busy} onPress={() => void save()} />
          <Button testID="cancel-building" kind="secondary" title={m("cancel")} onPress={close} />
        </>
      )}
      {!readOnly && !editing && !removing && (
        <Button testID="add-building" kind="secondary" title={m("addBuilding")} onPress={() => { setDraft(emptyBuilding()); setEditing("new"); }} />
      )}
    </Card>
  );
}
