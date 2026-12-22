import { useEffect } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import api from "./api";

const TOKEN_KEY = "great_achievers_parent_push_token";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
  shouldShowBanner: true,
  shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerParentPushNotifications() {
  if (Platform.OS === "web" || !Device.isDevice) return null;

  let permission = await Notifications.getPermissionsAsync();

  if (permission.status !== "granted") {
    permission = await Notifications.requestPermissionsAsync();
  }

  if (permission.status !== "granted") return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "School notifications",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ||
    (Constants as any).easConfig?.projectId;

  const tokenResult = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );

  const token = tokenResult.data;

  await api.post("/parent/notifications/register", {
    token,
    platform: Platform.OS,
    deviceName: Device.deviceName || "Parent mobile device",
  });

  await AsyncStorage.setItem(TOKEN_KEY, token);

  return token;
}

export async function unregisterParentPushNotifications() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);

  if (!token) return;

  await api.post("/parent/notifications/unregister", { token });
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export function useParentNotifications() {
  const router = useRouter();

  useEffect(() => {
    let mounted = true;

    void registerParentPushNotifications().catch((error) => {
      console.warn("Parent push registration:", error?.message || error);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as any;

        if (data?.type === "announcement") {
          router.push("/(tabs)/announcements");
        }
      },
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [router]);
}

