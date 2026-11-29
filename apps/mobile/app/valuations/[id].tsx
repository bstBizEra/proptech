import { useLocalSearchParams } from "expo-router";

import { ValuationScreen } from "../../src/property/ValuationScreen";

export default function Valuation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ValuationScreen id={id} />;
}
