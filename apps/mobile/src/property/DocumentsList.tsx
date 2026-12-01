import { errorKeyOf, submitKeys, type DocumentSubject, type DocumentType, type StoredDocument } from "@proptech/api-client";
import type { Lang, MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { Text } from "../BrandText";

import { capture, CaptureError, type Source } from "../capture";
import { Button, Card, Choice, Notice, styles, when } from "../ui";
import { useCustomer } from "../useCustomer";

/**
 * Documents on a subject that I may see, opened through a 60-second signed URL. With `types`,
 * the person can also add one: take a photo, choose a photo, or choose a PDF/image file (WP-0024).
 * The API decides what the file is, strips image location metadata, scans it and enforces who may
 * attach what — the buttons here are a convenience, not the control.
 */
export function DocumentsList({ subjectType, subjectId, title, hint, lang, testID, types }: {
  subjectType: DocumentSubject; subjectId: string; title: MessageKey; hint: MessageKey; lang: Lang; testID: string;
  types?: readonly DocumentType[];
}) {
  const { api, m } = useCustomer();
  const [docs, setDocs] = useState<StoredDocument[] | null>(null);
  const [docType, setDocType] = useState<DocumentType | undefined>(types?.[0]);
  const [busy, setBusy] = useState(false);
  const keys = useRef(submitKeys()).current;   // WP-0100: sending the same file again after an error is not stored twice
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const load = useCallback(() => api.documents(subjectType, subjectId).then(setDocs)
    .catch((e: unknown) => { setDocs([]); setMessage({ kind: "error", key: errorKeyOf(e) }); }), [api, subjectType, subjectId]);
  useEffect(() => { void load(); }, [load]);

  const open = async (d: StoredDocument) => {
    setMessage(null);
    try { await Linking.openURL((await api.documentUrl(d.id)).url); } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  const add = async (source: Source) => {
    if (!docType) return;
    setMessage(null);
    setBusy(true);
    try {
      const got = await capture(source);
      if (!got) return;                                      // cancelled: nothing to say
      await api.uploadDocument(subjectType, subjectId, docType, got.name, got.bytes,
        keys.keyFor([subjectType, subjectId, docType, got.name, got.bytes.length]));
      keys.succeeded();
      setMessage({ kind: "ok", key: "uploaded" });
      await load();
    } catch (e) {
      const key: MessageKey = e instanceof CaptureError ? (e.reason === "PERMISSION" ? "cameraDenied" : "errFileTooLarge") : errorKeyOf(e);
      setMessage({ kind: "error", key });
    } finally { setBusy(false); }
  };

  return (
    <Card testID={testID}>
      <Text style={styles.h2}>{m(title)}</Text>
      <Text style={styles.small}>{m(hint)}</Text>
      {docs?.length === 0 && <Text style={styles.small}>{m("noDocuments")}</Text>}
      {docs?.map((d) => (
        <View key={d.id} testID={`doc-${d.original_filename}`} style={{ gap: 4, borderTopWidth: 1, borderTopColor: "#d8e4e0", paddingTop: 8 }}>
          <Text style={styles.label}>{m(`doc_${d.document_type}` as MessageKey)} · {d.original_filename}</Text>
          <Text testID="scan-status" style={styles.small}>{m(`scan_${d.scan_status}` as MessageKey)} · {when(d.uploaded_at, lang)}</Text>
          {d.scan_status === "CLEAN" && (
            <Button testID={`open-${d.original_filename}`} kind="secondary" title={m("view")} onPress={() => void open(d)} />
          )}
        </View>
      ))}
      {types && docType && (
        <View testID={`${testID}-add`} style={{ gap: 8, borderTopWidth: 1, borderTopColor: "#d8e4e0", paddingTop: 8 }}>
          {types.length > 1 && (
            <Choice testID={`${testID}-type`} label={m("documentType")} value={docType} onChange={setDocType}
              options={types.map((t) => ({ value: t, label: m(`doc_${t}` as MessageKey) }))} />
          )}
          <Button testID={`${testID}-camera`} title={m("takePhoto")} disabled={busy} onPress={() => void add("camera")} />
          <Button testID={`${testID}-library`} kind="secondary" title={m("choosePhoto")} disabled={busy} onPress={() => void add("library")} />
          <Button testID={`${testID}-file`} kind="secondary" title={m("chooseFile")} disabled={busy} onPress={() => void add("file")} />
          <Text testID={`${testID}-privacy`} style={styles.small}>{busy ? m("uploading") : m("photoPrivacy")}</Text>
        </View>
      )}
      {message && <Notice kind={message.kind} testID={`${testID}-message`}>{m(message.key)}</Notice>}
    </Card>
  );
}
