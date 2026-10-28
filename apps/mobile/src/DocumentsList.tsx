import { errorKeyOf, type DocumentSubject, type StoredDocument } from "@proptech/api-client";
import type { Lang, MessageKey } from "@proptech/i18n";
import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";

import { Button, Card, Notice, styles, when } from "./ui";
import { useCustomer } from "./useCustomer";

/**
 * Documents on a subject that I may see, opened through a 60-second signed URL.
 * Uploading stays on the web for now (no camera/file access on mobile yet).
 */
export function DocumentsList({ subjectType, subjectId, title, hint, lang, testID }: {
  subjectType: DocumentSubject; subjectId: string; title: MessageKey; hint: MessageKey; lang: Lang; testID: string;
}) {
  const { api, m } = useCustomer();
  const [docs, setDocs] = useState<StoredDocument[] | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  useEffect(() => {
    api.documents(subjectType, subjectId).then(setDocs).catch((e: unknown) => { setDocs([]); setError(errorKeyOf(e)); });
  }, [api, subjectType, subjectId]);

  const open = async (d: StoredDocument) => {
    setError(null);
    try { await Linking.openURL((await api.documentUrl(d.id)).url); } catch (e) { setError(errorKeyOf(e)); }
  };

  return (
    <Card testID={testID}>
      <Text style={styles.h2}>{m(title)}</Text>
      <Text style={styles.small}>{m(hint)}</Text>
      {docs?.length === 0 && <Text style={styles.small}>{m("noDocuments")}</Text>}
      {docs?.map((d) => (
        <View key={d.id} testID={`doc-${d.original_filename}`} style={{ gap: 4, borderTopWidth: 1, borderTopColor: "#d8dee6", paddingTop: 8 }}>
          <Text style={styles.label}>{m(`doc_${d.document_type}` as MessageKey)} · {d.original_filename}</Text>
          <Text testID="scan-status" style={styles.small}>{m(`scan_${d.scan_status}` as MessageKey)} · {when(d.uploaded_at, lang)}</Text>
          {d.scan_status === "CLEAN" && (
            <Button testID={`open-${d.original_filename}`} kind="secondary" title={m("view")} onPress={() => void open(d)} />
          )}
        </View>
      ))}
      <Text testID="upload-on-web" style={styles.small}>{m("uploadOnWeb")}</Text>
      {error && <Notice kind="error">{m(error)}</Notice>}
    </Card>
  );
}
