import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useFocusEffect } from "expo-router";
import { fetchJson } from "../../config/api";
import { openStockistCheckout } from "../../utils/stockistPayment";

// Dates are Indian calendar dates, whatever the device's time zone.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const istDate = (value, dayOffset = 0) => {
  const d = new Date(new Date(value).getTime() + 330 * 60000 + dayOffset * 86400000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

const Row = ({ label, value }) => (
  <View style={styles.row}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>
);

// The signed-in stockist's own billing. Renders nothing until it has data.
export default function BillingCard() {
  const [billing, setBilling] = useState(null);

  // Reloaded on focus, and after the checkout page is closed.
  const load = useCallback(() => {
    fetchJson("/api/stockist/me/billing")
      .then(setBilling)
      .catch(() => {});
  }, []);
  useFocusEffect(load);

  const data = billing?.data;
  if (!data?.maintenanceRequired) return null;

  const inFreePeriod = data.freeUntil && new Date(data.freeUntil) > new Date();
  const notYetCharged = data.newPolicy && !data.lastMaintenancePaidAt && data.firstPaymentDate;
  const { credit } = data;

  const setUpAutopay = async () => {
    try {
      await openStockistCheckout(billing.paymentToken);
    } catch (e) {
      console.warn("Could not open payment page:", e?.message);
    }
    load();
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Billing</Text>
      <Row label="Registration fee" value={data.registrationFee === 0 ? "FREE" : "Paid"} />
      {inFreePeriod ? <Row label="Free maintenance until" value={istDate(data.freeUntil, -1)} /> : null}
      <Row label="Monthly maintenance" value={`₹${data.maintenanceFee}/month`} />
      {notYetCharged ? (
        <Row label="First payment" value={istDate(data.firstPaymentDate)} />
      ) : data.maintenanceNextDueDate ? (
        <Row label="Next payment" value={istDate(data.maintenanceNextDueDate)} />
      ) : null}
      {credit ? (
        <View>
          <Row label="Registration credit left" value={`₹${credit.remaining} of ₹${credit.total}`} />
          {credit.schedule.map((e) => (
            <Row key={e.date} label={`₹${e.amount} from credit`} value={`${istDate(e.date)}${e.applied ? " (used)" : ""}`} />
          ))}
          {credit.state === "on_hold" ? (
            <Text style={styles.note}>Your credit is on hold and your current auto-pay is unchanged. Please contact support.</Text>
          ) : null}
        </View>
      ) : null}
      {billing.paymentToken ? (
        <TouchableOpacity style={styles.button} onPress={setUpAutopay}>
          <Text style={styles.buttonText}>Set up auto-pay</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 24, padding: 20, marginHorizontal: 16, marginTop: 16, borderWidth: 1, borderColor: "#ede9fe" },
  title: { fontSize: 17, fontWeight: "800", color: "#0f172a", marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 },
  label: { color: "#64748b", flexShrink: 1 },
  value: { color: "#0f172a", fontWeight: "700", textAlign: "right" },
  note: { color: "#64748b", marginTop: 8 },
  button: { backgroundColor: "#8b5cf6", borderRadius: 16, paddingVertical: 14, alignItems: "center", marginTop: 14 },
  buttonText: { color: "#fff", fontWeight: "700" },
});
