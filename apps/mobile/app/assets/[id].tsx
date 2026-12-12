import { useLocalSearchParams } from "expo-router";

import { AssetScreen } from "../../src/property/AssetScreen";

export default function Asset() {
  const { id, deed } = useLocalSearchParams<{ id: string; deed?: string }>();
  return <AssetScreen id={id} deedUploadFailed={deed === "failed"} />;
}
