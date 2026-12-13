import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchJson } from "../config/api";
import { secureStorage } from "../utils/secureStore";

const TWO_HOURS = 2 * 60 * 60 * 1000;
const COOLDOWN_KEY = "meditrap_ad_cooldowns";
const CLOSE_AFTER_SECONDS = 5;

const readCooldowns = async () => {
  try {
    const raw = await AsyncStorage.getItem(COOLDOWN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

// Active advertisement popup shown after login (GET /api/ads/active).
// Same rules as the website: one ad at a time, closable after 5 seconds,
// and a closed ad is not shown again for 2 hours.
export default function AdModal() {
  const [ad, setAd] = useState(null);
  const [seconds, setSeconds] = useState(CLOSE_AFTER_SECONDS);
  const [imageFailed, setImageFailed] = useState(false);
  const shownRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        if (shownRef.current) return;
        try {
          const token = await secureStorage.getItem("token");
          if (!token) return;
          const res = await fetchJson("/api/ads/active");
          const cooldowns = await readCooldowns();
          const next = (Array.isArray(res?.data) ? res.data : []).find((item) => {
            const last = Number(cooldowns[item._id]);
            return !last || Number.isNaN(last) || Date.now() - last >= TWO_HOURS;
          });
          if (active && next && !shownRef.current) {
            shownRef.current = true;
            setImageFailed(false);
            setSeconds(CLOSE_AFTER_SECONDS);
            setAd(next);
          }
        } catch (e) {
          // Roles without ads (e.g. admin) get 403; just don't show anything.
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    if (!ad || seconds <= 0) return undefined;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [ad, seconds]);

  const close = async () => {
    if (!ad || seconds > 0) return;
    const cooldowns = await readCooldowns();
    cooldowns[ad._id] = Date.now();
    try {
      await AsyncStorage.setItem(COOLDOWN_KEY, JSON.stringify(cooldowns));
    } catch {
      // ignore storage failures
    }
    setAd(null);
  };

  if (!ad) return null;
  const stockists = ad.stockists || [];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.imageWrap}>
            {imageFailed || !ad.image ? (
              <LinearGradient colors={["#0f172a", "#0e7490"]} style={styles.image}>
                <Feather name="image" size={40} color="rgba(255,255,255,0.5)" />
              </LinearGradient>
            ) : (
              <Image
                source={{ uri: ad.image }}
                style={styles.image}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            )}
            <LinearGradient
              colors={["transparent", "rgba(15,23,42,0.85)"]}
              style={styles.imageShade}
            />
            <TouchableOpacity
              onPress={close}
              disabled={seconds > 0}
              style={styles.closeBtn}
              accessibilityLabel="Close advertisement"
            >
              {seconds > 0 ? (
                <Text style={styles.countText}>{seconds}</Text>
              ) : (
                <Feather name="x" size={18} color="#0f172a" />
              )}
            </TouchableOpacity>
            <Text style={styles.title} numberOfLines={2}>
              {ad.title}
            </Text>
          </View>

          <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={styles.body}>
            <Text style={styles.desc}>{ad.description}</Text>
            {stockists.length > 0 && (
              <View style={{ marginTop: 16 }}>
                <View style={styles.availRow}>
                  <Feather name="map-pin" size={14} color="#0891b2" />
                  <Text style={styles.availLabel}>Available at</Text>
                </View>
                <View style={styles.chips}>
                  {stockists.map((s) => (
                    <View key={s._id || String(s)} style={styles.stockChip}>
                      <Text style={styles.stockChipText}>
                        {s.name || s.contactPerson || "Stockist"}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity onPress={close} disabled={seconds > 0} style={styles.ctaWrap}>
            <LinearGradient
              colors={seconds > 0 ? ["#cbd5e1", "#94a3b8"] : ["#22d3ee", "#2563eb"]}
              style={styles.cta}
            >
              <Text style={styles.ctaText}>
                {seconds > 0 ? `You can close in ${seconds}s` : "Continue"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(2,6,23,0.65)",
    justifyContent: "center",
    padding: 20,
  },
  card: { backgroundColor: "#fff", borderRadius: 28, overflow: "hidden" },
  imageWrap: { height: 230, justifyContent: "flex-end" },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  imageShade: { ...StyleSheet.absoluteFillObject },
  chip: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#0891b2",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  chipText: { color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  closeBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.92)",
    justifyContent: "center",
    alignItems: "center",
  },
  countText: { fontWeight: "800", color: "#0f172a" },
  title: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "800",
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  body: { padding: 20, paddingBottom: 8 },
  desc: { fontSize: 15, lineHeight: 23, color: "#475569" },
  availRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  availLabel: { fontWeight: "700", color: "#0f172a", fontSize: 13 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stockChip: {
    backgroundColor: "#ecfeff",
    borderColor: "#a5f3fc",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  stockChipText: { color: "#0e7490", fontWeight: "600", fontSize: 13 },
  ctaWrap: { padding: 20, paddingTop: 12 },
  cta: { paddingVertical: 14, borderRadius: 14, alignItems: "center" },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
