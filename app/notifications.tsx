
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  COLORS,
  Card,
  EmptyBlock,
  PageHeading,
  Screen,
} from "../components/SchoolUI";

import {
  AttendanceRecord,
  Invoice,
  ParentPayment,
  parentService,
} from "../services/parent";

type Category =
  | "all"
  | "fees"
  | "payments"
  | "attendance";

type ActivityItem = {
  id: string;
  category: Exclude<Category, "all">;
  title: string;
  description: string;
  date?: string;
  status: string;
};

const money = (value: number) =>
  `₦${Number(value).toLocaleString("en-NG", {
    maximumFractionDigits: 2,
  })}`;

const getStudentName = (student: any) => {
  if (!student || typeof student !== "object") {
    return "Student";
  }

  return [
    student.firstName,
    student.middleName,
    student.lastName,
  ]
    .filter(Boolean)
    .join(" ");
};

const formatDate = (value?: string) => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

function createActivities(
  invoices: Invoice[],
  payments: ParentPayment[],
  attendance: AttendanceRecord[]
): ActivityItem[] {
  const invoiceActivities: ActivityItem[] = invoices
    .filter((invoice) => invoice.status !== "cancelled")
    .map((invoice) => {
      const outstanding = Number(invoice.balance) > 0;

      return {
        id: `invoice-${invoice._id}`,
        category: "fees",
        title: outstanding
          ? "Outstanding school fees"
          : "Invoice settled",
        description: outstanding
          ? `${getStudentName(invoice.studentId)} has ${money(
              invoice.balance
            )} remaining on ${invoice.invoiceNumber || "an invoice"}.`
          : `${getStudentName(invoice.studentId)} has a settled invoice.`,
        date: invoice.createdAt,
        status: outstanding ? "pending" : "successful",
      };
    });

  const paymentActivities: ActivityItem[] = payments.map((payment) => {
    const successful = payment.status === "successful";
    const pending = payment.status === "pending";

    return {
      id: `payment-${payment._id}`,
      category: "payments",
      title: successful
        ? "Payment recorded"
        : pending
          ? "Payment awaiting confirmation"
          : "Payment status update",
      description: `${getStudentName(payment.student)} · ${money(
        payment.amount / 100
      )} · Reference ${payment.reference}`,
      date: payment.paidAt || payment.createdAt,
      status: payment.status,
    };
  });

  const attendanceActivities: ActivityItem[] = attendance.map(
    (record) => ({
      id: `attendance-${record._id}`,
      category: "attendance",
      title: `Attendance: ${record.status}`,
      description: `${getStudentName(record.studentId)} attendance was recorded as ${record.status}.`,
      date: record.date,
      status: record.status,
    })
  );

  return [
    ...invoiceActivities,
    ...paymentActivities,
    ...attendanceActivities,
  ].sort((a, b) => {
    const first = a.date ? new Date(a.date).getTime() : 0;
    const second = b.date ? new Date(b.date).getTime() : 0;

    return second - first;
  });
}

const categories: {
  value: Category;
  label: string;
}[] = [
  { value: "all", label: "All activity" },
  { value: "fees", label: "Fees" },
  { value: "payments", label: "Payments" },
  { value: "attendance", label: "Attendance" },
];

const categoryColor = (category: Category) => {
  switch (category) {
    case "fees":
      return COLORS.warning;
    case "payments":
      return COLORS.success;
    case "attendance":
      return COLORS.primary;
    default:
      return COLORS.muted;
  }
};

export default function NotificationsScreen() {
  const [category, setCategory] = useState<Category>("all");
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadActivities = useCallback(async () => {
    setError("");

    try {
      const [invoiceResult, paymentResult, attendanceResult] =
        await Promise.all([
          parentService.getInvoices(),
          parentService.getPayments(),
          parentService.getAttendance(),
        ]);

      const result = createActivities(
        invoiceResult.invoices || [],
        paymentResult || [],
        attendanceResult.records || []
      );

      setActivities(result);
    } catch (requestError: any) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load your school activity."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  const filteredActivities = useMemo(() => {
    if (category === "all") return activities;

    return activities.filter(
      (activity) => activity.category === category
    );
  }, [activities, category]);

  return (
    <Screen>
      <PageHeading
        eyebrow="PARENT COMMUNICATION"
        title="Activity centre"
        subtitle="Keep track of your children's school fees, payments and attendance."
      />

      <Text style={styles.sourceLabel}>
        ACTIVITY FROM YOUR SCHOOL RECORDS
      </Text>

      <View style={styles.filterContainer}>
        {categories.map((item) => {
          const active = category === item.value;

          return (
            <Pressable
              key={item.value}
              onPress={() => setCategory(item.value)}
              style={[
                styles.filter,
                active && styles.activeFilter,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  active && styles.activeFilterText,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator
            color={COLORS.primary}
            size="large"
          />
          <Text style={styles.loadingText}>
            Gathering your school activity...
          </Text>
        </View>
      ) : error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>

          <Pressable onPress={() => void loadActivities()}>
            <Text style={styles.retry}>Try again</Text>
          </Pressable>
        </Card>
      ) : filteredActivities.length === 0 ? (
        <Card>
          <EmptyBlock
            title="You're all caught up"
            message="There are no records in this activity category yet."
          />
        </Card>
      ) : (
        filteredActivities.map((activity) => {
          const color = categoryColor(activity.category);

          return (
            <Card key={activity.id}>
              <View style={styles.activityRow}>
                <View
                  style={[
                    styles.activityIcon,
                    { backgroundColor: `${color}15` },
                  ]}
                >
                  <Text style={[styles.activityIconText, { color }]}>
                    {activity.category === "fees"
                      ? "₦"
                      : activity.category === "payments"
                        ? "✓"
                        : "A"}
                  </Text>
                </View>

                <View style={styles.activityContent}>
                  <View style={styles.activityHeading}>
                    <Text style={styles.activityTitle}>
                      {activity.title}
                    </Text>
                  </View>

                  <Text style={styles.description}>
                    {activity.description}
                  </Text>

                  <Text style={styles.date}>
                    {formatDate(activity.date)}
                  </Text>
                </View>
              </View>
            </Card>
          );
        })
      )}

      <Pressable
        onPress={() => void loadActivities()}
        style={styles.refresh}
      >
        <Text style={styles.refreshText}>Refresh activity</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sourceLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  filterContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  filter: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  activeFilter: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  activeFilterText: {
    color: "#FFFFFF",
  },
  loading: {
    alignItems: "center",
    paddingVertical: 55,
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 12,
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 13,
  },
  activityIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  activityIconText: {
    fontSize: 17,
    fontWeight: "900",
  },
  activityContent: {
    flex: 1,
  },
  activityHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  activityTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  description: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 6,
  },
  date: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 8,
  },
  error: {
    color: COLORS.danger,
    fontSize: 12,
  },
  retry: {
    color: COLORS.primary,
    fontWeight: "800",
    marginTop: 12,
  },
  refresh: {
    padding: 15,
    alignItems: "center",
  },
  refreshText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "800",
  },
});
