import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { authService } from "../services/auth";
import { School, schoolService } from "../services/schools";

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
  danger: "#FDA4AF",
  dangerBg: "rgba(244, 63, 94, 0.14)",
  dangerBorder: "rgba(255, 138, 160, 0.36)",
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

interface SchoolCardProps {
  school: School;
  index: number;
  isSelected: boolean;
  onPress: (school: School) => void;
}

function SchoolCard({ school, index, isSelected, onPress }: SchoolCardProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const pressGlow = useRef(new Animated.Value(0)).current;
  const enterOpacity = useRef(new Animated.Value(0)).current;
  const enterTranslateY = useRef(new Animated.Value(24)).current;
  const iconPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(enterOpacity, {
        toValue: 1,
        duration: 420,
        delay: index * 85,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(enterTranslateY, {
        toValue: 0,
        delay: index * 85,
        friction: 7,
        tension: 70,
        useNativeDriver: true,
      }),
    ]).start();
  }, [enterOpacity, enterTranslateY, index]);

  useEffect(() => {
    if (!isSelected) {
      iconPulse.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(iconPulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(iconPulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [isSelected, iconPulse]);

  const handlePressIn = () => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.97,
        friction: 6,
        tension: 220,
        useNativeDriver: true,
      }),
      Animated.timing(pressGlow, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 180,
        useNativeDriver: true,
      }),
      Animated.timing(pressGlow, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const iconGlowOpacity = iconPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.85],
  });

  return (
    <Animated.View
      style={{
        opacity: enterOpacity,
        transform: [{ translateY: enterTranslateY }, { scale }],
      }}
    >
      <Pressable
        onPress={() => onPress(school)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={styles.cardPressable}
      >
        <View style={styles.cardGlass}>
          {/* Top specular highlight */}
          <View style={styles.cardSpecular} pointerEvents="none" />

          {/* Subtle ambient glow inside card */}
          <View style={styles.cardInnerGlow} pointerEvents="none" />

          {/* Press/selection glow overlay (native driver opacity only) */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.cardGlowOverlay,
              {
                opacity: isSelected ? Animated.add(pressGlow, 0.65) : pressGlow,
              },
            ]}
          />

          <View style={styles.schoolIcon}>
            {isSelected ? (
              <Animated.View
                style={[styles.schoolIconGlow, { opacity: iconGlowOpacity }]}
              />
            ) : null}
            <View style={styles.schoolIconSpecular} />
            <Text style={styles.schoolIconText}>GA</Text>
          </View>

          <View style={styles.schoolInfo}>
            <Text style={styles.schoolName} numberOfLines={2}>
              {school.name}
            </Text>
            <View style={styles.schoolCodeRow}>
              <View style={styles.codeDot} />
              <Text style={styles.schoolCode}>
                {school.code || school.slug}
              </Text>
            </View>
          </View>

          {isSelected ? (
            <View style={styles.spinnerWrap}>
              <ActivityIndicator size="small" color={PALETTE.lavender} />
            </View>
          ) : (
            <View style={styles.chevronGlass}>
              <Text style={styles.arrow}>â€º</Text>
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function SchoolSelectionScreen() {
  const router = useRouter();

  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [slowHint, setSlowHint] = useState(false);

  // Background / header animations
  const orbOne = useRef(new Animated.Value(0)).current;
  const orbTwo = useRef(new Animated.Value(0)).current;
  const orbThree = useRef(new Animated.Value(0)).current;
  const headerEnter = useRef(new Animated.Value(0)).current;
  const errorFade = useRef(new Animated.Value(0)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    (message: string, title = "Unable to load schools") => {
      setErrorMessage(message);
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

      Alert.alert(title, message);
    },
    [errorFade, errorShake],
  );

  const loadSchools = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const result = await withTimeout(
        schoolService.getMySchools(),
        REQUEST_TIMEOUT_MS,
      );
      setSchools(result);
    } catch (error: any) {
      const msg =
        error.response?.data?.message ||
        error.message ||
        "Please check your connection and try again.";
      triggerError(msg, "Unable to load schools");
    } finally {
      if (slowHintTimerRef.current) {
        clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      setSlowHint(false);
      setLoading(false);
    }
  }, [triggerError]);

  useEffect(() => {
    void loadSchools();
  }, [loadSchools]);

  const chooseSchool = async (school: School) => {
    setSelected(school._id);
    setErrorMessage(null);

    try {
      await withTimeout(schoolService.selectSchool(school), REQUEST_TIMEOUT_MS);
      router.replace("/(tabs)");
    } catch (error: any) {
      setSelected("");
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "Unable to save your school selection.";
      triggerError(msg, "Error");
    }
  };

  const logout = async () => {
    await authService.logout();
    router.replace("/login");
  };

  // Orb interpolations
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
    outputRange: [18, 0],
  });

  const errorTranslateX = errorShake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-8, 8],
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Ambient liquid background */}
      <View style={styles.bgWrap} pointerEvents="none">
        <Animated.View style={[styles.orb, styles.orbOne, orbOneStyle]} />
        <Animated.View style={[styles.orb, styles.orbTwo, orbTwoStyle]} />
        <Animated.View style={[styles.orb, styles.orbThree, orbThreeStyle]} />
        <View style={styles.bgVignette} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={{
            opacity: headerEnter,
            transform: [{ translateY: headerTranslateY }],
          }}
        >
          {/* Top brand row */}
          <View style={styles.top}>
            <View style={styles.brandGlass}>
              <View style={styles.brandDot} />
              <Text style={styles.brand}>GREAT ACHIEVERS</Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.step}>ACCOUNT SETUP</Text>
            </View>
          </View>

          {/* Heading */}
          <View style={styles.eyebrowPill}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrowText}>YOUR SCHOOLS</Text>
          </View>

          <Text style={styles.title}>Choose your school</Text>
          <Text style={styles.subtitle}>
            Select the school you want to access. You can change this later.
          </Text>
        </Animated.View>

        {/* Inline error banner */}
        {errorMessage ? (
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
            <Text style={styles.errorText}>{errorMessage}</Text>
          </Animated.View>
        ) : null}

        {loading ? (
          <View style={styles.loadingCard}>
            <View style={styles.loadingSpecular} pointerEvents="none" />
            <ActivityIndicator size="large" color={PALETTE.lavender} />
            <Text style={styles.loadingText}>
              {slowHint
                ? "Waking up the school server..."
                : "Finding your schools..."}
            </Text>
            {slowHint ? (
              <View style={styles.slowHintBox}>
                <View style={styles.pulseDot} />
                <Text style={styles.slowHintText}>
                  Holding connection up to 100 seconds...
                </Text>
              </View>
            ) : null}
          </View>
        ) : schools.length === 0 ? (
          <View style={styles.emptyGlass}>
            <View style={styles.emptySpecular} pointerEvents="none" />
            <View style={styles.emptyIcon}>
              <View style={styles.emptyIconGlow} />
              <Text style={styles.emptyIconText}>GA</Text>
            </View>
            <Text style={styles.emptyTitle}>No schools available</Text>
            <Text style={styles.emptyMessage}>
              This account does not currently have access to an active school.
            </Text>

            <Pressable
              onPress={() => void loadSchools()}
              style={({ pressed }) => [
                styles.retryGlass,
                pressed && styles.retryGlassPressed,
              ]}
            >
              <View style={styles.retrySpecular} pointerEvents="none" />
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.list}>
            {schools.map((school, index) => (
              <SchoolCard
                key={school._id}
                school={school}
                index={index}
                isSelected={selected === school._id}
                onPress={(item) => void chooseSchool(item)}
              />
            ))}
          </View>
        )}

        {/* Sign out */}
        <Pressable
          style={({ pressed }) => [
            styles.logoutGlass,
            pressed && styles.logoutGlassPressed,
          ]}
          onPress={() => void logout()}
        >
          <View style={styles.logoutSpecular} pointerEvents="none" />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: PALETTE.bgDeep,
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
    width: 340,
    height: 340,
    top: -90,
    right: -110,
    backgroundColor: PALETTE.violet,
  },
  orbTwo: {
    width: 300,
    height: 300,
    bottom: 40,
    left: -120,
    backgroundColor: PALETTE.indigo,
  },
  orbThree: {
    width: 260,
    height: 260,
    top: "42%",
    right: -90,
    backgroundColor: PALETTE.purpleDeep,
  },
  bgVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 8, 36, 0.42)",
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 42,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 34,
  },
  brandGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: PALETTE.violet,
  },
  brand: {
    color: PALETTE.lavenderSoft,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  stepPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.32)",
  },
  step: {
    color: PALETTE.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1,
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
    marginBottom: 14,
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
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 38,
  },
  subtitle: {
    color: PALETTE.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 9,
    marginBottom: 22,
  },
  errorGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 14,
    marginBottom: 16,
    backgroundColor: PALETTE.errorBg,
    borderWidth: 1,
    borderColor: PALETTE.errorBorder,
  },
  errorDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#FB7185",
  },
  errorText: {
    flex: 1,
    color: PALETTE.errorText,
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 18,
  },
  loadingCard: {
    alignItems: "center",
    paddingVertical: 44,
    paddingHorizontal: 20,
    borderRadius: 26,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
  },
  loadingSpecular: {
    position: "absolute",
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  loadingText: {
    color: PALETTE.lavenderSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 14,
  },
  slowHintBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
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
  },
  emptyGlass: {
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    overflow: "hidden",
  },
  emptySpecular: {
    position: "absolute",
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
    marginBottom: 16,
  },
  emptyIconGlow: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.45)",
    top: -24,
    right: -24,
  },
  emptyIconText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyMessage: {
    color: PALETTE.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
    marginBottom: 20,
    maxWidth: 280,
  },
  retryGlass: {
    minWidth: 140,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 15,
    backgroundColor: "rgba(168, 85, 247, 0.26)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.4)",
    borderBottomColor: "rgba(76, 29, 149, 0.5)",
    overflow: "hidden",
  },
  retryGlassPressed: {
    transform: [{ scale: 0.97 }],
    backgroundColor: "rgba(168, 85, 247, 0.4)",
  },
  retrySpecular: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  list: {
    gap: 13,
  },
  cardPressable: {
    borderRadius: 22,
  },
  cardGlass: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 22,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  cardSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255, 255, 255, 0.5)",
  },
  cardInnerGlow: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: "rgba(124, 58, 237, 0.16)",
    top: -70,
    right: -50,
  },
  cardGlowOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: "rgba(196, 181, 253, 0.92)",
    backgroundColor: "rgba(168, 85, 247, 0.08)",
  },
  schoolIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.24)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.34)",
    overflow: "hidden",
  },
  schoolIconGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(99, 102, 241, 0.55)",
    borderRadius: 16,
  },
  schoolIconSpecular: {
    position: "absolute",
    top: 0,
    left: 7,
    right: 7,
    height: 1.2,
    backgroundColor: "rgba(255, 255, 255, 0.65)",
  },
  schoolIconText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
    letterSpacing: -0.4,
  },
  schoolInfo: {
    flex: 1,
    marginLeft: 13,
    marginRight: 8,
  },
  schoolName: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "800",
    lineHeight: 20,
  },
  schoolCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  codeDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: PALETTE.lavender,
    opacity: 0.8,
  },
  schoolCode: {
    color: PALETTE.textMuted,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  spinnerWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.35)",
  },
  chevronGlass: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  arrow: {
    fontSize: 24,
    lineHeight: 26,
    color: PALETTE.lavender,
    fontWeight: "700",
    marginTop: -2,
  },
  logoutGlass: {
    marginTop: 28,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    borderRadius: 17,
    backgroundColor: PALETTE.dangerBg,
    borderWidth: 1,
    borderColor: PALETTE.dangerBorder,
    borderTopColor: "rgba(255, 255, 255, 0.28)",
    overflow: "hidden",
  },
  logoutGlassPressed: {
    transform: [{ scale: 0.98 }],
    backgroundColor: "rgba(244, 63, 94, 0.24)",
  },
  logoutSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255, 255, 255, 0.42)",
  },
  logoutText: {
    color: PALETTE.danger,
    fontWeight: "800",
    fontSize: 13.5,
    letterSpacing: 0.2,
  },
});

