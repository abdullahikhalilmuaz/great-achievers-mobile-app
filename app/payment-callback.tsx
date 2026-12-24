import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  clearPendingPayment,
  getPendingPayment,
  verifyPendingPayment,
} from "../services/pendingPayment";

const C = {
  bg: "#120824",
  panel: "rgba(255,255,255,0.06)",
  border: "rgba(255,255,255,0.16)",
  borderTop: "rgba(255,255,255,0.46)",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  white: "#FFFFFF",
  muted: "#B8A9D6",
};

export default function PaymentCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    reference?: string;
    trxref?: string;
  }>();

  const [status, setStatus] = useState("Verifying payment...");
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      const rawReference = params.reference ?? params.trxref;
      const reference =
        typeof rawReference === "string" ? rawReference.trim() : "";

      try {
        if (!reference) {
          if (active) setStatus("No payment reference received. Returning...");
          return;
        }

        const pending = await getPendingPayment();

        if (!pending) {
          if (active) {
            setStatus("No pending payment found. Returning to fees...");
          }
          return;
        }

        if (pending.reference !== reference) {
          if (active) {
            setStatus(
              "Returned payment reference does not match the pending payment. Returning...",
            );
          }
          return;
        }

        // The deep link is never proof of payment. Always verify with backend.
        const outcome = await verifyPendingPayment(reference);

        if (outcome.definitive && active) {
          await clearPendingPayment(reference);
        }

        if (active) {
          if (outcome.success) {
            setStatus(
              outcome.needsReview
                ? "Payment received. Accounts review required."
                : "Payment confirmed. Returning to fees...",
            );
          } else if (outcome.definitive) {
            setStatus("Payment was not successful. Returning to fees...");
          } else {
            setStatus(
              "Payment is still being confirmed. Returning to fees...",
            );
          }
        }
      } catch {
        if (active) {
          setStatus("Unable to verify payment right now. Returning...");
        }
      } finally {
        if (active) {
          timer = setTimeout(() => {
            if (active) router.replace("/(tabs)/fees");
          }, 700);
        }
      }
    };

    void run();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [params.reference, params.trxref, router]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.bg}>
        <View style={styles.card}>
          <View style={styles.specular} pointerEvents="none" />
          <ActivityIndicator size="large" color={C.lavender} />
          <Text style={styles.title}>Payment verification</Text>
          <Text style={styles.status}>{status}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  bg: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    overflow: "hidden",
  },
  specular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderRadius: 999,
  },
  title: {
    color: C.white,
    fontSize: 17,
    fontWeight: "800",
    marginTop: 18,
  },
  status: {
    color: C.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 280,
  },
});

