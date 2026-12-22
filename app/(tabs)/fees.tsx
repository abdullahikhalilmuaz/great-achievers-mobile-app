import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";

import { Invoice, ParentPayment, parentService } from "../../services/parent";
import PaymentReceiptModal from "../../components/PaymentReceiptModal";
import FilterChips from "../../components/FilterChips";
import GlassDialog, {
  type GlassDialogVariant,
} from "../../components/GlassDialog";
import {
  clearPendingPayment,
  getPendingPayment,
  savePendingPayment,
  verifyPendingPayment,
  type VerificationOutcome,
} from "../../services/pendingPayment";

type FinanceView = "invoices" | "payments";
type InvoiceFilter = "all" | "outstanding" | "paid" | "cancelled";
type PaymentFilter = "all" | "successful" | "pending" | "failed";

type DialogState = {
  visible: boolean;
  title: string;
  message: string;
  variant: GlassDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  showCancel?: boolean;
  onConfirm?: () => void;
};

const initialDialog: DialogState = {
  visible: false,
  title: "",
  message: "",
  variant: "info",
};

const REQUEST_TIMEOUT_MS = 100_000;
const SLOW_SERVER_HINT_MS = 8_000;

const PALETTE = {
  bgDeep: "#120824",
  bgMid: "#21113e",
  bgPurple: "#32165e",
  violet: "#a855f7",
  indigo: "#6366f1",
  purple: "#7c3aed",
  purpleDeep: "#4c1d95",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  text: "#FFFFFF",
  textMuted: "#B8A9D6",
  textSoft: "#8E7DB0",
  glassBorder: "rgba(255, 255, 255, 0.16)",
  glassBorderTop: "rgba(255, 255, 255, 0.46)",
  glassSurface: "rgba(255, 255, 255, 0.06)",
  errorText: "#FFB4C4",
  errorBg: "rgba(244, 63, 94, 0.16)",
  errorBorder: "rgba(255, 138, 160, 0.45)",
};

const STATUS_COLORS: Record<string, { fg: string; bg: string }> = {
  successful: { fg: "#86EFAC", bg: "rgba(34, 197, 94, 0.16)" },
  paid: { fg: "#86EFAC", bg: "rgba(34, 197, 94, 0.16)" },
  pending: { fg: "#FCD34D", bg: "rgba(245, 158, 11, 0.16)" },
  outstanding: { fg: "#FCD34D", bg: "rgba(245, 158, 11, 0.16)" },
  failed: { fg: "#FDA4AF", bg: "rgba(244, 63, 94, 0.16)" },
  abandoned: { fg: "#FDA4AF", bg: "rgba(244, 63, 94, 0.16)" },
  default: { fg: "#B8A9D6", bg: "rgba(255, 255, 255, 0.08)" },
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          "Request timed out after 100 seconds. The school server may still be waking up. Please try again.",
        ),
      );
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timeoutId);
  });
}

const money = (value = 0) =>
  `â‚¦${Number(value).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value?: string | null) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const studentName = (student: any) => {
  if (!student || typeof student !== "object") {
    return "Student invoice";
  }
  return [student.firstName, student.middleName, student.lastName]
    .filter(Boolean)
    .join(" ");
};

const getStatusColor = (status: string) => {
  const key = status.toLowerCase();
  return STATUS_COLORS[key] || STATUS_COLORS.default;
};

function GlassButton({
  title,
  onPress,
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = () =>
    Animated.spring(scale, {
      toValue: 0.96,
      friction: 6,
      tension: 220,
      useNativeDriver: true,
    }).start();

  const pressOut = () =>
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 180,
      useNativeDriver: true,
    }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        disabled={disabled || loading}
        style={[
          styles.glassButton,
          (disabled || loading) && styles.glassButtonDisabled,
        ]}
      >
        <View style={styles.glassButtonGlowLeft} pointerEvents="none" />
        <View style={styles.glassButtonGlowRight} pointerEvents="none" />
        <View style={styles.glassButtonSpecular} pointerEvents="none" />
        {loading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.glassButtonText}>{title}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function FeesScreen() {
  const [activeView, setActiveView] = useState<FinanceView>("invoices");

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<ParentPayment[]>([]);

  const [summary, setSummary] = useState({
    billed: 0,
    paid: 0,
    balance: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payingId, setPayingId] = useState("");

  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>(
    {},
  );

  const [selectedPayment, setSelectedPayment] = useState<ParentPayment | null>(
    null,
  );
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");

  const [error, setError] = useState("");
  const [slowHint, setSlowHint] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(initialDialog);
  const [mountRecoveryOutcome, setMountRecoveryOutcome] = useState<{
    outcome: VerificationOutcome;
    invoiceId: string;
  } | null>(null);

  const orbOne = useRef(new Animated.Value(0)).current;
  const orbTwo = useRef(new Animated.Value(0)).current;
  const orbThree = useRef(new Animated.Value(0)).current;
  const errorFade = useRef(new Animated.Value(0)).current;
  const errorShake = useRef(new Animated.Value(0)).current;
  const headerEnter = useRef(new Animated.Value(0)).current;

  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCheckoutActiveRef = useRef(false);
  const recoveringRef = useRef(false);

  const showMessage = useCallback(
    (title: string, message: string, variant: GlassDialogVariant = "info") => {
      setDialog({
        visible: true,
        title,
        message,
        variant,
        confirmLabel: "OK",
        showCancel: false,
        onConfirm: () => setDialog((prev) => ({ ...prev, visible: false })),
      });
    },
    [],
  );

  const showConfirm = useCallback(
    (
      title: string,
      message: string,
      onConfirm: () => void,
      confirmLabel = "Continue",
      cancelLabel = "Cancel",
    ) => {
      setDialog({
        visible: true,
        title,
        message,
        variant: "confirm",
        confirmLabel,
        cancelLabel,
        showCancel: true,
        onConfirm: () => {
          setDialog((prev) => ({ ...prev, visible: false }));
          onConfirm();
        },
      });
    },
    [],
  );

  const closeDialog = useCallback(() => {
    setDialog((prev) => ({ ...prev, visible: false }));
  }, []);

  const filteredInvoices = invoices.filter((invoice) => {
    if (invoiceFilter === "outstanding") {
      return Number(invoice.balance) > 0 && invoice.status !== "cancelled";
    }
    if (invoiceFilter === "paid") {
      return Number(invoice.balance) <= 0 || invoice.status === "paid";
    }
    if (invoiceFilter === "cancelled") {
      return invoice.status === "cancelled";
    }
    return true;
  });

  const filteredPayments = payments.filter((payment) => {
    if (paymentFilter === "successful") {
      return payment.status === "successful";
    }
    if (paymentFilter === "pending") {
      return payment.status === "pending";
    }
    if (paymentFilter === "failed") {
      return payment.status === "failed" || payment.status === "abandoned";
    }
    return true;
  });

  useEffect(() => {
    const createLoop = (value: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );

    const anims = [
      createLoop(orbOne, 9500),
      createLoop(orbTwo, 11500),
      createLoop(orbThree, 14000),
    ];
    anims.forEach((a) => a.start());

    Animated.timing(headerEnter, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    return () => {
      anims.forEach((a) => a.stop());
      if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    };
  }, [orbOne, orbTwo, orbThree, headerEnter]);

  const triggerError = useCallback(
    (message: string) => {
      setError(message);
      errorFade.setValue(0);
      errorShake.setValue(0);

      Animated.parallel([
        Animated.timing(errorFade, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(errorShake, {
            toValue: 1,
            duration: 70,
            useNativeDriver: true,
          }),
          Animated.timing(errorShake, {
            toValue: -1,
            duration: 70,
            useNativeDriver: true,
          }),
          Animated.timing(errorShake, {
            toValue: 0.6,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(errorShake, {
            toValue: -0.6,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(errorShake, {
            toValue: 0,
            duration: 60,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [errorFade, errorShake],
  );

  const loadFinance = useCallback(async () => {
    setError("");
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const [invoiceResult, paymentResult] = await withTimeout(
        Promise.all([parentService.getInvoices(), parentService.getPayments()]),
        REQUEST_TIMEOUT_MS,
      );

      setInvoices(invoiceResult.invoices || []);
      setSummary(
        invoiceResult.summary || {
          billed: 0,
          paid: 0,
          balance: 0,
        },
      );
      setPayments(paymentResult || []);
    } catch (requestError: any) {
      const msg =
        requestError.response?.data?.message ||
        requestError.message ||
        "Unable to retrieve your financial information.";
      triggerError(msg);
    } finally {
      if (slowHintTimerRef.current) {
        clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      setSlowHint(false);
      setLoading(false);
      setRefreshing(false);
    }
  }, [triggerError]);

  const recoverPendingPayment = useCallback(
    async (options?: { showDialog?: boolean }) => {
      if (recoveringRef.current) return;
      if (isCheckoutActiveRef.current) return;

      recoveringRef.current = true;

      try {
        const pending = await getPendingPayment();
        if (!pending) return;

        const outcome = await verifyPendingPayment(pending.reference);

        if (outcome.definitive) {
          await clearPendingPayment(pending.reference);
        }

        await loadFinance();

        if (options?.showDialog) {
          if (outcome.success) {
            showMessage(
              outcome.needsReview
                ? "Payment requires review"
                : "Payment confirmed",
              outcome.message || "Your payment status has been updated.",
              outcome.needsReview ? "info" : "success",
            );
          } else if (outcome.definitive) {
            showMessage(
              "Payment update",
              outcome.message ||
                "Your payment was not successful. You can try again.",
              "error",
            );
          } else {
            showMessage(
              "Payment pending",
              outcome.message ||
                "Your payment has not been confirmed yet. We will verify again when you return.",
              "info",
            );
          }
        }
      } catch {
        // Retain pending record on unexpected error
      } finally {
        recoveringRef.current = false;
      }
    },
    [loadFinance, showMessage],
  );

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      let recovery: {
        outcome: VerificationOutcome;
        invoiceId: string;
      } | null = null;

      try {
        const pending = await getPendingPayment();
        if (pending && !isCheckoutActiveRef.current) {
          const outcome = await verifyPendingPayment(pending.reference);
          if (outcome.definitive) {
            await clearPendingPayment(pending.reference);
          }
          recovery = { outcome, invoiceId: pending.invoiceId };
        }
      } catch {
        // Retain pending record; retry later
      }

      if (!active) return;

      if (recovery) {
        setMountRecoveryOutcome(recovery);
      }

      await loadFinance();
    };

    void bootstrap();

    return () => {
      active = false;
    };
  }, [loadFinance]);

  useEffect(() => {
    if (loading || !mountRecoveryOutcome) return;

    const { outcome } = mountRecoveryOutcome;
    setMountRecoveryOutcome(null);

    if (outcome.success) {
      showMessage(
        outcome.needsReview ? "Payment requires review" : "Payment confirmed",
        outcome.message || "Your payment status has been updated.",
        outcome.needsReview ? "info" : "success",
      );
    } else if (outcome.definitive) {
      showMessage(
        "Payment update",
        outcome.message ||
          "Your payment was not successful. You can try again.",
        "error",
      );
    } else {
      showMessage(
        "Payment pending",
        outcome.message ||
          "Your payment has not been confirmed yet. We will verify again when you return.",
        "info",
      );
    }
  }, [loading, mountRecoveryOutcome, showMessage]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void recoverPendingPayment({ showDialog: true });
      }
    });

    return () => subscription.remove();
  }, [recoverPendingPayment]);

  const refresh = async () => {
    setRefreshing(true);
    await loadFinance();
  };

  const getPaymentAmount = (invoice: Invoice) => {
    return paymentAmounts[invoice._id] ?? String(Number(invoice.balance || 0));
  };

  const startCheckout = useCallback(
    async (invoice: Invoice, amountKobo: number) => {
      const existingPending = await getPendingPayment();
      if (existingPending) {
        const outcome = await verifyPendingPayment(existingPending.reference);
        if (outcome.definitive) {
          await clearPendingPayment(existingPending.reference);
        }
        await loadFinance();

        if (outcome.definitive) {
          showMessage(
            outcome.success
              ? outcome.needsReview
                ? "Payment requires review"
                : "Payment confirmed"
              : "Previous payment update",
            outcome.message ||
              (outcome.success
                ? "Your payment status has been updated."
                : "Your previous payment was not successful. You can try again."),
            outcome.success
              ? outcome.needsReview
                ? "info"
                : "success"
              : "error",
          );
        } else {
          showMessage(
            "Payment pending",
            outcome.message ||
              "You already have an unresolved payment. Please wait for it to be confirmed before starting another.",
            "info",
          );
        }
        return;
      }

      setPayingId(invoice._id);
      isCheckoutActiveRef.current = true;

      try {
        const result = await parentService.initializePayment(
          invoice._id,
          amountKobo,
        );

        const checkoutUrl = result.checkout?.authorizationUrl;
        const reference =
          result.checkout?.reference || result.payment?.reference;

        // Persist any returned reference immediately â€” even if checkout URL is
        // missing or the backend reports pending. This makes recovery possible.
        if (reference) {
          try {
            await savePendingPayment({
              reference,
              invoiceId: invoice._id,
              amountKobo,
              createdAt: new Date().toISOString(),
            });
          } catch {
            showMessage(
              "Unable to start payment",
              "Could not save payment session on this device. Please try again.",
              "error",
            );
            return;
          }
        }

        // The backend can discover that Paystack already completed the charge
        // while handling an initialization error. In that case it returns a
        // successful response with a reference but no checkout URL. Verify it
        // immediately instead of presenting it as an initialization failure.
        if (result.success && reference && !checkoutUrl) {
          const outcome = await verifyPendingPayment(reference);

          if (outcome.definitive) {
            await clearPendingPayment(reference);
          }

          await loadFinance();

          if (outcome.success) {
            showMessage(
              outcome.needsReview
                ? "Payment requires review"
                : "Payment confirmed",
              outcome.message || "Your payment status has been updated.",
              outcome.needsReview ? "info" : "success",
            );
          } else if (outcome.definitive) {
            showMessage(
              "Payment status",
              outcome.message || "The payment was not successful.",
              "error",
            );
          } else {
            showMessage(
              "Payment pending",
              outcome.message ||
                "Paystack has not confirmed the payment yet. We will check again when you return.",
              "info",
            );
          }
          return;
        }

        if (!result.success || !checkoutUrl || !reference) {
          showMessage(
            result.status === "pending" || reference
              ? "Payment is being checked"
              : "Unable to start payment",
            result.message ||
              "Paystack checkout was not initialized. The payment session has been retained for verification.",
            result.status === "pending" || reference ? "info" : "error",
          );
          await loadFinance();
          return;
        }

        const redirectUrl = Linking.createURL("payment-callback");

        try {
          await WebBrowser.openAuthSessionAsync(checkoutUrl, redirectUrl);
        } catch {
          // Fall through to verification of the saved pending reference
        }

        const outcome = await verifyPendingPayment(reference);

        if (outcome.definitive) {
          await clearPendingPayment(reference);
        }

        await loadFinance();

        if (outcome.success) {
          showMessage(
            outcome.needsReview
              ? "Payment requires review"
              : "Payment confirmed",
            outcome.message || "Your payment status has been updated.",
            outcome.needsReview ? "info" : "success",
          );
        } else if (outcome.definitive) {
          showMessage(
            "Payment status",
            outcome.message ||
              "Your payment was not successful. Check your payment history before attempting another payment.",
            "error",
          );
        } else {
          showMessage(
            "Payment pending",
            outcome.message ||
              "Your payment has not yet been confirmed. We will verify again when you return to the app.",
            "info",
          );
        }
      } catch (requestError: any) {
        showMessage(
          "Payment status",
          requestError?.response?.data?.message ||
            requestError?.message ||
            "We could not confirm the payment status. Check your payment history before attempting another transaction.",
          "error",
        );
        await loadFinance();
      } finally {
        isCheckoutActiveRef.current = false;
        setPayingId("");
      }
    },
    [loadFinance, showMessage],
  );

  const processPayment = async (invoice: Invoice) => {
    const enteredAmount = Number(getPaymentAmount(invoice));
    const amountKobo = Math.round(enteredAmount * 100);
    const invoiceBalanceKobo = Math.round(Number(invoice.balance) * 100);

    if (
      !Number.isFinite(enteredAmount) ||
      !Number.isSafeInteger(amountKobo) ||
      amountKobo <= 0
    ) {
      showMessage(
        "Invalid amount",
        "Enter a valid payment amount greater than zero.",
        "error",
      );
      return;
    }

    if (amountKobo > invoiceBalanceKobo) {
      showMessage(
        "Amount exceeds balance",
        `The maximum amount you can pay is ${money(invoice.balance)}.`,
        "error",
      );
      return;
    }

    const existingPending = await getPendingPayment();
    if (existingPending) {
      const outcome = await verifyPendingPayment(existingPending.reference);
      if (outcome.definitive) {
        await clearPendingPayment(existingPending.reference);
      }
      await loadFinance();

      if (outcome.definitive) {
        showMessage(
          outcome.success
            ? outcome.needsReview
              ? "Payment requires review"
              : "Payment confirmed"
            : "Previous payment update",
          outcome.message ||
            (outcome.success
              ? "Your payment status has been updated."
              : "Your previous payment was not successful. You can try again."),
          outcome.success
            ? outcome.needsReview
              ? "info"
              : "success"
            : "error",
        );
      } else {
        showMessage(
          "Payment pending",
          outcome.message ||
            "You already have an unresolved payment. Please wait for it to be confirmed before starting another.",
          "info",
        );
      }
      return;
    }

    showConfirm(
      "Confirm payment",
      `You are about to pay ${money(enteredAmount)} for ${
        invoice.invoiceNumber || "this invoice"
      }.`,
      () => {
        void startCheckout(invoice, amountKobo);
      },
      "Continue",
      "Cancel",
    );
  };

  const orbOneStyle = {
    transform: [
      {
        translateX: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [-28, 42],
        }),
      },
      {
        translateY: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [-18, 48],
        }),
      },
      {
        scale: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.16],
        }),
      },
    ],
    opacity: orbOne.interpolate({
      inputRange: [0, 1],
      outputRange: [0.42, 0.82],
    }),
  };
  const orbTwoStyle = {
    transform: [
      {
        translateX: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [34, -44],
        }),
      },
      {
        translateY: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [38, -28],
        }),
      },
      {
        scale: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [1.04, 0.9],
        }),
      },
    ],
    opacity: orbTwo.interpolate({
      inputRange: [0, 1],
      outputRange: [0.38, 0.72],
    }),
  };
  const orbThreeStyle = {
    transform: [
      {
        translateX: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [-24, 34],
        }),
      },
      {
        translateY: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [28, -38],
        }),
      },
      {
        scale: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [0.9, 1.14],
        }),
      },
    ],
    opacity: orbThree.interpolate({
      inputRange: [0, 1],
      outputRange: [0.28, 0.62],
    }),
  };

  const headerTranslateY = headerEnter.interpolate({
    inputRange: [0, 1],
    outputRange: [16, 0],
  });
  const errorTranslateX = errorShake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-8, 8],
  });

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.bgWrap} pointerEvents="none">
          <View style={[styles.orb, styles.orbOne]} />
          <View style={[styles.orb, styles.orbTwo]} />
          <View style={styles.bgVignette} />
        </View>

        <View style={styles.loadingWrap}>
          <View style={styles.loadingCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <ActivityIndicator size="large" color={PALETTE.lavender} />
            <Text style={styles.loadingTitle}>
              {slowHint
                ? "Waking up the school server..."
                : "Loading your financial records..."}
            </Text>
            {slowHint ? (
              <View style={styles.slowHintBox}>
                <View style={styles.pulseDot} />
                <Text style={styles.slowHintText}>
                  Render cold start detected. Holding connection up to 100
                  seconds...
                </Text>
              </View>
            ) : (
              <Text style={styles.loadingSub}>
                Fetching invoices and payment history.
              </Text>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.bgWrap} pointerEvents="none">
        <Animated.View style={[styles.orb, styles.orbOne, orbOneStyle]} />
        <Animated.View style={[styles.orb, styles.orbTwo, orbTwoStyle]} />
        <Animated.View style={[styles.orb, styles.orbThree, orbThreeStyle]} />
        <View style={styles.bgVignette} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={PALETTE.lavender}
            colors={[PALETTE.violet]}
            progressBackgroundColor={PALETTE.bgMid}
          />
        }
      >
        <Animated.View
          style={{
            opacity: headerEnter,
            transform: [{ translateY: headerTranslateY }],
          }}
        >
          <View style={styles.topRow}>
            <View style={styles.brandGlass}>
              <View style={styles.brandDot} />
              <View>
                <Text style={styles.brand}>GREAT ACHIEVERS</Text>
                <Text style={styles.smallLabel}>PARENT PORTAL</Text>
              </View>
            </View>
          </View>

          <View style={styles.eyebrowPill}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrowText}>FINANCE</Text>
          </View>

          <Text style={styles.title}>School fees</Text>
          <Text style={styles.subtitle}>
            Manage your invoices and track every payment.
          </Text>
        </Animated.View>

        {error ? (
          <Animated.View
            style={[
              styles.errorGlass,
              {
                opacity: errorFade,
                transform: [{ translateX: errorTranslateX }],
              },
            ]}
          >
            <View style={styles.errorDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                onPress={refresh}
                style={({ pressed }) => [
                  styles.retryPill,
                  pressed && styles.retryPillPressed,
                ]}
              >
                <View style={styles.retrySpecular} pointerEvents="none" />
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            </View>
          </Animated.View>
        ) : (
          <>
            <View style={styles.summaryGlass}>
              <View style={styles.cardSpecular} pointerEvents="none" />
              <View style={styles.summaryGlowOne} pointerEvents="none" />
              <View style={styles.summaryGlowTwo} pointerEvents="none" />

              <Text style={styles.summaryLabel}>TOTAL OUTSTANDING</Text>

              <Text
                style={styles.summaryAmount}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {money(summary.balance)}
              </Text>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryRow}>
                <View style={styles.summaryCol}>
                  <Text style={styles.summarySmallLabel}>Total billed</Text>
                  <Text style={styles.summarySmallValue}>
                    {money(summary.billed)}
                  </Text>
                </View>
                <View style={styles.summaryColDivider} />
                <View style={styles.summaryCol}>
                  <Text style={styles.summarySmallLabel}>Total paid</Text>
                  <Text style={styles.summarySmallValue}>
                    {money(summary.paid)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.switcherGlass}>
              <Pressable
                onPress={() => setActiveView("invoices")}
                style={[
                  styles.switchButton,
                  activeView === "invoices" && styles.switchButtonActive,
                ]}
              >
                {activeView === "invoices" && (
                  <View
                    style={styles.switchActiveSpecular}
                    pointerEvents="none"
                  />
                )}
                <Text
                  style={[
                    styles.switchText,
                    activeView === "invoices" && styles.switchTextActive,
                  ]}
                >
                  Invoices
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveView("payments")}
                style={[
                  styles.switchButton,
                  activeView === "payments" && styles.switchButtonActive,
                ]}
              >
                {activeView === "payments" && (
                  <View
                    style={styles.switchActiveSpecular}
                    pointerEvents="none"
                  />
                )}
                <Text
                  style={[
                    styles.switchText,
                    activeView === "payments" && styles.switchTextActive,
                  ]}
                >
                  Payment history
                </Text>
              </Pressable>
            </View>

            {activeView === "invoices" ? (
              <FilterChips
                value={invoiceFilter}
                onChange={setInvoiceFilter}
                options={[
                  { value: "all", label: "All invoices" },
                  { value: "outstanding", label: "Outstanding" },
                  { value: "paid", label: "Paid" },
                  { value: "cancelled", label: "Cancelled" },
                ]}
              />
            ) : (
              <FilterChips
                value={paymentFilter}
                onChange={setPaymentFilter}
                options={[
                  { value: "all", label: "All payments" },
                  { value: "successful", label: "Successful" },
                  { value: "pending", label: "Pending" },
                  { value: "failed", label: "Failed" },
                ]}
              />
            )}

            {activeView === "invoices" ? (
              <>
                {filteredInvoices.length === 0 ? (
                  <View style={styles.emptyGlass}>
                    <View style={styles.cardSpecular} pointerEvents="none" />
                    <View style={styles.emptyIcon}>
                      <View style={styles.emptyIconGlow} pointerEvents="none" />
                      <Text style={styles.emptyIconText}>GA</Text>
                    </View>
                    <Text style={styles.emptyTitle}>No invoices found</Text>
                    <Text style={styles.emptyMessage}>
                      Invoices issued for your linked children will appear here.
                    </Text>
                  </View>
                ) : (
                  filteredInvoices.map((invoice) => {
                    const settled =
                      Number(invoice.balance) <= 0 ||
                      invoice.status === "paid" ||
                      invoice.status === "cancelled";

                    const badgeStatus = settled
                      ? invoice.status
                      : "outstanding";
                    const badgeColors = getStatusColor(badgeStatus);

                    return (
                      <View key={invoice._id} style={styles.cardGlass}>
                        <View
                          style={styles.cardSpecular}
                          pointerEvents="none"
                        />
                        <View
                          style={styles.cardInnerGlow}
                          pointerEvents="none"
                        />

                        <View style={styles.invoiceHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentName}>
                              {studentName(invoice.studentId)}
                            </Text>
                            <Text style={styles.invoiceNumber}>
                              {invoice.invoiceNumber || "School fee invoice"}
                            </Text>
                            <Text style={styles.invoiceTerm}>
                              {[invoice.academicSession, invoice.term]
                                .filter(Boolean)
                                .join(" â€¢ ")}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.statusBadge,
                              { backgroundColor: badgeColors.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusText,
                                { color: badgeColors.fg },
                              ]}
                            >
                              {settled
                                ? invoice.status.toUpperCase()
                                : "OUTSTANDING"}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.invoiceDivider} />

                        <View style={styles.amountRow}>
                          <Text style={styles.amountLabel}>Invoice amount</Text>
                          <Text style={styles.amountValue}>
                            {money(invoice.totalAmount)}
                          </Text>
                        </View>

                        <View style={styles.amountRow}>
                          <Text style={styles.amountLabel}>Amount paid</Text>
                          <Text style={styles.amountValue}>
                            {money(invoice.amountPaid)}
                          </Text>
                        </View>

                        <View style={styles.amountRow}>
                          <Text style={styles.balanceLabel}>
                            Remaining balance
                          </Text>
                          <Text style={styles.balanceValue}>
                            {money(invoice.balance)}
                          </Text>
                        </View>

                        {!settled ? (
                          <View style={styles.paymentBox}>
                            <Text style={styles.inputLabel}>
                              Enter payment amount (â‚¦)
                            </Text>

                            <View style={styles.inputGlass}>
                              <View
                                style={styles.inputTopSheen}
                                pointerEvents="none"
                              />
                              <TextInput
                                value={getPaymentAmount(invoice)}
                                onChangeText={(value) =>
                                  setPaymentAmounts((previous) => ({
                                    ...previous,
                                    [invoice._id]: value,
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder="Enter amount"
                                placeholderTextColor={PALETTE.textSoft}
                                style={styles.amountInput}
                              />
                            </View>

                            <Text style={styles.inputHint}>
                              You can pay the full balance or make a partial
                              payment.
                            </Text>

                            <GlassButton
                              title="Continue to Paystack"
                              onPress={() => void processPayment(invoice)}
                              loading={payingId === invoice._id}
                              disabled={
                                Boolean(payingId) && payingId !== invoice._id
                              }
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </>
            ) : (
              <>
                {filteredPayments.length === 0 ? (
                  <View style={styles.emptyGlass}>
                    <View style={styles.cardSpecular} pointerEvents="none" />
                    <View style={styles.emptyIcon}>
                      <View style={styles.emptyIconGlow} pointerEvents="none" />
                      <Text style={styles.emptyIconText}>GA</Text>
                    </View>
                    <Text style={styles.emptyTitle}>No payment records</Text>
                    <Text style={styles.emptyMessage}>
                      Payments made for your linked children will appear here.
                    </Text>
                  </View>
                ) : (
                  filteredPayments.map((payment) => {
                    const student =
                      typeof payment.student === "object"
                        ? payment.student
                        : null;

                    const invoice =
                      typeof payment.invoice === "object"
                        ? payment.invoice
                        : null;

                    const paymentDate = payment.paidAt || payment.createdAt;
                    const statusColors = getStatusColor(payment.status);

                    return (
                      <Pressable
                        key={payment._id}
                        onPress={() => setSelectedPayment(payment)}
                        style={({ pressed }) =>
                          pressed ? styles.paymentPressed : undefined
                        }
                      >
                        <View style={styles.cardGlass}>
                          <View
                            style={styles.cardSpecular}
                            pointerEvents="none"
                          />
                          <View
                            style={styles.cardInnerGlow}
                            pointerEvents="none"
                          />

                          <View style={styles.paymentHeader}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.studentName}>
                                {studentName(student)}
                              </Text>
                              <Text style={styles.invoiceNumber}>
                                {invoice?.invoiceNumber || "School payment"}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.statusBadge,
                                { backgroundColor: statusColors.bg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusText,
                                  { color: statusColors.fg },
                                ]}
                              >
                                {payment.status.toUpperCase()}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.transactionAmount}>
                            {money(Number(payment.amount) / 100)}
                          </Text>

                          <View style={styles.amountRow}>
                            <Text style={styles.amountLabel}>
                              Payment reference
                            </Text>
                            <Text selectable style={styles.referenceValue}>
                              {payment.reference}
                            </Text>
                          </View>

                          <View style={styles.amountRow}>
                            <Text style={styles.amountLabel}>Payment date</Text>
                            <Text style={styles.amountValue}>
                              {formatDate(paymentDate)}
                            </Text>
                          </View>

                          {payment.receiptNumber ? (
                            <View style={styles.amountRow}>
                              <Text style={styles.amountLabel}>
                                Receipt number
                              </Text>
                              <Text style={styles.amountValue}>
                                {payment.receiptNumber}
                              </Text>
                            </View>
                          ) : null}

                          {payment.channel ? (
                            <View style={styles.amountRow}>
                              <Text style={styles.amountLabel}>
                                Payment channel
                              </Text>
                              <Text style={styles.amountValue}>
                                {payment.channel}
                              </Text>
                            </View>
                          ) : null}

                          {payment.needsReview ? (
                            <View style={styles.reviewNotice}>
                              <View style={styles.reviewDot} />
                              <Text style={styles.reviewText}>
                                Payment received by Paystack, but invoice
                                allocation requires accounts review.
                              </Text>
                            </View>
                          ) : null}

                          <Text style={styles.tapForReceipt}>
                            Tap to view payment receipt
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </>
            )}

            <Pressable
              onPress={refresh}
              disabled={refreshing}
              style={styles.refreshGlass}
            >
              <View style={styles.refreshSpecular} pointerEvents="none" />
              {refreshing ? (
                <ActivityIndicator color={PALETTE.lavenderSoft} />
              ) : (
                <Text style={styles.refreshText}>
                  Refresh financial records
                </Text>
              )}
            </Pressable>
          </>
        )}
      </ScrollView>

      <PaymentReceiptModal
        visible={Boolean(selectedPayment)}
        payment={selectedPayment}
        onClose={() => setSelectedPayment(null)}
      />

      <GlassDialog
        visible={dialog.visible}
        title={dialog.title}
        message={dialog.message}
        variant={dialog.variant}
        confirmLabel={dialog.confirmLabel}
        cancelLabel={dialog.cancelLabel}
        showCancel={dialog.showCancel}
        onConfirm={dialog.onConfirm}
        onCancel={closeDialog}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PALETTE.bgDeep },
  bgWrap: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  orb: { position: "absolute", borderRadius: 999 },
  orbOne: {
    width: 360,
    height: 360,
    top: -110,
    right: -120,
    backgroundColor: PALETTE.violet,
  },
  orbTwo: {
    width: 320,
    height: 320,
    bottom: 20,
    left: -130,
    backgroundColor: PALETTE.indigo,
  },
  orbThree: {
    width: 280,
    height: 280,
    top: "44%",
    right: -100,
    backgroundColor: PALETTE.purpleDeep,
  },
  bgVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 8, 36, 0.44)",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 130,
  },

  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  loadingCard: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 14 },
  },
  loadingTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    marginTop: 16,
    letterSpacing: -0.2,
  },
  loadingSub: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  slowHintBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "rgba(99, 102, 241, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(129, 140, 248, 0.35)",
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#A5B4FC",
  },
  slowHintText: {
    color: "#D5D9FF",
    fontSize: 11,
    fontWeight: "600",
    flexShrink: 1,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  brandGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: PALETTE.violet,
  },
  brand: {
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "900",
    color: PALETTE.lavenderSoft,
  },
  smallLabel: {
    color: PALETTE.textSoft,
    fontSize: 9,
    letterSpacing: 1.8,
    marginTop: 3,
    fontWeight: "700",
  },
  eyebrowPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    marginBottom: 13,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: PALETTE.lavender,
  },
  eyebrowText: {
    color: PALETTE.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 31,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 36,
  },
  subtitle: {
    color: PALETTE.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },

  errorGlass: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginBottom: 18,
    backgroundColor: PALETTE.errorBg,
    borderWidth: 1,
    borderColor: PALETTE.errorBorder,
  },
  errorDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#FB7185",
    marginTop: 5,
  },
  errorText: {
    color: PALETTE.errorText,
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 18,
  },
  retryPill: {
    alignSelf: "flex-start",
    marginTop: 11,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.26)",
    overflow: "hidden",
  },
  retryPillPressed: {
    transform: [{ scale: 0.96 }],
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  retrySpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  retryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 11.5 },

  summaryGlass: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    marginBottom: 18,
  },
  summaryGlowOne: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    top: -110,
    right: -70,
  },
  summaryGlowTwo: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.18)",
    bottom: -90,
    left: -60,
  },
  summaryLabel: {
    color: PALETTE.lavenderSoft,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  summaryAmount: {
    color: "#FFFFFF",
    fontSize: 33,
    fontWeight: "900",
    letterSpacing: -1.2,
    marginTop: 8,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginVertical: 16,
  },
  summaryRow: { flexDirection: "row", alignItems: "center" },
  summaryCol: { flex: 1 },
  summaryColDivider: {
    width: 1,
    height: 34,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginHorizontal: 16,
  },
  summarySmallLabel: {
    color: PALETTE.textSoft,
    fontSize: 10.5,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  summarySmallValue: {
    color: PALETTE.lavenderSoft,
    fontSize: 15.5,
    fontWeight: "800",
    marginTop: 5,
  },

  switcherGlass: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 18,
    padding: 5,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
  },
  switchButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  switchButtonActive: {
    backgroundColor: "rgba(168, 85, 247, 0.26)",
    borderWidth: 1,
    borderColor: "rgba(216, 180, 254, 0.4)",
    shadowColor: "#A855F7",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  switchActiveSpecular: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  switchText: { fontSize: 12, color: PALETTE.textMuted, fontWeight: "700" },
  switchTextActive: { color: "#FFFFFF", fontWeight: "900" },

  cardGlass: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    marginBottom: 14,
  },
  paymentPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  cardSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255, 255, 255, 0.48)",
    borderRadius: 999,
  },
  cardInnerGlow: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.14)",
    top: -65,
    right: -50,
  },
  invoiceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 13,
  },
  studentName: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "800" },
  invoiceNumber: {
    color: PALETTE.textMuted,
    fontSize: 11,
    marginTop: 5,
    fontWeight: "600",
  },
  invoiceTerm: { color: PALETTE.textSoft, fontSize: 10.5, marginTop: 4 },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statusText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.4 },
  invoiceDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginBottom: 6,
  },
  amountRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 11,
  },
  amountLabel: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    flex: 1,
    fontWeight: "600",
  },
  amountValue: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  balanceLabel: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 12.5,
    flex: 1,
  },
  balanceValue: {
    color: PALETTE.lavenderSoft,
    fontWeight: "900",
    fontSize: 14.5,
  },

  paymentBox: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    marginTop: 16,
    paddingTop: 16,
  },
  inputLabel: {
    color: PALETTE.lavenderSoft,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  inputGlass: {
    height: 50,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 14,
    justifyContent: "center",
    overflow: "hidden",
  },
  inputTopSheen: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.38)",
  },
  amountInput: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    paddingVertical: 0,
  },
  inputHint: {
    color: PALETTE.textSoft,
    fontSize: 10.5,
    lineHeight: 16,
    marginTop: 8,
    marginBottom: 13,
  },

  glassButton: {
    height: 50,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.38)",
    borderBottomColor: "rgba(76, 29, 149, 0.55)",
    backgroundColor: "#7c3aed",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  glassButtonDisabled: { opacity: 0.55 },
  glassButtonGlowLeft: {
    position: "absolute",
    width: 180,
    height: 120,
    borderRadius: 999,
    backgroundColor: PALETTE.indigo,
    opacity: 0.75,
    left: -70,
    top: -35,
    transform: [{ rotate: "-20deg" }],
  },
  glassButtonGlowRight: {
    position: "absolute",
    width: 190,
    height: 120,
    borderRadius: 999,
    backgroundColor: PALETTE.violet,
    opacity: 0.8,
    right: -75,
    bottom: -45,
    transform: [{ rotate: "18deg" }],
  },
  glassButtonSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderRadius: 999,
  },
  glassButtonText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  emptyGlass: {
    alignItems: "center",
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    overflow: "hidden",
    marginBottom: 18,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    overflow: "hidden",
    marginBottom: 14,
  },
  emptyIconGlow: {
    position: "absolute",
    width: 72,
    height: 72,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -20,
    right: -20,
  },
  emptyIconText: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 15.5,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyMessage: {
    color: PALETTE.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 7,
    maxWidth: 280,
  },

  paymentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  transactionAmount: {
    color: PALETTE.lavenderSoft,
    fontSize: 25,
    fontWeight: "900",
    marginTop: 16,
    marginBottom: 6,
    letterSpacing: -0.6,
  },
  referenceValue: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  reviewNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(252, 211, 77, 0.35)",
    borderRadius: 13,
    padding: 12,
    marginTop: 14,
  },
  reviewDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#FCD34D",
    marginTop: 5,
  },
  reviewText: {
    flex: 1,
    color: "#FDE68A",
    fontSize: 11,
    lineHeight: 17,
    fontWeight: "600",
  },
  tapForReceipt: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
    color: PALETTE.lavender,
    fontSize: 10.5,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 0.2,
  },

  refreshGlass: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 10,
    paddingVertical: 14,
    borderRadius: 17,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.36)",
    borderTopColor: "rgba(255,255,255,0.45)",
    overflow: "hidden",
  },
  refreshSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.52)",
  },
  refreshText: {
    color: PALETTE.lavenderSoft,
    fontWeight: "800",
    fontSize: 13,
    letterSpacing: 0.2,
  },
});

