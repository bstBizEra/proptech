import { t, type Lang } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { Pressable } from "react-native";
import { Text } from "../src/BrandText";

import { AccountScreen } from "../src/AccountScreen";
import { NotificationsLink } from "../src/NotificationsScreen";
import { PushToggle } from "../src/PushToggle";
import { styles } from "../src/ui";

function Links({ lang }: { lang: Lang }) {
  const router = useRouter();
  const go = (path: "/profile" | "/organizations" | "/assets" | "/invitations/accept",
    key: "navProfile" | "navOrganizations" | "navAssets" | "haveCode") => (
    <Pressable testID={`nav-${key}`} accessibilityRole="link" onPress={() => router.push(path)}>
      <Text style={styles.link}>{t(lang, key)}</Text>
    </Pressable>
  );
  // The three areas (WP-0065): me, my companies, my property.
  const head = (key: "navGroupMe" | "navGroupCompany" | "navGroupProperty") => (
    <Text accessibilityRole="header" style={{ fontWeight: "600", marginTop: 12 }}>{t(lang, key)}</Text>
  );
  return (
    <>
      <NotificationsLink /><PushToggle />
      {head("navGroupMe")}{go("/profile", "navProfile")}
      {head("navGroupCompany")}{go("/organizations", "navOrganizations")}{go("/invitations/accept", "haveCode")}
      {head("navGroupProperty")}{go("/assets", "navAssets")}
    </>
  );
}

export default function Account() {
  return <AccountScreen signedInExtras={(lang) => <Links lang={lang} />} />;
}
