"use client";

import { Button, LinkButton } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";

export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const isNotIntegrated =
    error.name === "NotIntegratedError" ||
    error.message.includes("Real adapter not integrated yet");

  return (
    <div className="mx-auto max-w-2xl py-8">
      <ErrorState
        title={
          isNotIntegrated
            ? "Service Connection Unavailable"
            : "Application Error"
        }
        code={error.name || "Error"}
        message={
          error.message ||
          "An unexpected error occurred while loading this TrueCircuit view."
        }
        action={
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" onClick={() => retry()}>
              Retry
            </Button>
            <LinkButton href="/" variant="outline" size="sm">
              Return to Overview
            </LinkButton>
          </div>
        }
      />
    </div>
  );
}
