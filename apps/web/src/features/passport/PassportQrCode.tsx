"use client";

import { QrCode } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

interface PassportQrCodeProps {
  deviceId: string;
}

export function PassportQrCode({ deviceId }: PassportQrCodeProps) {
  const fallbackPath = `/passport/${encodeURIComponent(deviceId)}`;
  const [qrState, setQrState] = useState<{
    url: string;
    dataUrl: string | null;
  }>({
    url: fallbackPath,
    dataUrl: null,
  });

  useEffect(() => {
    let cancelled = false;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/passport/${encodeURIComponent(deviceId)}`
        : `/passport/${encodeURIComponent(deviceId)}`;

    QRCode.toDataURL(fullUrl, {
      width: 148,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0B192C",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrState({ url: fullUrl, dataUrl });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState({ url: fullUrl, dataUrl: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center">
      <div className="flex h-[124px] w-[124px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5">
        {qrState.dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrState.dataUrl}
            alt={`QR code linking to device passport ${deviceId}`}
            width={112}
            height={112}
            className="h-full w-full object-contain"
          />
        ) : (
          <QrCode
            className="h-8 w-8 text-slate-400"
            aria-label="Generating QR code"
          />
        )}
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className="text-xs font-semibold text-slate-900">
          Shareable Passport QR Code
        </p>
        <p className="font-mono text-[11px] break-all text-slate-600">
          {qrState.url}
        </p>
        <p className="text-xs leading-relaxed text-slate-600">
          A copied QR code alone is not proof of the physical device.
        </p>
      </div>
    </div>
  );
}
