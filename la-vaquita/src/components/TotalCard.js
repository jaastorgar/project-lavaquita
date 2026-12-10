import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { formatCurrency } from "../utils/calculations";

export default function TotalCard({ label, amount, hint, style }) {
  return (
    <View style={[styles.card, style]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{formatCurrency(amount)}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#F6C1CC",
    padding: 20,
    borderRadius: 20,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  label: {
    color: "#5A3E2B",
    fontSize: 16,
    fontWeight: "700",
  },
  value: {
    marginTop: 4,
    fontSize: 34,
    fontWeight: "800",
    color: "#5A3E2B",
  },
  hint: {
    marginTop: 6,
    color: "#7A5C48",
    fontWeight: "600",
  },
});
