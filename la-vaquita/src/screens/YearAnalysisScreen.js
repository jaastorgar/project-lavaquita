import { useCallback, useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { executeSql } from "../db/database";
import TotalCard from "../components/TotalCard";
import { showAlert } from "../components/AlertProvider";
import {
  formatCurrency,
  getYearInTz,
  groupAnnualTraceability,
} from "../utils/calculations";

export default function YearAnalysisScreen() {
  const [rows, setRows] = useState([]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  async function load() {
    try {
      const [pendingRecords, deposits] = await Promise.all([
        executeSql(`
          SELECT subtotal, created_at, deposit_id
          FROM records
          WHERE deposit_id IS NULL;
        `),
        executeSql(`
          SELECT amount, created_at
          FROM deposits;
        `),
      ]);

      setRows(groupAnnualTraceability(pendingRecords || [], deposits || []));
    } catch (err) {
      console.error("Error al cargar análisis anual:", err);
      showAlert("Error", "No se pudo cargar el análisis anual.", undefined, {
        variant: "error",
      });
    }
  }

  const yearNow = useMemo(() => getYearInTz(new Date()), []);
  const currentYearSummary = useMemo(() => {
    const found = rows.find((x) => String(x.year) === String(yearNow));
    return (
      found || {
        year: yearNow,
        depositedTotal: 0,
        depositsCount: 0,
        inPiggyBankTotal: 0,
        pendingMovements: 0,
        total: 0,
      }
    );
  }, [rows, yearNow]);

  const highlightHint = `Depositado: ${formatCurrency(
    currentYearSummary.depositedTotal
  )} · En alcancía: ${formatCurrency(
    currentYearSummary.inPiggyBankTotal
  )}\nCierre anual: 31 de diciembre`;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TotalCard
        label={`Total ${yearNow}`}
        amount={currentYearSummary.total}
        hint={highlightHint}
      />

      {rows.length === 0 ? (
        <Text style={styles.empty}>Aún no hay datos para analizar.</Text>
      ) : (
        rows.map((r) => {
          const isCurrent = String(r.year) === String(yearNow);
          const depCount = Number(r.depositsCount);

          return (
            <View key={r.year} style={styles.card}>
              <View style={styles.cardTopRow}>
                <Text style={styles.year}>{r.year}</Text>
                <View
                  style={[
                    styles.statusBadge,
                    isCurrent ? styles.statusCurrent : styles.statusClosed,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      isCurrent ? styles.statusTextCurrent : styles.statusTextClosed,
                    ]}
                  >
                    {isCurrent ? "Año en curso" : "Cerrado 31 dic"}
                  </Text>
                </View>
              </View>

              <Text style={styles.total}>{formatCurrency(r.total)}</Text>

              <View style={styles.metricsRow}>
                <View style={[styles.metricBox, styles.metricDeposited]}>
                  <View style={styles.metricLabelRow}>
                    <Ionicons name="business-outline" size={14} color="#2E7D32" />
                    <Text style={styles.metricLabel}>Depositado</Text>
                  </View>
                  <Text style={styles.metricValueGreen}>
                    {formatCurrency(r.depositedTotal)}
                  </Text>
                  <Text style={styles.metricSub}>
                    {depCount} {depCount === 1 ? "depósito" : "depósitos"}
                  </Text>
                </View>

                <View style={[styles.metricBox, styles.metricPiggy]}>
                  <View style={styles.metricLabelRow}>
                    <Ionicons name="wallet-outline" size={14} color="#5A3E2B" />
                    <Text style={styles.metricLabel}>En alcancía</Text>
                  </View>
                  <Text style={styles.metricValueBrown}>
                    {formatCurrency(r.inPiggyBankTotal)}
                  </Text>
                  <Text style={styles.metricSub}>Sin depositar</Text>
                </View>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF4E6" },
  content: { padding: 16, paddingBottom: 32 },

  empty: { marginTop: 14, color: "#7A5C48", fontWeight: "700" },

  card: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 18,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  year: { fontSize: 18, fontWeight: "900", color: "#5A3E2B" },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  statusCurrent: { backgroundColor: "#EFE7DA" },
  statusClosed: { backgroundColor: "#E8F5E9" },
  statusText: { fontSize: 12, fontWeight: "800" },
  statusTextCurrent: { color: "#5A3E2B" },
  statusTextClosed: { color: "#2E7D32" },

  total: { marginTop: 8, fontSize: 24, fontWeight: "900", color: "#5A3E2B" },

  metricsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  metricBox: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
  },
  metricDeposited: { backgroundColor: "#F1F8F2" },
  metricPiggy: { backgroundColor: "#FFF4E6" },
  metricLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7A5C48",
  },
  metricValueGreen: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: "900",
    color: "#2E7D32",
  },
  metricValueBrown: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: "900",
    color: "#5A3E2B",
  },
  metricSub: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: "600",
    color: "#9E8574",
  },
});
