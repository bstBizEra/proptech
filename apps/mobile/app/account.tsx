import { t, type Lang } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { Pressable, Text } from "react-native";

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
  return <><NotificationsLink /><PushToggle />{go("/profile", "navProfile")}{go("/organizations", "navOrganizations")}{go("/assets", "navAssets")}{go("/invitations/accept", "haveCode")}</>;
}

export default function Account() {
  return <AccountScreen signedInExtras={(lang) => <Links lang={lang} />} />;
}
