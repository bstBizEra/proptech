import { ASSET_ROLES, errorKeyOf, ltdDigits, type ClaimRequest } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { DocumentsList } from "./DocumentsList";
import { Button, Card, Choice, Field, LoadFailed, Notice, styles, when } from "../ui";
import { useCustomer } from "../useCustomer";
import { useHolders } from "./useHolders";

type Role = (typeof ASSET_ROLES)[number];
// Requests are mostly co-owners, spouses and heirs: offer those first.
const ROLES: readonly Role[] = ["CO_OWNER", "SPOUSE", ...ASSET_ROLES.filter((r) => r !== "CO_OWNER" && r !== "SPOUSE")];

/**
 * Requests to be linked to an asset that is already registered (FR-AST-02 claim path).
 * While a request is open the requester sees only their own request — nothing of the asset.
 */
export function AssetRequestsScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const { holders, failed: holdersFailed, retry: retryHolders } = useHolders(api, status === "signedIn", m("myself"));
  const [requests, setRequests] = useState<ClaimRequest[] | null>(null);
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<Role>("CO_OWNER");
  const [ltd, setLtd] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    try { setRequests(await api.assetRequests()); } catch (e) { setRequests([]); setMessage({ kind: "error", key: errorKeyOf(e) }); }
  }, [api]);
  useEffect(() => { if (status === "signedIn") void load(); }, [status, load]);
  useEffect(() => { if (holders?.length && !holder) setHolder(holders[0]!.id); }, [holders, holder]);

  const send = async () => {
    setMessage(null);
    try { await api.requestLink({ ltd_number: ltd, holder_party_id: holder, my_role: role }); setLtd(""); setMessage({ kind: "ok", key: "saved" }); }
    catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
    await load();
  };
  const withdraw = async (id: string) => {
    try { await api.withdrawRequest(id); } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
    await load();
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("requestsTitle")}</Text>
        {holdersFailed && <LoadFailed m={m} onRetry={retryHolders} testID="holders-load-error" />}
        <Text style={styles.small}>{m("requestsHint")}</Text>
        {message && <Notice kind={message.kind} testID="request-message">{m(message.key)}</Notice>}

        <Card testID="new-request">
          <Text style={styles.h2}>{m("newRequest")}</Text>
          <Field testID="req-ltd" label={`${m("ltdNumber")} *`} placeholder={m("ltdHint")} keyboardType="number-pad" value={ltd} onChangeText={setLtd} />
          {holders && holders.length > 0 && (
            <Choice testID="req-holder" label={m("holder")} value={holder} onChange={setHolder}
              options={holders.map((h) => ({ value: h.id, label: h.label }))} />
          )}
          {holders?.length === 0 && <Notice kind="error">{m("errNeedProfile")}</Notice>}
          <Choice testID="req-role" label={m("myRoleOnAsset")} value={role} onChange={setRole}
            options={ROLES.map((r) => ({ value: r, label: m(`arole_${r}` as MessageKey) }))} />
          <Button testID="send-request" title={m("sendRequest")} disabled={ltdDigits(ltd).length !== 15 || !holder} onPress={() => void send()} />
        </Card>

        {requests?.length === 0 && <Text testID="no-requests" style={styles.small}>{m("noRequests")}</Text>}
        <View testID="request-list" style={{ gap: 12 }}>
          {requests?.map((q) => (
            <View key={q.id} style={{ gap: 8 }} testID={`request-${ltdDigits(q.ltd_display)}`}>
              <Card>
                <Text style={styles.label}>{m("ltdNumber")} {q.ltd_display}</Text>
                <Text>{q.party_name_lo} — {m(`arole_${q.role}` as MessageKey)}</Text>
                <Text testID="request-status" style={styles.label}>{m(`req_${q.status}` as MessageKey)}</Text>
                <Text style={styles.small}>{when(q.created_at, lang)}</Text>
                {q.status === "REQUESTED" && <Button testID="withdraw" kind="secondary" title={m("withdraw")} onPress={() => void withdraw(q.id)} />}
                {q.asset_id && <Button testID="open-asset" title={m("openAsset")} onPress={() => router.push(`/assets/${q.asset_id}`)} />}
              </Card>
              {q.status === "REQUESTED" && (
                <DocumentsList subjectType="ASSET_RELATIONSHIP" subjectId={q.id} lang={lang} testID={`req-docs-${ltdDigits(q.ltd_display)}`}
                  title="requestEvidence" hint="requestEvidenceHint"
                  types={["LAND_TITLE_DEED", "PERSONAL_ID", "AUTHORIZATION_LETTER", "OTHER"]} />
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
