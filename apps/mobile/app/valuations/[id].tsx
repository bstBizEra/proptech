import { useLocalSearchParams } from "expo-router";

import { ValuationScreen } from "../../src/ValuationScreen";

export default function Valuation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ValuationScreen id={id} />;
}
