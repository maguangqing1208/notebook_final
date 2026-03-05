import { apiGet, apiPost, getRefreshToken, setAuthToken, setRefreshToken } from "./apiClient";

export type AppSession = {
  accessToken: string;
  refreshToken?: string;
  user: {
    id: string;
    email?: string;
    phone?: string;
    user_metadata?: Record<string, unknown>;
  };
};

type AuthResponse = {
  accessToken: string;
  refreshToken?: string;
  user: AppSession["user"];
  message?: string;
};

function extractMessage(error: unknown): string {
  if (!(error instanceof Error)) return "";
  return error.message || "";
}

export const authService = {
  async getSession(): Promise<AppSession | null> {
    try {
      const data = await apiGet<AuthResponse>("/api/auth/session", true);
      if (!data?.accessToken || !data?.user?.id) return null;
      setAuthToken(data.accessToken);
      if (data.refreshToken) setRefreshToken(data.refreshToken);
      return { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user };
    } catch (error) {
      const refreshToken = getRefreshToken();
      const message = extractMessage(error).toLowerCase();
      const canTryRefresh = !!refreshToken && (message.includes("unauthorized") || message.includes("401"));
      if (!canTryRefresh) {
        setAuthToken("");
        setRefreshToken("");
        return null;
      }
      try {
        const refreshed = await apiPost<AuthResponse>("/api/auth/refresh", { refreshToken });
        if (!refreshed?.accessToken || !refreshed?.user?.id) {
          setAuthToken("");
          setRefreshToken("");
          return null;
        }
        setAuthToken(refreshed.accessToken);
        if (refreshed.refreshToken) setRefreshToken(refreshed.refreshToken);
        return { accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken, user: refreshed.user };
      } catch {
        setAuthToken("");
        setRefreshToken("");
        return null;
      }
    }
  },

  async signUp(email: string, password: string): Promise<{ session: AppSession | null; message?: string }> {
    const data = await apiPost<AuthResponse>("/api/auth/signup", { email, password });
    if (data.accessToken && data.user?.id) {
      setAuthToken(data.accessToken);
      if (data.refreshToken) setRefreshToken(data.refreshToken);
      return {
        session: { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user },
        message: data.message,
      };
    }
    return { session: null, message: data.message };
  },

  async signIn(email: string, password: string): Promise<AppSession> {
    const data = await apiPost<AuthResponse>("/api/auth/signin", { email, password });
    if (!data.accessToken || !data.user?.id) {
      throw new Error("Invalid sign-in response");
    }
    setAuthToken(data.accessToken);
    if (data.refreshToken) setRefreshToken(data.refreshToken);
    return { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user };
  },

  async resendSignupConfirmation(email: string): Promise<string> {
    const data = await apiPost<{ message?: string }>("/api/auth/resend", { email });
    return data.message || "Verification email sent. Please check your inbox.";
  },

  async signOut(): Promise<void> {
    try {
      await apiPost("/api/auth/signout", {}, true);
    } finally {
      setAuthToken("");
      setRefreshToken("");
    }
  },
};
