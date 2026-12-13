import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { fetchJson } from "../config/api";

const formatDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

// Announcements broadcast by the admin to the logged-in role.
// GET  /api/announcements          -> released items for this role, with isRead
// POST /api/announcements/:id/read -> mark one as read
export default function Announcements() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetchJson("/api/announcements");
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      setError(e.message || "Unable to load announcements.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = async (item) => {
    setSelected(item);
    if (item.isRead) return;
    try {
      await fetchJson(`/api/announcements/${item._id}/read`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setItems((prev) =>
        prev.map((a) => (a._id === item._id ? { ...a, isRead: true } : a)),
      );
    } catch (e) {
      setError(e.message || "Unable to mark announcement as read.");
    }
  };

  const unread = items.filter((a) => !a.isRead).length;

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient
        colors={["#0f172a", "#0e7490"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={styles.backBtn}
        >
          <Feather name="arrow-left" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Announcements</Text>
          <Text style={styles.subtitle}>
            {unread > 0 ? `${unread} unread` : "You're all caught up"}
          </Text>
        </View>
        <View style={styles.headerIcon}>
          <MaterialCommunityIcons name="bullhorn" size={22} color="#fff" />
        </View>
      </LinearGradient>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#f59e0b" size="large" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
          }
        >
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {!error && items.length === 0 && (
            <View style={styles.empty}>
              <Feather name="bell-off" size={44} color="#cbd5e1" />
              <Text style={styles.emptyText}>No announcements yet</Text>
            </View>
          )}

          {items.map((item) => (
            <TouchableOpacity
              key={item._id}
              onPress={() => open(item)}
              style={[styles.card, !item.isRead && styles.cardUnread]}
            >
              <LinearGradient
                colors={item.isRead ? ["#e2e8f0", "#cbd5e1"] : ["#22d3ee", "#2563eb"]}
                style={styles.cardIcon}
              >
                <MaterialCommunityIcons
                  name="bullhorn"
                  size={22}
                  color={item.isRead ? "#64748b" : "#fff"}
                />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text
                    style={[styles.cardTitle, !item.isRead && styles.cardTitleUnread]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  {!item.isRead && (
                    <View style={styles.newBadge}>
                      <Text style={styles.newBadgeText}>NEW</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cardMsg} numberOfLines={2}>
                  {item.message}
                </Text>
                <Text style={styles.cardDate}>
                  {formatDate(item.releasedAt || item.createdAt)}
                </Text>
              </View>
              <Feather name="chevron-right" size={20} color="#94a3b8" />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setSelected(null)}
        >
          <View style={styles.modal} onStartShouldSetResponder={() => true}>
            <LinearGradient
              colors={["#0f172a", "#0e7490", "#2563eb"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.modalBanner}
            >
              <TouchableOpacity style={styles.modalX} onPress={() => setSelected(null)}>
                <Feather name="x" size={18} color="#fff" />
              </TouchableOpacity>
              <View style={styles.modalIcon}>
                <MaterialCommunityIcons name="bullhorn" size={26} color="#fff" />
              </View>
              <Text style={styles.modalKicker}>ANNOUNCEMENT</Text>
              <Text style={styles.modalTitle}>{selected?.title}</Text>
              <View style={styles.modalDateChip}>
                <Feather name="clock" size={12} color="#fff" />
                <Text style={styles.modalDate}>
                  {formatDate(selected?.releasedAt || selected?.createdAt)}
                </Text>
              </View>
            </LinearGradient>
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ padding: 20 }}>
              <Text style={styles.modalMsg}>{selected?.message}</Text>
            </ScrollView>
            <TouchableOpacity onPress={() => setSelected(null)} style={styles.closeWrap}>
              <LinearGradient colors={["#22d3ee", "#2563eb"]} style={styles.closeBtn}>
                <Text style={styles.closeText}>Got it</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 12,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#fff" },
  subtitle: { fontSize: 12, color: "#cffafe", marginTop: 2 },
  list: { padding: 16, paddingBottom: 40, gap: 12 },
  errorText: { color: "#dc2626", fontWeight: "600", textAlign: "center", marginTop: 12 },
  empty: { alignItems: "center", paddingVertical: 80 },
  emptyText: { marginTop: 12, fontSize: 16, fontWeight: "600", color: "#64748b" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: "#f1f5f9",
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardUnread: { backgroundColor: "#ecfeff", borderColor: "#a5f3fc" },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  newBadge: {
    backgroundColor: "#0891b2",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  newBadgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  modalIcon: {
    width: 52,
    height: 52,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  cardTitle: { flexShrink: 1, fontSize: 15, fontWeight: "600", color: "#1e293b" },
  cardTitleUnread: { fontWeight: "800" },
  cardMsg: { fontSize: 13, color: "#475569", marginTop: 4 },
  cardDate: { fontSize: 11, color: "#94a3b8", marginTop: 6 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 24,
  },
  modal: { backgroundColor: "#fff", borderRadius: 24, overflow: "hidden" },
  modalBanner: { padding: 20, paddingTop: 22 },
  modalX: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2,
  },
  modalKicker: { color: "#a5f3fc", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  modalDateChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  closeWrap: { paddingHorizontal: 20, paddingBottom: 20 },
  modalTitle: { fontSize: 22, fontWeight: "800", color: "#fff", marginTop: 4, paddingRight: 24 },
  modalDate: { fontSize: 12, color: "#fff" },
  modalMsg: { fontSize: 15, color: "#334155", lineHeight: 24 },
  closeBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  closeText: { fontWeight: "800", color: "#fff" },
});
