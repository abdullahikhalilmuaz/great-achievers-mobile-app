import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { STORAGE_KEYS } from "./api";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  organizationId: string;
  schoolIds: string[];
};

export const authService = {
  login: async (email: string, password: string) => {
    try {
      const response = await api.post("/auth/mobile-login", {
        email: email.trim().toLowerCase(),
        password,
      });

      const result = response.data?.data;

      if (!response.data?.success || !result?.token || !result?.user) {
        return {
          success: false,
          error: response.data?.message || "Login failed.",
        };
      }

      await AsyncStorage.multiSet([
        [STORAGE_KEYS.token, result.token],
        [STORAGE_KEYS.user, JSON.stringify(result.user)],
      ]);

      await AsyncStorage.multiRemove([
        STORAGE_KEYS.schoolId,
        STORAGE_KEYS.school,
      ]);

      return {
        success: true,
        user: result.user as AppUser,
      };
    } catch (error: any) {
      return {
        success: false,
        error:
          error.response?.data?.message ||
          error.message ||
          "Unable to connect to Great Achievers.",
      };
    }
  },

  getCurrentUser: async (): Promise<AppUser | null> => {
    try {
      const value = await AsyncStorage.getItem(STORAGE_KEYS.user);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  },

  isLoggedIn: async () => {
    return Boolean(await AsyncStorage.getItem(STORAGE_KEYS.token));
  },

  logout: async () => {
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.token,
      STORAGE_KEYS.user,
      STORAGE_KEYS.schoolId,
      STORAGE_KEYS.school,
    ]);
  },
};
