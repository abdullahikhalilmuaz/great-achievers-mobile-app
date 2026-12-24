import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  ImageBackground,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "../services/api";

const BACKGROUND = "#6D28D9";

export default function Index() {
  const router = useRouter();

  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.985)).current;

  useEffect(() => {
    let active = true;

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 1.5,
        bounciness: 2,
        useNativeDriver: true,
      }),
    ]).start();

    const start = async () => {
      try {
        const [token, schoolId] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.token),
          AsyncStorage.getItem(STORAGE_KEYS.schoolId),
        ]);

        if (!active) return;

        if (!token) {
          router.replace("/login");
        } else if (!schoolId) {
          router.replace("/schools");
        } else {
          router.replace("/(tabs)");
        }
      } catch {
        if (active) {
          router.replace("/login");
        }
      }
    };

    void start();

    return () => {
      active = false;
    };
  }, [router, opacity, scale]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.artwork,
          {
            opacity,
            transform: [{ scale }],
          },
        ]}
      >
        <ImageBackground
          source={require("../assets/images/great-achievers-splash-screen.png")}
          resizeMode="contain"
          style={styles.image}
        />
      </Animated.View>

      <View style={styles.loading}>
        <ActivityIndicator size="small" color="#FFFFFF" />
        <Text style={styles.loadingText}>Preparing your experience</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  artwork: {
    width: "100%",
    height: "100%",
    position: "absolute",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  loading: {
    position: "absolute",
    bottom: 48,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 0.5,
    opacity: 0.85,
  },
});
