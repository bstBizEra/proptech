import { errorKeyOf, type ValuationShare } from "@proptech/api-client";
import { type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";
import { Share, View } from "react-native";
import { Text } from "../BrandText";

import { WEB_BASE_URL } from "../config";
import { Button, Card, Choice, Field, Notice, styles, when } from "../ui";
import { useCustomer } from "../useCustomer";

const DAYS = [1, 7, 14, 30] as const;

/**
 * WP-0142: the web's share panel (WP-0130) on the phone. The owner makes a read-only link for a lender,
 * sends it through the phone's share sheet, sees its views and revokes it. The link is shown once and
 * opens on the web, with the token in the fragment (#), which browsers send to no server.
 */
export function SharePanel({ evaluationId }: { evaluationId: string }) {
  const { api, lang, m } = useCustomer();
  const [shares, setShares] = useState<ValuationShare[]>([]);
  const [days, setDays] = useState<number>(7);
  const [label, setLabel] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setShares(await api.valuationShares(evaluationId)); } catch (e) { setError(errorKeyOf(e)); }
  }, [api, evaluationId]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.createValuationShare(evaluationId, days, label.trim() || null);
      setCreated(`${WEB_BASE_URL}/shared#${r.token}`);
      setLabel("");
      await load();
    } catch (e) { setError(errorKeyOf(e)); }
    setBusy(false);
  };
  const revoke = async (shareId: string) => {
    try { await api.revokeValuationShare(evaluationId, shareId); } catch (e) { setError(errorKeyOf(e)); }
    await load();
  };
  const state = (s: ValuationShare) => (s.revoked_at ? m("shareRevoked") : s.active ? null : m("shareExpired"));

  return (
    <Card testID="share-panel">
      <Text style={styles.h2}>{m("shareTitle")}</Text>
      <Text style={styles.small}>{m("shareLinkHint")}</Text>
      <Choice testID="share-days" label={m("shareDays")} value={days} onChange={setDays}
        options={DAYS.map((d) => ({ value: d, label: `${d} ${m("days")}` }))} />
      <Field testID="share-label" label={m("shareLabel")} value={label} onChangeText={setLabel} maxLength={80} />
      <Button testID="share-create" title={m("shareCreate")} disabled={busy} onPress={() => void create()} />
      {error && <Notice kind="error" testID="share-error">{m(error)}</Notice>}
      {created && (
        <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
          <Text style={styles.label}>{m("shareCreated")}</Text>
          <Text testID="share-url" selectable style={{ fontFamily: "monospace" }}>{created}</Text>
          <Button testID="share-send" kind="secondary" title={m("share")} onPress={() => void Share.share({ message: created })} />
        </View>
      )}
      {shares.length === 0 ? <Text style={styles.small}>{m("shareNone")}</Text> : shares.map((s) => (
        <View key={s.id} testID={`share-${s.id}`} style={{ gap: 6, borderTopWidth: 1, borderTopColor: "#d8e4e0", paddingTop: 8 }}>
          <Text style={{ lineHeight: 22 }}>
            {s.label ?? m("shareLink")} · {m("shareExpires")} {when(s.expires_at, lang)} · {m("shareViews")}: {s.view_count}
            {state(s) ? ` · ${state(s)}` : ""}
          </Text>
          {s.active && <Button testID={`share-revoke-${s.id}`} kind="secondary" title={m("shareRevoke")} onPress={() => void revoke(s.id)} />}
        </View>
      ))}
    </Card>
  );
}
