import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
} from "react-native";

const PALETTE = {
  violet: "#a855f7",
  indigo: "#6366f1",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  text: "#FFFFFF",
  textMuted: "#B8A9D6",
  textSoft: "#8E7DB0",
  glassBorder: "rgba(255, 255, 255, 0.16)",
  glassBorderTop: "rgba(255, 255, 255, 0.46)",
};

export type GlassDialogVariant = "info" | "confirm" | "error" | "success";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  variant?: GlassDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  showCancel?: boolean;
  loading?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
};

const variantTheme: Record<
  GlassDialogVariant,
  { dot: string; pillBg: string; pillBorder: string; label: string }
> = {
  info: {
    dot: "#818CF8",
    pillBg: "rgba(99, 102, 241, 0.18)",
    pillBorder: "rgba(129, 140, 248, 0.38)",
    label: "NOTICE",
  },
  confirm: {
    dot: "#C084FC",
    pillBg: "rgba(168, 85, 247, 0.20)",
    pillBorder: "rgba(216, 180, 254, 0.45)",
    label: "CONFIRM",
  },
  error: {
    dot: "#FB7185",
    pillBg: "rgba(244, 63, 94, 0.18)",
    pillBorder: "rgba(255, 138, 160, 0.42)",
    label: "ERROR",
  },
  success: {
    dot: "#6EE7B7",
    pillBg: "rgba(34, 197, 94, 0.18)",
    pillBorder: "rgba(110, 231, 183, 0.42)",
    label: "SUCCESS",
  },
};

export default function GlassDialog({
  visible,
  title,
  message,
  variant = "info",
  confirmLabel = "OK",
  cancelLabel = "Cancel",
  showCancel = false,
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  const theme = variantTheme[variant];

  const handleCancel = () => {
    if (loading) return;
    onCancel?.();
  };

  const handleConfirm = () => {
    if (loading) return;
    onConfirm?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleCancel}
        />

        <View style={styles.card}>
          <View style={styles.specular} pointerEvents="none" />
          <View style={styles.glowOne} pointerEvents="none" />
          <View style={styles.glowTwo} pointerEvents="none" />

          <View
            style={[
              styles.badge,
              { backgroundColor: theme.pillBg, borderColor: theme.pillBorder },
            ]}
          >
            <View style={[styles.badgeDot, { backgroundColor: theme.dot }]} />
            <Text style={styles.badgeText}>{theme.label}</Text>
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            {showCancel ? (
              <Pressable
                onPress={handleCancel}
                disabled={loading}
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && styles.buttonPressed,
                ]}
              >
                <View style={styles.buttonSpecular} pointerEvents="none" />
                <Text style={styles.cancelText}>{cancelLabel}</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleConfirm}
              disabled={loading}
              style={({ pressed }) => [
                styles.confirmButton,
                showCancel ? styles.confirmFlex : styles.confirmFull,
                pressed && styles.buttonPressed,
              ]}
            >
              <View style={styles.confirmGlowLeft} pointerEvents="none" />
              <View style={styles.confirmGlowRight} pointerEvents="none" />
              <View style={styles.buttonSpecular} pointerEvents="none" />
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 3, 18, 0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 26,
    padding: 22,
    backgroundColor: "#1b0d36",
    borderWidth: 1,
    borderColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
  },
  specular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderRadius: 999,
  },
  glowOne: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 999,
    backgroundColor: "rgba(168,85,247,0.22)",
    top: -95,
    right: -70,
  },
  glowTwo: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 999,
    backgroundColor: "rgba(99,102,241,0.16)",
    bottom: -80,
    left: -60,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  badgeText: {
    color: PALETTE.lavenderSoft,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: -0.4,
    marginTop: 14,
    lineHeight: 24,
  },
  message: {
    color: PALETTE.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  cancelText: {
    color: PALETTE.lavenderSoft,
    fontSize: 13,
    fontWeight: "800",
  },
  confirmButton: {
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#7c3aed",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.38)",
    borderBottomColor: "rgba(76,29,149,0.6)",
    overflow: "hidden",
    shadowColor: "#7c3aed",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
  },
  confirmFlex: { flex: 1.25 },
  confirmFull: { flex: 1 },
  confirmGlowLeft: {
    position: "absolute",
    width: 140,
    height: 100,
    borderRadius: 999,
    backgroundColor: PALETTE.indigo,
    opacity: 0.75,
    left: -55,
    top: -30,
    transform: [{ rotate: "-20deg" }],
  },
  confirmGlowRight: {
    position: "absolute",
    width: 150,
    height: 100,
    borderRadius: 999,
    backgroundColor: PALETTE.violet,
    opacity: 0.8,
    right: -60,
    bottom: -38,
    transform: [{ rotate: "18deg" }],
  },
  buttonSpecular: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.6)",
    borderRadius: 999,
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },
  confirmText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
