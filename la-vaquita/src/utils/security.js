import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import * as SecureStore from "expo-secure-store";

export const PIN_KEY = "user_pin";
export const BIOMETRICS_ENABLED_KEY = "biometrics_enabled";
export const AUTO_LOCK_ENABLED_KEY = "auto_lock_enabled";
export const PIN_REGEX = /^\d{4,6}$/;
export const AUTO_LOCK_GRACE_MS = 3000;

function getLocalAuthModule() {
  try {
    const native = requireOptionalNativeModule("ExpoLocalAuthentication");
    if (!native) return null;
    return require("expo-local-authentication");
  } catch {
    return null;
  }
}

export function isValidPin(pin) {
  return PIN_REGEX.test(String(pin ?? ""));
}

export async function getStoredPin() {
  return await SecureStore.getItemAsync(PIN_KEY);
}

export async function savePin(pin) {
  await SecureStore.setItemAsync(PIN_KEY, pin);
}

export async function isBiometricsEnabled() {
  const val = await SecureStore.getItemAsync(BIOMETRICS_ENABLED_KEY);
  return val === "true";
}

export async function setBiometricsEnabled(enabled) {
  await SecureStore.setItemAsync(BIOMETRICS_ENABLED_KEY, enabled ? "true" : "false");
}

export async function isAutoLockEnabled() {
  const val = await SecureStore.getItemAsync(AUTO_LOCK_ENABLED_KEY);
  // Activado por defecto para proteger los ahorros al volver desde segundo plano
  return val !== "false";
}

export async function setAutoLockEnabled(enabled) {
  await SecureStore.setItemAsync(AUTO_LOCK_ENABLED_KEY, enabled ? "true" : "false");
}

export async function getBiometricCapabilities() {
  const LocalAuthentication = getLocalAuthModule();
  if (!LocalAuthentication) {
    return {
      available: false,
      nativeMissing: true,
      hasHardware: false,
      isEnrolled: false,
      label: "Huella digital",
      iconName: "finger-print",
    };
  }

  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = hasHardware ? await LocalAuthentication.isEnrolledAsync() : false;
    const types = hasHardware
      ? await LocalAuthentication.supportedAuthenticationTypesAsync()
      : [];

    const hasFingerprint = types.includes(
      LocalAuthentication.AuthenticationType.FINGERPRINT
    );
    const hasFace = types.includes(
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
    );

    let label = "Huella digital";
    let iconName = "finger-print";

    if (hasFingerprint) {
      label = "Huella digital";
      iconName = "finger-print";
    } else if (hasFace) {
      label = Platform.OS === "ios" ? "Face ID" : "Reconocimiento facial";
      iconName = "scan-outline";
    }

    return {
      available: hasHardware && isEnrolled,
      nativeMissing: false,
      hasHardware,
      isEnrolled,
      label,
      iconName,
    };
  } catch (err) {
    console.error("Error consultando biometría:", err);
    return {
      available: false,
      nativeMissing: false,
      hasHardware: false,
      isEnrolled: false,
      label: "Huella digital",
      iconName: "finger-print",
    };
  }
}

export async function authenticateWithBiometrics(
  promptMessage = "Desbloquea La Vaquita"
) {
  const LocalAuthentication = getLocalAuthModule();
  if (!LocalAuthentication) {
    return { success: false, error: "native_module_missing" };
  }

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Usar PIN",
      fallbackLabel: "Usar PIN",
      disableDeviceFallback: false,
    });
    return result;
  } catch (err) {
    console.error("Error en autenticación biométrica:", err);
    return { success: false, error: String(err) };
  }
}
