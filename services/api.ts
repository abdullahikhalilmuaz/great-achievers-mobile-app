import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";

export const STORAGE_KEYS = {
  token: "token",
  user: "user",
  schoolId: "schoolId",
  school: "selectedSchool",
};
const BASE_API = "http://localhost:5000/api";

const API_URL = BASE_API || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem(STORAGE_KEYS.token);
  const schoolId = await AsyncStorage.getItem(STORAGE_KEYS.schoolId);

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (schoolId) {
    config.headers["x-school-id"] = schoolId;
  }

  return config;
});

export default api;
