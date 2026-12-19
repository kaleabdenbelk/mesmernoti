import { env } from "@mesmernoti/env/web";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  component: HomeComponent,
});

function HomeComponent() {
  const [healthCheck, setHealthCheck] = useState({ isLoading: true, data: false });
  useEffect(() => {
    let active = true;
    fetch(`${env.VITE_SERVER_URL ?? ""}/api/v1/health`)
      .then((response) => {
        if (active) setHealthCheck({ isLoading: false, data: response.ok });
      })
      .catch(() => {
        if (active) setHealthCheck({ isLoading: false, data: false });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">mesmernoti</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          TanStack Router and hono, postgres through drizzle, Better Auth.
        </p>
      </header>

      <section className="rounded-lg border p-4">
        <h2 className="mb-3 font-medium">Tasks</h2>
        <p className="text-sm text-muted-foreground">
          This stack has no database-backed task API yet. Replace this panel with your first
          feature.
        </p>
      </section>

      <footer className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
        <span
          className={`h-2 w-2 rounded-full ${healthCheck.data ? "bg-green-500" : "bg-red-500"}`}
        />
        <span>
          {healthCheck.isLoading
            ? "Checking API..."
            : healthCheck.data
              ? "API connected"
              : "API disconnected"}
        </span>
      </footer>
    </div>
  );
}
