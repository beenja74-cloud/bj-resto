import { createContext, useContext } from "react";
import type { StartupStyle } from "@/lib/startup-style";

export const StartupStyleContext = createContext<StartupStyle | null>(null);
export const useStartupStyle = () => useContext(StartupStyleContext);
