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
import { useFocusEffect } from "expo-router";

import api from "../../services/api";

type AttendanceStatus = "present" | "absent" | "late" | "excused" | "other";

type Child = {
  _id: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  admissionNumber?: string;
  className?: string;
};

type AttendanceRecord = {
  id: string;
  date: Date;
  status: AttendanceStatus;
  studentId: string;
  studentName: string;
  remarks?: string;
};

const REQUEST_TIMEOUT_MS = 100_000;
const SLOW_SERVER_HINT_MS = 8_000;

const COLORS = {
  background: "#120824",
  surface: "rgba(255,255,255,0.06)",
  surfaceStrong: "rgba(255,255,255,0.11)",
  border: "rgba(255,255,255,0.16)",
  borderTop: "rgba(255,255,255,0.46)",
  violet: "#a855f7",
  indigo: "#6366f1",
  purple: "#9333EA",
  purpleDeep: "#4c1d95",
  purpleLight: "#C084FC",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  white: "#FFFFFF",
  muted: "#B8A9D6",
  soft: "#8E7DB0",
  green: "#86EFAC",
  yellow: "#FCD34D",
  red: "#FDA4AF",
  blue: "#93C5FD",
  errorText: "#FFB4C4",
  errorBg: "rgba(244,63,94,0.16)",
  errorBorder: "rgba(255,138,160,0.45)",
};

const STATUS_STYLE: Record<
  AttendanceStatus,
  { color: string; background: string; label: string }
> = {
  present: {
    color: COLORS.green,
    background: "rgba(34,197,94,0.16)",
    label: "Present",
  },
  absent: {
    color: COLORS.red,
    background: "rgba(244,63,94,0.16)",
    label: "Absent",
  },
  late: {
    color: COLORS.yellow,
    background: "rgba(245,158,11,0.16)",
    label: "Late",
  },
  excused: {
    color: COLORS.blue,
    background: "rgba(59,130,246,0.16)",
    label: "Excused",
  },
  other: {
    color: COLORS.muted,
    background: "rgba(255,255,255,0.08)",
    label: "Recorded",
  },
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

function extractArray(response: any, possibleKeys: string[]): any[] {
  const data = response?.data ?? response;

  if (Array.isArray(data)) return data;

  for (const key of possibleKeys) {
    if (Array.isArray(data?.[key])) {
      return data[key];
    }
  }

  return [];
}

function getName(person: any): string {
  if (!person) return "Student";

  if (typeof person === "string") return "";

  return [person.firstName, person.middleName, person.lastName]
    .filter(Boolean)
    .join(" ");
}

function normaliseStatus(value: unknown): AttendanceStatus {
  const status = String(value || "").toLowerCase().trim();

  if (["present", "p"].includes(status)) return "present";
  if (["absent", "a"].includes(status)) return "absent";
  if (["late", "l"].includes(status)) return "late";
  if (["excused", "e"].includes(status)) return "excused";

  return "other";
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString("en-NG", {
    month: "long",
    year: "numeric",
  });
}

function getMonthBounds(date: Date) {
  return {
    start: new Date(date.getFullYear(), date.getMonth(), 1),
    end: new Date(date.getFullYear(), date.getMonth() + 1, 1),
  };
}

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <View style={styles.summaryCard}>
      <View style={styles.cardSpecular} pointerEvents="none" />
      <View style={styles.summaryGlow} pointerEvents="none" />
      <View style={styles.summaryTop}>
        <View style={[styles.summaryDot, { backgroundColor: color }]} />
        <Text style={styles.summaryLabel}>{label}</Text>
      </View>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
    </View>
  );
}

function StatusBadge({ status }: { status: AttendanceStatus }) {
  const config = STATUS_STYLE[status];

  return (
    <View
      style={[styles.statusBadge, { backgroundColor: config.background }]}
    >
      <View style={[styles.statusDot, { backgroundColor: config.color }]} />
      <Text style={[styles.statusText, { color: config.color }]}>
        {config.label}
      </Text>
    </View>
  );
}

export default function AttendanceScreen() {
  const [children, setChildren] = useState<Child[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  const [selectedChild, setSelectedChild] = useState("all");
  const [monthOffset, setMonthOffset] = useState(0);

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
      if (slowHintTimerRef.current) {
        clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
    };
  }, [orbOne, orbTwo, orbThree, headerEnter]);

  const loadAttendance = useCallback(async () => {
    setError("");
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const [childrenResponse, attendanceResponse] = await withTimeout(
        Promise.all([
          api.get("/parent/children"),
          api.get("/parent/attendance"),
        ]),
        REQUEST_TIMEOUT_MS,
      );

      const childData = extractArray(childrenResponse, [
        "children",
        "students",
        "data",
      ]);

      const attendanceData = extractArray(attendanceResponse, [
        "attendance",
        "records",
        "items",
        "data",
      ]);

      const validChildren: Child[] = childData
        .map((child: any) => ({
          _id: String(child._id || child.id || ""),
          firstName: child.firstName || "",
          middleName: child.middleName || "",
          lastName: child.lastName || "",
          admissionNumber: child.admissionNumber || "",
          className:
            child.class?.name ||
            child.className ||
            child.currentClass?.name ||
            "",
        }))
        .filter((child: Child) => child._id);

      const childNames = new Map(
        validChildren.map((child) => [
          child._id,
          getName(child) || "Student",
        ]),
      );

      const records: AttendanceRecord[] = attendanceData
        .map((item: any, index: number) => {
          const student = item.student || item.child || item.studentId;

          const studentId =
            typeof student === "string"
              ? student
              : String(student?._id || student?.id || "");

          const rawDate =
            item.date ||
            item.attendanceDate ||
            item.markedAt ||
            item.createdAt;

          const date = new Date(rawDate);

          if (Number.isNaN(date.getTime())) return null;

          const studentName =
            getName(student) ||
            item.studentName ||
            item.childName ||
            childNames.get(studentId) ||
            "Student";

          return {
            id: String(item._id || item.id || `${studentId}-${index}`),
            date,
            status: normaliseStatus(item.status),
            studentId,
            studentName,
            remarks: item.remarks || item.remark || item.note || "",
          };
        })
        .filter(Boolean) as AttendanceRecord[];

      records.sort((a, b) => b.date.getTime() - a.date.getTime());

      setChildren(validChildren);
      setAttendance(records);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Unable to load attendance records. Please try again.",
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
      void loadAttendance();
    }, [loadAttendance]),
  );

  const viewDate = useMemo(
    () =>
      new Date(
        new Date().getFullYear(),
        new Date().getMonth() + monthOffset,
        1,
      ),
    [monthOffset],
  );

  const monthRecords = useMemo(() => {
    const { start, end } = getMonthBounds(viewDate);

    return attendance.filter((record) => {
      const matchesMonth = record.date >= start && record.date < end;

      const matchesChild =
        selectedChild === "all" || record.studentId === selectedChild;

      return matchesMonth && matchesChild;
    });
  }, [attendance, viewDate, selectedChild]);

  const summary = useMemo(() => {
    const result = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      other: 0,
      total: monthRecords.length,
    };

    monthRecords.forEach((record) => {
      result[record.status] += 1;
    });

    const counted = result.present + result.absent + result.late;

    const rate = counted
      ? Math.round(((result.present + result.late) / counted) * 100)
      : 0;

    return { ...result, rate };
  }, [monthRecords]);

  const refresh = () => {
    setRefreshing(true);
    void loadAttendance();
  };

  const goToPreviousMonth = () => {
    setMonthOffset((value) => value - 1);
  };

  const goToNextMonth = () => {
    if (monthOffset >= 0) return;
    setMonthOffset((value) => value + 1);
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
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.background}
      />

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
            tintColor={COLORS.lavender}
            colors={[COLORS.violet]}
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
          <View style={styles.topRow}>
            <View style={styles.brandGlass}>
              <View style={styles.brandDot} />
              <View>
                <Text style={styles.brand}>GREAT ACHIEVERS</Text>
                <Text style={styles.smallLabel}>PARENT PORTAL</Text>
              </View>
            </View>

            <View style={styles.headerIcon}>
              <View style={styles.headerIconSpecular} pointerEvents="none" />
              <Text style={styles.headerIconText}>âœ“</Text>
            </View>
          </View>

          <View style={styles.eyebrowPill}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrow}>PARENT WORKSPACE</Text>
          </View>

          <Text style={styles.title}>Attendance</Text>
          <Text style={styles.subtitle}>
            Keep track of your children&apos;s school attendance.
          </Text>
        </Animated.View>

        <View style={styles.monthSelector}>
          <View style={styles.cardSpecular} pointerEvents="none" />

          <Pressable onPress={goToPreviousMonth} style={styles.monthButton}>
            <View style={styles.monthButtonSpecular} pointerEvents="none" />
            <Text style={styles.monthButtonText}>â€¹</Text>
          </Pressable>

          <View style={styles.monthTitleWrap}>
            <Text style={styles.monthTitle}>{formatMonth(viewDate)}</Text>
            <Text style={styles.monthCaption}>Monthly attendance report</Text>
          </View>

          <Pressable
            onPress={goToNextMonth}
            disabled={monthOffset >= 0}
            style={[
              styles.monthButton,
              monthOffset >= 0 && styles.disabledButton,
            ]}
          >
            <View style={styles.monthButtonSpecular} pointerEvents="none" />
            <Text style={styles.monthButtonText}>â€º</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>CHOOSE A CHILD</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.childFilters}
        >
          <Pressable
            onPress={() => setSelectedChild("all")}
            style={[
              styles.childChip,
              selectedChild === "all" && styles.childChipActive,
            ]}
          >
            {selectedChild === "all" && (
              <View style={styles.chipSpecular} pointerEvents="none" />
            )}
            <Text
              style={[
                styles.childChipText,
                selectedChild === "all" && styles.childChipTextActive,
              ]}
            >
              All children
            </Text>
          </Pressable>

          {children.map((child) => {
            const name = getName(child) || "Student";
            const active = selectedChild === child._id;

            return (
              <Pressable
                key={child._id}
                onPress={() => setSelectedChild(child._id)}
                style={[styles.childChip, active && styles.childChipActive]}
              >
                {active && (
                  <View style={styles.chipSpecular} pointerEvents="none" />
                )}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.childChipText,
                    active && styles.childChipTextActive,
                  ]}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.rateCard}>
          <View style={styles.cardSpecular} pointerEvents="none" />
          <View style={styles.rateGlowOne} pointerEvents="none" />
          <View style={styles.rateGlowTwo} pointerEvents="none" />

          <View style={styles.rateHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rateLabel}>ATTENDANCE RATE</Text>
              <Text style={styles.rateDescription}>
                Present and late records this month
              </Text>
            </View>

            <Text style={styles.rateValue}>{summary.rate}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.max(0, summary.rate))}%` },
              ]}
            />
          </View>

          <Text style={styles.rateFootnote}>
            Based on {summary.total} attendance records
          </Text>
        </View>

        <Text style={styles.sectionTitle}>MONTHLY SUMMARY</Text>

        <View style={styles.summaryGrid}>
          <SummaryCard
            label="Present"
            value={summary.present}
            color={COLORS.green}
          />
          <SummaryCard
            label="Absent"
            value={summary.absent}
            color={COLORS.red}
          />
          <SummaryCard
            label="Late"
            value={summary.late}
            color={COLORS.yellow}
          />
          <SummaryCard
            label="Excused"
            value={summary.excused}
            color={COLORS.blue}
          />
        </View>

        <View style={styles.recordsHeader}>
          <View>
            <Text style={styles.recordsTitle}>Attendance history</Text>
            <Text style={styles.recordsSubtitle}>
              {monthRecords.length} records found
            </Text>
          </View>

          <Pressable onPress={refresh} style={styles.refreshButton}>
            <View style={styles.refreshSpecular} pointerEvents="none" />
            <Text style={styles.refreshButtonText}>Refresh</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <ActivityIndicator size="large" color={COLORS.lavender} />
            <Text style={styles.loadingTitle}>
              {slowHint
                ? "Waking up the school server..."
                : "Loading attendance..."}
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
                Fetching attendance records for your children.
              </Text>
            )}
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconGlyph}>!</Text>
            </View>
            <Text style={styles.emptyTitle}>Unable to load attendance</Text>
            <Text style={styles.emptyDescription}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retryButton}>
              <View style={styles.retrySpecular} pointerEvents="none" />
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : children.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconGlyph}>â—Ž</Text>
            </View>
            <Text style={styles.emptyTitle}>No linked children</Text>
            <Text style={styles.emptyDescription}>
              Your school administrator needs to link your student records to
              your parent account.
            </Text>
          </View>
        ) : monthRecords.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconGlyph}>â—·</Text>
            </View>
            <Text style={styles.emptyTitle}>No attendance records</Text>
            <Text style={styles.emptyDescription}>
              There are no attendance records for this child and month yet.
            </Text>
          </View>
        ) : (
          <View style={styles.recordsList}>
            {monthRecords.map((record) => (
              <View key={record.id} style={styles.recordCard}>
                <View style={styles.cardSpecular} pointerEvents="none" />
                <View style={styles.recordGlow} pointerEvents="none" />

                <View style={styles.recordDateBox}>
                  <View
                    style={styles.recordDateSpecular}
                    pointerEvents="none"
                  />
                  <Text style={styles.recordDay}>{record.date.getDate()}</Text>
                  <Text style={styles.recordMonth}>
                    {record.date.toLocaleDateString("en-NG", {
                      month: "short",
                    })}
                  </Text>
                </View>

                <View style={styles.recordMain}>
                  <Text style={styles.recordStudent} numberOfLines={1}>
                    {record.studentName}
                  </Text>
                  <Text style={styles.recordDate}>
                    {formatDate(record.date)}
                  </Text>
                  {record.remarks ? (
                    <Text style={styles.recordRemarks} numberOfLines={2}>
                      {record.remarks}
                    </Text>
                  ) : null}
                </View>

                <StatusBadge status={record.status} />
              </View>
            ))}
          </View>
        )}

        <View style={styles.footerNote}>
          <Text style={styles.footerNoteText}>
            Attendance information is provided by the school. Contact the
            school office if you notice an incorrect record.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  bgWrap: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
  },
  orbOne: {
    width: 360,
    height: 360,
    top: -110,
    right: -120,
    backgroundColor: COLORS.violet,
  },
  orbTwo: {
    width: 320,
    height: 320,
    bottom: 20,
    left: -130,
    backgroundColor: COLORS.indigo,
  },
  orbThree: {
    width: 280,
    height: 280,
    top: "44%",
    right: -100,
    backgroundColor: COLORS.purpleDeep,
  },
  bgVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 8, 36, 0.44)",
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 130,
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

  topRow: {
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: COLORS.violet,
  },
  brand: {
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "900",
    color: COLORS.lavenderSoft,
  },
  smallLabel: {
    color: COLORS.soft,
    fontSize: 9,
    letterSpacing: 1.8,
    marginTop: 3,
    fontWeight: "700",
  },
  headerIcon: {
    height: 52,
    width: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.25)",
    borderWidth: 1,
    borderColor: COLORS.borderTop,
    overflow: "hidden",
    shadowColor: COLORS.violet,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  headerIconSpecular: {
    position: "absolute",
    top: 0,
    left: 9,
    right: 9,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.65)",
    borderRadius: 999,
  },
  headerIconText: {
    fontSize: 26,
    color: COLORS.lavenderSoft,
    fontWeight: "800",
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
    backgroundColor: COLORS.lavender,
  },
  eyebrow: {
    color: COLORS.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  title: {
    color: COLORS.white,
    fontSize: 31,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 36,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },

  monthSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    borderRadius: 20,
    marginBottom: 22,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  monthButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  monthButtonSpecular: {
    position: "absolute",
    top: 0,
    left: 8,
    right: 8,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  monthButtonText: {
    color: COLORS.white,
    fontSize: 27,
    lineHeight: 30,
  },
  disabledButton: {
    opacity: 0.28,
  },
  monthTitleWrap: {
    alignItems: "center",
  },
  monthTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  monthCaption: {
    color: COLORS.soft,
    fontSize: 10,
    marginTop: 4,
    fontWeight: "600",
  },

  sectionTitle: {
    color: COLORS.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
    marginBottom: 10,
  },
  childFilters: {
    gap: 9,
    paddingBottom: 20,
  },
  childChip: {
    maxWidth: 200,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },
  childChipActive: {
    backgroundColor: "rgba(168, 85, 247, 0.30)",
    borderColor: "rgba(216, 180, 254, 0.55)",
    borderTopColor: "rgba(255,255,255,0.72)",
    shadowColor: "#A855F7",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  chipSpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  childChipText: {
    color: COLORS.muted,
    fontSize: 11.5,
    fontWeight: "700",
  },
  childChipTextActive: {
    color: COLORS.white,
    fontWeight: "800",
  },

  rateCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    borderRadius: 24,
    padding: 20,
    marginBottom: 22,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
  },
  rateGlowOne: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    top: -110,
    right: -70,
  },
  rateGlowTwo: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.18)",
    bottom: -90,
    left: -60,
  },
  rateHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  rateLabel: {
    color: COLORS.lavenderSoft,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  rateDescription: {
    color: COLORS.muted,
    fontSize: 10.5,
    marginTop: 6,
    fontWeight: "600",
  },
  rateValue: {
    color: COLORS.white,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1.2,
  },
  progressTrack: {
    height: 8,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 20,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: COLORS.lavenderSoft,
    borderRadius: 20,
  },
  rateFootnote: {
    color: COLORS.soft,
    fontSize: 10.5,
    marginTop: 11,
    fontWeight: "600",
  },

  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 24,
  },
  summaryCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    borderRadius: 20,
    padding: 15,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  summaryGlow: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.16)",
    top: -55,
    right: -40,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 6,
  },
  summaryDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  summaryValue: {
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.8,
  },

  recordsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  recordsTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  recordsSubtitle: {
    color: COLORS.soft,
    fontSize: 10.5,
    marginTop: 5,
    fontWeight: "600",
  },
  refreshButton: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.36)",
    borderRadius: 11,
    overflow: "hidden",
  },
  refreshSpecular: {
    position: "absolute",
    top: 0,
    left: 9,
    right: 9,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  refreshButtonText: {
    color: COLORS.lavenderSoft,
    fontSize: 11,
    fontWeight: "800",
  },

  loadingCard: {
    alignItems: "center",
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
  },
  loadingTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 14,
  },
  loadingSub: {
    color: COLORS.muted,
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

  recordsList: {
    gap: 11,
  },
  recordCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    borderRadius: 20,
    gap: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  recordGlow: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.12)",
    top: -60,
    right: -45,
  },
  recordDateBox: {
    width: 48,
    height: 54,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    overflow: "hidden",
  },
  recordDateSpecular: {
    position: "absolute",
    top: 0,
    left: 8,
    right: 8,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  recordDay: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: "900",
  },
  recordMonth: {
    color: COLORS.lavender,
    fontSize: 9.5,
    fontWeight: "800",
  },
  recordMain: {
    flex: 1,
    minWidth: 0,
  },
  recordStudent: {
    color: COLORS.white,
    fontSize: 13.5,
    fontWeight: "800",
  },
  recordDate: {
    color: COLORS.soft,
    fontSize: 10,
    marginTop: 5,
    fontWeight: "600",
  },
  recordRemarks: {
    color: COLORS.muted,
    fontSize: 10.5,
    marginTop: 5,
    lineHeight: 15,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
    gap: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.3,
  },

  emptyCard: {
    padding: 26,
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopColor: COLORS.borderTop,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  emptyIconBox: {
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
  emptyIconGlyph: {
    color: COLORS.white,
    fontSize: 26,
    fontWeight: "900",
  },
  emptyTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 9,
    maxWidth: 280,
  },
  retryButton: {
    backgroundColor: "#7c3aed",
    borderRadius: 13,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 17,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.38)",
    borderBottomColor: "rgba(76,29,149,0.6)",
    overflow: "hidden",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
  },
  retrySpecular: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.68)",
  },
  retryText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "800",
  },

  footerNote: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 25,
    paddingTop: 16,
  },
  footerNoteText: {
    color: COLORS.soft,
    fontSize: 10,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "600",
  },
});
