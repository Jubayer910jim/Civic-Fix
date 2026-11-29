import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import CitizenApp from "./src/app/index";

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <CitizenApp />
    </SafeAreaProvider>
  );
}
