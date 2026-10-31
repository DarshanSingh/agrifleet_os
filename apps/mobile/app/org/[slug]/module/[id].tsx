import { useLocalSearchParams } from "expo-router";
import { ModuleScreen } from "@/screens/module-screen";

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ModuleScreen id={id} />;
}
