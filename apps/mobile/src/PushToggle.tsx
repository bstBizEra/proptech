import { useEffect, useState } from "react";
import { View } from "react-native";
import { Text } from "./BrandText";

import { disablePush, enablePush, pushState, type PushState } from "./push";
import { Check, Notice, styles } from "./ui";
import { useCustomer } from "./useCustomer";

const NOTE = { DENIED: "pushDenied", NOT_CONFIGURED: "pushUnavailable", ERROR: "networkError" } as const;

/** "Notify me on this phone" on the account screen (WP-0026). */
export function PushToggle() {
  const { api, m } = useCustomer();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushState().then(setState); }, []);
  if (!state) return null;
  const change = async (on: boolean) => {
    setBusy(true);
    setState(on ? await enablePush(api) : await disablePush(api));
    setBusy(false);
  };
  return (
    <View testID="push-toggle" style={{ gap: 4 }}>
      {state === "NOT_CONFIGURED"
        ? <Text style={styles.small}>{m("pushUnavailable")}</Text>
        : <Check testID="push-on" label={m("pushOnThisPhone")} checked={state === "ON"} onChange={(v) => { if (!busy) void change(v); }} />}
      {state !== "NOT_CONFIGURED" && <Text style={styles.small}>{m("pushPrivacy")}</Text>}
      {(state === "DENIED" || state === "ERROR") && <Notice kind="error" testID="push-message">{m(NOTE[state])}</Notice>}
    </View>
  );
}
