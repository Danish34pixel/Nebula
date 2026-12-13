import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { fetchJson } from "../config/api";

// Header bell with an unread badge. Backed by GET /api/announcements/unread-count
// (counts released announcements for the logged-in role that the user has not
// opened yet) and opens the /announcements screen.
export default function AnnouncementBell({ style }) {
  const router = useRouter();
  const [count, setCount] = useState(0);

  // Refresh whenever the screen regains focus, e.g. coming back from the list.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const res = await fetchJson("/api/announcements/unread-count");
          if (active) setCount(Number(res?.count) || 0);
        } catch (e) {
          // Bell stays visible without a badge if the count can't be loaded.
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <TouchableOpacity
      onPress={() => router.push("/announcements")}
      style={[styles.btn, style]}
      accessibilityLabel="Announcements"
    >
      <Feather name="bell" size={20} color="#fff" />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? "99+" : count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#0891b2",
    shadowColor: "#0891b2",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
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
    backgroundColor: "#dc2626",
    borderWidth: 2,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
});
