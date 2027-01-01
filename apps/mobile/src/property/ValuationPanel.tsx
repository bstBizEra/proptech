import { criteriaFromSiteFacts, errorKeyOf, money, submitKeys, type EvaluationSummary, type SiteFacts, type ValuationEligibility } from "@proptech/api-client";
import { type Lang, type MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "../BrandText";

import { Button, Card, Choice, Notice, styles, when } from "../ui";
import { useCustomer } from "../useCustomer";

/**
 * Indicative valuation on an asset (VS-2, FR-VAL), same rules as the web panel: what is still
 * missing before one can be calculated, the six site questions, and earlier results (never overwritten).
 */
/** `readOnly`: history only, no new request (WP-0075: an archived asset is not valued). */
export function ValuationPanel({ assetId, lang, readOnly = false, siteFacts }: {
  assetId: string; lang: Lang; readOnly?: boolean; siteFacts?: SiteFacts }) {
  const { api, m } = useCustomer();
  const router = useRouter();
  const [elig, setElig] = useState<ValuationEligibility | null>(null);
  const [history, setHistory] = useState<EvaluationSummary[]>([]);
  const [party, setParty] = useState("");
  // WP-0154, as the web panel: answers already given as site facts start filled in, marked, and stay editable.
  const [fromFacts] = useState(() => criteriaFromSiteFacts(siteFacts));
  const [answers, setAnswers] = useState<Record<string, string>>(fromFacts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const keys = useRef(submitKeys()).current;   // WP-0100: a retried request cannot start a second valuation

  const load = useCallback(async () => {
    const [e, h] = await Promise.allSettled([api.valuationEligibility(assetId), api.valuations(assetId)]);
    if (e.status === "fulfilled") { setElig(e.value); setParty((p) => p || e.value.eligible_parties[0]?.party_id || ""); }
    setHistory(h.status === "fulfilled" ? h.value : []);
  }, [api, assetId]);
  useEffect(() => { void load(); }, [load]);

  if (!elig) return null;
  const codes = Object.keys(elig.criteria);
  const complete = codes.every((c) => answers[c]);
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const body = { party_id: party, criteria: answers };
      const v = await api.requestValuation(assetId, body, keys.keyFor(body));
      keys.succeeded();
      router.push(`/valuations/${v.id}`);
    } catch (e) { setError(errorKeyOf(e)); }
    finally { setBusy(false); }
  };

  return (
    <Card testID="valuation-panel">
      <Text style={styles.h2} accessibilityRole="header">{m("valuationTitle")}</Text>
      <Text style={styles.small} testID="valuation-disclaimer">{elig.disclaimer[lang]}</Text>

      {readOnly ? null : elig.eligible_parties.length === 0 ? (
        <View testID="valuation-blocked" style={{ gap: 4 }}>
          <Text>{m("valuationNeeds")}</Text>
          {[...new Set(elig.blocked_parties.flatMap((p) => p.missing))].map((x) => (
            <Text key={x} testID={`missing-${x}`} style={{ lineHeight: 22 }}>• {m(`miss_${x}` as MessageKey)}</Text>
          ))}
        </View>
      ) : (
        <>
          {elig.eligible_parties.length > 1 && (
            <Choice testID="val-party" label={m("valuationFor")} value={party} onChange={setParty}
              options={elig.eligible_parties.map((p) => ({ value: p.party_id, label: `${p.party_name_lo} — ${m(`arole_${p.role}` as MessageKey)}` }))} />
          )}
          <View>
            <Text style={styles.label}>{m("criteriaTitle")}</Text>
            <Text style={styles.small}>{m("criteriaHint")}</Text>
          </View>
          {codes.map((c) => (
            <View key={c}>
              <Choice testID={`crit-${c}`} label={`${m(`crit_${c}` as MessageKey)} *`} value={answers[c] ?? ""}
                onChange={(l) => setAnswers({ ...answers, [c]: l })}
                options={elig.criteria[c]!.map((l) => ({ value: l, label: m(`lvl_${c}_${l}` as MessageKey) }))} />
              {answers[c] && answers[c] === fromFacts[c] && <Text testID={`crit-${c}-from-facts`} style={styles.small}>{m("fromSiteFacts")}</Text>}
            </View>
          ))}
          {error && <Notice kind="error" testID="valuation-error">{m(error)}</Notice>}
          <Button testID="request-valuation" title={m("requestValuation")} disabled={!complete || !party || busy} onPress={() => void submit()} />
        </>
      )}

      {history.length > 0 && (
        <View testID="valuation-history" style={{ gap: 4 }}>
          <Text style={styles.label}>{m("valuationHistory")}</Text>
          {history.map((v) => (
            <Pressable key={v.id} testID={`valuation-${v.evaluation_no}`} accessibilityRole="link" onPress={() => router.push(`/valuations/${v.id}`)}>
              <Text style={{ lineHeight: 22 }}>
                <Text style={styles.link}>{v.evaluation_no}</Text> · {when(v.created_at, lang)} ·{" "}
                {v.outcome === "ISSUED" ? `${money(v.indicative_value, v.currency)} (${m(`conf_${v.confidence}` as MessageKey)})`
                  : m(`outcome_${v.outcome}` as MessageKey)}
                {v.evaluation_type === "PROFESSIONAL_REVIEW" ? ` · ${m("type_PROFESSIONAL_REVIEW")}` : ""}
                {v.superseded ? ` · ${m("superseded")}` : ""}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}
