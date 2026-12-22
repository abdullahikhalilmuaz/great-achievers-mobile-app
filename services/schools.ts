import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { STORAGE_KEYS } from "./api";

export type School = {
  _id: string;
  name: string;
  slug: string;
  code: string;
  logo?: string;
  primaryColor?: string;
};

export const schoolService = {
  getMySchools: async (): Promise<School[]> => {
    const response = await api.get("/schools/my-schools");

    if (!response.data?.success) {
      throw new Error(response.data?.message || "Unable to retrieve schools.");
    }

    return response.data.data || [];
  },

  selectSchool: async (school: School) => {
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.schoolId, school._id],
      [STORAGE_KEYS.school, JSON.stringify(school)],
    ]);
  },

  getSelectedSchool: async (): Promise<School | null> => {
    try {
      const value = await AsyncStorage.getItem(STORAGE_KEYS.school);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  },
};
