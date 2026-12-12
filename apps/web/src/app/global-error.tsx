"use client";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 p-6 font-sans text-slate-900">
        <div
          role="alert"
          className="w-full max-w-xl rounded-xl border border-red-200 bg-red-50 p-6 shadow-xs"
        >
          <p className="font-mono text-xs font-semibold uppercase text-red-700">
            {error?.name || "ConfigurationError"}
          </p>
          <h1 className="mt-1 text-lg font-bold text-red-950">
            TrueCircuit Configuration Error
          </h1>
          <p className="mt-2 text-sm text-red-900">
            {error?.message || "An unexpected global error occurred."}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-4 rounded-lg bg-red-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-900"
          >
            Retry
          </button>
        </div>
      </body>
    </html>
  );
}
