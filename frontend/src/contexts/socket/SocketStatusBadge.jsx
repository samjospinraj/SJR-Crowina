"use strict";

export default function SocketStatusBadge({
  role,
  connected,
  connecting,
  error,
}) {
  const status = connected
    ? "Connected"
    : connecting
    ? "Connecting"
    : "Disconnected";

  const tone = connected
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : connecting
    ? "border-amber-200 bg-amber-50 text-amber-700"
    : "border-slate-200 bg-slate-50 text-slate-600";

  return (
    <span
      role="status"
      aria-live="polite"
      title={error || `${role} socket ${status.toLowerCase()}`}
      className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${tone}`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          connected
            ? "bg-emerald-500"
            : connecting
            ? "animate-pulse bg-amber-500"
            : "bg-slate-400"
        }`}
      />
      {role} socket: {status}
    </span>
  );
}
