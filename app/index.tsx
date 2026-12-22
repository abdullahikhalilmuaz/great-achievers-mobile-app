import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "../services/api";
import { COLORS } from "../components/SchoolUI";

export default function Index() {
  const router = useRouter();

  useEffect(() => {
    const start = async () => {
      try {
        const token = await AsyncStorage.getItem(STORAGE_KEYS.token);
        const schoolId = await AsyncStorage.getItem(STORAGE_KEYS.schoolId);

        if (!token) {
          router.replace("/login");
        } else if (!schoolId) {
          router.replace("/schools");
        } else {
          router.replace("/(tabs)");
        }
      } catch {
        router.replace("/login");
      }
    };

    void start();
  }, [router]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: COLORS.background,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );
}
