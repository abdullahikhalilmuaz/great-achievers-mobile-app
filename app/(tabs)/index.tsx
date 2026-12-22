import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import api from "../../services/api";

type Child = {
  _id: string;
  firstName?: string;
  lastName?: string;
  middleName?: string;
  admissionNumber?: string;
  className?: string;
  class?: any;
};

type Invoice = {
  _id: string;
  invoiceNumber?: string;
  totalAmount?: number;
  amount?: number;
  balance?: number;
  status?: string;
  student?: any;
  studentName?: string;
  dueDate?: string;
};

type Payment = {
  _id: string;
  amount?: number;
  status?: string;
  reference?: string;
  createdAt?: string;
};

type Attendance = {
  _id: string;
  date?: string;
  status?: string;
  student?: any;
};

const REQUEST_TIMEOUT_MS = 100_000;
const SLOW_SERVER_HINT_MS = 8_000;

const C = {
  bg: "#120824",
  panel: "rgba(255,255,255,0.06)",
  panelStrong: "rgba(255,255,255,0.11)",
  border: "rgba(255,255,255,0.16)",
  borderTop: "rgba(255,255,255,0.46)",
  violet: "#a855f7",
  indigo: "#6366f1",
  purple: "#9333EA",
  purpleDeep: "#4c1d95",
  light: "#C084FC",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  white: "#FFFFFF",
  muted: "#B8A9D6",
  soft: "#8E7DB0",
  green: "#86EFAC",
  yellow: "#FCD34D",
  red: "#FDA4AF",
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

function getPayload(response: any) {
  return response?.data?.data ?? response?.data ?? response;
}

function getArray(response: any, keys: string[]) {
  const data = getPayload(response);
  if (Array.isArray(data)) return data;

  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  return [];
}

function getStudentName(student: any) {
  if (!student) return "Student";
  if (typeof student === "string") return "Student";

  return (
    [student.firstName, student.middleName, student.lastName]
      .filter(Boolean)
      .join(" ") || "Student"
  );
}

function getClassName(child: Child) {
  return (
    child.className ||
    child.class?.name ||
    child.class?.className ||
    "Class not assigned"
  );
}

function money(value: number) {
  return `₦${Number(value || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function Metric({
  label,
  value,
  caption,
  accent,
  index,
}: {
  label: string;
  value: string;
  caption: string;
  accent: string;
  index: number;
}) {
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      delay: index * 80,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, index]);

  const translateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  return (
    <Animated.View
      style={[styles.metric, { opacity: enter, transform: [{ translateY }] }]}
    >
      <View style={styles.cardSpecular} pointerEvents="none" />
      <View style={styles.metricGlow} pointerEvents="none" />

      <View style={[styles.metricAccent, { backgroundColor: accent }]} />
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.metricCaption}>{caption}</Text>
    </Animated.View>
  );
}

function QuickAction({
  icon,
  title,
  description,
  onPress,
}: {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = () =>
    Animated.spring(scale, {
      toValue: 0.98,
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
        style={styles.actionCard}
      >
        <View style={styles.cardSpecular} pointerEvents="none" />
        <View style={styles.actionGlow} pointerEvents="none" />

        <View style={styles.actionIcon}>
          <View style={styles.iconSpecular} pointerEvents="none" />
          <Text style={styles.actionIconText}>{icon}</Text>
        </View>

        <View style={styles.actionCopy}>
          <Text style={styles.actionTitle}>{title}</Text>
          <Text style={styles.actionDescription}>{description}</Text>
        </View>

        <View style={styles.arrowBox}>
          <Text style={styles.actionArrow}>›</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function ParentDashboard() {
  const router = useRouter();

  const [children, setChildren] = useState<Child[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [invoiceSummary, setInvoiceSummary] = useState({
    billed: 0,
    paid: 0,
    balance: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [slowHint, setSlowHint] = useState(false);

  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const orbOne = useRef(new Animated.Value(0)).current;
  const orbTwo = useRef(new Animated.Value(0)).current;
  const orbThree = useRef(new Animated.Value(0)).current;
  const headerEnter = useRef(new Animated.Value(0)).current;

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

  const loadDashboard = useCallback(async () => {
    setError("");
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const [
        childrenResponse,
        invoiceResponse,
        paymentResponse,
        attendanceResponse,
      ] = await withTimeout(
        Promise.all([
          api.get("/parent/children"),
          api.get("/parent/invoices"),
          api.get("/parent/payments"),
          api.get("/parent/attendance"),
        ]),
        REQUEST_TIMEOUT_MS,
      );

      const childrenData = getArray(childrenResponse, ["children", "students"]);
      const invoiceData = getArray(invoiceResponse, ["invoices", "items"]);
      const paymentData = getArray(paymentResponse, [
        "payments",
        "transactions",
        "items",
      ]);
      const attendanceData = getArray(attendanceResponse, [
        "attendance",
        "records",
        "items",
      ]);

      setChildren(childrenData);
      setInvoices(invoiceData);
      setPayments(paymentData);
      setAttendance(attendanceData);

      const invoicePayload = getPayload(invoiceResponse);
      const summary = invoicePayload?.summary;

      if (summary) {
        setInvoiceSummary({
          billed: Number(summary.billed || 0),
          paid: Number(summary.paid || 0),
          balance: Number(summary.balance || 0),
        });
      } else {
        const calculated = invoiceData.reduce(
          (totals: any, invoice: Invoice) => {
            totals.billed += Number(invoice.totalAmount ?? invoice.amount ?? 0);
            totals.balance += Number(invoice.balance || 0);
            return totals;
          },
          { billed: 0, balance: 0 },
        );

        setInvoiceSummary({
          billed: calculated.billed,
          paid: Math.max(0, calculated.billed - calculated.balance),
          balance: calculated.balance,
        });
      }
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          "Unable to load your parent dashboard.",
      );
    } finally {
      if (slowHintTimerRef.current) {
        clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      setSlowHint(false);
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard]),
  );

  const pendingInvoices = useMemo(
    () =>
      invoices.filter(
        (invoice) =>
          Number(invoice.balance || 0) > 0 &&
          invoice.status?.toLowerCase() !== "cancelled",
      ),
    [invoices],
  );

  const recentPayments = useMemo(
    () =>
      [...payments]
        .sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        )
        .slice(0, 3),
    [payments],
  );

  const currentMonthAttendance = useMemo(() => {
    const now = new Date();

    return attendance.filter((record) => {
      const date = new Date(record.date || "");
      return (
        !Number.isNaN(date.getTime()) &&
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear()
      );
    });
  }, [attendance]);

  const attendanceRate = useMemo(() => {
    const relevant = currentMonthAttendance.filter((record) =>
      ["present", "absent", "late"].includes(
        String(record.status || "").toLowerCase(),
      ),
    );

    if (!relevant.length) return 0;

    const attended = relevant.filter((record) =>
      ["present", "late"].includes(String(record.status || "").toLowerCase()),
    ).length;

    return Math.round((attended / relevant.length) * 100);
  }, [currentMonthAttendance]);

  const refresh = () => {
    setRefreshing(true);
    void loadDashboard();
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

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <View style={styles.bgWrap} pointerEvents="none">
        <Animated.View style={[styles.orb, styles.orbOne, orbOneStyle]} />
        <Animated.View style={[styles.orb, styles.orbTwo, orbTwoStyle]} />
        <Animated.View style={[styles.orb, styles.orbThree, orbThreeStyle]} />
        <View style={styles.bgVignette} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={C.lavender}
            colors={[C.violet]}
            progressBackgroundColor="#21113e"
          />
        }
      >
        <Animated.View
          style={{
            opacity: headerEnter,
            transform: [{ translateY: headerTranslateY }],
          }}
        >
          <View style={styles.topBar}>
            <View style={styles.brandGlass}>
              <View style={styles.brandDot} />
              <View>
                <Text style={styles.brandEyebrow}>GREAT ACHIEVERS</Text>
                <Text style={styles.brandTitle}>Parent Portal</Text>
              </View>
            </View>

            <Pressable
              onPress={() => router.push("/(tabs)/profile")}
              style={styles.profileButton}
            >
              <View style={styles.profileSpecular} pointerEvents="none" />
              <View style={styles.profileGlow} pointerEvents="none" />
              <Text style={styles.profileButtonText}>P</Text>
            </Pressable>
          </View>
        </Animated.View>

        <View style={styles.welcomeCard}>
          <View style={styles.cardSpecular} pointerEvents="none" />
          <View style={styles.welcomeOrb} pointerEvents="none" />
          <View style={styles.welcomeOrbTwo} pointerEvents="none" />

          <Text style={styles.welcomeEyebrow}>YOUR FAMILY WORKSPACE</Text>
          <Text style={styles.welcomeTitle}>{greeting()}!</Text>
          <Text style={styles.welcomeText}>
            Stay connected with your children&apos;s school activities,
            attendance and fees.
          </Text>

          <View style={styles.welcomeFooter}>
            <View style={styles.welcomePill}>
              <View style={styles.welcomePillSpecular} pointerEvents="none" />
              <View style={styles.onlineDot} />
              <Text style={styles.onlineText}>Parent account connected</Text>
            </View>
          </View>
        </View>

        {error ? (
          <View style={styles.errorCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.errorDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.errorTitle}>
                Some information could not load
              </Text>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={refresh} style={styles.retryButton}>
                <View style={styles.retrySpecular} pointerEvents="none" />
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>FINANCIAL OVERVIEW</Text>
          <Pressable
            onPress={() => router.push("/(tabs)/fees")}
            style={styles.viewPill}
          >
            <View style={styles.viewPillSpecular} pointerEvents="none" />
            <Text style={styles.viewAll}>View fees ›</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <ActivityIndicator color={C.lavender} size="large" />
            <Text style={styles.loadingTitle}>
              {slowHint
                ? "Waking up the school server..."
                : "Loading your workspace..."}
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
              <Text style={styles.loadingText}>
                Fetching children, invoices, payments and attendance.
              </Text>
            )}
          </View>
        ) : (
          <>
            <View style={styles.metricsGrid}>
              <Metric
                index={0}
                label="TOTAL BILLED"
                value={money(invoiceSummary.billed)}
                caption={`${invoices.length} invoice(s)`}
                accent={C.lavender}
              />
              <Metric
                index={1}
                label="AMOUNT PAID"
                value={money(invoiceSummary.paid)}
                caption="Recorded payments"
                accent={C.green}
              />
              <Metric
                index={2}
                label="OUTSTANDING"
                value={money(invoiceSummary.balance)}
                caption={`${pendingInvoices.length} unpaid invoice(s)`}
                accent={C.yellow}
              />
              <Metric
                index={3}
                label="ATTENDANCE"
                value={`${attendanceRate}%`}
                caption="This month's rate"
                accent={C.lavender}
              />
            </View>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>QUICK ACCESS</Text>
            </View>

            <View style={styles.actions}>
              <QuickAction
                icon="♧"
                title="My children"
                description={`${children.length} linked student(s)`}
                onPress={() => router.push("/(tabs)/children")}
              />
              <QuickAction
                icon="₦"
                title="School fees"
                description={`${pendingInvoices.length} outstanding invoice(s)`}
                onPress={() => router.push("/(tabs)/fees")}
              />
              <QuickAction
                icon="✓"
                title="Attendance"
                description={`${currentMonthAttendance.length} record(s) this month`}
                onPress={() => router.push("/(tabs)/attendance")}
              />
              <QuickAction
                icon="◷"
                title="Payment history"
                description={`${payments.length} transaction(s)`}
                onPress={() => router.push("/(tabs)/fees")}
              />
              <QuickAction
                icon="◇"
                title="Examination results"
                description="View published academic results"
                onPress={() => router.push("/(tabs)/results")}
              />
              <QuickAction
                icon="◷"
                title="Class timetable"
                description="View the weekly lesson schedule"
                onPress={() => router.push("/(tabs)/timetable")}
              />
              <QuickAction
                icon="▣"
                title="Announcements"
                description="School news and important notices"
                onPress={() => router.push("/(tabs)/announcements")}
              />
              <QuickAction
                icon="▤"
                title="Payment receipts"
                description="View confirmed payment receipts"
                onPress={() => router.push("/(tabs)/receipts")}
              />
            </View>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>MY CHILDREN</Text>
              <Pressable
                onPress={() => router.push("/(tabs)/children")}
                style={styles.viewPill}
              >
                <View style={styles.viewPillSpecular} pointerEvents="none" />
                <Text style={styles.viewAll}>See all ›</Text>
              </Pressable>
            </View>

            {children.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.cardSpecular} pointerEvents="none" />
                <View style={styles.emptyIconBox}>
                  <View style={styles.emptyIconGlow} pointerEvents="none" />
                  <Text style={styles.emptyIconText}>GA</Text>
                </View>
                <Text style={styles.emptyTitle}>No linked children</Text>
                <Text style={styles.emptyText}>
                  Contact the school administrator to link your children&apos;s
                  records to this account.
                </Text>
              </View>
            ) : (
              <View style={styles.childList}>
                {children.slice(0, 4).map((child) => (
                  <Pressable
                    key={child._id}
                    onPress={() => router.push("/(tabs)/children")}
                    style={styles.childRow}
                  >
                    <View style={styles.cardSpecular} pointerEvents="none" />
                    <View style={styles.childGlow} pointerEvents="none" />

                    <View style={styles.childAvatar}>
                      <View style={styles.iconSpecular} pointerEvents="none" />
                      <Text style={styles.childAvatarText}>
                        {`${child.firstName?.[0] || ""}${child.lastName?.[0] || ""}`.toUpperCase() ||
                          "ST"}
                      </Text>
                    </View>
                    <View style={styles.childInfo}>
                      <Text style={styles.childName} numberOfLines={1}>
                        {getStudentName(child)}
                      </Text>
                      <Text style={styles.childClass} numberOfLines={1}>
                        {getClassName(child)}
                      </Text>
                    </View>
                    <View style={styles.arrowBox}>
                      <Text style={styles.rowArrow}>›</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>RECENT PAYMENTS</Text>
              <Pressable
                onPress={() => router.push("/(tabs)/fees")}
                style={styles.viewPill}
              >
                <View style={styles.viewPillSpecular} pointerEvents="none" />
                <Text style={styles.viewAll}>View history ›</Text>
              </Pressable>
            </View>

            {recentPayments.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.cardSpecular} pointerEvents="none" />
                <View style={styles.emptyIconBox}>
                  <View style={styles.emptyIconGlow} pointerEvents="none" />
                  <Text style={styles.emptyIconText}>₦</Text>
                </View>
                <Text style={styles.emptyText}>
                  Your payment transactions will appear here.
                </Text>
              </View>
            ) : (
              <View style={styles.paymentList}>
                {recentPayments.map((payment) => {
                  const status = String(
                    payment.status || "pending",
                  ).toLowerCase();
                  const successful = status === "successful";

                  return (
                    <View key={payment._id} style={styles.paymentRow}>
                      <View style={styles.cardSpecular} pointerEvents="none" />
                      <View style={styles.paymentGlow} pointerEvents="none" />

                      <View style={styles.paymentIcon}>
                        <View
                          style={styles.iconSpecular}
                          pointerEvents="none"
                        />
                        <Text style={styles.paymentIconText}>₦</Text>
                      </View>
                      <View style={styles.paymentInfo}>
                        <Text style={styles.paymentAmount} numberOfLines={1}>
                          {money(Number(payment.amount || 0))}
                        </Text>
                        <Text style={styles.paymentReference} numberOfLines={1}>
                          {payment.reference || "Payment transaction"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.paymentStatus,
                          successful
                            ? styles.successStatus
                            : styles.pendingStatus,
                        ]}
                      >
                        <Text
                          style={[
                            styles.paymentStatusText,
                            { color: successful ? C.green : C.yellow },
                          ]}
                        >
                          {status}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>Great Achievers</Text>
          <Text style={styles.footerText}>
            Your school. Your family. One connected workspace.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  bgWrap: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  orb: { position: "absolute", borderRadius: 999 },
  orbOne: {
    width: 360,
    height: 360,
    top: -110,
    right: -120,
    backgroundColor: C.violet,
  },
  orbTwo: {
    width: 320,
    height: 320,
    bottom: 20,
    left: -130,
    backgroundColor: C.indigo,
  },
  orbThree: {
    width: 280,
    height: 280,
    top: "44%",
    right: -100,
    backgroundColor: C.purpleDeep,
  },
  bgVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 8, 36, 0.44)",
  },
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 130 },

  cardSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255, 255, 255, 0.48)",
    borderRadius: 999,
  },
  iconSpecular: {
    position: "absolute",
    top: 0,
    left: 6,
    right: 6,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.65)",
  },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  brandGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: C.violet,
  },
  brandEyebrow: {
    color: C.lavenderSoft,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.6,
  },
  brandTitle: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 2,
  },
  profileButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(168, 85, 247, 0.25)",
    borderWidth: 1,
    borderColor: C.borderTop,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: C.violet,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  profileSpecular: {
    position: "absolute",
    top: 0,
    left: 8,
    right: 8,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.68)",
    borderRadius: 999,
  },
  profileGlow: {
    position: "absolute",
    width: 60,
    height: 60,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -20,
    right: -20,
  },
  profileButtonText: { color: C.white, fontWeight: "900", fontSize: 18 },

  welcomeCard: {
    backgroundColor: C.panel,
    borderRadius: 26,
    padding: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  welcomeOrb: {
    position: "absolute",
    right: -40,
    top: -65,
    width: 190,
    height: 190,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
  },
  welcomeOrbTwo: {
    position: "absolute",
    left: -50,
    bottom: -80,
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.18)",
  },
  welcomeEyebrow: {
    color: C.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  welcomeTitle: {
    color: C.white,
    fontSize: 29,
    fontWeight: "900",
    letterSpacing: -0.8,
    marginTop: 8,
  },
  welcomeText: {
    color: C.muted,
    fontSize: 12.5,
    lineHeight: 19,
    marginTop: 8,
    maxWidth: 280,
    fontWeight: "600",
  },
  welcomeFooter: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
  },
  welcomePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(34, 197, 94, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(110, 231, 183, 0.42)",
    overflow: "hidden",
  },
  welcomePillSpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 5,
    backgroundColor: C.green,
  },
  onlineText: { color: C.green, fontSize: 9.5, fontWeight: "800" },

  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 13,
    marginTop: 3,
  },
  sectionTitle: {
    color: C.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  viewPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.34)",
    overflow: "hidden",
  },
  viewPillSpecular: {
    position: "absolute",
    top: 0,
    left: 8,
    right: 8,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  viewAll: { color: C.lavenderSoft, fontSize: 10.5, fontWeight: "800" },

  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 24,
  },
  metric: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    borderRadius: 20,
    padding: 15,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  metricGlow: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.16)",
    top: -55,
    right: -40,
  },
  metricAccent: {
    width: 24,
    height: 3,
    borderRadius: 3,
    marginBottom: 11,
  },
  metricLabel: {
    color: C.lavenderSoft,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  metricValue: {
    color: C.white,
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.5,
    marginTop: 7,
  },
  metricCaption: {
    color: C.soft,
    fontSize: 9.5,
    marginTop: 5,
    fontWeight: "600",
  },

  actions: { gap: 10, marginBottom: 24 },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    borderRadius: 20,
    padding: 14,
    gap: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  actionGlow: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.14)",
    top: -60,
    right: -45,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  actionIconText: { color: C.lavenderSoft, fontSize: 19, fontWeight: "900" },
  actionCopy: { flex: 1, minWidth: 0 },
  actionTitle: { color: C.white, fontSize: 13.5, fontWeight: "800" },
  actionDescription: {
    color: C.muted,
    fontSize: 10.5,
    marginTop: 4,
    fontWeight: "600",
  },
  arrowBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionArrow: {
    color: C.lavender,
    fontSize: 19,
    fontWeight: "800",
    marginTop: -2,
  },

  childList: { gap: 10, marginBottom: 24 },
  childRow: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 20,
    padding: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.26,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  childGlow: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.14)",
    top: -55,
    right: -40,
  },
  childAvatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  childAvatarText: { color: C.white, fontSize: 14, fontWeight: "900" },
  childInfo: { flex: 1, minWidth: 0 },
  childName: { color: C.white, fontSize: 13, fontWeight: "800" },
  childClass: {
    color: C.muted,
    fontSize: 10.5,
    marginTop: 4,
    fontWeight: "600",
  },
  rowArrow: {
    color: C.lavender,
    fontSize: 19,
    fontWeight: "800",
    marginTop: -2,
  },

  paymentList: { gap: 10 },
  paymentRow: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 20,
    padding: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.26,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  paymentGlow: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.12)",
    top: -55,
    right: -40,
  },
  paymentIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  paymentIconText: { color: C.lavenderSoft, fontSize: 17, fontWeight: "900" },
  paymentInfo: { flex: 1, minWidth: 0 },
  paymentAmount: { color: C.white, fontSize: 13, fontWeight: "800" },
  paymentReference: {
    color: C.soft,
    fontSize: 10,
    marginTop: 4,
    fontWeight: "600",
  },
  paymentStatus: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  successStatus: { backgroundColor: "rgba(34, 197, 94, 0.16)" },
  pendingStatus: { backgroundColor: "rgba(245, 158, 11, 0.16)" },
  paymentStatusText: { fontSize: 9, fontWeight: "900" },

  emptyCard: {
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 22,
    padding: 24,
    marginBottom: 22,
    overflow: "hidden",
  },
  emptyIconBox: {
    width: 54,
    height: 54,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    overflow: "hidden",
    marginBottom: 12,
  },
  emptyIconGlow: {
    position: "absolute",
    width: 70,
    height: 70,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -20,
    right: -20,
  },
  emptyIconText: { color: C.white, fontSize: 17, fontWeight: "900" },
  emptyTitle: {
    color: C.white,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyText: {
    color: C.muted,
    fontSize: 11.5,
    lineHeight: 18,
    marginTop: 7,
    textAlign: "center",
    maxWidth: 280,
  },

  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "rgba(244, 63, 94, 0.16)",
    borderColor: "rgba(255, 138, 160, 0.45)",
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginBottom: 20,
    overflow: "hidden",
  },
  errorDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#FB7185",
    marginTop: 5,
  },
  errorTitle: { color: "#FFB4C4", fontSize: 12, fontWeight: "800" },
  errorText: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
    fontWeight: "600",
  },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 11,
    backgroundColor: "#7c3aed",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  retrySpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  retryText: { color: C.white, fontSize: 10.5, fontWeight: "800" },

  loadingCard: {
    alignItems: "center",
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    overflow: "hidden",
    marginBottom: 22,
  },
  loadingTitle: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 14,
  },
  loadingText: {
    color: C.muted,
    fontSize: 11.5,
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

  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    alignItems: "center",
    marginTop: 27,
    paddingTop: 17,
  },
  footerTitle: { color: C.lavender, fontSize: 11.5, fontWeight: "800" },
  footerText: {
    color: C.soft,
    fontSize: 10,
    marginTop: 6,
    fontWeight: "600",
  },
});
