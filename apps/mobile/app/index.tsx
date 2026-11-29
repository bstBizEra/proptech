import { t } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { Pressable } from "react-native";
import { Text } from "../src/BrandText";

import { useAuth } from "../src/auth/AuthProvider";
import { LocationPickerScreen } from "../src/LocationPickerScreen";

function AccountButton() {
  const router = useRouter();
  const { status } = useAuth();
  return (
    <Pressable testID="open-account" accessibilityRole="button" onPress={() => router.push("/account")}
      style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={{ color: "#0b3d91" }}>{t("lo", status === "signedIn" ? "account" : "signIn")}</Text>
    </Pressable>
  );
}

export default function Index() {
  return <LocationPickerScreen headerRight={<AccountButton />} />;
}
