import {
  errorKeyOf, INVITE_EXPIRY_HOURS, INVITE_ROLES,
  type AssetSummary, type Invitation, type InvitationCreated, type Organization, type Representative,
} from "@proptech/api-client";
import { displayName, type MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { DocumentsList } from "../property/DocumentsList";
import { Button, Card, Choice, isNotFound, LoadFailed, Notice, styles, when } from "../ui";
import { useCustomer } from "../useCustomer";

type InviteRole = (typeof INVITE_ROLES)[number];
type Hours = (typeof INVITE_EXPIRY_HOURS)[number];

export function OrganizationScreen({ id }: { id: string }) {
  const { api, status, lang, m } = useCustomer();
  const [org, setOrg] = useState<Organization | null>(null);
  const router = useRouter();
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  const [reps, setReps] = useState<Representative[]>([]);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [role, setRole] = useState<InviteRole>("DELEGATE");
  const [hours, setHours] = useState<Hours>(72);
  const [created, setCreated] = useState<InvitationCreated | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const o = await api.organization(id);
      setOrg(o);
      const [r, i, a] = await Promise.all([api.representatives(id), api.invitations(id), api.assets()]);
      setReps(r); setInvites(i);
      // WP-0142: the company's properties are my assets on which the company holds a relationship (as the web).
      setAssets(a.filter((x) => x.my_relationships.some((rel) => rel.party_id === o.id)));
    } catch (e) { if (isNotFound(e)) setNotFound(true); else setFailed(true); }   // non-members get 404
  }, [api, id]);
  useEffect(() => { if (status === "signedIn") void load(); }, [status, load]);

  const invite = async () => {
    setMessage(null);
    try { setCreated(await api.createInvitation(id, role, hours)); setInvites(await api.invitations(id)); }
    catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  const revoke = async (invitationId: string) => {
    try { await api.revokeInvitation(id, invitationId); } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
    if (created?.id === invitationId) setCreated(null);
    setInvites(await api.invitations(id).catch(() => invites));
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (notFound) return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="org-not-found">{m("notFoundHere")}</Notice></SafeAreaView>;
  if (!org) return <SafeAreaView style={[styles.screen, styles.content]}>
    {failed ? <LoadFailed m={m} onRetry={() => void load()} testID="org-load-error" /> : <Text>{m("loading")}</Text>}</SafeAreaView>;

  const canManage = ["CLAIMED", "VERIFIED"].includes(org.my_mandate.status);   // WP-0126: any live representative, as on the web
  const addr = org.registered_address;
  const name = (u: { name_lo?: string | null; name_en?: string | null }) => displayName(u, lang).text;
  const state = (i: Invitation) => (i.status === "PENDING" && i.expired ? "EXPIRED" : i.status);
  const row = (label: string, value: string, testID?: string) => (
    <View style={{ gap: 2 }}>
      <Text style={styles.small}>{label}</Text>
      <Text testID={testID} style={{ lineHeight: 22 }}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text testID="org-name" style={styles.title} accessibilityRole="header">{org.legal_name_lo}</Text>
          {org.legal_name_en && <Text style={styles.small}>{org.legal_name_en}</Text>}
        </View>
        <Card>
          {row(m("enterpriseForm"), m(`form_${org.enterprise_form}` as MessageKey))}
          {row(m("registrationNumber"), org.registration_number, "org-reg")}
          {row(m("taxId"), org.tax_id ?? "—", "org-tin")}
          {row(m("verificationLevel"), m(`level_${org.verification_level}` as MessageKey), "org-level")}
          {row(m("mandateStatus"), `${m(`role_${org.my_mandate.role}` as MessageKey)} · ${m(`mandate_${org.my_mandate.status}` as MessageKey)}`, "org-mandate")}
          {row(m("registeredAddress"), addr
            ? `${addr.address_line ? `${addr.address_line}, ` : ""}${addr.village ? `${name(addr.village)}, ` : ""}${name(addr.district)}, ${name(addr.province)}`
            : m("noAddress"), "org-address")}
        </Card>

        {org.verification_level === "BASIC" && (
          <Card testID="org-next">
            <Text style={styles.h2}>{m("orgNextSteps")}</Text>
            {(["orgNextDocs", "orgNextAssets", "orgNextInvite"] as const).map((k, n) => (
              <Text key={k} style={{ lineHeight: 22 }}>{n + 1}. {m(k)}</Text>
            ))}
          </Card>
        )}

        <Card testID="org-assets">
          <Text style={styles.h2}>{m("companyAssets")}</Text>
          {assets?.length === 0 && <Text style={styles.small}>{m("noCompanyAssets")}</Text>}
          {assets?.map((a) => (
            <Pressable key={a.id} accessibilityRole="link" testID={`org-asset-${a.asset_code}`} onPress={() => router.push(`/assets/${a.id}`)}>
              <Text style={styles.link}>{a.nickname || a.asset_code} · {m(`atype_${a.asset_type}` as MessageKey)} · {name(a.district)}</Text>
            </Pressable>
          ))}
          <Button testID="add-company-asset" kind="secondary" title={m("addCompanyAsset")} onPress={() => router.push("/assets/new")} />
        </Card>

        <Card testID="reps">
          <Text style={styles.h2}>{m("representatives")}</Text>
          {reps.map((r) => (
            <Text key={r.mandate_id} style={{ lineHeight: 22 }}>
              {r.name_lo}{r.is_me ? ` (${m("you")})` : ""} — {m(`role_${r.role}` as MessageKey)}, {m(`mandate_${r.status}` as MessageKey)}
            </Text>
          ))}
        </Card>

        <Card testID="invitations">
          <Text style={styles.h2}>{m("invitations")}</Text>
          <Text style={styles.small}>{m("invitationsHint")}</Text>
          {!canManage && <Text testID="invite-locked">{m("invitationOnlyVerified")}</Text>}
          {canManage && (
            <>
              <Choice testID="inv-role" label={m("inviteRole")} value={role} onChange={setRole}
                options={INVITE_ROLES.map((r) => ({ value: r, label: m(`role_${r}` as MessageKey) }))} />
              <Choice testID="inv-expiry" label={m("inviteExpiry")} value={hours} onChange={setHours}
                options={INVITE_EXPIRY_HOURS.map((h) => ({ value: h, label: m(`expiry_${h}` as MessageKey) }))} />
              <Button testID="create-invitation" title={m("createInvitation")} onPress={() => void invite()} />
            </>
          )}
          {created && (
            <View style={{ gap: 8, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: "#0b6259", backgroundColor: "#fff0d2" }}
              accessibilityLiveRegion="polite">
              <Text style={styles.label}>{m("codeOnce")}</Text>
              <Text testID="invite-code" selectable style={{ fontFamily: "monospace", fontSize: 24, letterSpacing: 2 }}>{created.code}</Text>
              <Button testID="share-code" kind="secondary" title={m("share")} onPress={() => void Share.share({ message: created.code })} />
              <Text style={styles.small}>{m(`role_${created.role}` as MessageKey)} · {m("expires")} {when(created.expires_at, lang)}</Text>
            </View>
          )}
          {message && <Notice kind={message.kind} testID="invite-message">{m(message.key)}</Notice>}
          {invites.map((i) => (
            <View key={i.id} testID={`invite-${i.code_hint}`} style={{ gap: 6, borderTopWidth: 1, borderTopColor: "#d8e4e0", paddingTop: 8 }}>
              <Text style={{ lineHeight: 22 }}>
                {m("codeEnds")} …{i.code_hint} · {m(`role_${i.role}` as MessageKey)} · {m(`inv_${state(i)}` as MessageKey)}
              </Text>
              <Text style={styles.small}>{m("expires")} {when(i.expires_at, lang)} · {m("invitedBy")} {i.invited_by_name_lo}</Text>
              {canManage && state(i) === "PENDING" && (
                <Button testID={`revoke-${i.code_hint}`} kind="secondary" title={m("revokeInvitation")} onPress={() => void revoke(i.id)} />
              )}
            </View>
          ))}
        </Card>

        <DocumentsList subjectType="PARTY" subjectId={org.id} lang={lang} testID="org-docs"
          types={["ENTERPRISE_REGISTRATION_CERTIFICATE", "TAX_REGISTRATION_CERTIFICATE", "OTHER"]}
          title="companyDocuments" hint="companyDocumentsHint" />
        <DocumentsList subjectType="MANDATE" subjectId={org.my_mandate.id} lang={lang} testID="role-docs"
          types={["AUTHORIZATION_LETTER", "PERSONAL_ID", "OTHER"]}
          title="myRoleDocuments" hint="myRoleDocumentsHint" />
      </ScrollView>
    </SafeAreaView>
  );
}
