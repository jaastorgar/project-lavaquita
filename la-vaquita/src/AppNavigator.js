import React, { useEffect, useRef, useState } from "react";
import { AppState, BackHandler, StyleSheet, View } from "react-native";
import {
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SplashScreen from "./screens/SplashScreen";
import LoginScreen from "./screens/LoginScreen";
import HomeScreen from "./screens/HomeScreen";
import AddCoinScreen from "./screens/AddCoinScreen";
import DepositScreen from "./screens/DepositScreen";
import HistoryScreen from "./screens/HistoryScreen";
import YearAnalysisScreen from "./screens/YearAnalysisScreen";
import SettingsScreen from "./screens/SettingsScreen";
import {
  AUTO_LOCK_GRACE_MS,
  getStoredPin,
  isAutoLockEnabled,
} from "./utils/security";

const Stack = createNativeStackNavigator();

const PUBLIC_ROUTES = new Set(["Splash", "Login"]);

export default function AppNavigator() {
  const navigationRef = useNavigationContainerRef();
  const currentRouteRef = useRef("Splash");
  const appStateRef = useRef(AppState.currentState);
  const backgroundedAtRef = useRef(null);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", async (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === "background") {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (prevState === "background" && nextState === "active") {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;

        const routeName = currentRouteRef.current;
        if (!routeName || PUBLIC_ROUTES.has(routeName)) return;

        const elapsed = bgAt ? Date.now() - bgAt : 0;
        if (elapsed < AUTO_LOCK_GRACE_MS) return;

        try {
          const [autoLockOn, savedPin] = await Promise.all([
            isAutoLockEnabled(),
            getStoredPin(),
          ]);

          if (autoLockOn && savedPin) {
            setIsLocked(true);
          }
        } catch (err) {
          console.error("Error evaluando bloqueo automático:", err);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!isLocked) return;
    const backSub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => backSub.remove();
  }, [isLocked]);

  function syncCurrentRoute() {
    const route = navigationRef.getCurrentRoute();
    if (route?.name) {
      currentRouteRef.current = route.name;
    }
  }

  return (
    <>
      <NavigationContainer
        ref={navigationRef}
        onReady={syncCurrentRoute}
        onStateChange={syncCurrentRoute}
      >
        <Stack.Navigator
          initialRouteName="Splash"
          screenOptions={{
            headerStyle: { backgroundColor: "#FFF4E6" },
            headerTintColor: "#5A3E2B",
            headerTitleStyle: { fontWeight: "800", color: "#5A3E2B" },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: "#FFF4E6" },
          }}
        >
          <Stack.Screen
            name="Splash"
            component={SplashScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Home"
            component={HomeScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="AddCoin"
            component={AddCoinScreen}
            options={{ title: "Registrar monedas" }}
          />
          <Stack.Screen
            name="Deposit"
            component={DepositScreen}
            options={{ title: "Registrar depósito" }}
          />
          <Stack.Screen
            name="History"
            component={HistoryScreen}
            options={{ title: "Historial" }}
          />
          <Stack.Screen
            name="YearAnalysis"
            component={YearAnalysisScreen}
            options={{ title: "Análisis anual" }}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ title: "Seguridad y ajustes" }}
          />
        </Stack.Navigator>
      </NavigationContainer>

      {isLocked ? (
        <View style={styles.lockOverlay}>
          <LoginScreen onUnlock={() => setIsLocked(false)} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 999,
  },
});
