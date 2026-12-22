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
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import api from "../../services/api";

type Child = {
  _id: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  admissionNumber?: string;
  admissionNo?: string;
  gender?: string;
  dateOfBirth?: string;
  dob?: string;
  className?: string;
  class?: any;
  currentClass?: any;
  arm?: string;
  section?: string;
  studentStatus?: string;
  status?: string;
  photo?: string;
  profileImage?: string;
  guardian?: any;
};

const REQUEST_TIMEOUT_MS = 100_000;
const SLOW_SERVER_HINT_MS = 8_000;

const C = {
  bg: "#120824",
  panel: "rgba(255,255,255,0.06)",
  panel2: "rgba(255,255,255,0.11)",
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

function unwrapArray(response: any): any[] {
  const data = response?.data ?? response;
  if (Array.isArray(data)) return data;

  for (const key of ["children", "students", "data", "items"]) {
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data?.[key])) return data.data[key];
  }

  return [];
}

function fullName(child: Child) {
  return (
    [child.firstName, child.middleName, child.lastName]
      .filter(Boolean)
      .join(" ") || "Student"
  );
}

function className(child: Child) {
  const value =
    child.className ||
    child.currentClass?.name ||
    child.class?.name ||
    child.class?.className ||
    "";

  return (
    [value, child.arm || child.section].filter(Boolean).join(" ") ||
    "Class not assigned"
  );
}

function formatDate(value?: string) {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not provided";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function initials(child: Child) {
  return (
    `${child.firstName?.[0] || ""}${child.lastName?.[0] || ""}`.toUpperCase() ||
    "ST"
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.detail}>
      <View style={styles.detailSpecular} pointerEvents="none" />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || "Not provided"}</Text>
    </View>
  );
}

export default function ChildrenScreen() {
  const [children, setChildren] = useState<Child[]>([]);
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState("");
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

  const loadChildren = useCallback(async () => {
    setError("");
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const response = await withTimeout(
        api.get("/parent/children"),
        REQUEST_TIMEOUT_MS,
      );
      const result = unwrapArray(response);

      setChildren(
        result
          .map((item: any) => ({
            ...item,
            _id: String(item._id || item.id || ""),
          }))
          .filter((item: Child) => item._id),
      );
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          e?.message ||
          "Unable to load your children's records.",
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
      void loadChildren();
    }, [loadChildren]),
  );

  const filteredChildren = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return children;

    return children.filter((child) =>
      [
        fullName(child),
        child.admissionNumber,
        child.admissionNo,
        className(child),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [children, search]);

  const refresh = () => {
    setRefreshing(true);
    void loadChildren();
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
        keyboardShouldPersistTaps="handled"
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
          <View style={styles.topRow}>
            <View style={styles.brandGlass}>
              <View style={styles.brandDot} />
              <View>
                <Text style={styles.brand}>GREAT ACHIEVERS</Text>
                <Text style={styles.smallLabel}>PARENT PORTAL</Text>
              </View>
            </View>

            <View style={styles.headerIcon}>
              <View style={styles.iconSpecular} pointerEvents="none" />
              <View style={styles.iconGlow} pointerEvents="none" />
              <Text style={styles.headerIconText}>âŒ‚</Text>
            </View>
          </View>

          <View style={styles.eyebrowPill}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrow}>PARENT WORKSPACE</Text>
          </View>

          <Text style={styles.title}>My children</Text>
          <Text style={styles.subtitle}>
            View your linked children&apos;s school information.
          </Text>
        </Animated.View>

        <View style={styles.countCard}>
          <View style={styles.cardSpecular} pointerEvents="none" />
          <View style={styles.countGlowOne} pointerEvents="none" />
          <View style={styles.countGlowTwo} pointerEvents="none" />

          <View>
            <Text style={styles.countLabel}>LINKED STUDENTS</Text>
            <Text style={styles.countValue}>{children.length}</Text>
          </View>
          <View style={styles.countIcon}>
            <View style={styles.iconSpecular} pointerEvents="none" />
            <Text style={styles.countIconText}>â™§</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <View style={styles.searchTopSheen} pointerEvents="none" />
          <Text style={styles.searchIcon}>âŒ•</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, admission number or class"
            placeholderTextColor={C.soft}
            style={styles.searchInput}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")} style={styles.clearPill}>
              <Text style={styles.clearSearch}>Clear</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>STUDENT RECORDS</Text>
          <Text style={styles.resultCount}>
            {filteredChildren.length} found
          </Text>
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <ActivityIndicator size="large" color={C.lavender} />
            <Text style={styles.loadingTitle}>
              {slowHint
                ? "Waking up the school server..."
                : "Loading student records..."}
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
                Fetching linked children from the school.
              </Text>
            )}
          </View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconText}>!</Text>
            </View>
            <Text style={styles.emptyTitle}>Could not load records</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.primaryButton}>
              <View style={styles.primarySpecular} pointerEvents="none" />
              <Text style={styles.primaryButtonText}>Try again</Text>
            </Pressable>
          </View>
        ) : children.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconText}>â™§</Text>
            </View>
            <Text style={styles.emptyTitle}>No children linked yet</Text>
            <Text style={styles.emptyText}>
              Contact the school administrator and ask them to link your
              children&apos;s student records to your parent account.
            </Text>
          </View>
        ) : filteredChildren.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <View style={styles.emptyIconBox}>
              <View style={styles.emptyIconGlow} pointerEvents="none" />
              <Text style={styles.emptyIconText}>âŒ•</Text>
            </View>
            <Text style={styles.emptyTitle}>No matching students</Text>
            <Text style={styles.emptyText}>
              Try a different name, admission number or class.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredChildren.map((child) => {
              const expanded = expandedId === child._id;
              const name = fullName(child);
              const admission =
                child.admissionNumber || child.admissionNo || "Not assigned";

              return (
                <View key={child._id} style={styles.studentCard}>
                  <View style={styles.cardSpecular} pointerEvents="none" />
                  <View style={styles.studentGlow} pointerEvents="none" />

                  <Pressable
                    onPress={() => setExpandedId(expanded ? "" : child._id)}
                    style={styles.studentTop}
                  >
                    <View style={styles.avatar}>
                      <View style={styles.iconSpecular} pointerEvents="none" />
                      <View style={styles.avatarGlow} pointerEvents="none" />
                      <Text style={styles.avatarText}>{initials(child)}</Text>
                    </View>

                    <View style={styles.studentInfo}>
                      <Text style={styles.studentName} numberOfLines={2}>
                        {name}
                      </Text>
                      <Text style={styles.admission}>{admission}</Text>
                      <View style={styles.classPill}>
                        <View
                          style={styles.classPillSpecular}
                          pointerEvents="none"
                        />
                        <Text style={styles.classPillText}>
                          {className(child)}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.expandButton,
                        expanded && styles.expandButtonActive,
                      ]}
                    >
                      <View style={styles.iconSpecular} pointerEvents="none" />
                      <Text style={styles.expandText}>
                        {expanded ? "âˆ’" : "+"}
                      </Text>
                    </View>
                  </Pressable>

                  {expanded && (
                    <View style={styles.expandedDetails}>
                      <View style={styles.detailGrid}>
                        <Detail label="First name" value={child.firstName} />
                        <Detail label="Last name" value={child.lastName} />
                        <Detail label="Gender" value={child.gender} />
                        <Detail
                          label="Date of birth"
                          value={formatDate(child.dateOfBirth || child.dob)}
                        />
                        <Detail label="Class" value={className(child)} />
                        <Detail label="Admission number" value={admission} />
                      </View>

                      <View style={styles.statusRow}>
                        <Text style={styles.statusLabel}>Student status</Text>
                        <View style={styles.statusPill}>
                          <View style={styles.statusDot} />
                          <Text style={styles.statusValue}>
                            {child.studentStatus || child.status || "Active"}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.note}>
          <Text style={styles.noteText}>
            Student information is provided by Great Achievers. For corrections
            to a student&apos;s personal information, please contact the school
            administration.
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
  brand: {
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "900",
    color: C.lavenderSoft,
  },
  smallLabel: {
    color: C.soft,
    fontSize: 9,
    letterSpacing: 1.8,
    marginTop: 3,
    fontWeight: "700",
  },
  headerIcon: {
    width: 50,
    height: 50,
    borderRadius: 17,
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
  iconGlow: {
    position: "absolute",
    width: 60,
    height: 60,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -20,
    right: -20,
  },
  headerIconText: { color: C.white, fontSize: 24, fontWeight: "800" },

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
    backgroundColor: C.lavender,
  },
  eyebrow: {
    color: C.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  title: {
    color: C.white,
    fontSize: 31,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 36,
  },
  subtitle: {
    color: C.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },

  countCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 24,
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
  },
  countGlowOne: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    top: -100,
    right: -70,
  },
  countGlowTwo: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.16)",
    bottom: -80,
    left: -55,
  },
  countLabel: {
    color: C.lavenderSoft,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  countValue: {
    color: C.white,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1,
    marginTop: 4,
  },
  countIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.34)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  countIconText: { color: C.lavenderSoft, fontSize: 25, fontWeight: "800" },

  searchBox: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 16,
    paddingHorizontal: 13,
    marginBottom: 22,
    overflow: "hidden",
  },
  searchTopSheen: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.38)",
  },
  searchIcon: { color: C.lavender, fontSize: 23, marginRight: 9 },
  searchInput: {
    flex: 1,
    color: C.white,
    fontSize: 12.5,
    paddingVertical: 13,
    fontWeight: "600",
  },
  clearPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.34)",
  },
  clearSearch: { color: C.lavenderSoft, fontSize: 10, fontWeight: "800" },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    color: C.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  resultCount: { color: C.muted, fontSize: 10.5, fontWeight: "600" },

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

  list: { gap: 12 },
  studentCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    borderRadius: 22,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  studentGlow: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.14)",
    top: -65,
    right: -45,
  },
  studentTop: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.36)",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  avatarGlow: {
    position: "absolute",
    width: 70,
    height: 70,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -22,
    right: -22,
  },
  avatarText: { color: C.white, fontSize: 16, fontWeight: "900" },
  studentInfo: { flex: 1, minWidth: 0 },
  studentName: { color: C.white, fontSize: 14, fontWeight: "800" },
  admission: {
    color: C.muted,
    fontSize: 10.5,
    marginTop: 4,
    fontWeight: "600",
  },
  classPill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.34)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
    marginTop: 7,
    overflow: "hidden",
  },
  classPillSpecular: {
    position: "absolute",
    top: 0,
    left: 6,
    right: 6,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  classPillText: { color: C.lavenderSoft, fontSize: 9.5, fontWeight: "800" },
  expandButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  expandButtonActive: {
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderColor: "rgba(216, 180, 254, 0.48)",
  },
  expandText: {
    color: C.lavenderSoft,
    fontSize: 20,
    fontWeight: "800",
    marginTop: -2,
  },

  expandedDetails: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    padding: 15,
  },
  detailGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  detail: {
    width: "47%",
    flexGrow: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    overflow: "hidden",
  },
  detailSpecular: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  detailLabel: {
    color: C.soft,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  detailValue: {
    color: C.white,
    fontSize: 11.5,
    fontWeight: "700",
    marginTop: 5,
  },
  statusRow: {
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusLabel: { color: C.muted, fontSize: 10.5, fontWeight: "600" },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(34, 197, 94, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(110, 231, 183, 0.42)",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: C.green,
  },
  statusValue: { color: C.green, fontSize: 10, fontWeight: "800" },

  emptyCard: {
    alignItems: "center",
    padding: 26,
    borderRadius: 24,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    overflow: "hidden",
    marginBottom: 22,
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
  emptyIconText: { color: C.white, fontSize: 24, fontWeight: "900" },
  emptyTitle: {
    color: C.white,
    fontSize: 15.5,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyText: {
    color: C.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 9,
    maxWidth: 280,
  },
  primaryButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: "#7c3aed",
    marginTop: 17,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.38)",
    borderBottomColor: "rgba(76,29,149,0.6)",
    overflow: "hidden",
  },
  primarySpecular: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.68)",
  },
  primaryButtonText: { color: C.white, fontSize: 11.5, fontWeight: "800" },

  note: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 25,
    paddingTop: 15,
  },
  noteText: {
    color: C.soft,
    fontSize: 10,
    lineHeight: 17,
    textAlign: "center",
    fontWeight: "600",
  },
});

