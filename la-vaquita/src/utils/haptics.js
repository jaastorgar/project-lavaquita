import * as Haptics from "expo-haptics";

export async function tapLight() {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Sin soporte háptico en este dispositivo/plataforma
  }
}

export async function tapMedium() {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Sin soporte háptico en este dispositivo/plataforma
  }
}

export async function notifySuccess() {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Sin soporte háptico en este dispositivo/plataforma
  }
}

export async function notifyError() {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    // Sin soporte háptico en este dispositivo/plataforma
  }
}

export async function notifyWarning() {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Sin soporte háptico en este dispositivo/plataforma
  }
}
