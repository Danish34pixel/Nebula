import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { API_BASE } from "../config/api";

export const PRIVACY_URL = () => `${API_BASE}/legal/privacy-policy.html`;
export const TERMS_URL = () => `${API_BASE}/legal/terms-and-conditions.html`;

export const openPrivacy = () => WebBrowser.openBrowserAsync(PRIVACY_URL());
export const openTerms = () => WebBrowser.openBrowserAsync(TERMS_URL());

// Consent checkbox shown on every sign-up screen.
export default function LegalConsent({ agreed, onChange, error }) {
  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={styles.row}
        onPress={() => onChange(!agreed)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
      >
        <View style={[styles.box, agreed && styles.boxOn]}>
          {agreed ? <Feather name="check" size={14} color="#fff" /> : null}
        </View>
        <Text style={styles.text}>
          I am 18 or older and agree to the{" "}
          <Text style={styles.link} onPress={openTerms}>Terms &amp; Conditions</Text>
          {" "}and{" "}
          <Text style={styles.link} onPress={openPrivacy}>Privacy Policy</Text>
          , and consent to my identity and licence documents being collected for verification.
        </Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 12 },
  row: { flexDirection: "row", alignItems: "flex-start" },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: "#0891b2", marginRight: 10, marginTop: 1, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: "#0891b2" },
  text: { flex: 1, fontSize: 13, lineHeight: 19, color: "#475569" },
  link: { color: "#0b6bcb", textDecorationLine: "underline" },
  error: { color: "#dc2626", fontSize: 12, marginTop: 6 },
});
