import { useLocalSearchParams } from "expo-router";

import { AssetScreen } from "../../src/AssetScreen";

export default function Asset() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AssetScreen id={id} />;
}
