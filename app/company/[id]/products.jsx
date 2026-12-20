import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { fetchJson } from "../../../config/api";
import MedicineIcon from "../../../components/MedicineIcon";

const PAGE_SIZE = 30;

// One medicine row. Memoised so appending a page doesn't re-render old rows.
const MedicineRow = React.memo(function MedicineRow({ item }) {
  return (
    <View style={styles.card}>
      <View style={styles.medIcon}>
        <MedicineIcon size={30} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.medName} numberOfLines={2}>
          {item.name}
        </Text>
        {!!(item.genericName || item.category) && (
          <Text style={styles.meta} numberOfLines={1}>
            {[item.genericName, item.category].filter(Boolean).join(" · ")}
          </Text>
        )}
      </View>
      {item.price != null && <Text style={styles.price}>₹{item.price}</Text>}
    </View>
  );
});

// Medicines of one company (opened from "View Details" on a company card).
// The list is paginated and searched on the server (GET /api/medicine/scoped),
// which also restricts a stockist to their own inventory, so even 20,000+
// imported medicines are loaded one page at a time.
export default function CompanyProducts() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true); // first page
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(""); // debounced search sent to the server
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState([]);
  const requestSeq = useRef(0); // ignore responses from superseded requests

  // Debounce typing (350ms) so we don't hit the server on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPage = useCallback(
    async (pageNum, mode) => {
      const seq = ++requestSeq.current;
      if (mode === "refresh") setRefreshing(true);
      else if (mode === "more") setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const qs =
          `company=${encodeURIComponent(String(id))}&page=${pageNum}&limit=${PAGE_SIZE}` +
          (query ? `&q=${encodeURIComponent(query)}` : "") +
          (category ? `&category=${encodeURIComponent(category)}` : "") +
          (pageNum === 1 ? "&facets=1" : "");
        const res = await fetchJson(`/api/medicine/scoped?${qs}`);
        if (seq !== requestSeq.current) return;
        const rows = res?.data || [];
        setItems((prev) => (pageNum === 1 ? rows : [...prev, ...rows]));
        setTotal(res?.total || 0);
        setHasMore(!!res?.hasMore);
        setPage(pageNum);
        if (pageNum === 1 && Array.isArray(res?.categories)) setCategories(res.categories);
      } catch (e) {
        if (seq !== requestSeq.current) return;
        setError(e?.message || "Failed to load products for this company.");
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [id, query, category],
  );

  // (Re)load from page 1 whenever the company, search text or filter changes.
  useEffect(() => {
    fetchPage(1, "first");
  }, [fetchPage]);

  const onEndReached = useCallback(() => {
    if (loading || loadingMore || refreshing || !hasMore || error) return;
    fetchPage(page + 1, "more");
  }, [loading, loadingMore, refreshing, hasMore, error, page, fetchPage]);

  const renderItem = useCallback(({ item }) => <MedicineRow item={item} />, []);
  const keyExtractor = useCallback((item) => String(item._id), []);

  const header = useMemo(
    () => (
      <View>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        >
          <Feather name="arrow-left" size={18} color="#334155" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerCard}>
          <View style={styles.headerIcon}>
            <MedicineIcon size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {name || "Company"}
            </Text>
            <Text style={styles.subtitle}>Product Catalog</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Feather name="search" size={16} color="#94a3b8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search medicines"
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            returnKeyType="search"
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch("")} hitSlop={8}>
              <Feather name="x" size={16} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        {categories.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {["", ...categories].map((c) => (
              <TouchableOpacity
                key={c || "all"}
                onPress={() => setCategory(c)}
                style={[styles.chip, category === c && styles.chipActive]}
              >
                <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                  {c || "All"}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {!loading && !error && total > 0 && (
          <Text style={styles.count}>
            {total.toLocaleString()} Product{total === 1 ? "" : "s"}
            {query || category ? " found" : " Available"}
          </Text>
        )}
      </View>
    ),
    [router, name, search, categories, category, loading, error, total, query],
  );

  const empty = loading ? (
    <ActivityIndicator style={{ marginTop: 32 }} color="#0891b2" />
  ) : error ? (
    <View style={styles.empty}>
      <Text style={styles.error}>{error}</Text>
      <TouchableOpacity style={styles.retry} onPress={() => fetchPage(1, "first")}>
        <Text style={styles.retryText}>Retry</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={styles.empty}>
      <MedicineIcon size={48} />
      <Text style={styles.emptyTitle}>{query || category ? "No matches" : "No products yet"}</Text>
      <Text style={styles.emptyText}>
        {query || category
          ? "Try a different search or filter."
          : "This company does not have any products listed yet."}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} color="#0891b2" /> : null
        }
        contentContainerStyle={styles.content}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => fetchPage(1, "refresh")} />
        }
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={7}
        removeClippedSubviews
      />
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
  error: { color: "#dc2626", fontWeight: "600", marginTop: 24, textAlign: "center" },
  meta: { color: "#64748b", fontSize: 12, marginTop: 2 },
  price: { fontWeight: "700", color: "#0891b2" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: "#0f172a" },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#fff",
    marginRight: 8,
  },
  chipActive: { backgroundColor: "#0891b2" },
  chipText: { color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  retry: {
    marginTop: 12,
    backgroundColor: "#0891b2",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryText: { color: "#fff", fontWeight: "700" },
});
