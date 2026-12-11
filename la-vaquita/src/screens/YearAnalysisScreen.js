import { useCallback, useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { executeSql, withTransaction } from "../db/database";
import TotalCard from "../components/TotalCard";
import { showAlert } from "../components/AlertProvider";
import {
  buildClosureLabel,
  calculateCurrentPeriodSummary,
  formatCurrency,
  formatShortDate,
} from "../utils/calculations";
import { notifyError, notifySuccess, notifyWarning, tapLight } from "../utils/haptics";

export default function YearAnalysisScreen() {
  const [currentPeriod, setCurrentPeriod] = useState({
    depositedTotal: 0,
    depositsCount: 0,
    inPiggyBankTotal: 0,
    pendingMovements: 0,
    total: 0,
  });
  const [closures, setClosures] = useState([]);
  const [closing, setClosing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  async function load() {
    try {
      const [pendingRecords, openDeposits, closureRows] = await Promise.all([
        executeSql(`
          SELECT subtotal, created_at, deposit_id, closure_id
          FROM records
          WHERE deposit_id IS NULL AND closure_id IS NULL;
        `),
        executeSql(`
          SELECT amount, created_at, closure_id
          FROM deposits
          WHERE closure_id IS NULL;
        `),
        executeSql(`
          SELECT id, label, deposited_total, deposits_count, in_piggy_bank_total, total, closed_at
          FROM year_closures
          ORDER BY closed_at DESC, id DESC;
        `),
      ]);

      setCurrentPeriod(
        calculateCurrentPeriodSummary(pendingRecords || [], openDeposits || [])
      );
      setClosures(closureRows || []);
    } catch (err) {
      console.error("Error al cargar análisis anual:", err);
      showAlert("Error", "No se pudo cargar el análisis anual.", undefined, {
        variant: "error",
      });
    }
  }

  const hasOpenData = useMemo(
    () =>
      currentPeriod.total > 0 ||
      currentPeriod.depositsCount > 0 ||
      currentPeriod.pendingMovements > 0,
    [currentPeriod]
  );

  function confirmCloseYear() {
    if (closing) return;

    if (!hasOpenData) {
      notifyWarning();
      showAlert(
        "Sin datos para cerrar",
        "No tienes depósitos ni monedas registradas en el período actual para cerrar.",
        undefined,
        { variant: "info", icon: "calendar-outline" }
      );
      return;
    }

    tapLight();
    const nextLabel = buildClosureLabel(closures, new Date());
    const extraNote =
      currentPeriod.inPiggyBankTotal > 0
        ? "\n\nNota: aún tienes monedas sin depositar. Al cerrar el año, la alcancía también volverá a $0 para comenzar el nuevo período."
        : "\n\nEste cierre quedará guardado y comenzarás un nuevo período en $0.";

    showAlert(
      `Cerrar año ${nextLabel}`,
      `Total del cierre: ${formatCurrency(currentPeriod.total)}\nDepositado: ${formatCurrency(
        currentPeriod.depositedTotal
      )} (${currentPeriod.depositsCount} ${
        currentPeriod.depositsCount === 1 ? "depósito" : "depósitos"
      })\nEn alcancía: ${formatCurrency(currentPeriod.inPiggyBankTotal)}${extraNote}`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, cerrar año",
          style: "success",
          onPress: () => executeCloseYear(nextLabel),
        },
      ],
      { variant: "warning", icon: "calendar-outline" }
    );
  }

  async function executeCloseYear(label) {
    setClosing(true);
    try {
      const nowIso = new Date().toISOString();

      await withTransaction(async (db) => {
        const result = await db.runAsync(
          `
          INSERT INTO year_closures (
            label,
            deposited_total,
            deposits_count,
            in_piggy_bank_total,
            total,
            closed_at
          )
          VALUES (?, ?, ?, ?, ?, ?);
        `,
          [
            label,
            currentPeriod.depositedTotal,
            currentPeriod.depositsCount,
            currentPeriod.inPiggyBankTotal,
            currentPeriod.total,
            nowIso,
          ]
        );

        const closureId = result.lastInsertRowId;

        await db.runAsync(
          `UPDATE deposits SET closure_id = ? WHERE closure_id IS NULL;`,
          [closureId]
        );
        await db.runAsync(
          `UPDATE records SET closure_id = ? WHERE closure_id IS NULL;`,
          [closureId]
        );
      });

      await load();
      notifySuccess();
      showAlert(
        "¡Año cerrado!",
        `El cierre ${label} se guardó con un total de ${formatCurrency(
          currentPeriod.total
        )}. Ya puedes comenzar a juntar para el nuevo período.`,
        undefined,
        { variant: "success" }
      );
    } catch (err) {
      console.error("Error al cerrar el año:", err);
      notifyError();
      showAlert("Error", "No se pudo realizar el cierre de año.", undefined, {
        variant: "error",
      });
    } finally {
      setClosing(false);
    }
  }

  const highlightHint = `Depositado: ${formatCurrency(
    currentPeriod.depositedTotal
  )} · En alcancía: ${formatCurrency(
    currentPeriod.inPiggyBankTotal
  )}\nAbierto hasta que presiones "Cerrar año".`;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TotalCard
        label="Período actual"
        amount={currentPeriod.total}
        hint={highlightHint}
      />

      {/* BOTÓN DE CIERRE DE AÑO */}
      <Pressable
        onPress={confirmCloseYear}
        disabled={closing}
        style={({ pressed }) => [
          styles.closeYearBtn,
          (!hasOpenData || closing) && styles.closeYearBtnMuted,
          pressed && !closing && styles.pressed,
        ]}
      >
        <Ionicons name="checkmark-done-circle-outline" size={21} color="#FFFFFF" />
        <Text style={styles.closeYearBtnText}>
          {closing ? "Cerrando año..." : "Cerrar año"}
        </Text>
      </Pressable>

      {/* DETALLE PERÍODO ACTUAL */}
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          <Text style={styles.year}>En curso</Text>
          <View style={[styles.statusBadge, styles.statusCurrent]}>
            <Text style={[styles.statusText, styles.statusTextCurrent]}>
              Período abierto
            </Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={[styles.metricBox, styles.metricDeposited]}>
            <View style={styles.metricLabelRow}>
              <Ionicons name="business-outline" size={14} color="#2E7D32" />
              <Text style={styles.metricLabel}>Depositado</Text>
            </View>
            <Text style={styles.metricValueGreen}>
              {formatCurrency(currentPeriod.depositedTotal)}
            </Text>
            <Text style={styles.metricSub}>
              {currentPeriod.depositsCount}{" "}
              {currentPeriod.depositsCount === 1 ? "depósito" : "depósitos"}
            </Text>
          </View>

          <View style={[styles.metricBox, styles.metricPiggy]}>
            <View style={styles.metricLabelRow}>
              <Ionicons name="wallet-outline" size={14} color="#5A3E2B" />
              <Text style={styles.metricLabel}>En alcancía</Text>
            </View>
            <Text style={styles.metricValueBrown}>
              {formatCurrency(currentPeriod.inPiggyBankTotal)}
            </Text>
            <Text style={styles.metricSub}>Sin depositar</Text>
          </View>
        </View>
      </View>

      {/* CIERRES ANTERIORES */}
      <Text style={styles.sectionTitle}>Años cerrados</Text>

      {closures.length === 0 ? (
        <Text style={styles.empty}>
          Aún no has realizado ningún cierre de año. Cuando termines tu ahorro anual,
          presiona "Cerrar año".
        </Text>
      ) : (
        closures.map((c) => {
          const depCount = Number(c.deposits_count ?? 0);
          const closedDate = formatShortDate(new Date(c.closed_at));

          return (
            <View key={c.id} style={styles.card}>
              <View style={styles.cardTopRow}>
                <Text style={styles.year}>{c.label}</Text>
                <View style={[styles.statusBadge, styles.statusClosed]}>
                  <Text style={[styles.statusText, styles.statusTextClosed]}>
                    Cerrado {closedDate}
                  </Text>
                </View>
              </View>

              <Text style={styles.total}>{formatCurrency(c.total)}</Text>

              <View style={styles.metricsRow}>
                <View style={[styles.metricBox, styles.metricDeposited]}>
                  <View style={styles.metricLabelRow}>
                    <Ionicons name="business-outline" size={14} color="#2E7D32" />
                    <Text style={styles.metricLabel}>Depositado</Text>
                  </View>
                  <Text style={styles.metricValueGreen}>
                    {formatCurrency(c.deposited_total)}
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
                    {formatCurrency(c.in_piggy_bank_total)}
                  </Text>
                  <Text style={styles.metricSub}>Al cerrar</Text>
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
  content: { padding: 16, paddingBottom: 36 },

  closeYearBtn: {
    marginTop: 14,
    backgroundColor: "#5A3E2B",
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  closeYearBtnMuted: {
    opacity: 0.65,
  },
  closeYearBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },

  sectionTitle: {
    marginTop: 22,
    marginBottom: 4,
    fontSize: 18,
    fontWeight: "800",
    color: "#5A3E2B",
  },
  empty: {
    marginTop: 8,
    color: "#7A5C48",
    fontWeight: "600",
    lineHeight: 20,
  },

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
    gap: 8,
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
