import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import api from "../../services/api";

const C = {
  bg: "#120824",
  panel: "rgba(255,255,255,0.07)",
  border: "rgba(255,255,255,0.12)",
  purple: "#9333EA",
  light: "#C084FC",
  white: "#FFFFFF",
  muted: "#B8A9D6",
  soft: "#8E7DB0",
  green: "#86EFAC",
};

type Receipt = {
  _id: string;
  reference: string;
  receiptNumber?: string;
  amount: number;
  currency?: string;
  gateway?: string;
  paymentMethod?: string;
  channel?: string;
  paidAt?: string;
  createdAt?: string;
  studentId?: any;
  invoiceId?: any;
};

function payload(response: any) {
  return response?.data?.data ?? response?.data ?? response;
}

function money(amount: number) {
  return `₦${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function studentName(value: any) {
  return [
    value?.firstName,
    value?.middleName,
    value?.lastName,
  ].filter(Boolean).join(" ") || "Student";
}

function formatDate(value?: string) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ReceiptsScreen() {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [selected, setSelected] = useState<Receipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await api.get("/parent/receipts");
      const data = payload(response);
      setReceipts(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          "Unable to load your payment receipts.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    void load();
  };

  const shareReceipt = async (receipt: Receipt) => {
    const text = [
      "GREAT ACHIEVERS",
      "PAYMENT RECEIPT",
      "",
      `Receipt: ${receipt.receiptNumber || receipt.reference}`,
      `Student: ${studentName(receipt.studentId)}`,
      `Admission Number: ${receipt.studentId?.admissionNumber || "N/A"}`,
      `Invoice: ${receipt.invoiceId?.invoiceNumber || "N/A"}`,
      `Amount: ${money(receipt.amount)}`,
      `Payment Date: ${formatDate(receipt.paidAt || receipt.createdAt)}`,
      `Reference: ${receipt.reference}`,
      `Payment Channel: ${receipt.channel || receipt.paymentMethod || receipt.gateway || "N/A"}`,
      "Status: SUCCESSFUL",
      "",
      "Thank you.",
    ].join("\n");

    try {
      await Share.share({ message: text });
    } catch {
      // The operating system owns the share-sheet failure.
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={C.light}
            colors={[C.purple]}
          />
        }
      >
        <Text style={styles.eyebrow}>FINANCIAL RECORDS</Text>
        <Text style={styles.title}>Payment receipts</Text>
        <Text style={styles.subtitle}>
          View and share receipts for confirmed successful payments.
        </Text>

        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>CONFIRMED RECEIPTS</Text>
          <Text style={styles.summaryValue}>{receipts.length}</Text>
        </View>

        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={C.light} size="large" />
            <Text style={styles.stateText}>Loading receipts...</Text>
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Unable to load receipts</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.button}>
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          </View>
        ) : receipts.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>▤</Text>
            <Text style={styles.emptyTitle}>No receipts available</Text>
            <Text style={styles.emptyText}>
              Receipts will appear here after successful payments.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {receipts.map((receipt) => (
              <Pressable
                key={receipt._id}
                onPress={() => setSelected(receipt)}
                style={styles.card}
              >
                <View style={styles.receiptIcon}>
                  <Text style={styles.receiptIconText}>₦</Text>
                </View>

                <View style={styles.receiptMain}>
                  <Text style={styles.amount}>
                    {money(receipt.amount)}
                  </Text>
                  <Text style={styles.invoice}>
                    {receipt.invoiceId?.invoiceNumber ||
                      receipt.receiptNumber ||
                      receipt.reference}
                  </Text>
                  <Text style={styles.date}>
                    {formatDate(receipt.paidAt || receipt.createdAt)}
                  </Text>
                </View>

                <View style={styles.success}>
                  <Text style={styles.successText}>PAID</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />

            <Text style={styles.modalBrand}>GREAT ACHIEVERS</Text>
            <Text style={styles.modalTitle}>Payment receipt</Text>
            <Text style={styles.modalAmount}>
              {money(selected?.amount || 0)}
            </Text>

            <View style={styles.paidBadge}>
              <Text style={styles.paidText}>PAYMENT SUCCESSFUL</Text>
            </View>

            <View style={styles.receiptDetails}>
              <Detail
                label="Receipt number"
                value={
                  selected?.receiptNumber ||
                  selected?.reference ||
                  "N/A"
                }
              />
              <Detail
                label="Student"
                value={studentName(selected?.studentId)}
              />
              <Detail
                label="Admission number"
                value={selected?.studentId?.admissionNumber || "N/A"}
              />
              <Detail
                label="Invoice"
                value={selected?.invoiceId?.invoiceNumber || "N/A"}
              />
              <Detail
                label="Payment date"
                value={formatDate(selected?.paidAt || selected?.createdAt)}
              />
              <Detail
                label="Payment channel"
                value={
                  selected?.channel ||
                  selected?.paymentMethod ||
                  selected?.gateway ||
                  "N/A"
                }
              />
              <Detail
                label="Transaction reference"
                value={selected?.reference || "N/A"}
              />
            </View>

            <Pressable
              onPress={() => selected && void shareReceipt(selected)}
              style={styles.shareButton}
            >
              <Text style={styles.shareButtonText}>
                Share receipt
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSelected(null)}
              style={styles.closeButton}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 40 },
  eyebrow: {
    color: C.light,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.7,
  },
  title: {
    color: C.white,
    fontSize: 28,
    fontWeight: "800",
    marginTop: 8,
  },
  subtitle: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
    marginBottom: 22,
  },
  summary: {
    backgroundColor: "rgba(147,51,234,0.15)",
    borderWidth: 1,
    borderColor: "rgba(192,132,252,0.25)",
    borderRadius: 17,
    padding: 17,
    marginBottom: 17,
  },
  summaryLabel: {
    color: C.light,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  summaryValue: {
    color: C.white,
    fontSize: 29,
    fontWeight: "800",
    marginTop: 5,
  },
  list: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 13,
  },
  receiptIcon: {
    height: 42,
    width: 42,
    borderRadius: 13,
    backgroundColor: "rgba(147,51,234,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  receiptIconText: { color: C.light, fontSize: 18, fontWeight: "800" },
  receiptMain: { flex: 1 },
  amount: { color: C.white, fontSize: 13, fontWeight: "800" },
  invoice: { color: C.muted, fontSize: 9, marginTop: 5 },
  date: { color: C.soft, fontSize: 8, marginTop: 5 },
  success: {
    backgroundColor: "rgba(34,197,94,0.13)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  successText: { color: C.green, fontSize: 8, fontWeight: "800" },
  state: { minHeight: 160, alignItems: "center", justifyContent: "center" },
  stateText: { color: C.muted, fontSize: 10, marginTop: 12 },
  empty: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    padding: 25,
    borderRadius: 17,
    alignItems: "center",
  },
  emptyIcon: { color: C.light, fontSize: 32, marginBottom: 10 },
  emptyTitle: { color: C.white, fontSize: 13, fontWeight: "800" },
  emptyText: {
    color: C.muted,
    fontSize: 10,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 8,
  },
  button: {
    backgroundColor: C.purple,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 14,
  },
  buttonText: { color: C.white, fontSize: 10, fontWeight: "800" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#21113e",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: C.border,
    padding: 22,
    paddingBottom: 35,
    maxHeight: "92%",
  },
  modalHandle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 4,
    backgroundColor: C.soft,
    marginBottom: 20,
  },
  modalBrand: {
    color: C.light,
    textAlign: "center",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
  },
  modalTitle: {
    color: C.white,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 8,
  },
  modalAmount: {
    color: C.white,
    fontSize: 29,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 15,
  },
  paidBadge: {
    alignSelf: "center",
    backgroundColor: "rgba(34,197,94,0.13)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 9,
  },
  paidText: { color: C.green, fontSize: 8, fontWeight: "800" },
  receiptDetails: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    marginTop: 22,
    paddingVertical: 5,
  },
  detail: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: 14,
  },
  detailLabel: { color: C.soft, fontSize: 9, flex: 1 },
  detailValue: {
    color: C.white,
    fontSize: 9,
    fontWeight: "700",
    flex: 1.5,
    textAlign: "right",
  },
  shareButton: {
    backgroundColor: C.purple,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 20,
  },
  shareButtonText: { color: C.white, fontSize: 11, fontWeight: "800" },
  closeButton: { alignItems: "center", padding: 13, marginTop: 4 },
  closeButtonText: { color: C.muted, fontSize: 10, fontWeight: "700" },
});