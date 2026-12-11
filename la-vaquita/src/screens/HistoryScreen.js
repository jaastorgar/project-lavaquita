import { useCallback, useMemo, useState } from "react";
import { View, Text, SectionList, StyleSheet, Pressable } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { executeSql, withTransaction } from "../db/database";
import { Ionicons } from "@expo/vector-icons";
import { showAlert } from "../components/AlertProvider";
import {
  buildHistoryFeed,
  formatCoinCount,
  formatCurrency,
  formatTime,
  groupRecordsForSections,
} from "../utils/calculations";
import { notifyError, notifySuccess, notifyWarning, tapLight } from "../utils/haptics";

export default function HistoryScreen({ navigation }) {
  const [records, setRecords] = useState([]);
  const [deposits, setDeposits] = useState([]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [])
  );

  async function loadHistory() {
    try {
      const [recordRows, depositRows] = await Promise.all([
        executeSql(`
          SELECT
            r.id,
            r.coin_id,
            r.quantity,
            r.subtotal,
            r.created_at,
            r.deposit_id,
            r.closure_id,
            c.name AS coin_name,
            c.value AS coin_value
          FROM records r
          INNER JOIN coins c ON c.id = r.coin_id
          ORDER BY r.created_at DESC, r.id DESC;
        `),
        executeSql(`
          SELECT id, amount, coins_total, coins_count, note, created_at, closure_id
          FROM deposits
          ORDER BY created_at DESC, id DESC;
        `),
      ]);

      setRecords(recordRows || []);
      setDeposits(depositRows || []);
    } catch (err) {
      console.error("Error al cargar historial:", err);
      showAlert("Error", "No se pudo cargar el historial.", undefined, {
        variant: "error",
      });
    }
  }

  function confirmDeleteRecord(record) {
    notifyWarning();
    const sign = record.subtotal < 0 ? "-" : "+";
    const absQty = Math.abs(Number(record.quantity));
    const absSubtotal = Math.abs(Number(record.subtotal));

    showAlert(
      "Eliminar movimiento",
      `¿Eliminar ${sign} ${formatCoinCount(absQty)} de ${record.coin_name} (${formatCurrency(absSubtotal)})?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => deleteRecord(record),
        },
      ],
      { variant: "danger", icon: "trash-outline" }
    );
  }

  async function deleteRecord(record) {
    try {
      // Si se borra un ingreso positivo en alcancía, validar que no deje stock negativo
      if (Number(record.quantity) > 0) {
        const rows = await executeSql(
          `SELECT IFNULL(SUM(quantity), 0) AS qtyTotal FROM records WHERE coin_id = ? AND deposit_id IS NULL AND closure_id IS NULL;`,
          [record.coin_id]
        );
        const currentQty = Number(rows?.[0]?.qtyTotal ?? 0);
        if (currentQty - Number(record.quantity) < 0) {
          notifyError();
          showAlert(
            "No se puede eliminar",
            `Eliminar este ingreso dejaría un saldo negativo en ${record.coin_name}. Elimina primero los descuentos asociados.`,
            undefined,
            { variant: "warning" }
          );
          return;
        }
      }

      await executeSql(
        `DELETE FROM records WHERE id = ? AND deposit_id IS NULL AND closure_id IS NULL;`,
        [record.id]
      );
      await loadHistory();
      notifySuccess();
    } catch (err) {
      console.error("Error al eliminar movimiento:", err);
      notifyError();
      showAlert("Error", "No se pudo eliminar el movimiento.", undefined, {
        variant: "error",
      });
    }
  }

  function confirmDeleteDeposit(deposit) {
    notifyWarning();
    const restoreNote =
      Number(deposit.coins_count) > 0
        ? `\n\nLas ${formatCoinCount(deposit.coins_count)} asociadas volverán a aparecer en tu alcancía.`
        : "";

    showAlert(
      "Anular depósito",
      `¿Eliminar el depósito de ${formatCurrency(deposit.amount)}?${restoreNote}`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, anular",
          style: "destructive",
          onPress: () => deleteDeposit(deposit),
        },
      ],
      { variant: "danger", icon: "trash-outline" }
    );
  }

  async function deleteDeposit(deposit) {
    try {
      await withTransaction(async (db) => {
        await db.runAsync(
          `UPDATE records SET deposit_id = NULL WHERE deposit_id = ?;`,
          [deposit.id]
        );
        await db.runAsync(`DELETE FROM deposits WHERE id = ?;`, [deposit.id]);
      });

      await loadHistory();
      notifySuccess();
    } catch (err) {
      console.error("Error al anular depósito:", err);
      notifyError();
      showAlert("Error", "No se pudo anular el depósito.", undefined, {
        variant: "error",
      });
    }
  }

  const sections = useMemo(() => {
    const feed = buildHistoryFeed(records, deposits);
    return groupRecordsForSections(feed);
  }, [records, deposits]);

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(item) => item.feedKey}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              tapLight();
              navigation.navigate("YearAnalysis");
            }}
            style={({ pressed }) => [styles.analysisBtn, pressed && styles.pressed]}
          >
            <Ionicons name="stats-chart" size={18} color="#5A3E2B" />
            <Text style={styles.analysisText}>Análisis anual</Text>
          </Pressable>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>No hay registros todavía.</Text>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.sectionHeader}>
          {section.showMonthHeader ? (
            <Text style={styles.monthTitle}>{section.monthLabel}</Text>
          ) : null}
          <Text style={styles.dayTitle}>{section.title}</Text>
        </View>
      )}
      renderItem={({ item }) => {
        if (item.type === "deposit") {
          const isClosed = item.closure_id != null;
          return (
            <View style={[styles.card, styles.depositCard]}>
              <View style={styles.depositIcon}>
                <Ionicons name="business-outline" size={20} color="#2E7D32" />
              </View>
              <View style={styles.cardInfo}>
                <View style={styles.coinTitleRow}>
                  <Text style={styles.depositTitle}>Depósito realizado</Text>
                  {isClosed ? (
                    <View style={styles.closedBadge}>
                      <Text style={styles.closedBadgeText}>Año cerrado</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.depositAmount}>
                  {formatCurrency(item.amount)}
                </Text>
                <Text style={styles.depositMeta}>
                  {Number(item.coins_count) > 0
                    ? `${formatCoinCount(item.coins_count)} (${formatCurrency(item.coins_total)})`
                    : "Depósito directo"}
                  {item.note ? ` · ${item.note}` : ""}
                </Text>
                <Text style={styles.time}>{formatTime(item._dt)}</Text>
              </View>

              {!isClosed ? (
                <Pressable
                  onPress={() => confirmDeleteDeposit(item)}
                  accessibilityRole="button"
                  accessibilityLabel="Anular depósito"
                  style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="trash-outline" size={18} color="#8B0000" />
                </Pressable>
              ) : null}
            </View>
          );
        }

        const isNegative = Number(item.subtotal) < 0;
        const sign = isNegative ? "-" : "+";
        const absSubtotal = Math.abs(Number(item.subtotal));
        const absQty = Math.abs(Number(item.quantity));
        const isDeposited = item.deposit_id != null;
        const isClosed = item.closure_id != null;
        const isLocked = isDeposited || isClosed;

        return (
          <View style={styles.card}>
            <View style={styles.cardInfo}>
              <View style={styles.coinTitleRow}>
                <Text style={styles.coinName}>{item.coin_name}</Text>
                {isDeposited ? (
                  <View style={styles.depositedBadge}>
                    <Text style={styles.depositedBadgeText}>Depositado</Text>
                  </View>
                ) : isClosed ? (
                  <View style={styles.closedBadge}>
                    <Text style={styles.closedBadgeText}>Año cerrado</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.line, isNegative ? styles.lineOut : styles.lineIn]}>
                {sign} {formatCoinCount(absQty)} — {formatCurrency(absSubtotal)}
              </Text>
              <Text style={styles.time}>{formatTime(item._dt)}</Text>
            </View>

            {!isLocked ? (
              <Pressable
                onPress={() => confirmDeleteRecord(item)}
                accessibilityRole="button"
                accessibilityLabel={`Eliminar movimiento de ${item.coin_name}`}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
              >
                <Ionicons name="trash-outline" size={18} color="#8B0000" />
              </Pressable>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF4E6" },
  content: { padding: 16, paddingBottom: 32 },

  topRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 8,
  },

  analysisBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFE7DA",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
  },

  analysisText: { color: "#5A3E2B", fontWeight: "800", fontSize: 14 },

  empty: { color: "#7A5C48", marginTop: 12, fontWeight: "700" },

  sectionHeader: { marginTop: 12, marginBottom: 8 },
  monthTitle: { fontSize: 18, fontWeight: "900", color: "#5A3E2B", marginBottom: 6 },
  dayTitle: { fontSize: 14, fontWeight: "800", color: "#7A5C48" },

  card: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 18,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  depositCard: {
    borderWidth: 1.5,
    borderColor: "#C8E6C9",
    backgroundColor: "#F9FDF9",
  },
  depositIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E8F5E9",
    justifyContent: "center",
    alignItems: "center",
  },
  depositTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#2E7D32",
  },
  depositAmount: {
    marginTop: 2,
    fontSize: 17,
    fontWeight: "900",
    color: "#1B5E20",
  },
  depositMeta: {
    marginTop: 3,
    fontSize: 13,
    color: "#5A3E2B",
    fontWeight: "600",
  },
  cardInfo: { flex: 1 },

  coinTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  coinName: { fontSize: 16, fontWeight: "800", color: "#5A3E2B" },
  depositedBadge: {
    backgroundColor: "#E8F5E9",
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  depositedBadgeText: {
    color: "#2E7D32",
    fontSize: 11,
    fontWeight: "800",
  },
  closedBadge: {
    backgroundColor: "#EFE7DA",
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  closedBadgeText: {
    color: "#5A3E2B",
    fontSize: 11,
    fontWeight: "800",
  },

  line: { marginTop: 4, fontSize: 14, fontWeight: "600" },
  lineIn: { color: "#2E7D32" },
  lineOut: { color: "#C62828" },
  time: { marginTop: 6, color: "#A08A7A", fontSize: 12 },

  deleteBtn: {
    backgroundColor: "#FCECEC",
    padding: 10,
    borderRadius: 12,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
});
