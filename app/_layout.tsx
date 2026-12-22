import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import PaymentRecoveryWatcher from "../components/PaymentRecoveryWatcher";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" backgroundColor="#120824" />
      <PaymentRecoveryWatcher />

      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="schools" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="payment-callback" />
      </Stack>
    </>
  );
}
