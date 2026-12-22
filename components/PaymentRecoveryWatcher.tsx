import { useEffect } from "react";
import { AppState } from "react-native";
import {
  clearPendingPayment,
  getPendingPayment,
  verifyPendingPayment,
} from "../services/pendingPayment";

export default function PaymentRecoveryWatcher() {
  useEffect(() => {
    let active = true;
    let recovering = false;

    const recover = async () => {
      if (recovering) return;
      recovering = true;

      try {
        const pending = await getPendingPayment();
        if (!pending || !active) return;

        const outcome = await verifyPendingPayment(pending.reference);

        if (outcome.definitive && active) {
          await clearPendingPayment(pending.reference);
        }
      } catch {
        // Retain pending record; retry later.
      } finally {
        recovering = false;
      }
    };

    void recover();

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void recover();
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return null;
}
