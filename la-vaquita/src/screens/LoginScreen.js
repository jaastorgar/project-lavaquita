import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { showAlert } from "../components/AlertProvider";
import {
  authenticateWithBiometrics,
  getBiometricCapabilities,
  getStoredPin,
  isBiometricsEnabled,
  isValidPin,
  savePin,
  setBiometricsEnabled,
} from "../utils/security";
import { notifyError, notifySuccess, tapLight } from "../utils/haptics";

function PinDots({ length, maxLength = 6 }) {
  const slots = Array.from({ length: maxLength }, (_, i) => i < length);
  return (
    <View style={styles.dotsRow} accessibilityElementsHidden={true}>
      {slots.map((filled, idx) => (
        <View
          key={idx}
          style={[styles.dot, filled ? styles.dotFilled : styles.dotEmpty]}
        />
      ))}
    </View>
  );
}

export default function LoginScreen({ navigation, onUnlock }) {
  const isOverlayMode = typeof onUnlock === "function";

  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [storedPin, setStoredPin] = useState(null);
  const [isFirstTime, setIsFirstTime] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [biometricInfo, setBiometricInfo] = useState({
    available: false,
    label: "Huella digital",
    iconName: "finger-print",
  });
  const [biometricsActive, setBiometricsActive] = useState(false);
  const [enableBioOnCreate, setEnableBioOnCreate] = useState(true);
  const [biometricBusy, setBiometricBusy] = useState(false);

  const autoPromptedRef = useRef(false);

  const finishUnlock = useCallback(() => {
    notifySuccess();
    if (isOverlayMode) {
      onUnlock();
    } else {
      navigation.replace("Home");
    }
  }, [isOverlayMode, onUnlock, navigation]);

  const handleBiometricAuth = useCallback(async () => {
    if (biometricBusy) return;
    setBiometricBusy(true);
    try {
      const result = await authenticateWithBiometrics("Desbloquea La Vaquita");
      if (result?.success) {
        finishUnlock();
      }
    } finally {
      setBiometricBusy(false);
    }
  }, [biometricBusy, finishUnlock]);

  const loadSecurityState = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [savedPin, bioCap, bioEnabled] = await Promise.all([
        getStoredPin(),
        getBiometricCapabilities(),
        isBiometricsEnabled(),
      ]);

      setBiometricInfo(bioCap);

      if (savedPin) {
        setStoredPin(savedPin);
        setIsFirstTime(false);
        const canUseBio = bioCap.available && bioEnabled;
        setBiometricsActive(canUseBio);

        if (canUseBio && !autoPromptedRef.current) {
          autoPromptedRef.current = true;
          setTimeout(() => {
            authenticateWithBiometrics("Desbloquea La Vaquita").then((res) => {
              if (res?.success) {
                finishUnlock();
              }
            });
          }, 250);
        }
      } else {
        setStoredPin(null);
        setIsFirstTime(true);
        setBiometricsActive(false);
        setEnableBioOnCreate(bioCap.available);
      }
    } catch (err) {
      console.error("Error al leer configuración de seguridad:", err);
      setLoadError(true);
      showAlert("Error", "No se pudo verificar el PIN de seguridad.", undefined, {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [finishUnlock]);

  useEffect(() => {
    loadSecurityState();
  }, [loadSecurityState]);

  function handlePinChange(text) {
    setPin(text.replace(/[^0-9]/g, ""));
  }

  function handleConfirmPinChange(text) {
    setConfirmPin(text.replace(/[^0-9]/g, ""));
  }

  async function handlePress() {
    if (loading || submitting) return;

    if (isFirstTime) {
      if (!isValidPin(pin)) {
        notifyError();
        showAlert(
          "PIN inválido",
          "El PIN debe tener entre 4 y 6 dígitos numéricos.",
          undefined,
          { variant: "warning", icon: "key-outline" }
        );
        return;
      }
      if (pin !== confirmPin) {
        notifyError();
        showAlert(
          "Los PIN no coinciden",
          "Vuelve a ingresar el mismo PIN para confirmarlo.",
          undefined,
          { variant: "warning", icon: "key-outline" }
        );
        setConfirmPin("");
        return;
      }

      setSubmitting(true);
      try {
        await savePin(pin);
        const shouldEnableBio = biometricInfo.available && enableBioOnCreate;
        await setBiometricsEnabled(shouldEnableBio);
        finishUnlock();
      } catch (err) {
        console.error("Error al guardar PIN:", err);
        notifyError();
        showAlert("Error", "No se pudo guardar el PIN. Intenta nuevamente.", undefined, {
          variant: "error",
        });
      } finally {
        setSubmitting(false);
      }
    } else {
      if (!pin) {
        notifyError();
        showAlert("Falta tu PIN", "Ingresa tu PIN para entrar.", undefined, {
          variant: "warning",
          icon: "lock-closed-outline",
        });
        return;
      }

      if (pin === storedPin) {
        finishUnlock();
      } else {
        notifyError();
        showAlert("PIN incorrecto", "El PIN ingresado no coincide. Intenta de nuevo 🐷", undefined, {
          variant: "error",
          icon: "lock-closed-outline",
        });
        setPin("");
      }
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#4A008B" />
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>No se pudo cargar la seguridad</Text>
        <Text style={styles.subtitle}>Ocurrió un problema al consultar tu PIN.</Text>
        <Pressable
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
          onPress={loadSecurityState}
        >
          <Text style={styles.btnText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.title}>
        {isFirstTime
          ? "Crea tu PIN de seguridad"
          : isOverlayMode
          ? "Alcancía bloqueada"
          : "Ingresa tu PIN"}
      </Text>
      <Text style={styles.subtitle}>Para cuidar los ahorros de la vaquita 🐷</Text>

      <View style={styles.inputBox}>
        <View style={styles.eyeSpacer} />
        <TextInput
          style={styles.input}
          value={pin}
          onChangeText={handlePinChange}
          placeholder={isFirstTime ? "4 a 6 dígitos" : "••••"}
          placeholderTextColor="#B69CA8"
          keyboardType="number-pad"
          secureTextEntry={!showPin}
          maxLength={6}
          editable={!submitting}
          cursorColor="#4A008B"
          selectionColor="#7B1FA2"
          textAlign="center"
          textAlignVertical="center"
        />
        <Pressable
          onPress={() => {
            tapLight();
            setShowPin((prev) => !prev);
          }}
          accessibilityRole="button"
          accessibilityLabel={showPin ? "Ocultar PIN" : "Mostrar PIN"}
          style={styles.eyeBtn}
        >
          <Ionicons
            name={showPin ? "eye-off-outline" : "eye-outline"}
            size={22}
            color="#7B1FA2"
          />
        </Pressable>
      </View>

      <PinDots length={pin.length} maxLength={storedPin ? Math.max(4, storedPin.length) : 6} />

      {isFirstTime && (
        <>
          <View style={styles.inputBox}>
            <View style={styles.eyeSpacer} />
            <TextInput
              style={styles.input}
              value={confirmPin}
              onChangeText={handleConfirmPinChange}
              placeholder="Confirma tu PIN"
              placeholderTextColor="#B69CA8"
              keyboardType="number-pad"
              secureTextEntry={!showPin}
              maxLength={6}
              editable={!submitting}
              cursorColor="#4A008B"
              selectionColor="#7B1FA2"
              textAlign="center"
              textAlignVertical="center"
            />
            <View style={styles.eyeSpacer} />
          </View>

          <PinDots length={confirmPin.length} maxLength={6} />

          {biometricInfo.available ? (
            <View style={styles.bioToggleRow}>
              <View style={styles.bioToggleInfo}>
                <Ionicons name={biometricInfo.iconName} size={22} color="#4A008B" />
                <Text style={styles.bioToggleText}>
                  Activar desbloqueo con {biometricInfo.label}
                </Text>
              </View>
              <Switch
                value={enableBioOnCreate}
                onValueChange={(val) => {
                  tapLight();
                  setEnableBioOnCreate(val);
                }}
                trackColor={{ false: "#D8C8BA", true: "#B388EB" }}
                thumbColor={enableBioOnCreate ? "#4A008B" : "#FFF"}
              />
            </View>
          ) : null}
        </>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.btn,
          submitting && styles.btnDisabled,
          pressed && !submitting && styles.pressed,
        ]}
        onPress={handlePress}
        disabled={submitting}
      >
        <Text style={styles.btnText}>
          {submitting
            ? "Guardando..."
            : isFirstTime
            ? "Guardar y Entrar"
            : "Entrar"}
        </Text>
      </Pressable>

      {!isFirstTime && biometricsActive ? (
        <Pressable
          style={({ pressed }) => [
            styles.bioBtn,
            biometricBusy && styles.btnDisabled,
            pressed && !biometricBusy && styles.pressed,
          ]}
          onPress={() => {
            tapLight();
            handleBiometricAuth();
          }}
          disabled={biometricBusy}
        >
          <Ionicons name={biometricInfo.iconName} size={22} color="#4A008B" />
          <Text style={styles.bioBtnText}>Usar {biometricInfo.label}</Text>
        </Pressable>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF4E6", justifyContent: "center", padding: 30 },
  title: { fontSize: 24, fontWeight: "900", color: "#4A008B", textAlign: "center" },
  subtitle: {
    fontSize: 14,
    color: "#5A3E2B",
    textAlign: "center",
    marginBottom: 24,
    marginTop: 5,
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    height: 60,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "#7B1FA2",
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    height: 54,
    paddingVertical: 0,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 6,
    color: "#4A008B",
    includeFontPadding: false,
  },
  eyeBtn: {
    width: 38,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
  },
  eyeSpacer: {
    width: 38,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginBottom: 18,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  dotFilled: {
    backgroundColor: "#4A008B",
    borderColor: "#4A008B",
  },
  dotEmpty: {
    backgroundColor: "transparent",
    borderColor: "#C7A6D9",
  },
  bioToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 16,
    gap: 10,
  },
  bioToggleInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bioToggleText: {
    flex: 1,
    color: "#5A3E2B",
    fontWeight: "700",
    fontSize: 14,
  },
  btn: {
    backgroundColor: "#4A008B",
    padding: 18,
    borderRadius: 15,
    elevation: 3,
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#FFF", textAlign: "center", fontWeight: "800", fontSize: 18 },
  bioBtn: {
    marginTop: 14,
    backgroundColor: "#EFE7DA",
    padding: 15,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  bioBtnText: {
    color: "#4A008B",
    fontWeight: "800",
    fontSize: 16,
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
});
