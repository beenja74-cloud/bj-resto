import { Link } from "@tanstack/react-router";
import { Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

export function EntryAccessLink() {
  const { session, loading } = useAuth();
  return (
    <Button
      asChild
      variant="outline"
      className="min-h-10 border-2 border-ink bg-card text-ink text-xs"
    >
      <Link to="/entrar">
        <Store aria-hidden />
        <span className="entry-access-label">
          {loading ? "Entrar a mi local" : session ? "Mi sesión" : "Entrar a mi local"}
        </span>
      </Link>
    </Button>
  );
}
