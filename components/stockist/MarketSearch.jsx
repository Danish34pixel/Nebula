import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { fetchJson } from "../../config/api";
import { loadDirectory, MIN_QUERY, searchMarket } from "../../utils/marketSearch";
import MedicineIcon from "../MedicineIcon";

const TYPES = [
  { key: "medicine", label: "Medicine" },
  { key: "company", label: "Company", icon: "briefcase" },
  { key: "supplier", label: "Supplier", icon: "truck" },
];
const PAGE = 20;
const MAX_NAMES = 6;

const Names = ({ names }) => (
  <View style={styles.names}>
    {names.slice(0, MAX_NAMES).map((name) => (
      <Text key={name} style={styles.name}>
        {name}
      </Text>
    ))}
    {names.length > MAX_NAMES ? <Text style={styles.more}>+{names.length - MAX_NAMES} more</Text> : null}
  </View>
);

// Searches all of Meditrap, unlike the dashboard's own-stock search below it.
export default function MarketSearch({ ownId }) {
  const [type, setType] = useState("medicine");
  const [query, setQuery] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [visible, setVisible] = useState(PAGE);
  const [attempt, setAttempt] = useState(0);
  const directory = useRef(null);
  const term = query.trim();

  useEffect(() => {
    setVisible(PAGE);
    if (term.length < MIN_QUERY) {
      setState({ status: "idle" });
      return undefined;
    }
    let live = true;
    setState({ status: "loading" });
    const timer = setTimeout(async () => {
      try {
        // Loaded on the first search and then reused.
        if (!directory.current) directory.current = loadDirectory(fetchJson);
        const result = await searchMarket({
          directory: await directory.current,
          type,
          query: term,
          getJson: fetchJson,
        });
        if (live) setState({ status: "done", result });
      } catch {
        directory.current = null;
        if (live) setState({ status: "error" });
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, type, attempt]);

  const { status, result } = state;
  const label = TYPES.find((t) => t.key === type).label.toLowerCase();

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Search all of Meditrap</Text>
      <View style={styles.types}>
        {TYPES.map((t) => {
          const active = type === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setType(t.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.type, active && styles.typeActive]}
            >
              {t.icon ? (
                <Feather name={t.icon} size={16} color={active ? "#fff" : "#6d28d9"} />
              ) : (
                <View style={styles.medicineIcon}>
                  <MedicineIcon size={16} />
                </View>
              )}
              <Text style={[styles.typeText, active && styles.typeTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={styles.inputRow}>
        <Feather name="search" size={20} color="#94a3b8" />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          maxLength={60}
          placeholder={`Type a ${label} name`}
          placeholderTextColor="#64748b"
          accessibilityLabel={`Search by ${label} name`}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
            <Feather name="x" size={20} color="#64748b" />
          </TouchableOpacity>
        ) : null}
      </View>

      {status === "loading" ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color="#7c3aed" />
          <Text style={styles.status}>Searching…</Text>
        </View>
      ) : null}
      {status === "error" ? (
        <View style={styles.statusRow}>
          <Text style={[styles.status, { flex: 1 }]}>Search didn’t work. Check your connection.</Text>
          <TouchableOpacity onPress={() => setAttempt((n) => n + 1)} hitSlop={12} accessibilityRole="button">
            <Text style={styles.link}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {status === "done" ? (
        <View>
          <Text style={[styles.status, { marginTop: 14 }]} accessibilityLiveRegion="polite">
            {result.suppliers.length
              ? `${result.suppliers.length} supplier${result.suppliers.length === 1 ? "" : "s"} found`
              : result.unlisted.length
                ? "No supplier lists this yet."
                : `No ${label} found for “${term}”.`}
            {result.tooMany ? " There are more matches. Type more of the name to narrow them down." : ""}
          </Text>
          {result.suppliers.slice(0, visible).map((s) => {
            const own = s._id === String(ownId);
            return (
              <View key={s._id} style={styles.supplier}>
                <View style={styles.supplierRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.supplierName}>
                      {s.name}
                      {own ? <Text style={styles.link}> (You)</Text> : null}
                    </Text>
                    {s.city ? <Text style={styles.detail}>{s.city}</Text> : null}
                    {s.phone ? <Text style={styles.detail}>{s.phone}</Text> : null}
                  </View>
                  {s.phone && !own ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(`tel:${s.phone}`).catch(() => {})}
                      style={styles.call}
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${s.name}`}
                    >
                      <Feather name="phone" size={16} color="#fff" />
                      <Text style={styles.callText}>Call</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {s.matches.length ? <Names names={s.matches} /> : null}
              </View>
            );
          })}
          {result.suppliers.length > visible ? (
            <TouchableOpacity onPress={() => setVisible((n) => n + PAGE)} style={styles.showMore} accessibilityRole="button">
              <Text style={styles.link}>Show more suppliers</Text>
            </TouchableOpacity>
          ) : null}
          {result.unlisted.length ? (
            <View style={{ marginTop: 14 }}>
              <Text style={styles.status}>On Meditrap, but with no supplier yet</Text>
              <Names names={result.unlisted} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#ede9fe",
    padding: 16,
    marginHorizontal: 16,
    marginTop: 16,
  },
  title: { fontSize: 18, fontWeight: "800", color: "#1e293b", marginBottom: 12 },
  types: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  type: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: "#f5f3ff",
  },
  typeActive: { backgroundColor: "#7c3aed" },
  typeText: { fontSize: 14, fontWeight: "700", color: "#6d28d9" },
  typeTextActive: { color: "#fff" },
  medicineIcon: { backgroundColor: "#fff", borderRadius: 9, padding: 1 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  input: { flex: 1, minHeight: 48, fontSize: 16, color: "#1e293b" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  status: { fontSize: 14, fontWeight: "600", color: "#475569" },
  link: { fontSize: 14, fontWeight: "700", color: "#6d28d9" },
  supplier: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 16, padding: 14, marginTop: 10 },
  supplierRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  supplierName: { fontSize: 16, fontWeight: "700", color: "#1e293b" },
  detail: { fontSize: 14, color: "#475569", marginTop: 2 },
  call: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#7c3aed",
  },
  callText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  names: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  name: {
    backgroundColor: "#ede9fe",
    color: "#5b21b6",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: "hidden",
  },
  more: { fontSize: 13, fontWeight: "600", color: "#475569", paddingVertical: 4 },
  showMore: { alignItems: "center", justifyContent: "center", minHeight: 48, marginTop: 10, borderRadius: 16, backgroundColor: "#f5f3ff" },
});
