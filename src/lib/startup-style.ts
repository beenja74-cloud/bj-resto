import { desdeFila, MARCA_DEFECTO, type Marca } from "@/lib/marca";
import type { Skin } from "@/lib/use-skin";

export interface StartupStyle {
  marca: Marca;
  skin: Skin;
  modo: "light" | "dark";
}

export function resolveStartupStyle(
  global: Record<string, unknown> | null,
  local: Record<string, unknown> | null,
): StartupStyle {
  const isSkin = (value: unknown): value is Skin =>
    value === "neobrutal" || value === "glass" || value === "spatial" || value === "skeuo-tech";
  return {
    marca: global ? desdeFila(global) : MARCA_DEFECTO,
    skin: isSkin(global?.["app_skin"])
      ? global["app_skin"]
      : isSkin(local?.["app_skin"])
        ? local["app_skin"]
        : "neobrutal",
    modo: global?.["modo"] === "dark" ? "dark" : "light",
  };
}
