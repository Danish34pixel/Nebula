import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Linking,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { fetchJson } from "../../config/api";
import MedicineIcon from "../MedicineIcon";

const STATUS = {
  sent: { label: "New", bg: "#fef3c7", fg: "#b45309" },
  accepted: { label: "Accepted", bg: "#d1fae5", fg: "#047857" },
  dispatched: { label: "Dispatched", bg: "#dbeafe", fg: "#1d4ed8" },
  completed: { label: "Completed", bg: "#e0e7ff", fg: "#4338ca" },
  rejected: { label: "Rejected", bg: "#fee2e2", fg: "#b91c1c" },
};

const formatDate = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
};

// Demands that medical owners sent to this stockist.
// GET   /api/demand?stockistId=...       -> list (with the medical owner's name)
// PATCH /api/demand/:id {status}         -> accept / reject
// POST  /api/demand/:id/dispatch         -> mark an accepted demand dispatched
export default function StockistDemands({ stockistId }) {
  const [demands, setDemands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!stockistId) return;
    setError("");
    try {
      const res = await fetchJson(`/demand?stockistId=${stockistId}`);
      setDemands(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      setError(e?.message || "Unable to load demands.");
    } finally {
      setLoading(false);
    }
  }, [stockistId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const act = async (id, action) => {
    setBusyId(id);
    setError("");
    try {
      if (action === "dispatch") {
        await fetchJson(`/demand/${id}/dispatch`, {
          method: "POST",
          body: JSON.stringify({}),
        });
      } else {
        await fetchJson(`/demand/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: action }),
        });
      }
      await load();
    } catch (e) {
      setError(e?.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <ActivityIndicator style={{ marginTop: 24 }} color="#8b5cf6" />;
  }

  return (
    <View style={{ gap: 12 }}>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {demands.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="inbox" size={44} color="#cbd5e1" />
          <Text style={styles.emptyTitle}>No demands yet</Text>
          <Text style={styles.emptyText}>
            Demands sent by medical owners will show up here.
          </Text>
        </View>
      ) : (
        demands.map((d) => {
          const st = STATUS[d.status] || STATUS.sent;
          const busy = busyId === d._id;
          return (
            <View key={d._id} style={styles.card}>
              <View style={styles.head}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {String(d.purchaserName || "?").charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.owner} numberOfLines={1}>
                    {d.purchaserName || "Medical owner"}
                  </Text>
                  <Text style={styles.date}>
                    {formatDate(d.sentAt || d.createdAt)}
                  </Text>
                </View>
                <View style={[styles.chip, { backgroundColor: st.bg }]}>
                  <Text style={[styles.chipText, { color: st.fg }]}>{st.label}</Text>
                </View>
              </View>

              <View style={styles.items}>
                {(d.items || []).map((it, i) => (
                  <View key={`${it.name}-${i}`} style={styles.itemRow}>
                    <MedicineIcon size={22} />
                    <Text style={styles.itemName} numberOfLines={2}>
                      {it.name}
                    </Text>
                    <View style={styles.qty}>
                      <Text style={styles.qtyText}>×{it.qty || 1}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {d.ownerPhone ? (
                <TouchableOpacity
                  style={styles.call}
                  onPress={() => Linking.openURL(`tel:${d.ownerPhone}`)}
                >
                  <Feather name="phone" size={14} color="#0369a1" />
                  <Text style={styles.callText}>{d.ownerPhone}</Text>
                </TouchableOpacity>
              ) : null}

              {d.status === "sent" ? (
                <View style={styles.actions}>
                  <TouchableOpacity
                    disabled={busy}
                    style={[styles.btn, styles.reject]}
                    onPress={() => act(d._id, "rejected")}
                  >
                    <Text style={[styles.btnText, { color: "#b91c1c" }]}>Reject</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    style={[styles.btn, styles.accept]}
                    onPress={() => act(d._id, "accepted")}
                  >
                    {busy ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={[styles.btnText, { color: "#fff" }]}>Accept</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {d.status === "accepted" ? (
                <TouchableOpacity
                  disabled={busy}
                  style={[styles.btn, styles.dispatch]}
                  onPress={() => act(d._id, "dispatch")}
                >
                  {busy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={[styles.btnText, { color: "#fff" }]}>Mark as Dispatched</Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  error: { color: "#dc2626", fontWeight: "600", textAlign: "center" },
  empty: { alignItems: "center", paddingVertical: 48 },
  emptyTitle: { marginTop: 12, fontSize: 16, fontWeight: "800", color: "#475569" },
  emptyText: { marginTop: 4, color: "#94a3b8", textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: "#f1f5f9",
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#ede9fe",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { color: "#6d28d9", fontWeight: "800", fontSize: 16 },
  owner: { fontSize: 15, fontWeight: "800", color: "#0f172a" },
  date: { fontSize: 11, color: "#94a3b8", marginTop: 2 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: "800" },
  items: { backgroundColor: "#f8fafc", borderRadius: 14, padding: 10, gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemName: { flex: 1, fontSize: 14, fontWeight: "600", color: "#1e293b" },
  qty: {
    backgroundColor: "#e0f2fe",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  qtyText: { color: "#0369a1", fontWeight: "800", fontSize: 12 },
  call: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: "#e0f2fe",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  callText: { color: "#0369a1", fontWeight: "700", fontSize: 13 },
  actions: { flexDirection: "row", gap: 10 },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  btnText: { fontWeight: "800", fontSize: 14 },
  reject: { backgroundColor: "#fee2e2" },
  accept: { backgroundColor: "#10b981" },
  dispatch: { backgroundColor: "#2563eb" },
});
