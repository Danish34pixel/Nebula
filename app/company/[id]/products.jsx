import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { fetchJson } from "../../../config/api";
import MedicineIcon from "../../../components/MedicineIcon";

const toList = (res) =>
  Array.isArray(res) ? res : res?.data || res?.items || [];

const refId = (v) => (v && typeof v === "object" ? v._id || v.id : v);

// Medicines of one company (opened from "View Details" on a company card).
export default function CompanyProducts() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const [company, setCompany] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const [cRes, mRes] = await Promise.all([
          fetchJson("/api/company?limit=1000"),
          fetchJson("/api/medicine?limit=1000"),
        ]);
        const found = toList(cRes).find(
          (c) => String(c._id || c.id) === String(id),
        );
        setCompany(found || null);
        setMedicines(
          toList(mRes).filter((m) => {
            if (!m) return false;
            return [m.company, m.manufacturer, m.companyId].some(
              (v) => v && String(refId(v)) === String(id),
            );
          }),
        );
      } catch (e) {
        setError(e?.message || "Failed to load products for this company.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
        }
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
        >
          <Feather name="arrow-left" size={18} color="#334155" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerCard}>
          <View style={styles.headerIcon}>
            <MedicineIcon size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{company?.name || "Company"}</Text>
            <Text style={styles.subtitle}>Product Catalog</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 32 }} color="#0891b2" />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : medicines.length === 0 ? (
          <View style={styles.empty}>
            <MedicineIcon size={48} />
            <Text style={styles.emptyTitle}>No products yet</Text>
            <Text style={styles.emptyText}>
              This company does not have any products listed yet.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.count}>
              {medicines.length} Product{medicines.length === 1 ? "" : "s"}{" "}
              Available
            </Text>
            {medicines.map((m) => (
              <View key={m._id || m.id || m.name} style={styles.card}>
                <View style={styles.medIcon}>
                  <MedicineIcon size={30} />
                </View>
                <Text style={styles.medName} numberOfLines={2}>
                  {m.name || m.title || m.medicineName}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f0f9ff" },
  content: { padding: 20, paddingBottom: 40 },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 16,
    gap: 6,
  },
  backText: { color: "#334155", fontWeight: "600" },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 20,
    gap: 14,
    marginBottom: 20,
  },
  headerIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "#e0f2fe",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 24, fontWeight: "800", color: "#0f172a" },
  subtitle: { color: "#64748b", marginTop: 2 },
  count: { color: "#475569", fontWeight: "600", marginBottom: 12 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  medIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#f8fafc",
    alignItems: "center",
    justifyContent: "center",
  },
  medName: { flex: 1, fontSize: 16, fontWeight: "700", color: "#0f172a" },
  empty: { alignItems: "center", paddingVertical: 48 },
  emptyTitle: { fontSize: 18, fontWeight: "700", marginTop: 12, color: "#0f172a" },
  emptyText: { color: "#64748b", marginTop: 4, textAlign: "center" },
  error: { color: "#dc2626", fontWeight: "600", marginTop: 24 },
});
