"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { REASON_CODES, type ReasonCode } from "@/lib/catalog";
import { useOverlayBack } from "@/lib/overlay-back";

export type ReasonMode = "cancel" | "remove";

interface Props {
  open: boolean;
  mode: ReasonMode;
  bookingId: string;
  bookerName: string;
  busy: boolean;
  onConfirm: (reason: ReasonCode, note: string) => void;
  onCancel: () => void;
}

const MAX_NOTE = 500;

/** Asks for a fixed reason (and a note for "Other") before a booking is cancelled or removed. */
export function ReasonDialog({ open, mode, bookingId, bookerName, busy, onConfirm, onCancel }: Props) {
  const { t } = useLanguage();
  const [reason, setReason] = useState<ReasonCode | "">("");
  const [note, setNote] = useState("");
  // Device Back closes this dialog instead of leaving the app.
  useOverlayBack(open, onCancel);

  // The parent mounts this dialog fresh each time, so the fields always start empty.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const needsNote = reason === "OTHER";
  const canConfirm = reason !== "" && (!needsNote || note.trim().length > 0) && !busy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="reason-title" className="card max-h-[90vh] w-full max-w-md overflow-y-auto p-6 shadow-xl">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-danger">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 id="reason-title" className="mt-4 text-lg font-semibold tracking-tight text-ink">
          {t(mode === "cancel" ? "reason.title.cancel" : "reason.title.remove")}
        </h2>
        <p className="mt-1 text-sm text-muted">
          <span className="font-mono">{bookingId}</span> · {bookerName}
        </p>

        <fieldset className="mt-5 flex flex-col gap-2" disabled={busy}>
          <legend className="mb-2 text-xs font-medium text-muted">{t("reason.pick")} *</legend>
          {REASON_CODES.map((code) => (
            <label
              key={code}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-all ${
                reason === code ? "border-brand bg-brand-soft/50 text-ink" : "border-line-soft bg-white text-ink hover:border-line"
              }`}
            >
              <input
                type="radio"
                name="reason"
                value={code}
                checked={reason === code}
                onChange={() => setReason(code)}
                className="h-4 w-4 accent-[#B45309]"
              />
              {t(`reason.${code}`)}
            </label>
          ))}
        </fieldset>

        <label className="mt-4 flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">{needsNote ? t("reason.noteRequired") : t("reason.note")}</span>
          <textarea
            rows={2}
            maxLength={MAX_NOTE}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            className="field min-h-11 resize-y py-2.5"
          />
        </label>

        <p className="mt-3 text-[11px] leading-relaxed text-muted">{t("reason.logNote")}</p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="btn btn-secondary">
            {t("admin.cancel")}
          </button>
          <button
            type="button"
            onClick={() => reason && onConfirm(reason, note.trim())}
            disabled={!canConfirm}
            className="btn bg-danger text-white hover:bg-red-800 disabled:opacity-50"
          >
            {busy ? t("admin.deleting") : t(mode === "cancel" ? "reason.confirmCancel" : "reason.confirmRemove")}
          </button>
        </div>
      </div>
    </div>
  );
}
