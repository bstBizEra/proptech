import { useLocalSearchParams } from "expo-router";

import { OrganizationScreen } from "../../src/company/OrganizationScreen";

export default function Organization() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrganizationScreen id={id} />;
}
