import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchJson } from "../config/api";

const KIND = {
  accepted: { icon: "check-circle", bg: "#d1fae5", fg: "#059669" },
  dispatched: { icon: "truck", bg: "#dbeafe", fg: "#2563eb" },
  new: { icon: "inbox", bg: "#fef3c7", fg: "#d97706" },
};

const itemsText = (items = []) =>
  items
    .slice(0, 3)
    .map((i) => `${i.name} ×${i.qty || 1}`)
    .join(", ") + (items.length > 3 ? ` +${items.length - 3} more` : "");

const formatDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

// Notifications are derived from the demand endpoints (no extra backend):
//  - medical owner: GET /api/demand?ownerId=    -> a stockist accepted / dispatched
//  - stockist:      GET /api/demand?stockistId= -> a new demand was sent to you
const buildOwner = (demands) => {
  const out = [];
  for (const d of demands) {
    for (const sd of d.supplierDemands || []) {
      const who = sd.stockistName || "A stockist";
      const sub = itemsText(sd.items);
      if (sd.acceptedAt && ["accepted", "dispatched", "completed"].includes(sd.status)) {
        out.push({
          key: `${sd._id}:accepted`,
          kind: "accepted",
          title: `${who} accepted your demand`,
          sub,
          at: sd.acceptedAt,
        });
      }
      if (sd.dispatchedAt && ["dispatched", "completed"].includes(sd.status)) {
        out.push({
          key: `${sd._id}:dispatched`,
          kind: "dispatched",
          title: `${who} dispatched your order`,
          sub,
          at: sd.dispatchedAt,
        });
      }
    }
  }
  return out;
};

const buildStockist = (demands) =>
  demands
    .filter((d) => d.status === "sent")
    .map((d) => ({
      key: `${d._id}:sent`,
      kind: "new",
      title: `New demand from ${d.purchaserName || "a medical owner"}`,
      sub: itemsText(d.items),
      at: d.sentAt || d.createdAt,
    }));

// role: "stockist" | "owner"
export default function DemandNotificationBell({ role = "owner", style }) {
  const [items, setItems] = useState([]);
  const [readKeys, setReadKeys] = useState([]);
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState(null);

  const storageKey = `demand_notif_read_${role}_${userId}`;

  const load = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem("user");
      const u = raw ? JSON.parse(raw) : null;
      const id = u?._id || u?.id || u?.user?._id;
      if (!id) return;
      setUserId(id);
      const stored = await AsyncStorage.getItem(`demand_notif_read_${role}_${id}`);
      setReadKeys(stored ? JSON.parse(stored) : []);
      const res = await fetchJson(
        role === "stockist"
          ? `/demand?stockistId=${encodeURIComponent(id)}`
          : `/demand?ownerId=${encodeURIComponent(id)}`,
      );
      const list = Array.isArray(res?.data) ? res.data : [];
      const built = role === "stockist" ? buildStockist(list) : buildOwner(list);
      built.sort((a, b) => new Date(b.at) - new Date(a.at));
      setItems(built.slice(0, 30));
    } catch (e) {
      // keep the previous list if loading fails
    }
  }, [role]);

  // Refresh whenever the screen is focused, then poll while it stays focused.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 30000);
      return () => clearInterval(t);
    }, [load]),
  );

  const unread = useMemo(
    () => items.filter((i) => !readKeys.includes(i.key)).length,
    [items, readKeys],
  );

  const markAllRead = async () => {
    const next = [...new Set([...readKeys, ...items.map((i) => i.key)])];
    setReadKeys(next);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
    } catch (e) {
      // ignore storage errors
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => {
          setOpen(true);
          load();
        }}
        style={[styles.btn, style]}
        accessibilityLabel="Demand notifications"
      >
        <Feather name="inbox" size={20} color="#fff" />
        {unread > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        )}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.panel} onStartShouldSetResponder={() => true}>
            <LinearGradient colors={["#0f172a", "#0e7490"]} style={styles.panelHead}>
              <Feather name="bell" size={16} color="#fff" />
              <Text style={styles.panelTitle}>Demand updates</Text>
              {unread > 0 ? (
                <TouchableOpacity onPress={markAllRead}>
                  <Text style={styles.markAll}>Mark all read</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeX}>
                <Feather name="x" size={16} color="#fff" />
              </TouchableOpacity>
            </LinearGradient>
            <ScrollView style={{ maxHeight: 420 }}>
              {items.length === 0 ? (
                <Text style={styles.empty}>No updates yet</Text>
              ) : (
                items.map((n) => {
                  const k = KIND[n.kind] || KIND.new;
                  const isUnread = !readKeys.includes(n.key);
                  return (
                    <View key={n.key} style={[styles.row, isUnread && styles.rowUnread]}>
                      <View style={[styles.rowIcon, { backgroundColor: k.bg }]}>
                        <Feather name={k.icon} size={17} color={k.fg} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{n.title}</Text>
                        <Text style={styles.rowSub} numberOfLines={1}>{n.sub}</Text>
                        <Text style={styles.rowTime}>{formatDate(n.at)}</Text>
                      </View>
                      {isUnread ? <View style={styles.dot} /> : null}
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#e11d48",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 12,
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "#0f172a",
    borderWidth: 2,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-start",
    paddingTop: 80,
    paddingHorizontal: 16,
  },
  panel: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden" },
  panelHead: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14 },
  panelTitle: { flex: 1, color: "#fff", fontWeight: "800", fontSize: 15 },
  markAll: { color: "#a5f3fc", fontSize: 12, fontWeight: "700" },
  closeX: { padding: 4 },
  empty: { textAlign: "center", color: "#94a3b8", paddingVertical: 36 },
  row: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  rowUnread: { backgroundColor: "#ecfeff" },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
  },
  rowTitle: { fontSize: 14, fontWeight: "800", color: "#0f172a" },
  rowSub: { fontSize: 12, color: "#64748b", marginTop: 2 },
  rowTime: { fontSize: 11, color: "#94a3b8", marginTop: 3 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#06b6d4", marginTop: 4 },
});
