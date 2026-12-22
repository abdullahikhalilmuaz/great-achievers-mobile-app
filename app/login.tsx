import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { authService } from "../services/auth";

const LOGIN_TIMEOUT_MS = 100_000;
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
  glassBorder: "rgba(255, 255, 255, 0.18)",
  glassBorderTop: "rgba(255, 255, 255, 0.48)",
  glassSurface: "rgba(255, 255, 255, 0.06)",
  glassSurfaceStrong: "rgba(255, 255, 255, 0.11)",
  errorText: "#FFB4C4",
  errorBg: "rgba(244, 63, 94, 0.16)",
  errorBorder: "rgba(255, 138, 160, 0.45)",
};

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [slowServerHint, setSlowServerHint] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  // Liquid glass animations
  const orbOne = useRef(new Animated.Value(0)).current;
  const orbTwo = useRef(new Animated.Value(0)).current;
  const orbThree = useRef(new Animated.Value(0)).current;
  const cardFloat = useRef(new Animated.Value(0)).current;
  const sheenSweep = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const emailFocusAnim = useRef(new Animated.Value(0)).current;
  const passwordFocusAnim = useRef(new Animated.Value(0)).current;
  const errorShake = useRef(new Animated.Value(0)).current;
  const errorFade = useRef(new Animated.Value(0)).current;

  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const createLoop = (
      value: Animated.Value,
      duration: number,
      reverse = true,
    ) =>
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
        { resetBeforeIteration: true },
      );

    const anims = [
      createLoop(orbOne, 9000),
      createLoop(orbTwo, 11000),
      createLoop(orbThree, 13500),
      createLoop(cardFloat, 6000),
    ];

    anims.forEach((a) => a.start());

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(3200),
        Animated.timing(sheenSweep, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheenSweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    sheenLoop.start();

    return () => {
      anims.forEach((a) => a.stop());
      sheenLoop.stop();
      if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    };
  }, [orbOne, orbTwo, orbThree, cardFloat, sheenSweep]);

  useEffect(() => {
    Animated.timing(emailFocusAnim, {
      toValue: emailFocused ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [emailFocused, emailFocusAnim]);

  useEffect(() => {
    Animated.timing(passwordFocusAnim, {
      toValue: passwordFocused ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [passwordFocused, passwordFocusAnim]);

  const triggerError = useCallback(
    (message: string, title = "Sign in failed") => {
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

  const loginWith100sTimeout = useCallback(
    (loginEmail: string, loginPassword: string) => {
      let timeoutId: ReturnType<typeof setTimeout>;

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              "Sign in timed out after 100 seconds. The school server may still be waking up. Please try again.",
            ),
          );
        }, LOGIN_TIMEOUT_MS);
      });

      return Promise.race([
        authService.login(loginEmail, loginPassword),
        timeoutPromise,
      ]).finally(() => {
        clearTimeout(timeoutId);
      });
    },
    [],
  );

  const handleLogin = async () => {
    setErrorMessage(null);
    setSlowServerHint(false);

    if (!email.trim() || !password) {
      triggerError(
        "Enter your email and password to continue.",
        "Missing information",
      );
      return;
    }

    setLoading(true);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowServerHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const result = await loginWith100sTimeout(email.trim(), password);

      if (!result || !result.success) {
        const msg =
          result?.error ||
          "Unable to sign in. Check your email and password and try again.";
        triggerError(msg);
        return;
      }

      router.replace("/schools");
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Connection error. Please check your network and try again.";
      triggerError(msg);
    } finally {
      if (slowHintTimerRef.current) {
        clearTimeout(slowHintTimerRef.current);
        slowHintTimerRef.current = null;
      }
      setSlowServerHint(false);
      setLoading(false);
    }
  };

  const handlePressIn = () => {
    Animated.spring(buttonScale, {
      toValue: 0.96,
      friction: 6,
      tension: 220,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(buttonScale, {
      toValue: 1,
      friction: 5,
      tension: 180,
      useNativeDriver: true,
    }).start();
  };

  // Animated interpolations
  const orbOneStyle = {
    transform: [
      {
        translateX: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [-30, 45],
        }),
      },
      {
        translateY: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [-20, 50],
        }),
      },
      {
        scale: orbOne.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.18],
        }),
      },
    ],
    opacity: orbOne.interpolate({
      inputRange: [0, 1],
      outputRange: [0.45, 0.85],
    }),
  };

  const orbTwoStyle = {
    transform: [
      {
        translateX: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [35, -45],
        }),
      },
      {
        translateY: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [40, -30],
        }),
      },
      {
        scale: orbTwo.interpolate({
          inputRange: [0, 1],
          outputRange: [1.05, 0.88],
        }),
      },
    ],
    opacity: orbTwo.interpolate({
      inputRange: [0, 1],
      outputRange: [0.4, 0.75],
    }),
  };

  const orbThreeStyle = {
    transform: [
      {
        translateX: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [-25, 35],
        }),
      },
      {
        translateY: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [30, -40],
        }),
      },
      {
        scale: orbThree.interpolate({
          inputRange: [0, 1],
          outputRange: [0.9, 1.15],
        }),
      },
    ],
    opacity: orbThree.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 0.65],
    }),
  };

  const cardTranslateY = cardFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -5],
  });

  const sheenTranslateX = sheenSweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-420, 420],
  });

  const sheenOpacity = sheenSweep.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0, 0.45, 0.25, 0],
  });

  const emailBorderColor = emailFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(255,255,255,0.16)", "rgba(168,85,247,0.95)"],
  });

  const emailBgColor = emailFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(255,255,255,0.06)", "rgba(168,85,247,0.12)"],
  });

  const passwordBorderColor = passwordFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(255,255,255,0.16)", "rgba(99,102,241,0.95)"],
  });

  const passwordBgColor = passwordFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(255,255,255,0.06)", "rgba(99,102,241,0.12)"],
  });

  const errorTranslateX = errorShake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-8, 8],
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Liquid ambient background */}
      <View style={styles.bgWrap} pointerEvents="none">
        <Animated.View style={[styles.orb, styles.orbOne, orbOneStyle]} />
        <Animated.View style={[styles.orb, styles.orbTwo, orbTwoStyle]} />
        <Animated.View style={[styles.orb, styles.orbThree, orbThreeStyle]} />
        <View style={styles.bgVignette} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.container}>
          {/* Brand */}
          <View style={styles.brand}>
            <View style={styles.logoGlass}>
              <View style={styles.logoInnerGlow} />
              <View style={styles.logoSpecular} />
              <Text style={styles.logoText}>GA</Text>
            </View>
            <Text style={styles.brandName}>GREAT ACHIEVERS</Text>
            <Text style={styles.brandCaption}>INTERNATIONAL SCHOOLS</Text>
          </View>

          {/* Heading */}
          <View style={styles.heading}>
            <Text style={styles.welcome}>Welcome back</Text>
            <Text style={styles.description}>
              Sign in to stay connected with your child&apos;s education.
            </Text>
          </View>

          {/* Liquid Glass Card */}
          <Animated.View
            style={[
              styles.glassCard,
              { transform: [{ translateY: cardTranslateY }] },
            ]}
          >
            {/* Specular sweep overlay */}
            <View style={styles.cardClip} pointerEvents="none">
              <Animated.View
                style={[
                  styles.sheenBar,
                  {
                    opacity: sheenOpacity,
                    transform: [
                      { translateX: sheenTranslateX },
                      { rotate: "-18deg" },
                    ],
                  },
                ]}
              />
            </View>

            {/* Error Banner */}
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

            {/* Email */}
            <Text style={styles.label}>Email address</Text>
            <Animated.View
              style={[
                styles.inputGlass,
                {
                  borderColor: emailBorderColor,
                  backgroundColor: emailBgColor,
                },
              ]}
            >
              <View style={styles.inputTopSheen} pointerEvents="none" />
              <View style={styles.inputBadge}>
                <Text style={styles.inputBadgeText}>@</Text>
              </View>
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                placeholder="Enter your email"
                placeholderTextColor="#8E7DB0"
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
              />
            </Animated.View>

            {/* Password */}
            <Text style={[styles.label, { marginTop: 18 }]}>Password</Text>
            <Animated.View
              style={[
                styles.passwordGlass,
                {
                  borderColor: passwordBorderColor,
                  backgroundColor: passwordBgColor,
                },
              ]}
            >
              <View style={styles.inputTopSheen} pointerEvents="none" />
              <View style={styles.inputBadge}>
                <Text style={styles.inputBadgeText}>•</Text>
              </View>
              <TextInput
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                placeholder="Enter your password"
                placeholderTextColor="#8E7DB0"
                style={styles.passwordInput}
                secureTextEntry={!showPassword}
                autoComplete="current-password"
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                style={({ pressed }) => [
                  styles.showPill,
                  pressed && styles.showPillPressed,
                ]}
              >
                <Text style={styles.showPassword}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </Animated.View>

            <View style={styles.forgotRow}>
              <Text style={styles.helper}>
                Use the login details provided by your school.
              </Text>
            </View>

            {/* Liquid Glass Primary Button */}
            <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
              <Pressable
                onPress={handleLogin}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                disabled={loading}
                style={styles.buttonOuter}
              >
                <View style={styles.buttonGradientBase} />
                <View style={styles.buttonGradientGlowLeft} />
                <View style={styles.buttonGradientGlowRight} />
                <View style={styles.buttonSpecular} pointerEvents="none" />
                <View style={styles.buttonContent}>
                  <Text style={styles.buttonText}>
                    {loading
                      ? slowServerHint
                        ? "Waking up server... still signing in"
                        : "Signing in..."
                      : "Sign in to your account"}
                  </Text>
                  {!loading && <Text style={styles.buttonArrow}>→</Text>}
                </View>
              </Pressable>
            </Animated.View>

            {loading && slowServerHint ? (
              <View style={styles.slowHintBox}>
                <View style={styles.pulseDot} />
                <Text style={styles.slowHintText}>
                  School server is waking up (Render cold start). Holding
                  connection up to 100 seconds...
                </Text>
              </View>
            ) : null}
          </Animated.View>

          <Text style={styles.footer}>
            A better connection between school and home.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: PALETTE.bgDeep,
  },
  flex: {
    flex: 1,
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
    top: "38%",
    right: -90,
    backgroundColor: PALETTE.purpleDeep,
  },
  bgVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 8, 36, 0.42)",
  },
  container: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: "center",
  },
  brand: {
    alignItems: "center",
    marginBottom: 34,
  },
  logoGlass: {
    width: 78,
    height: 78,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
    backgroundColor: "rgba(168, 85, 247, 0.28)",
    borderWidth: 1,
    borderColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.12)",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.55,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    overflow: "hidden",
  },
  logoInnerGlow: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.55)",
    top: -35,
    right: -35,
  },
  logoSpecular: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.65)",
    borderRadius: 999,
  },
  logoText: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -1,
  },
  brandName: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 2.2,
  },
  brandCaption: {
    color: PALETTE.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 2.6,
    marginTop: 5,
  },
  heading: {
    marginBottom: 22,
    paddingHorizontal: 2,
  },
  welcome: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -1.2,
  },
  description: {
    color: PALETTE.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  glassCard: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: PALETTE.glassSurface,
    borderWidth: 1,
    borderColor: PALETTE.glassBorder,
    borderTopColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.08)",
    shadowColor: "#000000",
    shadowOpacity: 0.5,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 },
    overflow: "hidden",
  },
  cardClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    borderRadius: 28,
  },
  sheenBar: {
    position: "absolute",
    top: -80,
    bottom: -80,
    width: 110,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  errorGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 14,
    marginBottom: 15,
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
  label: {
    color: PALETTE.lavenderSoft,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
    marginBottom: 8,
    marginLeft: 4,
  },
  inputGlass: {
    height: 56,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  passwordGlass: {
    height: 56,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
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
  inputBadge: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    marginRight: 10,
  },
  inputBadgeText: {
    color: PALETTE.lavender,
    fontSize: 14,
    fontWeight: "900",
  },
  input: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    paddingVertical: 0,
  },
  passwordInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    paddingVertical: 0,
  },
  showPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.35)",
  },
  showPillPressed: {
    backgroundColor: "rgba(168, 85, 247, 0.32)",
    transform: [{ scale: 0.96 }],
  },
  showPassword: {
    color: PALETTE.lavenderSoft,
    fontWeight: "800",
    fontSize: 12,
  },
  forgotRow: {
    marginTop: 12,
    marginBottom: 18,
    marginLeft: 4,
  },
  helper: {
    color: PALETTE.textSoft,
    fontSize: 12,
    lineHeight: 18,
  },
  buttonOuter: {
    height: 56,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.38)",
    borderBottomColor: "rgba(76, 29, 149, 0.55)",
    backgroundColor: PALETTE.purple,
    justifyContent: "center",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.55,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  buttonGradientBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#6d28d9",
  },
  buttonGradientGlowLeft: {
    position: "absolute",
    width: 200,
    height: 140,
    borderRadius: 999,
    backgroundColor: PALETTE.indigo,
    opacity: 0.75,
    left: -80,
    top: -40,
    transform: [{ rotate: "-20deg" }],
  },
  buttonGradientGlowRight: {
    position: "absolute",
    width: 210,
    height: 140,
    borderRadius: 999,
    backgroundColor: PALETTE.violet,
    opacity: 0.8,
    right: -85,
    bottom: -50,
    transform: [{ rotate: "18deg" }],
  },
  buttonSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderRadius: 999,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  buttonArrow: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
    marginTop: -1,
  },
  slowHintBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "rgba(99, 102, 241, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(129, 140, 248, 0.35)",
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#A5B4FC",
  },
  slowHintText: {
    flex: 1,
    color: "#D5D9FF",
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
  },
  footer: {
    textAlign: "center",
    color: PALETTE.textSoft,
    fontSize: 12,
    marginTop: 26,
  },
});
