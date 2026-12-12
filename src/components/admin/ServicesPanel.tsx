"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { ServiceLine } from "@/components/booking/ServiceLine";
import { useCoordinatorAction } from "@/components/admin/use-coordinator-action";
import { OTHER_NEEDS_STATUSES, SERVICE_KINDS, SERVICE_PATHS, TRANSPORT_MODES, type OtherNeedsStatus, type ServiceKind, type TransportMode } from "@/lib/catalog";
import { deleteJson, patchJson, postJson } from "@/lib/client-api";
import type { Booking, ServiceRequest } from "@/lib/booking";

interface Props {
  booking: Booking;
  onUpdated: (booking: Booking) => void;
  onError: (message: string | null) => void;
}

const LABEL = "text-[11px] font-medium uppercase tracking-wide text-muted";
const FIELD = "field min-h-10 text-sm";

interface Draft {
  headcount: string;
  days: string;
  mode: TransportMode | "";
  pickupPoint: string;
  dropPoint: string;
  preferredTime: string;
}

function draftFrom(s: ServiceRequest): Draft {
  return {
    headcount: String(s.headcount),
    days: s.days ? String(s.days) : "",
    mode: s.transportMode ?? "",
    pickupPoint: s.pickupPoint,
    dropPoint: s.dropPoint,
    preferredTime: s.preferredTime,
  };
}

/** The payload the server expects for one service, from a draft. */
function bodyFrom(kind: ServiceKind, d: Draft) {
  return {
    headcount: Number(d.headcount),
    ...(kind === "FULL_STAY" ? { days: Number(d.days) } : {}),
    ...(kind === "TRANSPORT" ? { mode: d.mode, pickupPoint: d.pickupPoint.trim(), dropPoint: d.dropPoint.trim(), preferredTime: d.preferredTime.trim() } : {}),
  };
}

function DraftFields({ kind, draft, onChange }: { kind: ServiceKind; draft: Draft; onChange: (d: Draft) => void }) {
  const { t } = useLanguage();
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex flex-col gap-1">
        <span className={LABEL}>{t("svc.headcount")}</span>
        <input type="number" min={1} value={draft.headcount} onChange={(e) => set({ headcount: e.target.value })} className={FIELD} />
      </label>
      {kind === "FULL_STAY" && (
        <label className="flex flex-col gap-1">
          <span className={LABEL}>{t("svc.days")}</span>
          <input type="number" min={1} value={draft.days} onChange={(e) => set({ days: e.target.value })} className={FIELD} />
        </label>
      )}
      {kind === "TRANSPORT" && (
        <>
          <label className="col-span-2 flex flex-col gap-1">
            <span className={LABEL}>{t("svc.transport.mode")}</span>
            <select value={draft.mode} onChange={(e) => set({ mode: e.target.value as TransportMode | "" })} className={FIELD}>
              <option value="">—</option>
              {TRANSPORT_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`svc.mode.${m}`)}
                </option>
              ))}
            </select>
          </label>
          {(draft.mode === "PICKUP" || draft.mode === "BOTH") && (
            <label className="col-span-2 flex flex-col gap-1">
              <span className={LABEL}>{t("svc.pickupPoint")}</span>
              <input type="text" value={draft.pickupPoint} onChange={(e) => set({ pickupPoint: e.target.value })} className={FIELD} />
            </label>
          )}
          {(draft.mode === "DROP" || draft.mode === "BOTH") && (
            <label className="col-span-2 flex flex-col gap-1">
              <span className={LABEL}>{t("svc.dropPoint")}</span>
              <input type="text" value={draft.dropPoint} onChange={(e) => set({ dropPoint: e.target.value })} className={FIELD} />
            </label>
          )}
          <label className="col-span-2 flex flex-col gap-1">
            <span className={LABEL}>{t("svc.time")}</span>
            <input type="text" value={draft.preferredTime} onChange={(e) => set({ preferredTime: e.target.value })} className={FIELD} />
          </label>
        </>
      )}
    </div>
  );
}

/** One service request: confirm or decline, edit its details, or remove it. Nothing is priced here. */
function ServiceItem({ service, booking, onUpdated, onError }: { service: ServiceRequest } & Props) {
  const { t } = useLanguage();
  const { busy, run } = useCoordinatorAction(onUpdated, onError);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(draftFrom(service));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const path = `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}/services/${SERVICE_PATHS[service.kind]}`;

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-line-soft p-3.5">
      <ServiceLine service={service} showStatus />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy || service.status === "CONFIRMED"} onClick={() => run(() => postJson(path, { status: "CONFIRMED" }))} className="btn btn-secondary min-h-9 text-xs">
          {t("admin.services.confirm")}
        </button>
        <button type="button" disabled={busy || service.status === "DECLINED"} onClick={() => run(() => postJson(path, { status: "DECLINED" }))} className="btn btn-secondary min-h-9 text-xs">
          {t("admin.services.decline")}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2 rounded-lg bg-stone-50 p-3">
          <DraftFields kind={service.kind} draft={draft} onChange={setDraft} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} className="btn btn-secondary min-h-9 flex-1 text-xs">
              {t("admin.cancel")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => patchJson(path, bodyFrom(service.kind, draft)), () => setEditing(false))}
              className="btn btn-primary min-h-9 flex-1 text-xs"
            >
              {t("admin.services.save")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => { setDraft(draftFrom(service)); setEditing(true); }} className="btn btn-secondary min-h-9 flex-1 text-xs">
            {t("admin.services.edit")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => (confirmRemove ? run(() => deleteJson(path)) : setConfirmRemove(true))}
            className="btn btn-danger min-h-9 flex-1 text-xs"
          >
            {confirmRemove ? t("admin.services.removeConfirm") : t("admin.services.remove")}
          </button>
        </div>
      )}
    </li>
  );
}

/** Seating, refreshment, stay and transport requests, plus adding one that was agreed after a call. */
export function ServicesPanel(props: Props) {
  const { t } = useLanguage();
  const { booking, onUpdated, onError } = props;
  const { busy, run } = useCoordinatorAction(onUpdated, onError);
  const present = new Set(booking.services.map((s) => s.kind));
  const choices = SERVICE_KINDS.filter((k) => !present.has(k));
  const [newKind, setNewKind] = useState<ServiceKind | "">("");
  const [newDraft, setNewDraft] = useState<Draft>({ headcount: "", days: "", mode: "", pickupPoint: "", dropPoint: "", preferredTime: "" });
  const kindChosen: ServiceKind | "" = newKind && choices.includes(newKind) ? newKind : "";

  return (
    <div className="flex flex-col gap-4">
      <p className={LABEL}>{t("svc.requestedTitle")}</p>
      {booking.services.length === 0 ? (
        <p className="text-sm text-muted">{t("admin.none")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {booking.services.map((service) => (
            <ServiceItem key={service.kind} service={service} {...props} />
          ))}
        </ul>
      )}

      {choices.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-dashed border-line p-3.5">
          <p className={LABEL}>{t("admin.services.add")}</p>
          <select value={kindChosen} onChange={(e) => setNewKind(e.target.value as ServiceKind | "")} className={FIELD} aria-label={t("admin.services.add")}>
            <option value="">—</option>
            {choices.map((k) => (
              <option key={k} value={k}>
                {t(`svc.kind.${k}`)}
              </option>
            ))}
          </select>
          {kindChosen && (
            <>
              <DraftFields kind={kindChosen} draft={newDraft} onChange={setNewDraft} />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () => postJson(`/api/admin/bookings/${encodeURIComponent(booking.bookingId)}/services`, { kind: kindChosen, ...bodyFrom(kindChosen, newDraft) }),
                    () => {
                      setNewKind("");
                      setNewDraft({ headcount: "", days: "", mode: "", pickupPoint: "", dropPoint: "", preferredTime: "" });
                    },
                  )
                }
                className="btn btn-secondary min-h-10 text-xs"
              >
                {t("admin.services.addButton")}
              </button>
            </>
          )}
        </div>
      )}

      <OtherNeedsEditor {...props} />
    </div>
  );
}

/** The family's other needs: their request, the progress, and what the family is told. */
function OtherNeedsEditor({ booking, onUpdated, onError }: Props) {
  const { t } = useLanguage();
  const { busy, run } = useCoordinatorAction(onUpdated, onError);
  const [request, setRequest] = useState(booking.specialRequests);
  const [status, setStatus] = useState<OtherNeedsStatus>(booking.otherNeedsStatus);
  const [update, setUpdate] = useState(booking.coordinatorUpdate);
  const dirty = request !== booking.specialRequests || status !== booking.otherNeedsStatus || update !== booking.coordinatorUpdate;
  const path = `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}/other-needs`;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line-soft p-3.5">
      <p className={LABEL}>{t("svc.otherTitle")}</p>
      <textarea rows={2} maxLength={1000} value={request} onChange={(e) => setRequest(e.target.value)} aria-label={t("svc.otherTitle")} className="field min-h-16 resize-y py-2 text-sm" />
      <label className="flex flex-col gap-1">
        <span className={LABEL}>{t("admin.needs.status")}</span>
        <select value={status} onChange={(e) => setStatus(e.target.value as OtherNeedsStatus)} className={FIELD}>
          {OTHER_NEEDS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`needs.status.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>{t("admin.needs.update")}</span>
        <textarea rows={2} maxLength={500} value={update} onChange={(e) => setUpdate(e.target.value)} className="field min-h-16 resize-y py-2 text-sm" />
      </label>
      <p className="text-[11px] text-muted">{t("admin.needs.hint")}</p>
      <button
        type="button"
        disabled={busy || !dirty || request.trim().length === 0}
        onClick={() => run(() => patchJson(path, { requestText: request, status, coordinatorUpdate: update }))}
        className="btn btn-secondary min-h-10 text-xs"
      >
        {t("admin.needs.save")}
      </button>
    </div>
  );
}
