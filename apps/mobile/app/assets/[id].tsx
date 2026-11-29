import { useLocalSearchParams } from "expo-router";

import { AssetScreen } from "../../src/property/AssetScreen";

export default function Asset() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AssetScreen id={id} />;
}
