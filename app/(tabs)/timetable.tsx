import { useCallback, useMemo, useState } from "react";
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
};

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

type Entry = {
  _id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  room?: string;
  notes?: string;
  classId?: any;
  subjectId?: any;
  teacherId?: any;
};

function payload(response: any) {
  return response?.data?.data ?? response?.data ?? response;
}

export default function TimetableScreen() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedDay, setSelectedDay] = useState("Monday");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await api.get("/parent/timetable");
      const data = payload(response);
      setEntries(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          "Unable to load the class timetable.",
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

  const dayEntries = useMemo(
    () =>
      entries
        .filter((entry) => entry.dayOfWeek === selectedDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [entries, selectedDay],
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={C.light}
            colors={[C.purple]}
          />
        }
      >
        <Text style={styles.eyebrow}>SCHOOL SCHEDULE</Text>
        <Text style={styles.title}>Class timetable</Text>
        <Text style={styles.subtitle}>
          Check your children&apos;s weekly class schedule.
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.days}
        >
          {DAYS.map((day) => (
            <Pressable
              key={day}
              onPress={() => setSelectedDay(day)}
              style={[
                styles.dayChip,
                selectedDay === day && styles.dayActive,
              ]}
            >
              <Text
                style={[
                  styles.dayText,
                  selectedDay === day && styles.dayTextActive,
                ]}
              >
                {day.slice(0, 3)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.dayHeading}>
          <Text style={styles.dayHeadingText}>{selectedDay}</Text>
          <Text style={styles.dayCount}>
            {dayEntries.length} classes
          </Text>
        </View>

        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={C.light} size="large" />
            <Text style={styles.stateText}>Loading timetable...</Text>
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Could not load timetable</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : entries.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>â—·</Text>
            <Text style={styles.emptyTitle}>No timetable published</Text>
            <Text style={styles.emptyText}>
              The school timetable will appear here when it is
              added by the administrator.
            </Text>
          </View>
        ) : dayEntries.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No classes scheduled</Text>
            <Text style={styles.emptyText}>
              There are no timetable entries for {selectedDay}.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {dayEntries.map((entry, index) => (
              <View key={entry._id} style={styles.classCard}>
                <View style={styles.timeline}>
                  <View style={styles.timelineDot} />
                  {index !== dayEntries.length - 1 && (
                    <View style={styles.timelineLine} />
                  )}
                </View>

                <View style={styles.classContent}>
                  <View style={styles.timePill}>
                    <Text style={styles.timeText}>
                      {entry.startTime} â€“ {entry.endTime}
                    </Text>
                  </View>

                  <Text style={styles.subject}>
                    {entry.subjectId?.name || "Class period"}
                  </Text>

                  <Text style={styles.className}>
                    {entry.classId?.name || "Class"}
                    {entry.classId?.arm
                      ? ` Â· ${entry.classId.arm}`
                      : ""}
                  </Text>

                  {entry.teacherId?.name ? (
                    <Text style={styles.detail}>
                      Teacher: {entry.teacherId.name}
                    </Text>
                  ) : null}

                  {entry.room ? (
                    <Text style={styles.detail}>
                      Room: {entry.room}
                    </Text>
                  ) : null}

                  {entry.notes ? (
                    <Text style={styles.notes}>{entry.notes}</Text>
                  ) : null}
                </View>
              </View>
            ))}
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
  },
  days: { gap: 8, paddingVertical: 23 },
  dayChip: {
    minWidth: 49,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
  },
  dayActive: { backgroundColor: C.purple, borderColor: C.light },
  dayText: { color: C.muted, fontSize: 10, fontWeight: "800" },
  dayTextActive: { color: C.white },
  dayHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  dayHeadingText: { color: C.white, fontSize: 16, fontWeight: "800" },
  dayCount: { color: C.soft, fontSize: 10 },
  list: { gap: 0 },
  classCard: { flexDirection: "row", minHeight: 130 },
  timeline: { width: 24, alignItems: "center" },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 6,
    backgroundColor: C.light,
    marginTop: 18,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: "rgba(192,132,252,0.25)",
    marginTop: 4,
  },
  classContent: {
    flex: 1,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    marginLeft: 5,
  },
  timePill: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(147,51,234,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  timeText: { color: C.light, fontSize: 9, fontWeight: "800" },
  subject: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 11,
  },
  className: { color: C.muted, fontSize: 10, marginTop: 5 },
  detail: { color: C.soft, fontSize: 9, marginTop: 5 },
  notes: { color: C.muted, fontSize: 9, marginTop: 8 },
  state: { minHeight: 170, alignItems: "center", justifyContent: "center" },
  stateText: { color: C.muted, fontSize: 10, marginTop: 12 },
  empty: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 25,
    alignItems: "center",
  },
  emptyIcon: { color: C.light, fontSize: 34, marginBottom: 10 },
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
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 15,
  },
  retryText: { color: C.white, fontSize: 10, fontWeight: "800" },
});