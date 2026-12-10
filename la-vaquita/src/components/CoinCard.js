import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatCoinCount, formatCurrency } from "../utils/calculations";
import { tapLight } from "../utils/haptics";

function getCoinVisual(coin) {
  const value = Number(coin.value);
  const nameLower = String(coin.name ?? "").toLowerCase();
  const variant = String(coin.variant ?? "").toLowerCase();

  if (value === 500) {
    // $500 chilena: anillo plateado, centro dorado
    return {
      label: "$500",
      size: 50,
      outerBg: "#D7DCE2",
      outerBorder: "#B0B8C2",
      innerBg: "#ECC255",
      innerBorder: "#C99A2E",
      textColor: "#5A3B09",
      bimetallic: true,
    };
  }

  if (value === 100 && (variant === "chica" || nameLower.includes("chica"))) {
    // $100 chica chilena: anillo dorado, centro plateado
    return {
      label: "$100",
      size: 46,
      outerBg: "#E8BE52",
      outerBorder: "#C4952B",
      innerBg: "#E6E9EE",
      innerBorder: "#BFC6D0",
      textColor: "#424952",
      bimetallic: true,
    };
  }

  if (value === 100) {
    // $100 grande clásica: dorada completa, más grande
    return {
      label: "$100",
      size: 50,
      outerBg: "#E6B441",
      outerBorder: "#BA861C",
      innerBg: "#F0C55B",
      innerBorder: "#C9962B",
      textColor: "#54370B",
      bimetallic: false,
    };
  }

  if (value === 50) {
    // $50 chilena: bronce-dorado
    return {
      label: "$50",
      size: 46,
      outerBg: "#DFA052",
      outerBorder: "#B5782E",
      innerBg: "#EBB166",
      innerBorder: "#C5893D",
      textColor: "#522F08",
      bimetallic: false,
    };
  }

  // $10 chilena: dorada compacta
  return {
    label: `$${value}`,
    size: 44,
    outerBg: "#ECC762",
    outerBorder: "#C79C34",
    innerBg: "#F4D47A",
    innerBorder: "#D4A842",
    textColor: "#5E400C",
    bimetallic: false,
  };
}

function CoinBadge({ coin }) {
  const v = getCoinVisual(coin);
  const innerSize = v.bimetallic ? v.size - 12 : v.size - 8;

  return (
    <View
      style={[
        styles.coinOuter,
        {
          width: v.size,
          height: v.size,
          borderRadius: v.size / 2,
          backgroundColor: v.outerBg,
          borderColor: v.outerBorder,
        },
      ]}
    >
      <View
        style={[
          styles.coinInner,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            backgroundColor: v.innerBg,
            borderColor: v.innerBorder,
          },
        ]}
      >
        <Text
          style={[
            styles.coinBadgeText,
            { color: v.textColor, fontSize: v.label.length >= 4 ? 10 : 11 },
          ]}
          numberOfLines={1}
        >
          {v.label}
        </Text>
      </View>
    </View>
  );
}

export default function CoinCard({ coin, onSubtract, onAdd }) {
  return (
    <View style={styles.card}>
      <CoinBadge coin={coin} />

      <View style={styles.info}>
        <Text style={styles.name}>{coin.name}</Text>
        <Text style={styles.meta}>
          {formatCoinCount(coin.qtyTotal)} · Total: {formatCurrency(coin.total)}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            tapLight();
            onSubtract();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Descontar monedas de ${coin.name}`}
          style={({ pressed }) => [
            styles.circleBtn,
            styles.minusBtn,
            pressed && styles.pressedBtn,
          ]}
        >
          <Ionicons name="remove" size={22} color="#FFF" />
        </Pressable>

        <Pressable
          onPress={() => {
            tapLight();
            onAdd();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Registrar monedas de ${coin.name}`}
          style={({ pressed }) => [
            styles.circleBtn,
            styles.plusBtn,
            pressed && styles.pressedBtn,
          ]}
        >
          <Ionicons name="add" size={22} color="#FFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderRadius: 18,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  coinOuter: {
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  coinInner: {
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  coinBadgeText: {
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: "700",
    color: "#5A3E2B",
  },
  meta: {
    marginTop: 3,
    fontSize: 13,
    color: "#7A5C48",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  plusBtn: {
    backgroundColor: "#F5C36A",
  },
  minusBtn: {
    backgroundColor: "#F36A6A",
  },
  pressedBtn: {
    opacity: 0.8,
    transform: [{ scale: 0.92 }],
  },
});
