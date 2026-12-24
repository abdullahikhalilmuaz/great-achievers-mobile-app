import { useCallback, useState } from "react";
import {
  ActivityIndicator,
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
  yellow: "#FCD34D",
};

type Result = {
  id: string;
  student?: any;
  examination?: any;
  objectiveScore: number;
  theoryScore: number;
  totalScore: number;
  percentage: number;
  submittedAt?: string;
};

function getName(student: any) {
  return [
    student?.firstName,
    student?.middleName,
    student?.lastName,
  ].filter(Boolean).join(" ") || "Student";
}

function getPayload(response: any) {
  return response?.data?.data ?? response?.data ?? response;
}

export default function ResultsScreen() {
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await api.get("/parent/results");
      const payload = getPayload(response);
      setResults(Array.isArray(payload) ? payload : []);
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          "Unable to load published examination results.",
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
        <Text style={styles.eyebrow}>ACADEMIC PERFORMANCE</Text>
        <Text style={styles.title}>Examination results</Text>
        <Text style={styles.subtitle}>
          View your children&apos;s published examination scores.
        </Text>

        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={C.light} size="large" />
            <Text style={styles.stateText}>Loading results...</Text>
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Unable to load results</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.button}>
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          </View>
        ) : results.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>â—‡</Text>
            <Text style={styles.emptyTitle}>No published results</Text>
            <Text style={styles.emptyText}>
              Examination results will appear here after the school
              publishes them.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.countCard}>
              <Text style={styles.countLabel}>PUBLISHED RESULTS</Text>
              <Text style={styles.countValue}>{results.length}</Text>
            </View>

            {results.map((result) => {
              const score = Number(result.totalScore || 0);
              const percent = Number(result.percentage || 0);
              const subject = result.examination?.subject;
              const exam = result.examination;
              const pass = percent >= 50;

              return (
                <View key={String(result.id)} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.subject}>
                        {subject?.name || exam?.title || "Examination"}
                      </Text>
                      <Text style={styles.examTitle}>
                        {exam?.title || "Published examination"}
                      </Text>
                      <Text style={styles.student}>
                        {getName(result.student)}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.percentBadge,
                        {
                          backgroundColor: pass
                            ? "rgba(34,197,94,0.14)"
                            : "rgba(245,158,11,0.14)",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: pass ? C.green : C.yellow,
                          fontWeight: "800",
                          fontSize: 15,
                        }}
                      >
                        {percent.toFixed(1)}%
                      </Text>
                    </View>
                  </View>

                  <View style={styles.scoreRow}>
                    <View style={styles.scoreItem}>
                      <Text style={styles.scoreLabel}>OBJECTIVE</Text>
                      <Text style={styles.scoreValue}>
                        {Number(result.objectiveScore || 0).toFixed(1)}
                      </Text>
                    </View>
                    <View style={styles.scoreItem}>
                      <Text style={styles.scoreLabel}>THEORY</Text>
                      <Text style={styles.scoreValue}>
                        {Number(result.theoryScore || 0).toFixed(1)}
                      </Text>
                    </View>
                    <View style={styles.scoreItem}>
                      <Text style={styles.scoreLabel}>TOTAL</Text>
                      <Text style={[styles.scoreValue, { color: C.light }]}>
                        {score.toFixed(1)} / {Number(exam?.totalMarks || 0)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.footerRow}>
                    <Text style={styles.footerText}>
                      {exam?.session?.name || "Academic session"}
                    </Text>
                    <Text style={styles.footerText}>
                      {exam?.term?.name || exam?.term?.term || ""}
                    </Text>
                    <Text style={styles.published}>PUBLISHED</Text>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 40 },
  eyebrow: {
    color: C.light,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
  },
  title: {
    color: C.white,
    fontSize: 27,
    fontWeight: "800",
    marginTop: 8,
  },
  subtitle: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
    marginBottom: 24,
  },
  countCard: {
    backgroundColor: "rgba(147,51,234,0.16)",
    borderColor: "rgba(192,132,252,0.25)",
    borderWidth: 1,
    borderRadius: 17,
    padding: 17,
    marginBottom: 17,
  },
  countLabel: {
    color: C.light,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
  countValue: {
    color: C.white,
    fontSize: 27,
    fontWeight: "800",
    marginTop: 5,
  },
  card: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  subject: { color: C.white, fontSize: 14, fontWeight: "800" },
  examTitle: { color: C.muted, fontSize: 10, marginTop: 5 },
  student: { color: C.soft, fontSize: 9, marginTop: 5 },
  percentBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  scoreRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 17,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  scoreItem: { flex: 1 },
  scoreLabel: {
    color: C.soft,
    fontSize: 8,
    fontWeight: "800",
  },
  scoreValue: {
    color: C.white,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 6,
  },
  footerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 14,
    paddingTop: 12,
    gap: 7,
  },
  footerText: { color: C.soft, fontSize: 9 },
  published: { color: C.green, fontSize: 8, fontWeight: "800" },
  state: { minHeight: 180, alignItems: "center", justifyContent: "center" },
  stateText: { color: C.muted, fontSize: 11, marginTop: 12 },
  empty: {
    backgroundColor: C.panel,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    padding: 25,
  },
  emptyIcon: { color: C.light, fontSize: 35, marginBottom: 10 },
  emptyTitle: { color: C.white, fontSize: 13, fontWeight: "800" },
  emptyText: {
    color: C.muted,
    fontSize: 10,
    textAlign: "center",
    lineHeight: 17,
    marginTop: 8,
  },
  button: {
    backgroundColor: C.purple,
    paddingHorizontal: 19,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 15,
  },
  buttonText: { color: C.white, fontSize: 10, fontWeight: "800" },
});