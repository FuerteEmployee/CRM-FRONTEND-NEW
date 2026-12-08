import { clearThemeFromDom } from "@/lib/themeUtils";
import { apiClient } from "../client";
import { setTokens } from "@/lib/session";
import { disableChatPush } from "@/lib/chatPush";

export const authService = {
  login: async (data) => {
    const response = await apiClient.post("/auth/login", data);
    if (response.token) {
      setTokens(response.token, response.refreshToken);
    }
    return response;
  },

  verify2FA: async (data) => {
    const response = await apiClient.post("/auth/verify-2fa", data);
    if (response.token) {
      setTokens(response.token, response.refreshToken);
    }
    return response;
  },

  logout: async () => {
    // Stop chat push notifications in this browser (while still logged in; never waits long).
    await Promise.race([disableChatPush(), new Promise((r) => setTimeout(r, 3000))]);
    try {
      await apiClient.post("/auth/logout");
    } catch (error) {
      console.error("Logout error:", error);
    }
    localStorage.clear();
    sessionStorage.clear();
    clearThemeFromDom();
  },

  isAuthenticated: () => {
    return true;
  },

  getUser: () => null,
  getPermissions: () => null,

  getMe: async () => {
    const response = await apiClient.get("/auth/me");
    return response;
  },
};
