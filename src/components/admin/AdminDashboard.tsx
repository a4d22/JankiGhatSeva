"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { LogOut, Mail, RefreshCw, Search } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageToggle } from "@/components/Header";
import { LogoMark } from "@/components/LogoMark";
import { BookingCard } from "@/components/admin/BookingCard";
import { EnquiriesPanel } from "@/components/admin/EnquiriesPanel";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { ApiError, getJson, patchJson, postJson } from "@/lib/client-api";
import { settlement, type Booking } from "@/lib/booking";
import type { BookingStatus, ReasonCode } from "@/lib/catalog";
import { addDays, formatRupees, istToday, isValidYmd } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useHistoryView } from "@/lib/history-view";

type Filter = "today" | "tomorrow" | "all" | "date";
type AuthState = "checking" | "login" | "ready";
type View = "bookings" | "enquiries";
const VIEWS: readonly View[] = ["bookings", "enquiries"];

interface ListResponse {
  bookings: Booking[];
  storage: "local" | "dynamodb";
  alerts?: boolean;
}

interface PendingReason {
  mode: "cancel" | "remove";
  booking: Booking;
}

export function AdminDashboard() {
  const { t, tError, lang } = useLanguage();
  const now = useNow();

  const [auth, setAuth] = useState<AuthState>("checking");
  const [view, goView] = useHistoryView<View>("bookings", VIEWS);
  const [filter, setFilter] = useState<Filter>("today");
  // Tapping a counter filters the list to that status. "ADVANCE" means any booking with money received.
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "ADVANCE" | "ALL">("ALL");
  const [customDate, setCustomDate] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [storage, setStorage] = useState<ListResponse["storage"] | null>(null);
  const [alerts, setAlerts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingReason, setPendingReason] = useState<PendingReason | null>(null);
  const [reasonBusy, setReasonBusy] = useState(false);

  const stats = useMemo(() => {
    const count = (status: BookingStatus) => bookings.filter((b) => b.status === status).length;
    return {
      total: bookings.length,
      new: count("NEW_PENDING_CALL"),
      discussing: count("DISCUSSING_WITH_FAMILY"),
      confirmed: count("CONFIRMED_ADVANCE_PAID"),
      completed: count("ARRIVED_COMPLETED"),
      cancelled: count("CANCELLED"),
      advance: bookings.reduce((sum, b) => sum + settlement(b).netPaid, 0),
      advanceCount: bookings.filter((b) => settlement(b).netPaid > 0).length,
    };
  }, [bookings]);

  const visible = useMemo(
    () =>
      bookings.filter((b) =>
        statusFilter === "ALL"
          ? true
          : statusFilter === "ADVANCE"
            ? settlement(b).netPaid > 0
            : b.status === statusFilter,
      ),
    [bookings, statusFilter],
  );

  const today = now ? istToday(now) : null;
  const dateParam =
    filter === "today"
      ? today
      : filter === "tomorrow"
        ? today && addDays(today, 1)
        : filter === "all"
          ? "all"
          : isValidYmd(customDate)
            ? customDate
            : null;

  // Debounce search typing so we don't hit the API on every keystroke.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  // Fetch whenever the filters change or a refresh is requested (including after sign-in).
  // `auth` is deliberately not a dependency: it changes as a result of this fetch.
  useEffect(() => {
    if (!dateParam) return;
    const controller = new AbortController();

    const params = new URLSearchParams({ date: dateParam });
    if (debouncedSearch) params.set("q", debouncedSearch);

    getJson<ListResponse>(`/api/admin/bookings?${params.toString()}`)
      .then((res) => {
        if (controller.signal.aborted) return;
        setBookings(res.bookings);
        setStorage(res.storage);
        setAlerts(Boolean(res.alerts));
        setError(null);
        setAuth("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const code = err instanceof ApiError ? err.code : "generic";
        if (code === "UNAUTHORIZED") {
          setBookings([]);
          setAuth("login");
        } else {
          setError(tError(code));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [dateParam, debouncedSearch, refreshCount, tError]);

  async function signOut() {
    try {
      await postJson("/api/admin/logout", {});
    } finally {
      setBookings([]);
      setAuth("login");
    }
  }

  function refresh() {
    setLoading(true);
    setRefreshCount((n) => n + 1);
  }

  function onUpdated(updated: Booking) {
    setBookings((list) => list.map((b) => (b.bookingId === updated.bookingId ? updated : b)));
  }

  /** Cancel keeps the booking (status CANCELLED). Remove takes it off the list; the log keeps the record. */
  async function submitReason(reason: ReasonCode, note: string) {
    if (!pendingReason) return;
    const { mode, booking } = pendingReason;
    setReasonBusy(true);
    setError(null);
    try {
      if (mode === "cancel") {
        const res = await patchJson<{ booking: Booking }>(`/api/admin/bookings/${encodeURIComponent(booking.bookingId)}`, {
          status: "CANCELLED",
          reason,
          note,
        });
        onUpdated(res.booking);
      } else {
        await postJson(`/api/admin/bookings/${encodeURIComponent(booking.bookingId)}/remove`, { reason, note });
        setBookings((list) => list.filter((b) => b.bookingId !== booking.bookingId));
        setNotice(t("admin.deleted"));
        window.setTimeout(() => setNotice(null), 3000);
      }
      setPendingReason(null);
    } catch (err) {
      setError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setReasonBusy(false);
    }
  }

  if (auth === "checking") {
    return (
      <Shell>
        <p className="py-16 text-center text-sm text-muted">{t("admin.loading")}</p>
      </Shell>
    );
  }

  if (auth === "login") {
    return (
      <Shell>
        <LoginForm onSuccess={refresh} />
      </Shell>
    );
  }

  return (
    <Shell>
      {pendingReason && (
        <ReasonDialog
          key={`${pendingReason.mode}-${pendingReason.booking.bookingId}`}
          open
          mode={pendingReason.mode}
          bookingId={pendingReason.booking.bookingId}
          bookerName={pendingReason.booking.bookerName}
          busy={reasonBusy}
          onConfirm={submitReason}
          onCancel={() => setPendingReason(null)}
        />
      )}

      {/* Tabs */}
      <div role="tablist" className="flex rounded-xl bg-stone-100 p-1">
        {(
          [
            ["bookings", t("admin.tab.bookings")],
            ["enquiries", t("admin.tab.enquiries")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={view === value}
            onClick={() => goView(value)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
              view === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "enquiries" ? (
        <EnquiriesPanel onError={setError} />
      ) : (
        <>
          {/* Stats */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t("admin.title")}>
            <Stat label={t("admin.stat.total")} value={String(stats.total)} active={statusFilter === "ALL"} onClick={() => setStatusFilter("ALL")} />
            <Stat label={t("admin.stat.new")} value={String(stats.new)} tone="amber" active={statusFilter === "NEW_PENDING_CALL"} onClick={() => setStatusFilter("NEW_PENDING_CALL")} />
            <Stat label={t("admin.stat.discussing")} value={String(stats.discussing)} tone="sky" active={statusFilter === "DISCUSSING_WITH_FAMILY"} onClick={() => setStatusFilter("DISCUSSING_WITH_FAMILY")} />
            <Stat label={t("admin.stat.confirmed")} value={String(stats.confirmed)} tone="green" active={statusFilter === "CONFIRMED_ADVANCE_PAID"} onClick={() => setStatusFilter("CONFIRMED_ADVANCE_PAID")} />
            <Stat label={t("admin.stat.advance")} value={formatRupees(stats.advance, lang)} hint={String(stats.advanceCount)} active={statusFilter === "ADVANCE"} onClick={() => setStatusFilter("ADVANCE")} />
            <Stat label={t("admin.stat.completed")} value={String(stats.completed)} tone="stone" active={statusFilter === "ARRIVED_COMPLETED"} onClick={() => setStatusFilter("ARRIVED_COMPLETED")} />
            <Stat label={t("admin.stat.cancelled")} value={String(stats.cancelled)} tone="red" active={statusFilter === "CANCELLED"} onClick={() => setStatusFilter("CANCELLED")} />
          </section>
          <p className="-mt-2 px-1 text-[11px] text-muted">{t("admin.stat.hint")}</p>

          <p
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              alerts ? "border-green-200 bg-green-50 text-green-800" : "border-line-soft bg-white text-muted"
            }`}
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            {t(alerts ? "admin.alertsOn" : "admin.alertsOff")}
          </p>

          {storage === "local" && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              {t("admin.localStore")}
            </p>
          )}

          {/* Filters */}
          <section className="card flex flex-col gap-3 p-3">
            <div role="group" aria-label={t("admin.filter.all")} className="flex rounded-xl bg-stone-100 p-1">
              {(
                [
                  ["today", t("admin.filter.today")],
                  ["tomorrow", t("admin.filter.tomorrow")],
                  ["all", t("admin.filter.all")],
                  ["date", t("admin.filter.date")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`flex-1 rounded-lg px-2 py-2 text-sm font-medium transition-all ${
                    filter === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filter === "date" && (
              <input
                type="date"
                aria-label={t("admin.filter.date")}
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="field"
              />
            )}

            <div className="flex gap-2">
              <label className="relative flex-1">
                <span className="sr-only">{t("admin.search")}</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("admin.search")}
                  className="field pl-10"
                />
              </label>
              <button type="button" onClick={refresh} aria-label={t("admin.refresh")} className="btn btn-secondary w-12 shrink-0 px-0">
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              </button>
            </div>
          </section>

          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-medium text-muted">{t("admin.count", { n: visible.length })}</p>
            <button type="button" onClick={signOut} className="btn btn-secondary min-h-9 px-3 text-xs">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {t("admin.signOut")}
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {!loading && visible.length === 0 && (
              <p className="card px-6 py-12 text-center text-sm text-muted">{t("admin.empty")}</p>
            )}
            {visible.map((b) => (
              <BookingCard
                key={b.bookingId}
                booking={b}
                onUpdated={onUpdated}
                onError={setError}
                onRequestCancel={(booking) => setPendingReason({ mode: "cancel", booking })}
                onRequestRemove={(booking) => setPendingReason({ mode: "remove", booking })}
              />
            ))}
          </div>
        </>
      )}

      {view === "enquiries" && (
        <div className="flex justify-end">
          <button type="button" onClick={signOut} className="btn btn-secondary min-h-9 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {t("admin.signOut")}
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {notice}
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line-soft bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-ink">{t("admin.title")}</h1>
              <p className="truncate text-xs text-muted">{t("admin.subtitle")}</p>
            </div>
          </div>
          <LanguageToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">{children}</main>
    </div>
  );
}

/** A counter that also filters the list when tapped. The active counter is outlined. */
function Stat({
  label,
  value,
  hint,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "amber" | "green" | "sky" | "stone" | "red";
  active: boolean;
  onClick: () => void;
}) {
  const dot =
    tone === "amber" ? "bg-amber-400" : tone === "green" ? "bg-green-600" : tone === "sky" ? "bg-sky-500" : tone === "red" ? "bg-red-500" : "bg-stone-400";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`card p-4 text-left transition-all ${active ? "ring-2 ring-brand" : "hover:border-line"}`}
    >
      <p className="flex items-center gap-2 text-xs font-medium text-muted">
        <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        {label}
      </p>
      <p className="mt-2 text-xl font-semibold tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </button>
  );
}

function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const { t, tError } = useLanguage();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/admin/login", { password });
      setPassword("");
      onSuccess();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "generic";
      setError(code === "UNAUTHORIZED" ? t("admin.wrongPassword") : tError(code));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 pt-10">
      <LogoMark className="h-16 w-16" />
      <form onSubmit={handleSubmit} className="card flex w-full flex-col gap-4 p-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">{t("admin.title")}</h1>
          <p className="text-xs text-muted">{t("admin.subtitle")}</p>
        </div>

        <label htmlFor="admin-password" className="text-xs font-medium text-muted">
          {t("admin.password")}
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
          required
        />

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy || !password} className="btn btn-primary w-full">
          {busy ? t("admin.signingIn") : t("admin.signIn")}
        </button>
      </form>
    </div>
  );
}
