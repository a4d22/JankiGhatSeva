"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { getJson, postJson, ApiError } from "@/lib/client-api";
import { formatRupees } from "@/lib/time";
import { parseChanges } from "@/lib/booking";
import { ChangeList } from "@/components/booking/ServiceLine";
import type { DictKey } from "@/lib/i18n";

interface HistoryEvent {
  at: string;
  type: string;
  actor: "system" | "coordinator" | "family";
  data: Record<string, string | number | boolean | null>;
}

interface Props {
  bookingId: string;
  onError: (message: string | null) => void;
}

const LABEL = "text-[11px] font-medium uppercase tracking-wide text-muted";

/** Describes one logged event in words. Coordinator notes are never logged, so they never appear here. */
type Translate = (key: DictKey, vars?: Record<string, string | number>) => string;

function describe(e: HistoryEvent, t: Translate, lang: "en" | "hi"): string {
  const d = e.data;
  const money = (v: unknown) => formatRupees(Number(v ?? 0), lang);
  const text = (v: unknown) => (typeof v === "string" && v ? ` · ${v}` : "");
  switch (e.type) {
    case "PAYMENT":
    case "BOOKING_FEE":
    case "PAYMENT_ADJUSTED":
      return `${money(d.amount)}${text(d.note)}`;
    case "REFUND":
      return `${money(d.amount)} · ${String(d.refundType ?? "")} · ${t("admin.refund.reference")}: ${String(d.reference ?? "")}${text(d.note)}`;
    case "ESTIMATE_REVISED":
      return `${money(d.from)} → ${money(d.to)}${text(d.note)}`;
    case "SERVICE_REQUESTED":
    case "SERVICE_ADDED":
    case "SERVICE_UPDATED":
      return `${t(`svc.kind.${String(d.kind)}` as DictKey)} · ${String(d.headcount ?? "")} ${t("svc.people")}`;
    case "SERVICE_REMOVED":
    case "SERVICE_CONFIRMED":
    case "SERVICE_DECLINED":
      return t(`svc.kind.${String(d.kind)}` as DictKey);
    case "OTHER_NEEDS_UPDATED":
      return `${t(`needs.status.${String(d.status)}` as DictKey)}${text(d.update)}${d.requestText ? `\n${t("hist.requestChanged" as DictKey)}: ${String(d.requestText)}` : ""}`;
    case "FAMILY_COMMENT":
    case "COORDINATOR_REPLY":
      return String(d.text ?? "");
    case "CANCELLED":
    case "REMOVED":
      return `${String(d.reason ?? "")}${text(d.note)}`;
    case "STATUS":
      return d.statusFrom
        ? `${t(`status.${String(d.statusFrom)}` as DictKey)} → ${t(`status.${String(d.status)}` as DictKey)}`
        : t(`status.${String(d.status)}` as DictKey);
    default:
      return "";
  }
}

/** The booking's log (every change, payment, refund, service edit and message) and the coordinator's replies. */
export function MessagesPanel({ bookingId, onError }: Props) {
  const { t, tError, lang } = useLanguage();
  const [events, setEvents] = useState<HistoryEvent[] | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  async function load() {
    try {
      const res = await getJson<{ events: HistoryEvent[] }>(`/api/admin/bookings/${encodeURIComponent(bookingId)}/history`);
      setEvents(res.events);
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    }
  }

  useEffect(() => {
    let cancelled = false;
    getJson<{ events: HistoryEvent[] }>(`/api/admin/bookings/${encodeURIComponent(bookingId)}/history`)
      .then((res) => {
        if (!cancelled) setEvents(res.events);
      })
      .catch((err: unknown) => {
        if (!cancelled) onError(tError(err instanceof ApiError ? err.code : "generic"));
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, onError, tError]);

  async function send() {
    setSending(true);
    onError(null);
    try {
      await postJson(`/api/admin/bookings/${encodeURIComponent(bookingId)}/reply`, { text: reply.trim() });
      setReply("");
      await load();
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border border-line-soft p-3.5">
        <p className={LABEL}>{t("admin.reply.title")}</p>
        <textarea rows={2} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} className="field min-h-16 resize-y py-2 text-sm" aria-label={t("admin.reply.title")} />
        <p className="text-[11px] text-muted">{t("admin.reply.hint")}</p>
        <button type="button" disabled={sending || reply.trim().length === 0} onClick={send} className="btn btn-primary min-h-10 text-xs">
          {t("admin.reply.send")}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <p className={LABEL}>{t("admin.history.title")}</p>
        {events === null ? (
          <p className="text-xs text-muted">{t("track.checking")}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {[...events].reverse().map((e, i) => (
              <li key={`${e.at}-${i}`} className={`rounded-lg px-3 py-2 text-xs ${e.type === "FAMILY_COMMENT" ? "bg-amber-50" : e.type === "COORDINATOR_REPLY" ? "bg-sky-50" : "bg-stone-50"}`}>
                <p className="font-medium text-ink">
                  {t(`hist.${e.type}` as DictKey)} <span className="font-normal text-muted">· {t(`hist.actor.${e.actor}` as DictKey)}</span>
                </p>
                <p className="whitespace-pre-line text-ink">{describe(e, t, lang)}</p>
                {e.type === "SERVICE_UPDATED" && parseChanges(e.data.changes).length > 0 && (
                  <ChangeList changes={parseChanges(e.data.changes)} />
                )}
                <p className="text-[11px] text-muted">
                  {new Date(e.at).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
