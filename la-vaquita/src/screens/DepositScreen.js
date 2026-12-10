import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { executeSql, withTransaction } from "../db/database";
import { showAlert } from "../components/AlertProvider";
import {
  formatCoinCount,
  formatCurrency,
  formatDay,
  formatTime,
  getYearInTz,
} from "../utils/calculations";
import { notifyError, notifySuccess, tapLight } from "../utils/haptics";

export default function DepositScreen({ navigation }) {
  const [coinsBreakdown, setCoinsBreakdown] = useState([]);
  const [yearDeposits, setYearDeposits] = useState([]);
  const [amountText, setAmountText] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const yearNow = useMemo(() => getYearInTz(new Date()), []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  async function loadData() {
    try {
      const [coinRows, depositRows] = await Promise.all([
        executeSql(`
          SELECT c.id, c.name, c.value,
            IFNULL(SUM(r.subtotal), 0) AS total,
            IFNULL(SUM(r.quantity), 0) AS qtyTotal
          FROM coins c
          LEFT JOIN records r
            ON r.coin_id = c.id AND r.deposit_id IS NULL
          GROUP BY c.id
          ORDER BY c.value ASC, c.id ASC;
        `),
        executeSql(`
          SELECT id, amount, coins_total, coins_count, note, created_at
          FROM deposits
          ORDER BY created_at DESC, id DESC;
        `),
      ]);

      const activeCoins = (coinRows || []).filter((c) => Number(c.qtyTotal ?? 0) > 0);
      setCoinsBreakdown(activeCoins);

      const piggyTotal = activeCoins.reduce((sum, c) => sum + Number(c.total ?? 0), 0);
      setAmountText(piggyTotal > 0 ? String(piggyTotal) : "");

      const currentYearOnly = (depositRows || []).filter((d) => {
        const dt = new Date(d.created_at);
        return !Number.isNaN(dt.getTime()) && getYearInTz(dt) === yearNow;
      });
      setYearDeposits(currentYearOnly);
    } catch (err) {
      console.error("Error al cargar datos de depósito:", err);
      showAlert("Error", "No se pudieron cargar los datos de la alcancía.", undefined, {
        variant: "error",
      });
    }
  }

  const coinsTotal = useMemo(
    () => coinsBreakdown.reduce((sum, c) => sum + Number(c.total ?? 0), 0),
    [coinsBreakdown]
  );

  const coinsCount = useMemo(
    () => coinsBreakdown.reduce((sum, c) => sum + Number(c.qtyTotal ?? 0), 0),
    [coinsBreakdown]
  );

  const depositedThisYear = useMemo(
    () => yearDeposits.reduce((sum, d) => sum + Number(d.amount ?? 0), 0),
    [yearDeposits]
  );

  function handleAmountChange(text) {
    setAmountText(text.replace(/[^0-9]/g, ""));
  }

  function handleUsePiggyTotal() {
    if (coinsTotal <= 0) return;
    tapLight();
    setAmountText(String(coinsTotal));
  }

  function confirmDeposit() {
    if (saving) return;

    const trimmed = amountText.trim();
    if (!/^\d+$/.test(trimmed)) {
      notifyError();
      showAlert("Monto inválido", "Ingresa un monto depositado mayor a $0.", undefined, {
        variant: "warning",
      });
      return;
    }

    const amount = Number(trimmed);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      notifyError();
      showAlert("Monto inválido", "Ingresa un monto depositado mayor a $0.", undefined, {
        variant: "warning",
      });
      return;
    }

    const coinsMessage =
      coinsCount > 0
        ? `\n\nLas ${formatCoinCount(coinsCount)} (${formatCurrency(coinsTotal)}) de la alcancía pasarán a $0 y este depósito quedará en la trazabilidad de ${yearNow}.`
        : `\n\nEl depósito quedará guardado en la trazabilidad anual de ${yearNow}.`;

    showAlert(
      "Confirmar depósito",
      `¿Registrar un depósito de ${formatCurrency(amount)}?${coinsMessage}`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, depositar",
          style: "success",
          onPress: () => executeDeposit(amount),
        },
      ],
      { variant: "success", icon: "cash-outline" }
    );
  }

  async function executeDeposit(amount) {
    setSaving(true);
    try {
      const cleanNote = note.trim() || null;
      const nowIso = new Date().toISOString();

      await withTransaction(async (db) => {
        const result = await db.runAsync(
          `
          INSERT INTO deposits (amount, coins_total, coins_count, note, created_at)
          VALUES (?, ?, ?, ?, ?);
        `,
          [amount, coinsTotal, coinsCount, cleanNote, nowIso]
        );

        const depositId = result.lastInsertRowId;

        // Marca todas las monedas actualmente en alcancía como depositadas (vuelven a 0 en Home)
        await db.runAsync(
          `
          UPDATE records
          SET deposit_id = ?
          WHERE deposit_id IS NULL;
        `,
          [depositId]
        );
      });

      notifySuccess();
      showAlert(
        "¡Depósito registrado!",
        `Se guardaron ${formatCurrency(amount)} en el análisis de ${yearNow}. Tu alcancía de monedas quedó en $0.`,
        [{ text: "Entendido", style: "success", onPress: () => navigation.goBack() }],
        { variant: "success", cancelable: false }
      );
    } catch (err) {
      console.error("Error al registrar depósito:", err);
      notifyError();
      showAlert(
        "Error",
        "No se pudo guardar el depósito. Intenta nuevamente.",
        undefined,
        { variant: "error" }
      );
    } finally {
      setSaving(false);
    }
  }

  const parsedAmount = /^\d+$/.test(amountText) ? Number(amountText) : 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* RESUMEN ACTUAL EN ALCANCÍA */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Ionicons name="wallet-outline" size={22} color="#5A3E2B" />
            <Text style={styles.summaryLabel}>Monedas actuales en alcancía</Text>
          </View>
          <Text style={styles.summaryValue}>{formatCurrency(coinsTotal)}</Text>
          <Text style={styles.summarySub}>
            {formatCoinCount(coinsCount)} listas para cambiar y depositar
          </Text>

          {coinsBreakdown.length > 0 ? (
            <View style={styles.breakdownRow}>
              {coinsBreakdown.map((c) => (
                <View key={c.id} style={styles.breakdownChip}>
                  <Text style={styles.breakdownText}>
                    {c.name}: {Number(c.qtyTotal)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* FORMULARIO DE DEPÓSITO */}
        <View style={styles.formCard}>
          <Text style={styles.label}>Cantidad depositada (CLP)</Text>
          <View style={styles.amountBox}>
            <Text style={styles.currencyPrefix}>$</Text>
            <TextInput
              style={styles.amountInput}
              value={amountText}
              onChangeText={handleAmountChange}
              placeholder="Ej: 45000"
              placeholderTextColor="#B6A396"
              keyboardType="number-pad"
              editable={!saving}
              cursorColor="#5A3E2B"
              selectionColor="#F5C36A"
              textAlignVertical="center"
            />
          </View>

          {parsedAmount > 0 ? (
            <Text style={styles.formattedPreview}>
              Monto a registrar: {formatCurrency(parsedAmount)}
            </Text>
          ) : null}

          {coinsTotal > 0 && parsedAmount !== coinsTotal ? (
            <Pressable
              onPress={handleUsePiggyTotal}
              style={({ pressed }) => [styles.useExactBtn, pressed && styles.pressed]}
            >
              <Text style={styles.useExactText}>
                Usar total exacto de la alcancía ({formatCurrency(coinsTotal)})
              </Text>
            </Pressable>
          ) : null}

          <Text style={[styles.label, { marginTop: 12 }]}>
            Nota o banco (opcional)
          </Text>
          <TextInput
            style={styles.noteInput}
            value={note}
            onChangeText={setNote}
            placeholder="Ej: BancoEstado, Cuenta ahorro"
            placeholderTextColor="#B6A396"
            maxLength={80}
            editable={!saving}
            cursorColor="#5A3E2B"
            textAlignVertical="center"
          />

          <View style={styles.infoBox}>
            <Ionicons name="information-circle-outline" size={18} color="#5A3E2B" />
            <Text style={styles.infoText}>
              Al confirmar, tus monedas volverán a $0 y el monto quedará guardado en la
              trazabilidad de {yearNow} (cierre el 31 de diciembre).
            </Text>
          </View>

          <Pressable
            onPress={confirmDeposit}
            disabled={saving || parsedAmount <= 0}
            style={({ pressed }) => [
              styles.submitBtn,
              (saving || parsedAmount <= 0) && styles.btnDisabled,
              pressed && !(saving || parsedAmount <= 0) && styles.pressed,
            ]}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
            <Text style={styles.submitBtnText}>
              {saving ? "Registrando depósito..." : "Confirmar depósito"}
            </Text>
          </Pressable>
        </View>

        {/* DEPÓSITOS DEL AÑO ACTUAL */}
        <View style={styles.yearSection}>
          <View style={styles.yearSectionHeader}>
            <Text style={styles.yearSectionTitle}>Depósitos {yearNow}</Text>
            <Text style={styles.yearSectionTotal}>
              {formatCurrency(depositedThisYear)}
            </Text>
          </View>

          {yearDeposits.length === 0 ? (
            <Text style={styles.emptyDeposits}>
              Aún no has registrado depósitos en {yearNow}.
            </Text>
          ) : (
            yearDeposits.map((d) => {
              const dt = new Date(d.created_at);
              return (
                <View key={d.id} style={styles.depositCard}>
                  <View style={styles.depositIcon}>
                    <Ionicons name="business-outline" size={20} color="#2E7D32" />
                  </View>
                  <View style={styles.depositInfo}>
                    <Text style={styles.depositAmount}>
                      {formatCurrency(d.amount)}
                    </Text>
                    <Text style={styles.depositMeta}>
                      {Number(d.coins_count) > 0
                        ? `${formatCoinCount(d.coins_count)} (${formatCurrency(d.coins_total)})`
                        : "Depósito directo"}
                      {d.note ? ` · ${d.note}` : ""}
                    </Text>
                    <Text style={styles.depositDate}>
                      {formatDay(dt)} · {formatTime(dt)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFF4E6" },
  content: { padding: 16, paddingBottom: 36, gap: 16 },

  summaryCard: {
    backgroundColor: "#F6C1CC",
    padding: 18,
    borderRadius: 20,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summaryLabel: {
    color: "#5A3E2B",
    fontSize: 15,
    fontWeight: "700",
  },
  summaryValue: {
    marginTop: 6,
    fontSize: 32,
    fontWeight: "900",
    color: "#5A3E2B",
  },
  summarySub: {
    marginTop: 4,
    color: "#7A5C48",
    fontWeight: "600",
    fontSize: 13,
  },
  breakdownRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  breakdownChip: {
    backgroundColor: "rgba(255,255,255,0.65)",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  breakdownText: {
    color: "#5A3E2B",
    fontWeight: "700",
    fontSize: 12,
  },

  formCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 20,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  label: {
    color: "#5A3E2B",
    fontWeight: "700",
    fontSize: 14,
    marginBottom: 8,
  },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF4E6",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E4D3C0",
    height: 54,
    paddingHorizontal: 14,
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: "900",
    color: "#5A3E2B",
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    height: 48,
    paddingVertical: 0,
    fontSize: 22,
    fontWeight: "800",
    color: "#5A3E2B",
    includeFontPadding: false,
  },
  formattedPreview: {
    marginTop: 8,
    color: "#2E7D32",
    fontWeight: "800",
    fontSize: 14,
  },
  useExactBtn: {
    marginTop: 8,
    alignSelf: "flex-start",
    backgroundColor: "#EFE7DA",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  useExactText: {
    color: "#5A3E2B",
    fontWeight: "700",
    fontSize: 12,
  },
  noteInput: {
    backgroundColor: "#FFF4E6",
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 14,
    paddingVertical: 0,
    fontSize: 15,
    color: "#5A3E2B",
    includeFontPadding: false,
  },
  infoBox: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FFF4E6",
    padding: 12,
    borderRadius: 12,
  },
  infoText: {
    flex: 1,
    color: "#7A5C48",
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "600",
  },
  submitBtn: {
    marginTop: 16,
    backgroundColor: "#2E7D32",
    padding: 15,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDisabled: { opacity: 0.55 },
  submitBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
  },

  yearSection: {
    marginTop: 4,
  },
  yearSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  yearSectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#5A3E2B",
  },
  yearSectionTotal: {
    fontSize: 16,
    fontWeight: "900",
    color: "#2E7D32",
  },
  emptyDeposits: {
    color: "#7A5C48",
    fontWeight: "600",
  },
  depositCard: {
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  depositIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#E8F5E9",
    justifyContent: "center",
    alignItems: "center",
  },
  depositInfo: { flex: 1 },
  depositAmount: {
    fontSize: 17,
    fontWeight: "900",
    color: "#2E7D32",
  },
  depositMeta: {
    marginTop: 2,
    fontSize: 13,
    color: "#5A3E2B",
    fontWeight: "600",
  },
  depositDate: {
    marginTop: 4,
    fontSize: 12,
    color: "#A08A7A",
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});
