import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/use-theme";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle, mounted } = useTheme();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className={[
        "inline-flex shrink-0 items-center justify-center",
        "rounded-lg border-2 border-ink bg-card p-1.5",
        "text-ink transition-colors hover:bg-ink/5",
        className,
      ].join(" ")}
    >
      {mounted ? (
        theme === "dark" ? (
          <Moon className="size-4" />
        ) : (
          <Sun className="size-4" />
        )
      ) : (
        <span className="size-4" />
      )}
    </button>
  );
}
