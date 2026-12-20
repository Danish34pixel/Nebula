import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { fetchJson, postForm } from "../../config/api";

const BASE = "/api/admin/medicine-import";
const MAX_BYTES = 15 * 1024 * 1024;
const DONE = ["completed", "completed_with_errors", "failed"];

const useDebounced = (value, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

const msg = (e) => e?.body?.message || e?.message || "Something went wrong";
const n = (v) => Number(v || 0).toLocaleString();

const Stat = ({ label, value, color, bg }) => (
  <View style={[styles.stat, { backgroundColor: bg }]}>
    <Text style={[styles.statValue, { color }]}>{n(value)}</Text>
    <Text style={[styles.statLabel, { color }]}>{label}</Text>
  </View>
);

const Section = ({ step, title, done, children }) => (
  <View style={styles.card}>
    <View style={styles.cardHead}>
      <View style={[styles.stepDot, done && { backgroundColor: "#10b981" }]}>
        {done ? (
          <Feather name="check" size={14} color="#fff" />
        ) : (
          <Text style={styles.stepNum}>{step}</Text>
        )}
      </View>
      <Text style={styles.cardTitle}>{title}</Text>
    </View>
    {children}
  </View>
);

export default function BulkMedicineImport() {
  const router = useRouter();
  const [stockistQuery, setStockistQuery] = useState("");
  const dq = useDebounced(stockistQuery);
  const [stockists, setStockists] = useState([]);
  const [stockistsLoading, setStockistsLoading] = useState(false);
  const [stockist, setStockist] = useState(null);

  const [companyQuery, setCompanyQuery] = useState("");
  const dcq = useDebounced(companyQuery);
  const [companies, setCompanies] = useState([]);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [company, setCompany] = useState(null);
  const [newCompany, setNewCompany] = useState("");
  const [creating, setCreating] = useState(false);

  const [file, setFile] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [importId, setImportId] = useState(null);
  const [job, setJob] = useState(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const pollRef = useRef(null);

  const finished = !!job && DONE.includes(job.status);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetchJson(`${BASE}?limit=10`);
      setHistory(res?.data || []);
    } catch {
      /* non-critical */
    }
  }, []);
  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Step 1: server-side stockist search
  useEffect(() => {
    let alive = true;
    setStockistsLoading(true);
    fetchJson(`${BASE}/stockists?limit=30&q=${encodeURIComponent(dq)}`)
      .then((r) => alive && setStockists(r?.data || []))
      .catch((e) => alive && setError(msg(e)))
      .finally(() => alive && setStockistsLoading(false));
    return () => {
      alive = false;
    };
  }, [dq]);

  // Step 2: companies of the chosen stockist
  useEffect(() => {
    if (!stockist) return undefined;
    let alive = true;
    setCompaniesLoading(true);
    fetchJson(`${BASE}/stockists/${stockist._id}/companies?q=${encodeURIComponent(dcq)}`)
      .then((r) => alive && setCompanies(r?.data || []))
      .catch((e) => alive && setError(msg(e)))
      .finally(() => alive && setCompaniesLoading(false));
    return () => {
      alive = false;
    };
  }, [stockist, dcq]);

  const resetUpload = () => {
    setFile(null);
    setPreview(null);
    setImportId(null);
    setJob(null);
  };

  const pickStockist = (s) => {
    setStockist(s);
    setCompany(null);
    setCompanies([]);
    setCompanyQuery("");
    setNewCompany("");
    resetUpload();
    setError("");
  };
  const pickCompany = (c) => {
    setCompany(c);
    resetUpload();
    setError("");
  };

  const createCompany = async () => {
    if (!stockist || newCompany.trim().length < 2) return;
    setCreating(true);
    setError("");
    try {
      const res = await fetchJson(`${BASE}/stockists/${stockist._id}/companies`, {
        method: "POST",
        body: JSON.stringify({ name: newCompany.trim() }),
      });
      setNewCompany("");
      pickCompany(res.data);
    } catch (e) {
      setError(msg(e));
    } finally {
      setCreating(false);
    }
  };

  const chooseFile = async () => {
    setError("");
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "application/vnd.ms-excel",
          "text/csv",
          "text/comma-separated-values",
          "application/octet-stream",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      if (!/\.(xlsx|xls|csv)$/i.test(a.name || "")) {
        setError("Unsupported file type. Choose an .xlsx, .xls or .csv file.");
        return;
      }
      if (a.size && a.size > MAX_BYTES) {
        setError("File is too large. The limit is 15 MB.");
        return;
      }
      setFile(a);
      setPreview(null);
      setImportId(null);
      setJob(null);
    } catch (e) {
      setError(msg(e));
    }
  };

  const runPreview = async () => {
    if (!file || !stockist || !company) return;
    setPreviewing(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("stockistId", stockist._id);
      fd.append("companyId", company._id);
      if (Platform.OS === "web" && file.file) {
        fd.append("file", file.file, file.name);
      } else {
        fd.append("file", {
          uri: file.uri,
          name: file.name,
          type: file.mimeType || "application/octet-stream",
        });
      }
      const res = await postForm(`${BASE}/upload`, fd);
      setPreview(res.data);
      setImportId(res.data.importId);
    } catch (e) {
      setPreview(null);
      setError(msg(e));
    } finally {
      setPreviewing(false);
    }
  };

  const startImport = async () => {
    if (!importId) return;
    setStarting(true);
    setError("");
    try {
      await fetchJson(`${BASE}/${importId}/start`, { method: "POST" });
      setJob({ status: "running", progress: { percent: 0 }, result: {} });
    } catch (e) {
      setError(msg(e));
    } finally {
      setStarting(false);
    }
  };

  const retryImport = async () => {
    setError("");
    try {
      await fetchJson(`${BASE}/${importId}/retry`, { method: "POST" });
      setJob((j) => ({ ...j, status: "running" }));
    } catch (e) {
      setError(msg(e));
    }
  };

  // Step 5: poll progress while the import runs.
  const polling = !!importId && !!job && !finished;
  useEffect(() => {
    if (!polling) return undefined;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetchJson(`${BASE}/${importId}`);
        if (!alive) return;
        setJob(res.data);
        if (DONE.includes(res.data.status)) loadHistory();
      } catch (e) {
        if (alive) setError(msg(e));
      }
    };
    tick();
    pollRef.current = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(pollRef.current);
    };
  }, [polling, importId, loadHistory]);

  // Start (or retry) a job previewed/failed earlier, e.g. after leaving the screen.
  const resumeFromHistory = async (h) => {
    setError("");
    try {
      await fetchJson(`${BASE}/${h.importId}/${h.status === "failed" ? "retry" : "start"}`, { method: "POST" });
      setImportId(h.importId);
      setPreview(null);
      setJob({ status: "running", progress: { percent: 0 }, result: {} });
    } catch (e) {
      setError(msg(e));
    }
  };

  const s = preview?.summary;
  const r = job?.result || {};
  const running = job?.status === "running";

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/Admin"))}
          style={styles.backBtn}
        >
          <Feather name="arrow-left" size={22} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.title}>Bulk Medicine Import</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!!error && (
          <TouchableOpacity style={styles.errorBox} onPress={() => setError("")}>
            <Feather name="alert-triangle" size={16} color="#b91c1c" />
            <Text style={styles.errorText}>{error}</Text>
            <Feather name="x" size={16} color="#b91c1c" />
          </TouchableOpacity>
        )}

        {/* Step 1 */}
        <Section step={1} title="Select Stockist" done={!!stockist}>
          {stockist ? (
            <View style={styles.selected}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{stockist.name}</Text>
                <Text style={styles.rowSub}>
                  {stockist.phone || "No mobile"} · ID:{" "}
                  {stockist.licenseNumber || String(stockist._id).slice(-8)}
                </Text>
              </View>
              <TouchableOpacity disabled={running} onPress={() => pickStockist(null)}>
                <Text style={[styles.link, running && { opacity: 0.4 }]}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="Search name, mobile, email, license"
                placeholderTextColor="#94a3b8"
                value={stockistQuery}
                onChangeText={setStockistQuery}
                autoCorrect={false}
              />
              {stockistsLoading && <ActivityIndicator style={{ marginTop: 12 }} color="#7c3aed" />}
              {!stockistsLoading && stockists.length === 0 && (
                <Text style={styles.muted}>No stockists found.</Text>
              )}
              {stockists.map((st) => (
                <TouchableOpacity key={st._id} style={styles.row} onPress={() => pickStockist(st)}>
                  <Text style={styles.rowTitle}>{st.name}</Text>
                  <Text style={styles.rowSub}>
                    {st.phone || "No mobile"} · ID: {st.licenseNumber || String(st._id).slice(-8)}
                  </Text>
                </TouchableOpacity>
              ))}
            </>
          )}
        </Section>

        {/* Step 2 */}
        {stockist && (
          <Section step={2} title="Select Company" done={!!company}>
            {company ? (
              <View style={styles.selected}>
                <Text style={[styles.rowTitle, { flex: 1 }]}>{company.name}</Text>
                <TouchableOpacity disabled={running} onPress={() => pickCompany(null)}>
                  <Text style={[styles.link, running && { opacity: 0.4 }]}>Change</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Search all companies"
                  placeholderTextColor="#94a3b8"
                  value={companyQuery}
                  onChangeText={setCompanyQuery}
                  autoCorrect={false}
                />
                {companiesLoading && <ActivityIndicator style={{ marginTop: 12 }} color="#7c3aed" />}
                {!companiesLoading && companies.length === 0 && (
                  <Text style={styles.muted}>No companies found. Create one below.</Text>
                )}
                {companies.map((c) => (
                  <TouchableOpacity key={c._id} style={styles.row} onPress={() => pickCompany(c)}>
                    <Text style={styles.rowTitle}>{c.name}</Text>
                    <Text style={[styles.rowSub, { color: c.linked === false ? "#b45309" : "#047857" }]}>
                      {c.linked === false ? "Not linked to this stockist yet — will be linked on import" : "Linked"}
                    </Text>
                  </TouchableOpacity>
                ))}
                <Text style={[styles.rowSub, { marginTop: 14, marginBottom: 6 }]}>
                  Company not listed? Create it (or link an existing one by name)
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="New company name"
                    placeholderTextColor="#94a3b8"
                    value={newCompany}
                    onChangeText={setNewCompany}
                    onSubmitEditing={createCompany}
                  />
                  <TouchableOpacity
                    style={[styles.btn, (creating || newCompany.trim().length < 2) && styles.btnOff]}
                    disabled={creating || newCompany.trim().length < 2}
                    onPress={createCompany}
                  >
                    {creating ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Add</Text>}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </Section>
        )}

        {/* Step 3 */}
        {stockist && company && (
          <Section step={3} title="Upload Excel" done={!!file}>
            <TouchableOpacity style={styles.drop} onPress={chooseFile} disabled={running}>
              <Feather name="upload-cloud" size={32} color="#7c3aed" />
              <Text style={styles.dropTitle}>{file ? file.name : "Choose XLSX, XLS or CSV file"}</Text>
              <Text style={styles.rowSub}>
                {file && file.size ? `${(file.size / 1024).toFixed(1)} KB · tap to replace` : "max 15 MB"}
              </Text>
            </TouchableOpacity>
            <Text style={[styles.rowSub, { marginTop: 10 }]}>
              Columns: Medicine Name* (required), Generic Name, Manufacturer, Category, Price. Download the
              template from the web admin panel.
            </Text>
            <TouchableOpacity
              style={[styles.btn, { marginTop: 12 }, (!file || previewing || running) && styles.btnOff]}
              disabled={!file || previewing || running}
              onPress={runPreview}
            >
              {previewing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>Validate & Preview</Text>
              )}
            </TouchableOpacity>
          </Section>
        )}

        {/* Step 4 */}
        {preview && (
          <Section step={4} title="Preview" done={!!job}>
            <View style={styles.statRow}>
              <Stat label="Total rows" value={s.totalRows} color="#1e293b" bg="#f1f5f9" />
              <Stat label="Valid" value={s.validRecords} color="#047857" bg="#d1fae5" />
            </View>
            <View style={styles.statRow}>
              <Stat label="Duplicates" value={s.duplicateRecords} color="#b45309" bg="#fef3c7" />
              <Stat label="Invalid" value={s.invalidRecords} color="#b91c1c" bg="#fee2e2" />
            </View>
            <Text style={[styles.rowSub, { marginTop: 8 }]}>
              {n(s.willCreate)} new · {n(s.willLinkExisting)} existing medicines will be added to this stockist ·{" "}
              {n(s.alreadyInInventory)} already in inventory · {n(s.duplicatesInFile)} repeated in file.
            </Text>

            {!!preview.notice && (
              <Text style={[styles.rowSub, { marginTop: 8, color: "#1d4ed8" }]}>{preview.notice}</Text>
            )}
            <Text style={[styles.rowTitle, { marginTop: 14 }]}>First {preview.records.length} records</Text>
            {preview.records.map((m) => (
              <View key={m.row} style={styles.recRow}>
                <Text style={styles.recName} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {[m.genericName, m.manufacturer, m.category, m.price != null ? `₹${m.price}` : null]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </Text>
              </View>
            ))}

            {preview.errors?.length > 0 && (
              <View style={styles.warnBox}>
                <Text style={styles.warnTitle}>
                  {n(s.invalidRecords + s.duplicatesInFile)} row(s) will be skipped
                </Text>
                {preview.errors.slice(0, 8).map((e, i) => (
                  <Text key={i} style={styles.warnText}>
                    Row {e.row}: {e.message}
                    {e.name ? ` (${e.name})` : ""}
                  </Text>
                ))}
                <Text style={[styles.warnText, { marginTop: 4 }]}>
                  Full error report: download from the web admin panel.
                </Text>
              </View>
            )}

            {!job && (
              <TouchableOpacity
                style={[styles.btn, styles.btnGreen, { marginTop: 14 }, (starting || s.validRecords === 0) && styles.btnOff]}
                disabled={starting || s.validRecords === 0}
                onPress={startImport}
              >
                {starting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Import {n(s.validRecords)} medicines</Text>
                )}
              </TouchableOpacity>
            )}
          </Section>
        )}

        {/* Step 5/6 */}
        {job && (
          <Section step={finished ? 6 : 5} title={finished ? "Result" : "Importing…"} done={finished && job.status !== "failed"}>
            <View style={styles.barBg}>
              <View
                style={[
                  styles.barFill,
                  { width: `${job.progress?.percent ?? 0}%`, backgroundColor: job.status === "failed" ? "#ef4444" : "#10b981" },
                ]}
              />
            </View>
            <Text style={[styles.rowSub, { marginTop: 4, marginBottom: 12 }]}>
              {job.progress?.percent ?? 0}% · {n(job.progress?.processedRows)} / {n(job.progress?.totalToProcess)} rows
            </Text>
            <View style={styles.statRow}>
              <Stat label="Imported" value={r.imported} color="#047857" bg="#d1fae5" />
              <Stat label="New" value={r.created} color="#1d4ed8" bg="#dbeafe" />
            </View>
            <View style={styles.statRow}>
              <Stat label="Duplicates skipped" value={r.duplicatesSkipped} color="#b45309" bg="#fef3c7" />
              <Stat label="Failed" value={r.failed} color="#b91c1c" bg="#fee2e2" />
            </View>
            {job.status === "failed" && (
              <View style={styles.warnBox}>
                <Text style={styles.warnText}>
                  Import stopped: {job.failureReason || "unknown error"}. Progress is saved; retry continues without
                  duplicates.
                </Text>
              </View>
            )}
            {job.status === "failed" && (
              <TouchableOpacity style={[styles.btn, { marginTop: 12 }]} onPress={retryImport}>
                <Text style={styles.btnText}>Retry</Text>
              </TouchableOpacity>
            )}
            {finished && job.status !== "failed" && (
              <TouchableOpacity style={[styles.btn, { marginTop: 12 }]} onPress={resetUpload}>
                <Text style={styles.btnText}>Import another file</Text>
              </TouchableOpacity>
            )}
          </Section>
        )}

        {/* History */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Feather name="clock" size={18} color="#64748b" />
            <Text style={[styles.cardTitle, { flex: 1 }]}>Import history</Text>
            <TouchableOpacity onPress={loadHistory}>
              <Text style={styles.link}>Refresh</Text>
            </TouchableOpacity>
          </View>
          {history.length === 0 ? (
            <Text style={styles.muted}>No imports yet.</Text>
          ) : (
            history.map((h) => (
              <View key={h.importId} style={styles.recRow}>
                <Text style={styles.recName} numberOfLines={1}>
                  {h.stockist?.name} · {h.company?.name}
                </Text>
                <Text style={styles.rowSub}>
                  {h.createdAt ? new Date(h.createdAt).toLocaleString() : ""} ·{" "}
                  {String(h.status).replace(/_/g, " ")}
                </Text>
                <Text style={styles.rowSub}>
                  Imported {n(h.result?.imported)} · Skipped {n(h.result?.duplicatesSkipped)} · Failed{" "}
                  {n(h.result?.failed)}
                </Text>
                {(h.status === "previewed" || h.status === "failed") && (
                  <TouchableOpacity onPress={() => resumeFromHistory(h)}>
                    <Text style={[styles.link, { marginTop: 4 }]}>
                      {h.status === "failed" ? "Retry import" : "Import now"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f1f5f9" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 18, fontWeight: "800", color: "#0f172a" },
  content: { padding: 16, paddingBottom: 48, gap: 14 },
  card: { backgroundColor: "#fff", borderRadius: 18, padding: 16 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#7c3aed",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNum: { color: "#fff", fontWeight: "800", fontSize: 13 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  input: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: "#0f172a",
  },
  row: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  rowTitle: { fontWeight: "700", color: "#0f172a", fontSize: 14 },
  rowSub: { color: "#64748b", fontSize: 12, marginTop: 2 },
  selected: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#a7f3d0",
    backgroundColor: "#ecfdf5",
    borderRadius: 12,
    padding: 12,
  },
  link: { color: "#2563eb", fontWeight: "700", fontSize: 13 },
  muted: { color: "#64748b", textAlign: "center", marginTop: 12 },
  btn: {
    backgroundColor: "#7c3aed",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGreen: { backgroundColor: "#059669" },
  btnOff: { opacity: 0.45 },
  btnText: { color: "#fff", fontWeight: "700" },
  drop: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#c4b5fd",
    backgroundColor: "#f5f3ff",
    borderRadius: 16,
    padding: 22,
    alignItems: "center",
    gap: 6,
  },
  dropTitle: { fontWeight: "700", color: "#0f172a", textAlign: "center" },
  statRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  stat: { flex: 1, borderRadius: 12, padding: 12, alignItems: "center" },
  statValue: { fontSize: 20, fontWeight: "800" },
  statLabel: { fontSize: 11, fontWeight: "600", opacity: 0.85 },
  recRow: { borderTopWidth: 1, borderTopColor: "#f1f5f9", paddingVertical: 8 },
  recName: { fontWeight: "600", color: "#0f172a" },
  warnBox: { backgroundColor: "#fffbeb", borderColor: "#fde68a", borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  warnTitle: { fontWeight: "700", color: "#92400e", marginBottom: 4 },
  warnText: { color: "#92400e", fontSize: 12, marginTop: 2 },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  errorText: { flex: 1, color: "#b91c1c", fontSize: 13 },
  barBg: { height: 10, borderRadius: 5, backgroundColor: "#e2e8f0", overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 5 },
});
