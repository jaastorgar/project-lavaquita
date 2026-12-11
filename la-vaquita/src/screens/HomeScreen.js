import { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { executeSql, withTransaction } from "../db/database";
import { Ionicons } from "@expo/vector-icons";
import TotalCard from "../components/TotalCard";
import CoinCard from "../components/CoinCard";
import { showAlert } from "../components/AlertProvider";
import {
  calculateTotalGeneral,
  formatCoinCount,
  formatCurrency,
} from "../utils/calculations";
import { notifyError, notifySuccess, notifyWarning, tapLight } from "../utils/haptics";

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [coins, setCoins] = useState([]);
  const [depositedPeriod, setDepositedPeriod] = useState(0);

  useFocusEffect(
    useCallback(() => {
      loadCoins();
    }, [])
  );

  async function loadCoins() {
    try {
      const [coinData, depositSummary] = await Promise.all([
        executeSql(`
          SELECT c.id, c.name, c.value, c.variant,
            IFNULL(SUM(r.subtotal), 0) AS total,
            IFNULL(SUM(r.quantity), 0) AS qtyTotal
          FROM coins c
          LEFT JOIN records r
            ON r.coin_id = c.id AND r.deposit_id IS NULL AND r.closure_id IS NULL
          GROUP BY c.id
          ORDER BY c.value ASC, c.id ASC;
        `),
        executeSql(`
          SELECT IFNULL(SUM(amount), 0) AS total
          FROM deposits
          WHERE closure_id IS NULL;
        `),
      ]);
      setCoins(coinData || []);
      setDepositedPeriod(Number(depositSummary?.[0]?.total ?? 0));
    } catch (err) {
      console.error("Error al cargar monedas:", err);
      showAlert("Error", "No se pudieron cargar los ahorros.", undefined, {
        variant: "error",
      });
    }
  }

  const totalGeneral = useMemo(() => calculateTotalGeneral(coins), [coins]);
  const totalCoinsCount = useMemo(
    () => coins.reduce((sum, c) => sum + Number(c.qtyTotal ?? 0), 0),
    [coins]
  );

  function confirmReset() {
    notifyWarning();
    showAlert(
      "Reestablecer todo",
      "Esto eliminará TODOS los registros de monedas, depósitos y cierres.\n\n¿Estás seguro?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, reestablecer",
          style: "destructive",
          onPress: resetAll,
        },
      ],
      { variant: "danger", icon: "trash-outline" }
    );
  }

  async function resetAll() {
    try {
      await withTransaction(async (db) => {
        await db.runAsync(`DELETE FROM records;`);
        await db.runAsync(`DELETE FROM deposits;`);
        await db.runAsync(`DELETE FROM year_closures;`);
      });
      await loadCoins();
      notifySuccess();
    } catch (err) {
      console.error("Error al reestablecer registros:", err);
      notifyError();
      showAlert("Error", "No se pudieron eliminar los registros.", undefined, {
        variant: "error",
      });
    }
  }

  const totalHint =
    depositedPeriod > 0
      ? `${formatCoinCount(totalCoinsCount)} · Depositado: ${formatCurrency(depositedPeriod)}`
      : `${formatCoinCount(totalCoinsCount)} en tu alcancía`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.title}>La Vaquita</Text>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              tapLight();
              navigation.navigate("Settings");
            }}
            accessibilityRole="button"
            accessibilityLabel="Abrir seguridad y ajustes"
            style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
          >
            <Ionicons name="settings-outline" size={22} color="#5A3E2B" />
          </Pressable>

          <Pressable
            onPress={confirmReset}
            accessibilityRole="button"
            accessibilityLabel="Reestablecer todos los ahorros"
            style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          >
            <Ionicons name="trash-outline" size={22} color="#8B0000" />
          </Pressable>
        </View>
      </View>

      {/* CONTENIDO */}
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(24, insets.bottom + 16) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* TOTAL */}
        <TotalCard
          label="En alcancía"
          amount={totalGeneral}
          hint={totalHint}
          style={styles.totalCard}
        />

        {/* ACCIONES PRINCIPALES: DEPOSITAR + HISTORIAL */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => {
              tapLight();
              navigation.navigate("Deposit");
            }}
            style={({ pressed }) => [styles.depositBtn, pressed && styles.pressed]}
          >
            <Ionicons name="cash-outline" size={19} color="#FFFFFF" />
            <Text style={styles.depositText}>Depositar</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              tapLight();
              navigation.navigate("History");
            }}
            style={({ pressed }) => [styles.historyBtn, pressed && styles.pressed]}
          >
            <Ionicons name="time-outline" size={19} color="#5A3E2B" />
            <Text style={styles.historyText}>Historial</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Registrar / Descontar</Text>

        {/* MONEDAS */}
        {coins.map((coin) => (
          <CoinCard
            key={coin.id}
            coin={coin}
            onSubtract={() =>
              navigation.navigate("AddCoin", {
                coinId: coin.id,
                mode: "subtract",
              })
            }
            onAdd={() =>
              navigation.navigate("AddCoin", {
                coinId: coin.id,
                mode: "add",
              })
            }
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFF4E6",
  },

  header: {
    backgroundColor: "#FFF4E6",
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#5A3E2B",
  },

  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  settingsBtn: {
    backgroundColor: "#EFE7DA",
    padding: 10,
    borderRadius: 14,
  },

  resetBtn: {
    backgroundColor: "#FCECEC",
    padding: 10,
    borderRadius: 14,
  },

  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },

  container: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },

  totalCard: {
    marginBottom: 16,
  },

  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 24,
  },

  depositBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#2E7D32",
    padding: 14,
    borderRadius: 16,
  },

  depositText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },

  historyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#EFE7DA",
    padding: 14,
    borderRadius: 16,
  },

  historyText: {
    color: "#5A3E2B",
    fontSize: 16,
    fontWeight: "700",
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#5A3E2B",
    marginBottom: 12,
  },
});