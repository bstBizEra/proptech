import { ENTERPRISE_FORMS, errorKeyOf, MANDATE_ROLES, type OrganizationIn, type OrganizationSummary } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, Choice, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

type Form = OrganizationIn["enterprise_form"];
type Role = NonNullable<OrganizationIn["my_role"]>;

export function OrganizationsScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrganizationSummary[] | null>(null);
  const [draft, setDraft] = useState({ legal_name_lo: "", legal_name_en: "", registration_number: "", tax_id: "" });
  const [form, setForm] = useState<Form>("LIMITED_COMPANY");
  const [role, setRole] = useState<Role>("OWNER");
  const [error, setError] = useState<MessageKey | null>(null);

  const load = useCallback(async () => {
    try { setOrgs(await api.organizations()); } catch (e) { setError(errorKeyOf(e)); }
  }, [api]);
  useEffect(() => { if (status === "signedIn") void load(); }, [status, load]);

  const register = async () => {
    setError(null);
    const opt = (v: string) => (v.trim() === "" ? null : v.trim());
    try {
      const org = await api.createOrganization({
        legal_name_lo: draft.legal_name_lo.trim(), legal_name_en: opt(draft.legal_name_en), enterprise_form: form,
        registration_number: draft.registration_number.trim(), tax_id: opt(draft.tax_id), my_role: role,
      });
      router.push(`/organizations/${org.id}`);
    } catch (e) { setError(errorKeyOf(e)); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  const set = (k: keyof typeof draft) => (v: string) => setDraft({ ...draft, [k]: v });

  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("navOrganizations")}</Text>
        <Pressable testID="have-code" accessibilityRole="link" onPress={() => router.push("/invitations/accept")}>
          <Text style={styles.link}>{m("haveCode")}</Text>
        </Pressable>

        {orgs?.length === 0 && <Text testID="no-orgs" style={styles.small}>{m("noOrganizations")}</Text>}
        <View testID="org-list" style={{ gap: 8 }}>
          {orgs?.map((o) => (
            <Pressable key={o.id} testID={`org-${o.id}`} accessibilityRole="button"
              onPress={() => router.push(`/organizations/${o.id}`)} style={styles.card}>
              <Text style={styles.label}>{lang === "lo" ? o.legal_name_lo : o.legal_name_en ?? o.legal_name_lo}</Text>
              <Text style={styles.small}>
                {m(`form_${o.enterprise_form}` as MessageKey)} · {m(`role_${o.my_mandate.role}` as MessageKey)} ·{" "}
                {m(`mandate_${o.my_mandate.status}` as MessageKey)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Card>
          <Text style={styles.h2}>{m("registerCompany")}</Text>
          <Field testID="legal_name_lo" label={`${m("legalNameLo")} *`} value={draft.legal_name_lo} onChangeText={set("legal_name_lo")} />
          <Field testID="legal_name_en" label={m("legalNameEn")} value={draft.legal_name_en} onChangeText={set("legal_name_en")} />
          <View style={{ gap: 4 }}>
            <Text style={styles.label}>{`${m("enterpriseForm")} *`}</Text>
            <View style={styles.input}>
              <Picker testID="enterprise_form" accessibilityLabel={m("enterpriseForm")} selectedValue={form}
                onValueChange={(v) => setForm(v as Form)}>
                {ENTERPRISE_FORMS.map((f) => <Picker.Item key={f} value={f} label={m(`form_${f}` as MessageKey)} />)}
              </Picker>
            </View>
          </View>
          <Field testID="registration_number" label={`${m("registrationNumber")} *`} value={draft.registration_number}
            onChangeText={set("registration_number")} autoCapitalize="characters" />
          <Field testID="tax_id" label={m("taxId")} value={draft.tax_id} onChangeText={set("tax_id")} keyboardType="number-pad" />
          <Choice testID="my_role" label={m("myRole")} value={role} onChange={setRole}
            options={MANDATE_ROLES.map((r) => ({ value: r, label: m(`role_${r}` as MessageKey) }))} />
          <Button testID="register" title={m("registerCompany")} onPress={() => void register()}
            disabled={!draft.legal_name_lo.trim() || !draft.registration_number.trim()} />
          {error && <Notice kind="error" testID="org-error">{m(error)}</Notice>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
