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
  red: "#FDA4AF",
  yellow: "#FCD34D",
};

type Announcement = {
  _id: string;
  title: string;
  body: string;
  category: string;
  publishAt: string;
  createdBy?: any;
};

const categories: Record<string, { label: string; color: string }> = {
  general: { label: "GENERAL", color: C.light },
  academic: { label: "ACADEMIC", color: "#93C5FD" },
  fees: { label: "FEES", color: C.yellow },
  events: { label: "EVENT", color: "#86EFAC" },
  urgent: { label: "IMPORTANT", color: C.red },
};

function payload(response: any) {
  return response?.data?.data ?? response?.data ?? response;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function AnnouncementsScreen() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await api.get("/parent/announcements");
      const data = payload(response);
      const list = Array.isArray(data) ? data : data?.data;

      setItems(Array.isArray(list) ? list : []);
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          "Unable to load school announcements.",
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
        <Text style={styles.eyebrow}>STAY CONNECTED</Text>
        <Text style={styles.title}>Announcements</Text>
        <Text style={styles.subtitle}>
          School updates, notices and important information.
        </Text>

        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>School notices</Text>
          <Text style={styles.noticeDescription}>
            Important announcements from Great Achievers will
            appear here.
          </Text>
        </View>

        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator size="large" color={C.light} />
            <Text style={styles.stateText}>
              Loading announcements...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              Unable to load announcements
            </Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>▤</Text>
            <Text style={styles.emptyTitle}>No announcements yet</Text>
            <Text style={styles.emptyText}>
              New school notices will appear here when published.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((item) => {
              const category =
                categories[item.category] || categories.general;
              const expanded = expandedId === item._id;

              return (
                <Pressable
                  key={item._id}
                  onPress={() =>
                    setExpandedId(expanded ? "" : item._id)
                  }
                  style={styles.card}
                >
                  <View style={styles.cardTop}>
                    <View
                      style={[
                        styles.category,
                        {
                          backgroundColor: `${category.color}18`,
                          borderColor: `${category.color}55`,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.categoryText,
                          { color: category.color },
                        ]}
                      >
                        {category.label}
                      </Text>
                    </View>
                    <Text style={styles.date}>
                      {formatDate(item.publishAt)}
                    </Text>
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>

                  <Text
                    numberOfLines={expanded ? undefined : 3}
                    style={styles.body}
                  >
                    {item.body}
                  </Text>

                  <View style={styles.cardFooter}>
                    <Text style={styles.author}>
                      {item.createdBy?.name
                        ? `From ${item.createdBy.name}`
                        : "Great Achievers"}
                    </Text>
                    <Text style={styles.readMore}>
                      {expanded ? "Show less" : "Read more"}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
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
    marginBottom: 21,
  },
  noticeCard: {
    backgroundColor: "rgba(147,51,234,0.15)",
    borderColor: "rgba(192,132,252,0.25)",
    borderWidth: 1,
    borderRadius: 17,
    padding: 17,
    marginBottom: 20,
  },
  noticeTitle: { color: C.white, fontSize: 13, fontWeight: "800" },
  noticeDescription: {
    color: C.muted,
    fontSize: 10,
    lineHeight: 17,
    marginTop: 6,
  },
  list: { gap: 12 },
  card: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 16,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  category: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  categoryText: { fontSize: 8, fontWeight: "800", letterSpacing: 0.6 },
  date: { color: C.soft, fontSize: 8 },
  cardTitle: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 14,
  },
  body: {
    color: C.muted,
    fontSize: 10,
    lineHeight: 18,
    marginTop: 8,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 15,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  author: { color: C.soft, fontSize: 9 },
  readMore: { color: C.light, fontSize: 9, fontWeight: "800" },
  state: { minHeight: 170, alignItems: "center", justifyContent: "center" },
  stateText: { color: C.muted, fontSize: 10, marginTop: 12 },
  empty: {
    padding: 25,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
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
  retry: {
    backgroundColor: C.purple,
    borderRadius: 10,
    paddingHorizontal: 17,
    paddingVertical: 10,
    marginTop: 15,
  },
  retryText: { color: C.white, fontSize: 10, fontWeight: "800" },
});