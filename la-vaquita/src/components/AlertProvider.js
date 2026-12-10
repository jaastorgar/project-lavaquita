import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { tapLight } from "../utils/haptics";

let alertListener = null;

/**
 * Muestra una alerta estilizada coherente con el diseño de La Vaquita.
 *
 * @param {string} title
 * @param {string} [message]
 * @param {Array<{ text: string, style?: "default" | "cancel" | "destructive" | "success", onPress?: () => void }>} [buttons]
 * @param {{ variant?: "info" | "success" | "warning" | "danger" | "error", icon?: string, cancelable?: boolean }} [options]
 */
export function showAlert(title, message = "", buttons, options = {}) {
  const resolvedButtons =
    Array.isArray(buttons) && buttons.length > 0
      ? buttons
      : [{ text: "Entendido", style: "default" }];

  if (alertListener) {
    alertListener({
      title,
      message,
      buttons: resolvedButtons,
      options,
    });
  }
}

const VARIANT_CONFIG = {
  info: {
    icon: "information-circle",
    iconColor: "#5A3E2B",
    iconBg: "#EFE7DA",
    primaryBg: "#5A3E2B",
  },
  success: {
    icon: "checkmark-circle",
    iconColor: "#2E7D32",
    iconBg: "#E8F5E9",
    primaryBg: "#2E7D32",
  },
  warning: {
    icon: "alert-circle",
    iconColor: "#B26A00",
    iconBg: "#FFF0D4",
    primaryBg: "#5A3E2B",
  },
  danger: {
    icon: "trash-outline",
    iconColor: "#C62828",
    iconBg: "#FCECEC",
    primaryBg: "#E55353",
  },
  error: {
    icon: "close-circle",
    iconColor: "#C62828",
    iconBg: "#FCECEC",
    primaryBg: "#5A3E2B",
  },
};

function inferVariant(buttons, explicitVariant) {
  if (explicitVariant && VARIANT_CONFIG[explicitVariant]) {
    return explicitVariant;
  }
  if (buttons.some((b) => b.style === "destructive")) return "danger";
  if (buttons.some((b) => b.style === "success")) return "success";
  return "info";
}

export function AlertProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    alertListener = (alertItem) => {
      setQueue((prev) => [...prev, alertItem]);
    };
    return () => {
      alertListener = null;
    };
  }, []);

  const current = queue[0] || null;

  useEffect(() => {
    if (!current) return;
    scaleAnim.setValue(0.92);
    opacityAnim.setValue(0);

    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [current, scaleAnim, opacityAnim]);

  function dismissCurrent(callback) {
    setQueue((prev) => prev.slice(1));
    if (typeof callback === "function") {
      // Ejecuta después de cerrar el modal para permitir encadenar otra alerta o navegar
      setTimeout(() => {
        callback();
      }, 40);
    }
  }

  function handleBackdropOrBack() {
    if (!current) return;
    const cancelBtn = current.buttons.find((b) => b.style === "cancel");
    const allowCancel =
      current.options?.cancelable ??
      (Boolean(cancelBtn) || current.buttons.length === 1);

    if (!allowCancel) return;

    const fallbackCallback =
      cancelBtn?.onPress ||
      (current.buttons.length === 1 ? current.buttons[0].onPress : undefined);

    dismissCurrent(fallbackCallback);
  }

  const variantKey = current
    ? inferVariant(current.buttons, current.options?.variant)
    : "info";
  const theme = VARIANT_CONFIG[variantKey];
  const iconName = current?.options?.icon || theme.icon;

  const stackButtonsVertically =
    current &&
    (current.buttons.length > 2 ||
      current.buttons.some((b) => String(b.text ?? "").length > 16));

  return (
    <>
      {children}

      <Modal
        visible={Boolean(current)}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={handleBackdropOrBack}
      >
        {current ? (
          <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={handleBackdropOrBack}
            />

            <Animated.View
              style={[
                styles.dialog,
                { transform: [{ scale: scaleAnim }] },
              ]}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.iconBg }]}>
                <Ionicons name={iconName} size={28} color={theme.iconColor} />
              </View>

              {current.title ? (
                <Text style={styles.title}>{current.title}</Text>
              ) : null}

              {current.message ? (
                <Text style={styles.message}>{current.message}</Text>
              ) : null}

              <View
                style={[
                  styles.actions,
                  stackButtonsVertically && styles.actionsVertical,
                ]}
              >
                {current.buttons.map((btn, index) => {
                  const isCancel = btn.style === "cancel";
                  const isDestructive = btn.style === "destructive";
                  const isSuccess = btn.style === "success";

                  let btnBg = theme.primaryBg;
                  let textColor = "#FFFFFF";

                  if (isCancel) {
                    btnBg = "#EFE7DA";
                    textColor = "#5A3E2B";
                  } else if (isDestructive) {
                    btnBg = "#E55353";
                    textColor = "#FFFFFF";
                  } else if (isSuccess) {
                    btnBg = "#2E7D32";
                    textColor = "#FFFFFF";
                  }

                  return (
                    <Pressable
                      key={`${btn.text}-${index}`}
                      onPress={() => {
                        tapLight();
                        dismissCurrent(btn.onPress);
                      }}
                      style={({ pressed }) => [
                        styles.button,
                        !stackButtonsVertically && styles.buttonFlex,
                        { backgroundColor: btnBg },
                        pressed && styles.buttonPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.buttonText,
                          { color: textColor },
                        ]}
                      >
                        {btn.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(58, 36, 22, 0.48)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#FFF9F2",
    borderRadius: 24,
    paddingTop: 22,
    paddingBottom: 18,
    paddingHorizontal: 20,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#EFE2D3",
    shadowColor: "#3A2416",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: "900",
    color: "#5A3E2B",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    fontSize: 14.5,
    color: "#7A5C48",
    textAlign: "center",
    lineHeight: 21,
    fontWeight: "500",
    marginBottom: 20,
  },
  actions: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
  },
  actionsVertical: {
    flexDirection: "column-reverse",
  },
  button: {
    minHeight: 46,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonFlex: {
    flex: 1,
  },
  buttonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
});
