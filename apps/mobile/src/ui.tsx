/** Small shared building blocks for the signed-in screens (same look as AccountScreen). */

import { ApiError, dateBoxValue, formatDateTime, isoToDmy, maskDmy, parseDmy } from "@proptech/api-client";
import type { Lang } from "@proptech/i18n";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { LAO_REGULAR, Text } from "./BrandText";

/** BizProp+ palette (DESIGN.md): Teal Green, hairline, muted, input edge at 3:1, washes, Stone ground. */
export const colors = { brand: "#0b6259", line: "#d8e4e0", control: "#829690", muted: "#4e6267", warn: "#fff0d2", ok: "#e3f3eb", bg: "#f4f7f6" };

/** Press feedback, as on the web: a slight scale-down while the finger is down. */
const pressed = { transform: [{ scale: 0.97 }] };

/** Event time as dd/mm/yyyy HH:mm in both languages (WP-0051). `lang` stays for call-site compatibility. */
export const when = (iso: string, _lang?: Lang) => formatDateTime(iso);

/** A checkbox row (accessible). */
export function Check({ label, checked, onChange, testID }: { label: string; checked: boolean; onChange: (v: boolean) => void; testID: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)}
      style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6 }}>
      <View style={{ width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: colors.brand,
        backgroundColor: checked ? colors.brand : "#fff", alignItems: "center", justifyContent: "center" }}>
        {checked && <Text style={{ color: "#fff", fontWeight: "700" }}>✓</Text>}
      </View>
      <Text style={{ flex: 1, lineHeight: 22 }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, testID }: { children: ReactNode; testID?: string }) {
  return <View testID={testID} style={styles.card}>{children}</View>;
}

export function Field({ label, testID, ...input }: { label: string; testID: string } & TextInputProps) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput testID={testID} accessibilityLabel={label} style={styles.input} placeholderTextColor={colors.muted} {...input} />
    </View>
  );
}

/**
 * A dd/mm/yyyy date box (WP-0051); the value stays ISO (YYYY-MM-DD). `onChange` gets the ISO date,
 * or "" while the box is empty or not a real date, and `invalidText` shows under it then.
 */
export function DateField({ label, testID, value, onChange, invalidText }: {
  label: string; testID: string; value: string; onChange: (iso: string) => void; invalidText: string;
}) {
  const [text, setText] = useState(() => isoToDmy(value));
  useEffect(() => {
    if (dateBoxValue(text) !== value) setText(isoToDmy(value) || value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the outside value
  }, [value]);
  // Invalid text is handed on as typed, so the API refuses the save instead of storing a blank (WP-0058).
  const invalid = text.trim() !== "" && parseDmy(text) === null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput testID={testID} accessibilityLabel={label} style={styles.input} placeholderTextColor={colors.muted}
        placeholder="dd/mm/yyyy" keyboardType="number-pad" maxLength={10} value={text}
        onChangeText={(v) => { const next = maskDmy(v); setText(next); onChange(dateBoxValue(next)); }} />
      {invalid && <Text testID={`${testID}-error`} accessibilityRole="alert" style={styles.small}>{invalidText}</Text>}
    </View>
  );
}

export function Button({ title, onPress, testID, kind = "primary", disabled = false }: {
  title: string; onPress: () => void; testID: string; kind?: "primary" | "secondary"; disabled?: boolean;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed: down }) => [kind === "primary" ? styles.primary : styles.secondary, disabled && { opacity: 0.4 }, down && pressed]}>
      <Text style={kind === "primary" ? styles.primaryText : styles.secondaryText}>{title}</Text>
    </Pressable>
  );
}

/** Single choice from a short list, as a row of chips (accessible radio group). */
export function Choice<T extends string | number>({ label, options, value, onChange, testID }: {
  label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; testID: string;
}) {
  return (
    <View style={{ gap: 4 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.wrap}>
        {options.map((o) => (
          <Pressable key={String(o.value)} testID={`${testID}-${o.value}`} accessibilityRole="radio"
            accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)}
            style={({ pressed: down }) => [styles.chip, o.value === value && styles.chipOn, down && pressed]}>
            <Text style={o.value === value ? styles.primaryText : undefined}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Notice({ kind, children, testID }: { kind: "error" | "ok"; children: ReactNode; testID?: string }) {
  return (
    <Text testID={testID} accessibilityRole={kind === "error" ? "alert" : "text"} accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: kind === "error" ? colors.warn : colors.ok }]}>{children}</Text>
  );
}

/** A load that failed for a reason other than "not found": say so and offer a retry (WP-0142, as the web). */
export function LoadFailed({ m, onRetry, testID }: { m: (k: "loadFailed" | "retry") => string; onRetry: () => void; testID: string }) {
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <Notice kind="error">{m("loadFailed")}</Notice>
      <Button title={m("retry")} kind="secondary" onPress={onRetry} testID={`${testID}-retry`} />
    </View>
  );
}

/** 404 and 403 both mean "not found, or not yours" (the API answers the same); anything else is retryable. */
export const isNotFound = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 403);

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600", lineHeight: 34 },
  h2: { fontSize: 17, fontWeight: "600", lineHeight: 28 },
  card: { backgroundColor: "#ffffff", borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  label: { fontWeight: "600", lineHeight: 24 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  input: { fontFamily: LAO_REGULAR, borderWidth: 1, borderColor: colors.control, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, backgroundColor: "#fff" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  primary: { backgroundColor: colors.brand, borderRadius: 6, paddingVertical: 12, alignItems: "center" },
  primaryText: { color: "#ffffff", fontWeight: "600" },
  secondary: { borderWidth: 1, borderColor: colors.brand, borderRadius: 6, paddingVertical: 12, alignItems: "center" },
  secondaryText: { color: colors.brand, fontWeight: "600" },
  notice: { padding: 10, borderRadius: 6, lineHeight: 22 },
  link: { color: colors.brand, textDecorationLine: "underline", paddingVertical: 6 },
});
