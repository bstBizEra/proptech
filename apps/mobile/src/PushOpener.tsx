import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";

/** Tapping a phone notification opens the inbox (behind sign-in), also when the app was closed. */
export function PushOpener() {
  const router = useRouter();
  useEffect(() => {
    void Notifications.getLastNotificationResponseAsync().then((r) => { if (r) router.push("/notifications"); });
    const sub = Notifications.addNotificationResponseReceivedListener(() => router.push("/notifications"));
    return () => sub.remove();
  }, [router]);
  return null;
}
