import React, { useEffect, useRef, useCallback } from "react";
import { Image, Pressable, StyleSheet } from "react-native";

export default function SplashScreen({ navigation }) {
  const timerRef = useRef(null);
  const navigatedRef = useRef(false);

  const goToLogin = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    navigation.replace("Login");
  }, [navigation]);

  useEffect(() => {
    timerRef.current = setTimeout(goToLogin, 3000);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [goToLogin]);

  return (
    <Pressable style={styles.container} onPress={goToLogin}>
      <Image
        source={require("../../assets/images/splash-vaquita.png")}
        style={styles.image}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFF4E6", // Fondo crema suave que definimos
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover", // Ocupa toda la pantalla sin dejar bordes blancos
  },
});