import { formatKobo } from "../services/money";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ParentPayment } from "../services/parent";

const PALETTE = {
  bgDeep: "#120824",
  violet: "#a855f7",
  indigo: "#6366f1",
  lavender: "#c3a2ff",
  lavenderSoft: "#d8c8ff",
  text: "#FFFFFF",
  textMuted: "#B8A9D6",
  textSoft: "#8E7DB0",
  glassBorder: "rgba(255, 255, 255, 0.16)",
  glassBorderTop: "rgba(255, 255, 255, 0.46)",
  glassSurface: "rgba(255, 255, 255, 0.06)",
};

const money = (value: number | string = 0) => formatKobo(value, 2);

function formatDate(value?: string | null): string {
  if (!value) return "Date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const studentName = (student: any) => {
  if (!student || typeof student !== "object") return "Student";
  return [student.firstName, student.middleName, student.lastName]
    .filter(Boolean)
    .join(" ");
};

const statusColor = (status: string) => {
  switch (status?.toLowerCase()) {
    case "successful":
    case "paid":
      return { fg: "#86EFAC", bg: "rgba(34, 197, 94, 0.16)" };
    case "pending":
      return { fg: "#FCD34D", bg: "rgba(245, 158, 11, 0.16)" };
    case "failed":
    case "abandoned":
      return { fg: "#FDA4AF", bg: "rgba(244, 63, 94, 0.16)" };
    default:
      return { fg: "#B8A9D6", bg: "rgba(255, 255, 255, 0.08)" };
  }
};

function Row({
  label,
  value,
  selectable,
}: {
  label: string;
  value: string;
  selectable?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text selectable={selectable} style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

export default function PaymentReceiptModal({
  visible,
  payment,
  onClose,
}: {
  visible: boolean;
  payment: ParentPayment | null;
  onClose: () => void;
}) {
  if (!payment) return null;

  const student = typeof payment.student === "object" ? payment.student : null;
  const invoice = typeof payment.invoice === "object" ? payment.invoice : null;
  const colors = statusColor(payment.status);
  const paymentDate = payment.paidAt || payment.createdAt;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalGlass}>
          <View style={styles.cardSpecular} pointerEvents="none" />
          <View style={styles.modalGlow} pointerEvents="none" />

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>PAYMENT RECEIPT</Text>
              <Text style={styles.title} numberOfLines={2}>
                {studentName(student)}
              </Text>
              <Text style={styles.subtitle}>
                {invoice?.invoiceNumber || "School payment"}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>âœ•</Text>
            </Pressable>
          </View>

          <View style={[styles.statusPill, { backgroundColor: colors.bg }]}>
            <Text style={[styles.statusText, { color: colors.fg }]}>
              {String(payment.status || "").toUpperCase()}
            </Text>
          </View>

          <Text style={styles.amount}>
            {money(Number(payment.amount || 0))}
          </Text>

          <ScrollView
            style={styles.detailsScroll}
            showsVerticalScrollIndicator={false}
          >
            <Row
              label="Payment reference"
              value={payment.reference || "â€”"}
              selectable
            />
            <Row label="Payment date" value={formatDate(paymentDate)} />
            {payment.receiptNumber ? (
              <Row label="Receipt number" value={payment.receiptNumber} />
            ) : null}
            {payment.channel ? (
              <Row label="Payment channel" value={payment.channel} />
            ) : null}

            {typeof payment.amountPaidBefore !== "undefined" ? (
              <Row
                label="Amount paid before"
                value={money(payment.amountPaidBefore)}
              />
            ) : null}
            {typeof payment.amountPaidAfter !== "undefined" ? (
              <Row
                label="Amount paid after"
                value={money(payment.amountPaidAfter)}
              />
            ) : null}
            {typeof payment.balanceAfter !== "undefined" ? (
              <Row label="Balance after" value={money(payment.balanceAfter)} />
            ) : null}

            {payment.needsReview ? (
              <View style={styles.reviewBox}>
                <Text style={styles.reviewText}>
                  Payment received by Paystack, but invoice allocation requires
                  accounts review.
                </Text>
              </View>
            ) : null}
          </ScrollView>

          <Pressable onPress={onClose} style={styles.doneButton}>
            <View style={styles.doneSpecular} pointerEvents="none" />
            <Text style={styles.doneText}>Close receipt</Text>
          </Pressable>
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
    padding: 20,
  },
  modalGlass: {
    borderRadius: 26,
    padding: 20,
    backgroundColor: "#1b0d36",
    borderWidth: 1,
    borderColor: PALETTE.glassBorderTop,
    borderBottomColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
    maxHeight: "85%",
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
  },
  cardSpecular: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderRadius: 999,
  },
  modalGlow: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 999,
    backgroundColor: "rgba(168,85,247,0.22)",
    top: -100,
    right: -80,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  eyebrow: {
    color: PALETTE.lavender,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1.3,
    marginBottom: 5,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 23,
  },
  subtitle: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 4,
    fontWeight: "600",
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  closeText: {
    color: PALETTE.lavenderSoft,
    fontSize: 15,
    fontWeight: "900",
  },
  statusPill: {
    alignSelf: "flex-start",
    marginTop: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statusText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  amount: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -1,
    marginTop: 10,
    marginBottom: 14,
  },
  detailsScroll: {
    maxHeight: 280,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  rowLabel: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  rowValue: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  reviewBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 13,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(252, 211, 77, 0.35)",
  },
  reviewText: {
    color: "#FDE68A",
    fontSize: 11,
    lineHeight: 17,
    fontWeight: "600",
  },
  doneButton: {
    marginTop: 16,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168,85,247,0.26)",
    borderWidth: 1,
    borderColor: "rgba(216,180,254,0.5)",
    borderTopColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  doneSpecular: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1.2,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  doneText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});

