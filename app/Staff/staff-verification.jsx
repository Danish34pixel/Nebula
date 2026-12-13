import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { apiUrl } from "../../config/api";

export default function StaffVerification() {
  const router = useRouter();
  const { id, org } = useLocalSearchParams();
  const [status, setStatus] = useState("pending");
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    if (!id) return;
    setChecking(true);
    try {
      const res = await fetch(apiUrl(`/api/auth/staff-status/${id}`));
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status) setStatus(data.status);
    } catch {
      /* keep current status */
    } finally {
      setChecking(false);
    }
  }, [id]);

  useEffect(() => {
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [check]);

  const approved = status === "approved";
  const declined = status === "declined";
  const color = approved ? "#16a34a" : declined ? "#dc2626" : "#d97706";
  const icon = approved ? "check-circle" : declined ? "x-circle" : "clock";
  const title = approved ? "Account approved" : declined ? "Request declined" : "Under verification";
  const body = approved
    ? "Your organization has approved your account. You can log in now."
    : declined
      ? "Your organization declined this request. Please contact them."
      : `Your account is under process. ${org ? `${org} ` : "Your organization "}needs to approve it before you can log in.`;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <View style={[styles.iconWrap, { backgroundColor: color + "22" }]}>
          <Feather name={icon} size={44} color={color} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        {!approved && !declined && (
          <View style={styles.row}>
            <ActivityIndicator size="small" color={color} />
            <Text style={styles.hint}>Checking automatically…</Text>
          </View>
        )}
        {!approved && !declined && (
          <TouchableOpacity style={styles.ghost} onPress={check} disabled={checking}>
            <Text style={styles.ghostText}>{checking ? "Checking…" : "Check status"}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: approved ? "#16a34a" : "#7c3aed" }]}
          onPress={() => router.replace("/Staff/staff-login")}
        >
          <Text style={styles.btnText}>{approved ? "Go to login" : "Back to login"}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f5f3ff", justifyContent: "center", padding: 20 },
  card: { backgroundColor: "#fff", borderRadius: 24, padding: 28, alignItems: "center", elevation: 4 },
  iconWrap: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  title: { fontSize: 22, fontWeight: "800", color: "#1e293b", marginBottom: 8 },
  body: { fontSize: 15, color: "#64748b", textAlign: "center", lineHeight: 22, marginBottom: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  hint: { color: "#94a3b8", fontSize: 13 },
  ghost: { paddingVertical: 10, paddingHorizontal: 18, marginBottom: 8 },
  ghostText: { color: "#7c3aed", fontWeight: "700" },
  btn: { paddingVertical: 14, paddingHorizontal: 28, borderRadius: 14, alignSelf: "stretch", alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
