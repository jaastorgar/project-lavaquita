import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import AppNavigator from "./src/AppNavigator";
import { AlertProvider } from "./src/components/AlertProvider";
import { initDatabase } from "./src/db/schema";

// Mantiene la imagen de splash (la vaquita) visible mientras carga la app
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState(null);

  useEffect(() => {
    async function prepare() {
      try {
        // expo-insights se inicializa automáticamente a nivel nativo al estar instalado.
        await initDatabase();
        setDbReady(true);
      } catch (err) {
        console.error("Error al iniciar App:", err);
        setDbError(err);
      } finally {
        await SplashScreen.hideAsync().catch(() => {});
      }
    }

    prepare();
  }, []);

  if (dbError) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>¡Ups! Algo salió mal</Text>
          <Text style={styles.errorText}>{String(dbError)}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!dbReady) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AlertProvider>
        <AppNavigator />
      </AlertProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFF4E6",
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#5A3E2B",
    marginBottom: 10,
  },
  errorText: {
    fontSize: 14,
    color: "#D32F2F",
    textAlign: "center",
  },
});