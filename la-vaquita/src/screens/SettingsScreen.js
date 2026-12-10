import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Switch,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { showAlert } from "../components/AlertProvider";
import {
  authenticateWithBiometrics,
  getBiometricCapabilities,
  getStoredPin,
  isAutoLockEnabled,
  isBiometricsEnabled,
  isValidPin,
  savePin,
  setAutoLockEnabled,
  setBiometricsEnabled,
} from "../utils/security";
import { notifyError, notifySuccess, tapLight } from "../utils/haptics";

export default function SettingsScreen() {
  const [loading, setLoading] = useState(true);
  const [bioInfo, setBioInfo] = useState({
    available: false,
    hasHardware: false,
    isEnrolled: false,
    label: "Huella digital",
    iconName: "finger-print",
  });
  const [bioEnabled, setBioEnabled] = useState(false);
  const [autoLock, setAutoLock] = useState(true);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [showPins, setShowPins] = useState(false);
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [cap, bioOn, autoLockOn] = await Promise.all([
          getBiometricCapabilities(),
          isBiometricsEnabled(),
          isAutoLockEnabled(),
        ]);

        if (active) {
          setBioInfo(cap);
          setBioEnabled(cap.available && bioOn);
          setAutoLock(autoLockOn);
        }
      } catch (err) {
        console.error("Error al cargar ajustes:", err);
        if (active) {
          showAlert("Error", "No se pudieron cargar los ajustes de seguridad.", undefined, {
            variant: "error",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  async function handleToggleBiometrics(nextValue) {
    tapLight();

    if (!nextValue) {
      try {
        await setBiometricsEnabled(false);
        setBioEnabled(false);
        notifySuccess();
      } catch (err) {
        console.error("Error desactivando biometría:", err);
        notifyError();
        showAlert("Error", "No se pudo actualizar esta opción.", undefined, {
          variant: "error",
        });
      }
      return;
    }

    if (!bioInfo.available) {
      notifyError();
      const message = bioInfo.nativeMissing
        ? "Esta versión instalada todavía no incluye el módulo de huella. Compila un nuevo APK o Development Build para activarla."
        : !bioInfo.hasHardware
        ? "Este dispositivo no cuenta con sensor biométrico."
        : "Primero debes registrar tu huella o biometría en los ajustes del teléfono.";
      showAlert("Biometría no disponible", message, undefined, {
        variant: "warning",
        icon: "finger-print",
      });
      return;
    }

    // Confirmar con la huella antes de activar
    const result = await authenticateWithBiometrics(
      `Confirma tu ${bioInfo.label.toLowerCase()} para activar el desbloqueo`
    );

    if (!result?.success) {
      return;
    }

    try {
      await setBiometricsEnabled(true);
      setBioEnabled(true);
      notifySuccess();
    } catch (err) {
      console.error("Error activando biometría:", err);
      notifyError();
      showAlert("Error", "No se pudo activar el desbloqueo biométrico.", undefined, {
        variant: "error",
      });
    }
  }

  async function handleToggleAutoLock(nextValue) {
    tapLight();
    try {
      await setAutoLockEnabled(nextValue);
      setAutoLock(nextValue);
    } catch (err) {
      console.error("Error actualizando bloqueo automático:", err);
      notifyError();
      showAlert("Error", "No se pudo actualizar el bloqueo automático.", undefined, {
        variant: "error",
      });
    }
  }

  async function handleChangePin() {
    if (savingPin) return;

    if (!currentPin) {
      notifyError();
      showAlert("Falta el PIN actual", "Ingresa tu PIN actual para continuar.", undefined, {
        variant: "warning",
        icon: "key-outline",
      });
      return;
    }

    if (!isValidPin(newPin)) {
      notifyError();
      showAlert("PIN inválido", "El nuevo PIN debe tener entre 4 y 6 dígitos.", undefined, {
        variant: "warning",
        icon: "key-outline",
      });
      return;
    }

    if (newPin !== confirmNewPin) {
      notifyError();
      showAlert(
        "Los PIN no coinciden",
        "La confirmación debe ser igual al nuevo PIN.",
        undefined,
        { variant: "warning", icon: "key-outline" }
      );
      setConfirmNewPin("");
      return;
    }

    setSavingPin(true);
    try {
      const savedPin = await getStoredPin();
      if (savedPin && currentPin !== savedPin) {
        notifyError();
        showAlert("PIN incorrecto", "El PIN actual no coincide.", undefined, {
          variant: "error",
          icon: "lock-closed-outline",
        });
        setCurrentPin("");
        return;
      }

      if (savedPin && newPin === savedPin) {
        notifyError();
        showAlert("Sin cambios", "El nuevo PIN debe ser distinto al actual.", undefined, {
          variant: "info",
          icon: "key-outline",
        });
        return;
      }

      await savePin(newPin);
      setCurrentPin("");
      setNewPin("");
      setConfirmNewPin("");
      notifySuccess();
      showAlert(
        "PIN actualizado",
        "Tu PIN de seguridad fue actualizado correctamente.",
        undefined,
        { variant: "success" }
      );
    } catch (err) {
      console.error("Error al cambiar PIN:", err);
      notifyError();
      showAlert("Error", "No se pudo cambiar el PIN. Intenta nuevamente.", undefined, {
        variant: "error",
      });
    } finally {
      setSavingPin(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#5A3E2B" />
      </View>
    );
  }

  const bioHelper = bioInfo.nativeMissing
    ? "Requiere compilar un nuevo APK o Development Build para habilitar el sensor de huella."
    : !bioInfo.hasHardware
    ? "Tu dispositivo no cuenta con sensor biométrico."
    : !bioInfo.isEnrolled
    ? "Registra una huella en los ajustes de tu teléfono para activar esta opción."
    : `Permite entrar rápidamente usando ${bioInfo.label.toLowerCase()}.`;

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
        {/* BIOMETRÍA */}
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.iconCircle}>
              <Ionicons name={bioInfo.iconName} size={22} color="#4A008B" />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Desbloqueo con {bioInfo.label}</Text>
              <Text style={styles.cardHint}>{bioHelper}</Text>
            </View>
            <Switch
              value={bioEnabled}
              onValueChange={handleToggleBiometrics}
              disabled={!bioInfo.available}
              trackColor={{ false: "#D8C8BA", true: "#B388EB" }}
              thumbColor={bioEnabled ? "#4A008B" : "#FFF"}
            />
          </View>
        </View>

        {/* BLOQUEO AUTOMÁTICO */}
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.iconCircle}>
              <Ionicons name="lock-closed-outline" size={22} color="#5A3E2B" />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>Bloqueo automático</Text>
              <Text style={styles.cardHint}>
                Vuelve a pedir tu PIN o huella al regresar desde segundo plano.
              </Text>
            </View>
            <Switch
              value={autoLock}
              onValueChange={handleToggleAutoLock}
              trackColor={{ false: "#D8C8BA", true: "#F5C36A" }}
              thumbColor={autoLock ? "#5A3E2B" : "#FFF"}
            />
          </View>
        </View>

        {/* CAMBIAR PIN */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeader}>
              <Ionicons name="key-outline" size={20} color="#5A3E2B" />
              <Text style={styles.cardTitle}>Cambiar PIN</Text>
            </View>
            <Pressable
              onPress={() => {
                tapLight();
                setShowPins((prev) => !prev);
              }}
              style={styles.showPinBtn}
            >
              <Ionicons
                name={showPins ? "eye-off-outline" : "eye-outline"}
                size={18}
                color="#4A008B"
              />
              <Text style={styles.showPinText}>
                {showPins ? "Ocultar" : "Ver"}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>PIN actual</Text>
          <TextInput
            style={styles.input}
            value={currentPin}
            onChangeText={(t) => setCurrentPin(t.replace(/[^0-9]/g, ""))}
            placeholder="Ingresa tu PIN actual"
            placeholderTextColor="#A08A7A"
            keyboardType="number-pad"
            secureTextEntry={!showPins}
            maxLength={6}
            editable={!savingPin}
            cursorColor="#4A008B"
            selectionColor="#7B1FA2"
            textAlignVertical="center"
          />

          <Text style={styles.label}>Nuevo PIN (4 a 6 dígitos)</Text>
          <TextInput
            style={styles.input}
            value={newPin}
            onChangeText={(t) => setNewPin(t.replace(/[^0-9]/g, ""))}
            placeholder="Nuevo PIN"
            placeholderTextColor="#A08A7A"
            keyboardType="number-pad"
            secureTextEntry={!showPins}
            maxLength={6}
            editable={!savingPin}
            cursorColor="#4A008B"
            selectionColor="#7B1FA2"
            textAlignVertical="center"
          />

          <Text style={styles.label}>Confirmar nuevo PIN</Text>
          <TextInput
            style={styles.input}
            value={confirmNewPin}
            onChangeText={(t) => setConfirmNewPin(t.replace(/[^0-9]/g, ""))}
            placeholder="Repite el nuevo PIN"
            placeholderTextColor="#A08A7A"
            keyboardType="number-pad"
            secureTextEntry={!showPins}
            maxLength={6}
            editable={!savingPin}
            cursorColor="#4A008B"
            selectionColor="#7B1FA2"
            textAlignVertical="center"
          />

          <Pressable
            onPress={handleChangePin}
            disabled={savingPin}
            style={({ pressed }) => [
              styles.saveBtn,
              savingPin && styles.btnDisabled,
              pressed && !savingPin && styles.pressed,
            ]}
          >
            <Text style={styles.saveBtnText}>
              {savingPin ? "Actualizando..." : "Actualizar PIN"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFF4E6" },
  loadingContainer: {
    flex: 1,
    backgroundColor: "#FFF4E6",
    justifyContent: "center",
    alignItems: "center",
  },
  content: { padding: 16, paddingBottom: 36, gap: 14 },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    shadowColor: "#5A3E2B",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFF4E6",
    justifyContent: "center",
    alignItems: "center",
  },
  rowText: { flex: 1 },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#5A3E2B",
  },
  cardHint: {
    marginTop: 3,
    fontSize: 13,
    color: "#7A5C48",
    lineHeight: 18,
  },

  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  showPinBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#FFF4E6",
  },
  showPinText: {
    color: "#4A008B",
    fontWeight: "700",
    fontSize: 13,
  },
  label: {
    color: "#5A3E2B",
    fontWeight: "600",
    fontSize: 13,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#FFF4E6",
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    paddingVertical: 0,
    fontSize: 16,
    fontWeight: "700",
    color: "#5A3E2B",
    includeFontPadding: false,
    marginBottom: 12,
  },
  saveBtn: {
    marginTop: 4,
    backgroundColor: "#4A008B",
    padding: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
});
