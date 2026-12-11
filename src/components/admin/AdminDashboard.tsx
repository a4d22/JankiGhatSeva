"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LogOut, RefreshCw, Search } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageToggle } from "@/components/Header";
import { BookingCard } from "@/components/admin/BookingCard";
import { ApiError, getJson, postJson } from "@/lib/client-api";
import type { Booking } from "@/lib/booking";
import { addDays, formatYmd, istToday, isValidYmd } from "@/lib/time";
import { useNow } from "@/lib/use-now";

type Filter = "today" | "tomorrow" | "all" | "date";
type AuthState = "checking" | "login" | "ready";

interface ListResponse {
  bookings: Booking[];
  storage: "local" | "dynamodb";
}

export function AdminDashboard() {
  const { t, tError } = useLanguage();
  const now = useNow();

  const [auth, setAuth] = useState<AuthState>("checking");
  const [filter, setFilter] = useState<Filter>("today");
  const [customDate, setCustomDate] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [storage, setStorage] = useState<ListResponse["storage"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  if (auth === "checking") {
    return (
      <Shell>
        <p className="py-16 text-center text-muted">{t("admin.loading")}</p>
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

  const chip = (active: boolean) =>
    `min-h-12 flex-1 rounded-xl border-2 px-3 text-base font-bold transition-colors ${
      active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"
    }`;

  return (
    <Shell>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{t("admin.title")}</h1>
          <p className="text-sm text-muted">{t("admin.subtitle")}</p>
        </div>
        <LanguageToggle />
      </div>

      {storage === "local" && (
        <p className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-900">{t("admin.localStore")}</p>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-4 gap-2">
          <button type="button" className={chip(filter === "today")} onClick={() => setFilter("today")}>
            {t("admin.filter.today")}
          </button>
          <button type="button" className={chip(filter === "tomorrow")} onClick={() => setFilter("tomorrow")}>
            {t("admin.filter.tomorrow")}
          </button>
          <button type="button" className={chip(filter === "all")} onClick={() => setFilter("all")}>
            {t("admin.filter.all")}
          </button>
          <button type="button" className={chip(filter === "date")} onClick={() => setFilter("date")}>
            {t("admin.filter.date")}
          </button>
        </div>

        {filter === "date" && (
          <input
            type="date"
            aria-label={t("admin.filter.date")}
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="min-h-14 w-full rounded-xl border-2 border-line bg-white px-4 text-lg"
          />
        )}

        {dateParam && dateParam !== "all" && (
          <p className="text-sm font-semibold text-muted">{formatYmd(dateParam, "en")}</p>
        )}

        <div className="flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">{t("admin.search")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("admin.search")}
              className="min-h-14 w-full rounded-xl border-2 border-line bg-white pl-11 pr-4 text-base focus:border-brand focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={refresh}
            aria-label={t("admin.refresh")}
            className="flex min-h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-white text-ink"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 font-medium text-red-800">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-muted">{t("admin.count", { n: bookings.length })}</p>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t("admin.signOut")}
        </button>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-4">
        {!loading && bookings.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line bg-white p-8 text-center text-muted">
            {t("admin.empty")}
          </p>
        )}
        {bookings.map((b) => (
          <BookingCard key={b.bookingId} booking={b} onUpdated={onUpdated} onError={setError} />
        ))}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-6">{children}</main>
    </div>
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{t("admin.title")}</h1>
          <p className="text-sm text-muted">{t("admin.subtitle")}</p>
        </div>
        <LanguageToggle />
      </div>

      <label htmlFor="admin-password" className="text-sm font-semibold text-muted">
        {t("admin.password")}
      </label>
      <input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="min-h-14 w-full rounded-xl border-2 border-line px-4 text-lg focus:border-brand focus:outline-none"
        required
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !password}
        className="min-h-14 rounded-xl bg-brand text-lg font-bold text-white disabled:bg-stone-300 disabled:text-stone-600"
      >
        {busy ? t("admin.signingIn") : t("admin.signIn")}
      </button>
    </form>
  );
}
