import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiUrl, fetchJson } from "../config/api";
import { useRouter } from "expo-router";
import MedicineIcon from "../components/MedicineIcon";
import { secureStorage } from "../utils/secureStore";

const normalize = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

const resolveMedicineFromCatalog = (catalog, inputName) => {
  const q = normalize(inputName);
  if (!q) return null;

  const exact = catalog.find((m) => normalize(m?.name) === q);
  if (exact) return exact;

  const partial = catalog.find(
    (m) => normalize(m?.name).includes(q) || q.includes(normalize(m?.name)),
  );
  return partial || null;
};

export default function Demand() {
  const router = useRouter();
  const [lines, setLines] = useState([{ id: "1", name: "", qty: 1 }]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(false);
  const [focusedLineId, setFocusedLineId] = useState(null);
  const [error, setError] = useState("");
  const [sessionDemand, setSessionDemand] = useState(null);
  const [sentIds, setSentIds] = useState({}); // stockistId -> true once sent
  const [sendingId, setSendingId] = useState(null);
  const [sendError, setSendError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(apiUrl("/medicine?limit=500"));
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const list = Array.isArray(data)
            ? data
            : Array.isArray(data?.data)
              ? data.data
              : Array.isArray(data?.data?.medicines)
                ? data.data.medicines
                : Array.isArray(data?.medicines)
                  ? data.medicines
                  : Array.isArray(data?.items)
                    ? data.items
                    : [];
          setMedicines(list);
        }
      } catch (_) {}
    })();
  }, []);

  const getSuggestions = (value) => {
    const q = normalize(value);
    if (q.length < 2) return [];
    return (medicines || [])
      .map((m) => String(m?.name || "").trim())
      .filter(Boolean)
      .filter((n) => n.toLowerCase().includes(q))
      .slice(0, 5);
  };

  const updateLine = (id, patch) =>
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const addLine = () =>
    setLines((prev) => [...prev, { id: String(Date.now()), name: "", qty: 1 }]);

  const changeQty = (id, delta) =>
    setLines((prev) =>
      prev.map((l) =>
        l.id === id
          ? { ...l, qty: Math.min(9999, Math.max(1, (parseInt(l.qty, 10) || 1) + delta)) }
          : l,
      ),
    );

  const setQty = (id, text) =>
    updateLine(id, { qty: text.replace(/[^0-9]/g, "").slice(0, 4) });

  const removeLine = (id) =>
    setLines((prev) => prev.filter((l) => l.id !== id));

  const payloadItems = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const l of lines) {
      const name = String(l?.name || "").trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) continue;
      seen.add(key);
      out.push({ name, qty: Math.max(1, parseInt(l?.qty, 10) || 1) });
    }
    return out;
  }, [lines]);

  const loadOwnerDetails = async () => {
    const raw = await AsyncStorage.getItem("user").catch(() => null);
    if (!raw) {
      return {
        id: null,
        name: "Unknown Medical Owner",
        email: null,
        phone: null,
      };
    }

    const owner = JSON.parse(raw);
    return {
      id: owner?._id || owner?.id || null,
      name:
        owner?.medicalName ||
        owner?.fullName ||
        owner?.name ||
        owner?.shopName ||
        owner?.email ||
        "Unknown Medical Owner",
      email: owner?.email || null,
      phone: owner?.contactNo || owner?.phone || null,
    };
  };

  // Unique stockists across all matched medicines, each with the medicines they carry.
  const stockistTargets = useMemo(() => {
    const map = new Map();
    for (const entry of sessionDemand?.medicineStockists || []) {
      for (const st of entry.stockists || []) {
        const id = String(st.id || st._id || "");
        if (!id) continue;
        if (!map.has(id)) map.set(id, { id, name: st.name, phone: st.phone, medicines: [] });
        map.get(id).medicines.push(entry.medicineName);
      }
    }
    return [...map.values()];
  }, [sessionDemand]);

  // POST /api/demand/:id/send — the stockist only sees the demand after this.
  const sendTo = async (stockistId) => {
    if (!sessionDemand?.originalDemandId) return;
    setSendingId(stockistId);
    setSendError("");
    try {
      await fetchJson(`/demand/${sessionDemand.originalDemandId}/send`, {
        method: "POST",
        body: JSON.stringify({ stockistId }),
      });
      setSentIds((prev) => ({ ...prev, [stockistId]: true }));
    } catch (e) {
      // 409 = already sent to this stockist
      if (e?.status === 409) setSentIds((prev) => ({ ...prev, [stockistId]: true }));
      else setSendError(e?.message || "Could not send the demand.");
    } finally {
      setSendingId(null);
    }
  };

  const sendToAll = async () => {
    for (const t of stockistTargets) {
      if (!sentIds[t.id]) await sendTo(t.id);
    }
  };

  const createDemand = async () => {
    if (payloadItems.length === 0) {
      setError("Please enter at least one medicine name.");
      return;
    }

    setLoading(true);
    setError("");
    setSessionDemand(null);
    setSentIds({});
    setSendError("");

    try {
      const medicalOwner = await loadOwnerDetails();
      const token = await secureStorage.getItem("token").catch(() => null);

      const res = await fetch(apiUrl("/api/demand/create"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          items: payloadItems,
          purchaserId: medicalOwner.id,
          purchaserName: medicalOwner.name,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Failed to create demand");

      // The backend now returns 'inventory' which is Medicine -> Stockists mapping
      setSessionDemand({
        generatedAt: new Date().toISOString(),
        medicalOwner,
        requestedMedicines: data.data.inventory.map((inv) => ({
          inputName: inv.requestedAs,
          medicineName: inv.medicineName,
          medicineId: null, // IDs are in stockists
          inCatalog: true, // Backend did the check
        })),
        medicineStockists: data.data.inventory.map((inv) => ({
          medicineName: inv.medicineName,
          requestedAs: inv.requestedAs,
          stockists: inv.stockists,
        })),
        originalDemandId: data.data.originalDemandId,
      });

      // Show success alert or similar if needed
    } catch (e) {
      setError(e?.message || "Something went wrong while creating demand.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={styles.backBtn}
        >
          <Feather name="arrow-left" size={20} color="#0f172a" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Create Demand</Text>
          <Text style={styles.headerSub}>Add medicines and quantity</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Medicines</Text>
            <View style={styles.countChip}>
              <Text style={styles.countChipText}>
                {payloadItems.length} item{payloadItems.length === 1 ? "" : "s"}
              </Text>
            </View>
          </View>

          {lines.map((line, index) => {
            const suggestions =
              focusedLineId === line.id ? getSuggestions(line.name) : [];
            const focused = focusedLineId === line.id;
            return (
              <View key={line.id} style={styles.lineBlock}>
                <View style={styles.lineTop}>
                  <Text style={styles.lineNo}>Item {index + 1}</Text>
                  {lines.length > 1 ? (
                    <TouchableOpacity onPress={() => removeLine(line.id)} style={styles.iconBtn}>
                      <Feather name="trash-2" size={15} color="#ef4444" />
                    </TouchableOpacity>
                  ) : null}
                </View>
                <View style={[styles.lineRow, focused && styles.lineRowFocused]}>
                  <MedicineIcon size={22} />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter medicine name"
                    placeholderTextColor="#94a3b8"
                    value={line.name}
                    onChangeText={(v) => updateLine(line.id, { name: v })}
                    onFocus={() => setFocusedLineId(line.id)}
                    onBlur={() => setTimeout(() => setFocusedLineId(null), 150)}
                  />
                </View>

                {suggestions.length > 0 ? (
                  <View style={styles.suggestions}>
                    {suggestions.map((sug, idx) => (
                      <TouchableOpacity
                        key={`${line.id}-${idx}`}
                        style={[
                          styles.suggestionItem,
                          idx === suggestions.length - 1 && {
                            borderBottomWidth: 0,
                          },
                        ]}
                        onPress={() => {
                          updateLine(line.id, { name: sug });
                          setFocusedLineId(null);
                        }}
                      >
                        <MedicineIcon size={20} />
                        <Text style={styles.suggestionText}>{sug}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}

                <View style={styles.qtyRow}>
                  <Text style={styles.qtyLabel}>Quantity</Text>
                  <View style={styles.stepper}>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => changeQty(line.id, -1)}>
                      <Feather name="minus" size={16} color="#0369a1" />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.qtyInput}
                      value={String(line.qty)}
                      onChangeText={(t) => setQty(line.id, t)}
                      onBlur={() => updateLine(line.id, { qty: Math.max(1, parseInt(line.qty, 10) || 1) })}
                      keyboardType="number-pad"
                      textAlign="center"
                    />
                    <TouchableOpacity style={styles.stepBtn} onPress={() => changeQty(line.id, 1)}>
                      <Feather name="plus" size={16} color="#0369a1" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}

          <TouchableOpacity style={styles.addBtn} onPress={addLine}>
            <Feather name="plus" size={16} color="#0369a1" />
            <Text style={styles.addBtnText}>Add another medicine</Text>
          </TouchableOpacity>

          {error ? (
            <View style={styles.errorRow}>
              <Feather name="alert-circle" size={14} color="#dc2626" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            onPress={createDemand}
            disabled={loading}
            style={styles.submitWrap}
          >
            <LinearGradient
              colors={["#22d3ee", "#2563eb"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitBtn}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Feather
                    name="send"
                    size={16}
                    color="#fff"
                    style={{ marginRight: 8 }}
                  />
                  <Text style={styles.submitText}>Create Demand</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {sessionDemand ? (
          <View style={styles.summaryCard}>
            <View style={styles.summaryHead}>
              <View style={styles.summaryIcon}>
                <Feather name="check-circle" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>Demand Preview</Text>
                <Text style={styles.summaryText}>
                  {sessionDemand.medicalOwner.name} ·{" "}
                  {sessionDemand.requestedMedicines.length} medicine
                  {sessionDemand.requestedMedicines.length === 1 ? "" : "s"}
                </Text>
              </View>
            </View>

            {sessionDemand.medicineStockists.map((entry, idx) => (
              <View
                key={`${entry.medicineName}-${idx}`}
                style={styles.medicineCard}
              >
                <View style={styles.medicineHead}>
                  <MedicineIcon size={26} />
                  <Text style={styles.medicineTitle}>{entry.medicineName}</Text>
                  <View
                    style={[
                      styles.statusChip,
                      entry.stockists.length === 0
                        ? styles.statusNo
                        : styles.statusYes,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: entry.stockists.length === 0 ? "#b91c1c" : "#047857" },
                      ]}
                    >
                      {entry.stockists.length === 0
                        ? "Not Available"
                        : `${entry.stockists.length} stockist${entry.stockists.length === 1 ? "" : "s"}`}
                    </Text>
                  </View>
                </View>
                {entry.stockists.map((stockist, sIdx) => (
                  <View
                    key={`${stockist.id || stockist.name}-${sIdx}`}
                    style={styles.stockistRow}
                  >
                    <View style={styles.stockistAvatar}>
                      <Text style={styles.stockistAvatarText}>
                        {String(stockist.name || "?").charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.stockistName} numberOfLines={1}>
                      {stockist.name}
                    </Text>
                    {stockist.phone ? (
                      <TouchableOpacity
                        style={styles.callBtn}
                        onPress={() => Linking.openURL(`tel:${stockist.phone}`)}
                      >
                        <Feather name="phone" size={13} color="#0369a1" />
                        <Text style={styles.stockistPhone}>{stockist.phone}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            ))}

            {stockistTargets.length > 0 ? (
              <View style={styles.sendBox}>
                <View style={styles.sendHead}>
                  <Text style={styles.sendTitle}>Send to stockists</Text>
                  {stockistTargets.some((t) => !sentIds[t.id]) ? (
                    <TouchableOpacity onPress={sendToAll} disabled={!!sendingId}>
                      <Text style={styles.sendAll}>Send to all</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {sendError ? <Text style={styles.sendError}>{sendError}</Text> : null}
                {stockistTargets.map((t) => (
                  <View key={t.id} style={styles.sendRow}>
                    <View style={styles.stockistAvatar}>
                      <Text style={styles.stockistAvatarText}>
                        {String(t.name || "?").charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stockistName} numberOfLines={1}>{t.name}</Text>
                      <Text style={styles.sendMeds} numberOfLines={1}>
                        {t.medicines.join(", ")}
                      </Text>
                    </View>
                    {sentIds[t.id] ? (
                      <View style={styles.sentChip}>
                        <Feather name="check" size={12} color="#047857" />
                        <Text style={styles.sentText}>Sent</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.sendBtn}
                        disabled={sendingId === t.id}
                        onPress={() => sendTo(t.id)}
                      >
                        {sendingId === t.id ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <>
                            <Feather name="send" size={13} color="#fff" />
                            <Text style={styles.sendBtnText}>Send</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { color: "#0f172a", fontWeight: "800", fontSize: 18 },
  headerSub: { color: "#64748b", fontSize: 12, marginTop: 2 },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  label: { fontSize: 15, fontWeight: "800", color: "#0f172a" },
  countChip: {
    backgroundColor: "#ecfeff",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countChipText: { color: "#0e7490", fontSize: 12, fontWeight: "700" },
  lineBlock: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#eef2f7",
  },
  lineTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  lineNo: { fontSize: 12, fontWeight: "800", color: "#0891b2", letterSpacing: 0.5 },
  lineRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    gap: 10,
  },
  lineRowFocused: { borderColor: "#22d3ee" },
  input: {
    flex: 1,
    fontSize: 15,
    color: "#0f172a",
    ...Platform.select({ web: { outlineStyle: "none" } }),
  },
  iconBtn: { padding: 4 },
  suggestions: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  suggestionText: { color: "#334155", fontSize: 14, fontWeight: "600" },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  qtyLabel: { fontSize: 13, fontWeight: "700", color: "#475569" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    overflow: "hidden",
  },
  stepBtn: {
    width: 40,
    height: 38,
    backgroundColor: "#e0f2fe",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyInput: {
    width: 56,
    height: 38,
    textAlign: "center",
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontSize: 15,
    fontWeight: "800",
    color: "#0f172a",
    ...Platform.select({ web: { outlineStyle: "none" } }),
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#7dd3fc",
    backgroundColor: "#f0f9ff",
    borderRadius: 14,
    paddingVertical: 12,
  },
  addBtnText: { color: "#0369a1", fontWeight: "700", fontSize: 14 },
  errorRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { color: "#b91c1c", fontSize: 13, fontWeight: "600", flex: 1 },
  submitWrap: { marginTop: 16, borderRadius: 14, overflow: "hidden" },
  submitBtn: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  summaryCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 16,
    gap: 12,
    shadowColor: "#0f172a",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  summaryHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
  },
  summaryTitle: { fontSize: 16, fontWeight: "800", color: "#0f172a" },
  summaryText: { fontSize: 12, color: "#64748b", fontWeight: "600", marginTop: 2 },
  medicineCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  medicineHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  medicineTitle: { flex: 1, fontSize: 15, fontWeight: "800", color: "#0f172a" },
  statusChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusYes: { backgroundColor: "#d1fae5" },
  statusNo: { backgroundColor: "#fee2e2" },
  statusText: { fontSize: 11, fontWeight: "800" },
  stockistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 10,
  },
  stockistAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#e0f2fe",
    justifyContent: "center",
    alignItems: "center",
  },
  stockistAvatarText: { color: "#0369a1", fontWeight: "800" },
  sendBox: { backgroundColor: "#f0f9ff", borderRadius: 16, padding: 12, gap: 10 },
  sendHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sendTitle: { fontSize: 15, fontWeight: "800", color: "#0f172a" },
  sendAll: { color: "#0369a1", fontWeight: "800", fontSize: 13 },
  sendError: { color: "#b91c1c", fontWeight: "600", fontSize: 12 },
  sendRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: 12, padding: 10 },
  sendMeds: { fontSize: 12, color: "#64748b", marginTop: 2 },
  sendBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#2563eb", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minWidth: 74, justifyContent: "center" },
  sendBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  sentChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#d1fae5", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  sentText: { color: "#047857", fontWeight: "800", fontSize: 12 },
  stockistName: { fontSize: 14, color: "#1e293b", fontWeight: "700", flex: 1 },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#e0f2fe",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stockistPhone: { fontSize: 12, color: "#0369a1", fontWeight: "700" },
});
