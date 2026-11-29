import { errorKeyOf, type CustomerApi, type DeedOcrResult } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "../BrandText";

import { capture, CaptureError, type Captured, type Source } from "../capture";
import { Button, Card, Notice, styles } from "../ui";

/**
 * Deed photo or PDF during registration (WP-0051): camera, photo library or file, read by the
 * self-hosted Lao OCR. Suggestions go to `onRead`; the parent keeps the file and attaches it to the
 * new asset's deed after registration. Nothing is stored at this step.
 */
export function DeedScan({ api, m, file, onFile, onRead }: {
  api: CustomerApi; m: (k: MessageKey) => string; file: Captured | null;
  onFile: (f: Captured | null) => void; onRead: (r: DeedOcrResult) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; key: MessageKey } | null>(null);

  const read = async (source: Source) => {
    setNotice(null);
    setBusy(true);
    try {
      const got = await capture(source);
      if (!got) return;                                      // cancelled
      onFile(got);
      const r = await api.readDeed(got.bytes);
      onRead(r);
      setNotice(Object.keys(r.fields).length + r.people.length ? { kind: "ok", key: "deedScanDone" } : { kind: "error", key: "deedScanNothing" });
    } catch (e) {
      const key: MessageKey = e instanceof CaptureError ? (e.reason === "PERMISSION" ? "cameraDenied" : "errFileTooLarge") : errorKeyOf(e);
      setNotice({ kind: "error", key });
    } finally { setBusy(false); }
  };

  return (
    <Card testID="deed-scan">
      <Text style={styles.h2}>{m("deedScanTitle")}</Text>
      <Text style={styles.small}>{m("deedScanHint")}</Text>
      {busy ? <Text testID="deed-scanning">{m("deedScanning")}</Text> : (
        <View style={styles.wrap}>
          <Button testID="deed-scan-camera" kind="secondary" title={m("takePhoto")} onPress={() => void read("camera")} />
          <Button testID="deed-scan-library" kind="secondary" title={m("choosePhoto")} onPress={() => void read("library")} />
          <Button testID="deed-scan-file" kind="secondary" title={m("chooseFile")} onPress={() => void read("file")} />
        </View>
      )}
      {file && !busy && (
        <View style={{ gap: 4 }}>
          <Text testID="deed-scan-name" style={styles.small}>{m("deedScanFile")}: {file.name}</Text>
          <Button testID="deed-scan-remove" kind="secondary" title={m("deedScanRemove")} onPress={() => { onFile(null); setNotice(null); }} />
        </View>
      )}
      {notice && <Notice kind={notice.kind} testID="deed-scan-result">{m(notice.key)}</Notice>}
    </Card>
  );
}
