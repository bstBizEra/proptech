import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { AuthProvider } from "../src/auth/AuthProvider";

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="account" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="profile" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="organizations/index" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="organizations/[id]" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="invitations/accept" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="assets/index" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="assets/requests" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="assets/[id]" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="valuations/[id]" options={{ headerShown: true, title: "" }} />
        <Stack.Screen name="notifications" options={{ headerShown: true, title: "" }} />
      </Stack>
    </AuthProvider>
  );
}
