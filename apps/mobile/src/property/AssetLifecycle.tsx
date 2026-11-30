import { errorKeyOf, type AssetDetail } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "../BrandText";

import { Button, colors, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** WP-0075, as the web card (WP-0062): archive an asset (kept with its history, read-only) or restore it. */
export function AssetLifecycle({ asset, onChanged, onReload, canChange }: {
  asset: AssetDetail; onChanged: (a: AssetDetail) => void; onReload: () => void;
  /** Owners only: others see the archived banner without the Restore button. */
  canChange: boolean;
}) {
  const { api, m } = useCustomer();
  const archived = asset.status === "ARCHIVED";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const a = await (archived ? api.restoreAsset : api.archiveAsset)(asset.id, reason.trim(), asset.record_version);
      setOpen(false); setReason(""); onChanged(a);
    } catch (e) { setError(errorKeyOf(e)); }
    finally { setBusy(false); }
  };

  return (
    <View testID="asset-lifecycle" style={[styles.card, archived && { backgroundColor: colors.warn }]}>
      <Text style={styles.h2} accessibilityRole="header">{m(archived ? "assetArchivedTitle" : "assetLifecycleTitle")}</Text>
      <Text testID="lifecycle-hint" style={styles.small}>{m(archived ? "assetArchivedHint" : "archiveHint")}</Text>
      {!open && canChange && (
        <Button testID={archived ? "restore-asset" : "archive-asset"} kind="secondary" title={m(archived ? "restoreAsset" : "archiveAsset")}
          onPress={() => setOpen(true)} />
      )}
      {open && (
        <>
          <Field testID="lifecycle-reason" label={`${m(archived ? "restoreReason" : "archiveReason")} *`} value={reason}
            onChangeText={setReason} maxLength={500} multiline />
          {error && <Notice kind="error" testID="lifecycle-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <Button testID="lifecycle-reload" kind="secondary" title={m("loadLatest")}
              onPress={() => { setOpen(false); setError(null); onReload(); }} />
          )}
          <Button testID="confirm-lifecycle" title={m(archived ? "restoreAsset" : "archiveAsset")} disabled={busy || !reason.trim()}
            onPress={() => void submit()} />
          <Button kind="secondary" testID="cancel-lifecycle" title={m("cancel")} onPress={() => { setOpen(false); setError(null); }} />
        </>
      )}
    </View>
  );
}
