import { useCallback, useEffect, useRef, useState } from "react";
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
import { useFocusEffect, useRouter } from "expo-router";

import api from "../../services/api";
import { authService } from "../../services/auth";
import { unregisterParentPushNotifications } from "../../services/pushNotifications";
import GlassDialog, {
  type GlassDialogVariant,
} from "../../components/GlassDialog";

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
  red: "#FDA4AF",
  redBg: "rgba(244,63,94,0.14)",
  redBorder: "rgba(255,138,160,0.4)",
  green: "#86EFAC",
  greenBg: "rgba(34,197,94,0.16)",
  greenBorder: "rgba(110,231,183,0.42)",
};

type Profile = {
  name: string;
  email: string;
  phone: string;
  relationship: string;
};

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

function Action({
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
        style={styles.action}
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
          <Text style={styles.arrow}>â€º</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile>({
    name: "",
    email: "",
    phone: "",
    relationship: "",
  });

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [editing, setEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(initialDialog);

  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const orbOne = useRef(new Animated.Value(0)).current;
  const orbTwo = useRef(new Animated.Value(0)).current;
  const orbThree = useRef(new Animated.Value(0)).current;
  const headerEnter = useRef(new Animated.Value(0)).current;

  const closeDialog = useCallback(() => {
    setDialog((prev) => ({ ...prev, visible: false }));
  }, []);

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

  const loadProfile = useCallback(async () => {
    setSlowHint(false);

    slowHintTimerRef.current = setTimeout(() => {
      setSlowHint(true);
    }, SLOW_SERVER_HINT_MS);

    try {
      const response = await withTimeout(
        api.get("/parent/profile"),
        REQUEST_TIMEOUT_MS,
      );
      const data = response?.data?.data ?? response?.data ?? {};

      const next: Profile = {
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        relationship: data.relationship || "",
      };

      setProfile(next);
      setName(next.name);
      setPhone(next.phone);
    } catch (error: any) {
      showMessage(
        "Profile unavailable",
        error?.response?.data?.message ||
          error?.message ||
          "Unable to load your account profile.",
        "error",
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
  }, [showMessage]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile]),
  );

  const saveProfile = async () => {
    if (name.trim().length < 2) {
      showMessage("Invalid name", "Please enter your full name.", "error");
      return;
    }

    setSaving(true);

    try {
      await withTimeout(
        api.patch("/parent/profile", {
          name: name.trim(),
          phone: phone.trim(),
        }),
        REQUEST_TIMEOUT_MS,
      );

      setEditing(false);
      await loadProfile();

      showMessage(
        "Profile updated",
        "Your profile was saved successfully.",
        "success",
      );
    } catch (error: any) {
      showMessage(
        "Update failed",
        error?.response?.data?.message ||
          error?.message ||
          "Unable to update your profile.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async () => {
    if (!currentPassword || newPassword.length < 8) {
      showMessage(
        "Invalid password",
        "Enter your current password and a new password with at least 8 characters.",
        "error",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage(
        "Password mismatch",
        "Your new password and confirmation do not match.",
        "error",
      );
      return;
    }

    setPasswordSaving(true);

    try {
      await withTimeout(
        api.put("/parent/profile/password", {
          currentPassword,
          newPassword,
        }),
        REQUEST_TIMEOUT_MS,
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setChangingPassword(false);

      showMessage(
        "Password changed",
        "Your password has been updated successfully.",
        "success",
      );
    } catch (error: any) {
      showMessage(
        "Password change failed",
        error?.response?.data?.message ||
          error?.message ||
          "Unable to change your password.",
        "error",
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  const performSignOut = async () => {
    if (signingOut) return;

    setSigningOut(true);

    try {
      await unregisterParentPushNotifications().catch(() => null);
      await authService.logout();
      router.replace("/login");
    } catch {
      showMessage(
        "Sign out failed",
        "Unable to sign out. Please try again.",
        "error",
      );
    } finally {
      setSigningOut(false);
    }
  };

  const signOut = () => {
    showConfirm(
      "Sign out",
      "Are you sure you want to sign out of your parent account?",
      () => {
        void performSignOut();
      },
      "Sign out",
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
            onRefresh={() => {
              setRefreshing(true);
              void loadProfile();
            }}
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
          </View>

          <View style={styles.eyebrowPill}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrow}>PARENT WORKSPACE</Text>
          </View>

          <Text style={styles.heading}>My account</Text>
          <Text style={styles.subtitle}>
            Manage your account details and parent portal access.
          </Text>
        </Animated.View>

        {loading ? (
          <View style={styles.loadingCard}>
            <View style={styles.cardSpecular} pointerEvents="none" />
            <ActivityIndicator color={C.lavender} size="large" />
            <Text style={styles.loadingTitle}>
              {slowHint
                ? "Waking up the school server..."
                : "Loading profile..."}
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
                Fetching your parent account details.
              </Text>
            )}
          </View>
        ) : (
          <>
            <View style={styles.profileCard}>
              <View style={styles.cardSpecular} pointerEvents="none" />
              <View style={styles.profileGlowOne} pointerEvents="none" />
              <View style={styles.profileGlowTwo} pointerEvents="none" />

              <View style={styles.avatar}>
                <View style={styles.avatarSpecular} pointerEvents="none" />
                <View style={styles.avatarGlow} pointerEvents="none" />
                <Text style={styles.avatarText}>
                  {profile.name?.charAt(0)?.toUpperCase() || "P"}
                </Text>
              </View>

              <Text style={styles.accountName}>
                {profile.name || "Parent account"}
              </Text>
              <Text style={styles.accountEmail}>
                {profile.email || "Email unavailable"}
              </Text>

              <View style={styles.rolePill}>
                <View style={styles.roleSpecular} pointerEvents="none" />
                <View style={styles.onlineDot} />
                <Text style={styles.roleText}>PARENT ACCESS</Text>
              </View>
            </View>

            <View style={styles.headingRow}>
              <Text style={styles.sectionTitle}>PERSONAL INFORMATION</Text>
              <Pressable
                onPress={() => setEditing(!editing)}
                style={styles.editPill}
              >
                <View style={styles.editPillSpecular} pointerEvents="none" />
                <Text style={styles.editAction}>
                  {editing ? "Cancel" : "Edit profile"}
                </Text>
              </Pressable>
            </View>

            <View style={styles.infoCard}>
              <View style={styles.cardSpecular} pointerEvents="none" />

              <Text style={styles.fieldLabel}>Full name</Text>
              {editing ? (
                <View style={styles.inputGlass}>
                  <View style={styles.inputTopSheen} pointerEvents="none" />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Your full name"
                    placeholderTextColor={C.soft}
                    style={styles.input}
                  />
                </View>
              ) : (
                <Text style={styles.fieldValue}>
                  {profile.name || "Not provided"}
                </Text>
              )}

              <View style={styles.divider} />

              <Text style={styles.fieldLabel}>Email address</Text>
              <Text style={styles.fieldValue}>
                {profile.email || "Not provided"}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.fieldLabel}>Phone number</Text>
              {editing ? (
                <View style={styles.inputGlass}>
                  <View style={styles.inputTopSheen} pointerEvents="none" />
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="Your phone number"
                    placeholderTextColor={C.soft}
                    keyboardType="phone-pad"
                    style={styles.input}
                  />
                </View>
              ) : (
                <Text style={styles.fieldValue}>
                  {profile.phone || "Not provided"}
                </Text>
              )}

              <View style={styles.divider} />

              <Text style={styles.fieldLabel}>Relationship</Text>
              <Text style={styles.fieldValue}>
                {profile.relationship || "Parent / Guardian"}
              </Text>

              {editing && (
                <Pressable
                  disabled={saving}
                  onPress={() => void saveProfile()}
                  style={styles.saveButton}
                >
                  <View style={styles.saveGlowLeft} pointerEvents="none" />
                  <View style={styles.saveGlowRight} pointerEvents="none" />
                  <View style={styles.saveSpecular} pointerEvents="none" />
                  {saving ? (
                    <ActivityIndicator color={C.white} />
                  ) : (
                    <Text style={styles.saveButtonText}>Save changes</Text>
                  )}
                </Pressable>
              )}
            </View>

            <Text style={styles.sectionTitle}>PARENT SERVICES</Text>

            <View style={styles.actions}>
              <Action
                icon="â™§"
                title="My children"
                description="Linked student records"
                onPress={() => router.push("/(tabs)/children")}
              />
              <Action
                icon="â‚¦"
                title="Fees and payments"
                description="Invoices, balances and transactions"
                onPress={() => router.push("/(tabs)/fees")}
              />
              <Action
                icon="â–¤"
                title="Payment receipts"
                description="View and share successful payment receipts"
                onPress={() => router.push("/(tabs)/receipts")}
              />
              <Action
                icon="âœ“"
                title="Attendance"
                description="Children's attendance records"
                onPress={() => router.push("/(tabs)/attendance")}
              />
              <Action
                icon="â—‡"
                title="Examination results"
                description="Published academic performance"
                onPress={() => router.push("/(tabs)/results")}
              />
              <Action
                icon="â—·"
                title="Class timetable"
                description="Weekly lesson schedule"
                onPress={() => router.push("/(tabs)/timetable")}
              />
              <Action
                icon="â–£"
                title="Announcements"
                description="School news and important notices"
                onPress={() => router.push("/(tabs)/announcements")}
              />
            </View>

            <Text style={styles.sectionTitle}>SECURITY</Text>

            <View style={styles.infoCard}>
              <View style={styles.cardSpecular} pointerEvents="none" />

              <Pressable onPress={() => setChangingPassword(!changingPassword)}>
                <View style={styles.passwordHeading}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldValue}>Change password</Text>
                    <Text style={styles.passwordHint}>
                      Update your parent account password.
                    </Text>
                  </View>
                  <View style={styles.editPill}>
                    <View
                      style={styles.editPillSpecular}
                      pointerEvents="none"
                    />
                    <Text style={styles.editAction}>
                      {changingPassword ? "Cancel" : "Change"}
                    </Text>
                  </View>
                </View>
              </Pressable>

              {changingPassword && (
                <View style={styles.passwordForm}>
                  <View style={styles.inputGlass}>
                    <View style={styles.inputTopSheen} pointerEvents="none" />
                    <TextInput
                      value={currentPassword}
                      onChangeText={setCurrentPassword}
                      placeholder="Current password"
                      placeholderTextColor={C.soft}
                      secureTextEntry
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.inputGlass}>
                    <View style={styles.inputTopSheen} pointerEvents="none" />
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="New password (minimum 8 characters)"
                      placeholderTextColor={C.soft}
                      secureTextEntry
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.inputGlass}>
                    <View style={styles.inputTopSheen} pointerEvents="none" />
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="Confirm new password"
                      placeholderTextColor={C.soft}
                      secureTextEntry
                      style={styles.input}
                    />
                  </View>

                  <Pressable
                    onPress={() => void savePassword()}
                    disabled={passwordSaving}
                    style={styles.saveButton}
                  >
                    <View style={styles.saveGlowLeft} pointerEvents="none" />
                    <View style={styles.saveGlowRight} pointerEvents="none" />
                    <View style={styles.saveSpecular} pointerEvents="none" />
                    {passwordSaving ? (
                      <ActivityIndicator color={C.white} />
                    ) : (
                      <Text style={styles.saveButtonText}>Update password</Text>
                    )}
                  </Pressable>
                </View>
              )}
            </View>

            <Pressable
              onPress={signOut}
              disabled={signingOut}
              style={styles.signOutButton}
            >
              <View style={styles.signOutSpecular} pointerEvents="none" />
              {signingOut ? (
                <ActivityIndicator color={C.red} />
              ) : (
                <Text style={styles.signOutText}>Sign out</Text>
              )}
            </Pressable>
          </>
        )}

        <Text style={styles.footer}>
          Great Achievers School Management System
        </Text>
      </ScrollView>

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
  heading: {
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
    marginBottom: 22,
  },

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
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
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

  profileCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    borderRadius: 26,
    padding: 24,
    alignItems: "center",
    marginBottom: 24,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.38,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  profileGlowOne: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.22)",
    top: -110,
    right: -70,
  },
  profileGlowTwo: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.18)",
    bottom: -90,
    left: -60,
  },
  avatar: {
    width: 74,
    height: 74,
    borderRadius: 24,
    backgroundColor: "rgba(168, 85, 247, 0.28)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.2,
    borderColor: "rgba(255,255,255,0.5)",
    overflow: "hidden",
    marginBottom: 14,
    shadowColor: "#A855F7",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  avatarSpecular: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.75)",
  },
  avatarGlow: {
    position: "absolute",
    width: 95,
    height: 95,
    borderRadius: 999,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    top: -32,
    right: -32,
  },
  avatarText: { color: C.white, fontSize: 28, fontWeight: "900" },
  accountName: {
    color: C.white,
    fontSize: 18.5,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  accountEmail: {
    color: C.muted,
    fontSize: 11.5,
    marginTop: 6,
    fontWeight: "600",
  },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: C.greenBg,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 14,
    borderWidth: 1,
    borderColor: C.greenBorder,
    overflow: "hidden",
  },
  roleSpecular: {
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
  roleText: {
    color: C.green,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },

  headingRow: {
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
    marginBottom: 12,
    marginTop: 4,
  },
  editPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(196, 181, 253, 0.36)",
    overflow: "hidden",
  },
  editPillSpecular: {
    position: "absolute",
    top: 0,
    left: 9,
    right: 9,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  editAction: { color: C.lavenderSoft, fontSize: 10.5, fontWeight: "800" },

  infoCard: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderRadius: 22,
    padding: 17,
    marginBottom: 24,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  fieldLabel: {
    color: C.soft,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 6,
  },
  fieldValue: {
    color: C.white,
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 6,
  },
  inputGlass: {
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    paddingHorizontal: 12,
    justifyContent: "center",
    marginTop: 7,
    overflow: "hidden",
  },
  inputTopSheen: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.38)",
  },
  input: {
    color: C.white,
    fontSize: 12.5,
    fontWeight: "700",
    paddingVertical: 10,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginVertical: 12,
  },
  saveButton: {
    backgroundColor: "#7c3aed",
    borderRadius: 14,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.38)",
    borderBottomColor: "rgba(76, 29, 149, 0.55)",
    overflow: "hidden",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  saveGlowLeft: {
    position: "absolute",
    width: 180,
    height: 120,
    borderRadius: 999,
    backgroundColor: C.indigo,
    opacity: 0.75,
    left: -70,
    top: -35,
    transform: [{ rotate: "-20deg" }],
  },
  saveGlowRight: {
    position: "absolute",
    width: 190,
    height: 120,
    borderRadius: 999,
    backgroundColor: C.violet,
    opacity: 0.8,
    right: -75,
    bottom: -45,
    transform: [{ rotate: "18deg" }],
  },
  saveSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderRadius: 999,
  },
  saveButtonText: {
    color: C.white,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  actions: { gap: 10, marginBottom: 24 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderTopColor: C.borderTop,
    borderBottomColor: "rgba(255,255,255,0.07)",
    borderRadius: 20,
    padding: 14,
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
    alignItems: "center",
    justifyContent: "center",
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
  arrow: {
    color: C.lavender,
    fontSize: 19,
    fontWeight: "800",
    marginTop: -2,
  },

  passwordHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  passwordHint: {
    color: C.soft,
    fontSize: 10,
    marginTop: 5,
    fontWeight: "600",
  },
  passwordForm: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    marginTop: 14,
    paddingTop: 10,
    gap: 10,
  },

  signOutButton: {
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.redBorder,
    borderTopColor: "rgba(255, 255, 255, 0.3)",
    backgroundColor: C.redBg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  signOutSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.42)",
  },
  signOutText: { color: C.red, fontSize: 13, fontWeight: "800" },

  footer: {
    color: C.soft,
    fontSize: 10,
    textAlign: "center",
    marginTop: 22,
    fontWeight: "600",
  },
});

