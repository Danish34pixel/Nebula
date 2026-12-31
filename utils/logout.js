import { Alert } from "react-native";
import { apiUrl } from "../config/api";
import { secureStorage } from "./secureStore";

// Resolves false only when the server may still consider the session active
// (network failure or server error). Plain fetch: fetchJson would clear stored
// credentials on a 401, possibly those of a newer sign-in.
export async function revokeServerSession(accessToken, refreshToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(apiUrl("/api/auth/logout"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      signal: controller.signal,
    });
    // 401: neither token is usable any more.
    return res.ok || res.status === 401;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Call BEFORE removing the stored tokens. It reads them and starts the server
// logout without delaying the caller.
export async function endServerSession() {
  let accessToken = null;
  let refreshToken = null;
  try {
    accessToken = await secureStorage.getItem("token");
    refreshToken = await secureStorage.getItem("refreshToken");
  } catch {}
  if (!accessToken && !refreshToken) return;

  revokeServerSession(accessToken, refreshToken).then((revoked) => {
    if (!revoked) {
      Alert.alert(
        "Signed out on this device",
        "We could not reach the server to end your session. To end it everywhere, reset your password.",
      );
    }
  });
}
