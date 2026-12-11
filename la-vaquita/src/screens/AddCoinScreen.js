import { useEffect, useLayoutEffect, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { executeSql } from "../db/database";
import { showAlert } from "../components/AlertProvider";
import { formatCoinCount, formatCurrency } from "../utils/calculations";
import { notifyError, notifySuccess, tapLight } from "../utils/haptics";

const QUICK_AMOUNTS = [1, 5, 10];

export default function AddCoinScreen({ route, navigation }) {
  const { coinId, mode = "add" } = route.params || {};
  const [coin, setCoin] = useState(null);
  const [availableQty, setAvailableQty] = useState(0);
  const [qty, setQty] = useState("");
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: mode === "subtract" ? "Descontar monedas" : "Registrar monedas",
    });
  }, [navigation, mode]);

  useEffect(() => {
    let active = true;

    async function loadCoinData() {
      if (coinId == null) return;
      try {
        const [coinRows, stockRows] = await Promise.all([
          executeSql(`SELECT * FROM coins WHERE id = ?;`, [coinId]),
          executeSql(
            `SELECT IFNULL(SUM(quantity), 0) AS qtyTotal FROM records WHERE coin_id = ? AND deposit_id IS NULL AND closure_id IS NULL;`,
            [coinId]
          ),
        ]);
        if (active) {
          setCoin(coinRows?.[0] ?? null);
          setAvailableQty(Number(stockRows?.[0]?.qtyTotal ?? 0));
        }
      } catch (err) {
        console.error("Error al cargar moneda:", err);
        if (active) {
          showAlert("Error", "No se pudo cargar la moneda seleccionada.", undefined, {
            variant: "error",
          });
        }
      }
    }

    loadCoinData();
    return () => {
      active = false;
    };
  }, [coinId]);

  async function getAvailableQtyForCoin() {
    const rows = await executeSql(
      `SELECT IFNULL(SUM(quantity), 0) AS qtyTotal FROM records WHERE coin_id = ? AND deposit_id IS NULL AND closure_id IS NULL;`,
      [coinId]
    );
    return Number(rows?.[0]?.qtyTotal ?? 0);
  }

  function handleQtyChange(text) {
    const digitsOnly = text.replace(/[^0-9]/g, "");
    setQty(digitsOnly);
  }

  function handleQuickAdd(delta) {
    tapLight();
    const current = /^\d+$/.test(qty) ? Number(qty) : 0;
    const next = current + delta;
    setQty(String(next));
  }

  function handleSelectAll() {
    if (availableQty <= 0) return;
    tapLight();
    setQty(String(availableQty));
  }

  function handleClear() {
    tapLight();
    setQty("");
  }

  async function handleSave() {
    if (saving || !coin) return;

    const trimmed = qty.trim();
    if (!/^\d+$/.test(trimmed)) {
      notifyError();
      showAlert("Cantidad inválida", "Ingresa un número entero mayor a 0.", undefined, {
        variant: "warning",
      });
      return;
    }

    const n = Number(trimmed);
    if (!Number.isSafeInteger(n) || n <= 0) {
      notifyError();
      showAlert("Cantidad inválida", "Ingresa un número entero mayor a 0.", undefined, {
        variant: "warning",
      });
      return;
    }

    setSaving(true);
    try {
      // Si es descuento, validar stock en tiempo real
      if (mode === "subtract") {
        const available = await getAvailableQtyForCoin();
        setAvailableQty(available);
        if (n > available) {
          notifyError();
          showAlert(
            "No alcanza",
            `Tienes ${formatCoinCount(available)} de ${coin.name}. No puedes descontar ${n}.`,
            undefined,
            { variant: "warning" }
          );
          return;
        }
      }

      const signedQty = mode === "subtract" ? -n : n;
      const signedSubtotal = signedQty * Number(coin.value);

      await executeSql(
        `
        INSERT INTO records (coin_id, quantity, subtotal, created_at)
        VALUES (?, ?, ?, ?);
      `,
        [coinId, signedQty, signedSubtotal, new Date().toISOString()]
      );

      notifySuccess();
      navigation.goBack();
    } catch (err) {
      console.error("Error al guardar movimiento:", err);
      notifyError();
      showAlert(
        "Error",
        "No se pudo guardar el registro. Intenta nuevamente.",
        undefined,
        { variant: "error" }
      );
    } finally {
      setSaving(false);
    }
  }

  const title = mode === "subtract" ? "Descontar" : "Registrar";
  const parsedQty = /^\d+$/.test(qty) ? Number(qty) : 0;
  const previewSubtotal = coin && parsedQty > 0 ? parsedQty * Number(coin.value) : null;
  const stockValue = coin ? availableQty * Number(coin.value) : 0;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {title} {coin ? coin.name : ""}
      </Text>

      {coin ? (
        <View style={styles.stockPill}>
          <Text style={styles.stockText}>
            En alcancía: {formatCoinCount(availableQty)} ({formatCurrency(stockValue)})
          </Text>
        </View>
      ) : null}

      <Text style={styles.label}>Cantidad de monedas</Text>
      <TextInput
        value={qty}
        onChangeText={handleQtyChange}
        placeholder="Ej: 5"
        keyboardType="number-pad"
        editable={!saving}
        style={styles.input}
      />

      <View style={styles.quickRow}>
        {QUICK_AMOUNTS.map((amount) => (
          <Pressable
            key={amount}
            onPress={() => handleQuickAdd(amount)}
            disabled={saving}
            style={({ pressed }) => [
              styles.quickChip,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quickChipText}>+{amount}</Text>
          </Pressable>
        ))}

        {mode === "subtract" && availableQty > 0 ? (
          <Pressable
            onPress={handleSelectAll}
            disabled={saving}
            style={({ pressed }) => [
              styles.quickChip,
              styles.quickChipAll,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quickChipText}>Todas ({availableQty})</Text>
          </Pressable>
        ) : null}

        {qty.length > 0 ? (
          <Pressable
            onPress={handleClear}
            disabled={saving}
            style={({ pressed }) => [
              styles.quickChip,
              styles.quickChipClear,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.quickChipClearText}>Limpiar</Text>
          </Pressable>
        ) : null}
      </View>

      {previewSubtotal !== null ? (
        <Text style={styles.preview}>
          {mode === "subtract" ? "Descontarás " : "Sumarás "}
          {formatCurrency(previewSubtotal)}
        </Text>
      ) : null}

      <Pressable
        onPress={handleSave}
        disabled={saving || !coin}
        style={({ pressed }) => [
          styles.btn,
          mode === "subtract" && styles.btnSubtract,
          (saving || !coin) && styles.btnDisabled,
          pressed && !(saving || !coin) && styles.pressedBtn,
        ]}
      >
        <Text style={styles.btnText}>{saving ? "Guardando..." : "Guardar"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF4E6", padding: 16 },
  title: { fontSize: 22, fontWeight: "800", color: "#5A3E2B", marginBottom: 10 },
  stockPill: {
    alignSelf: "flex-start",
    backgroundColor: "#EFE7DA",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  stockText: { color: "#5A3E2B", fontWeight: "700", fontSize: 13 },
  label: { color: "#5A3E2B", marginBottom: 6, fontWeight: "600" },
  input: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: "700",
    color: "#5A3E2B",
    marginBottom: 12,
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  quickChip: {
    backgroundColor: "#EFE7DA",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  quickChipAll: {
    backgroundColor: "#F6C1CC",
  },
  quickChipClear: {
    backgroundColor: "#FCECEC",
  },
  quickChipText: {
    color: "#5A3E2B",
    fontWeight: "800",
    fontSize: 14,
  },
  quickChipClearText: {
    color: "#8B0000",
    fontWeight: "700",
    fontSize: 14,
  },
  preview: {
    color: "#5A3E2B",
    fontWeight: "800",
    fontSize: 15,
    marginBottom: 14,
  },
  btn: {
    backgroundColor: "#4CAF50",
    padding: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  btnSubtract: {
    backgroundColor: "#E55353",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
  pressedBtn: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
