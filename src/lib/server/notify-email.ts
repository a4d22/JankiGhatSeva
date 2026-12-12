// Email alerts for new bookings, sent through an AWS SNS topic.
// Setup: create the topic, subscribe email addresses to it, and set NOTIFY_SNS_TOPIC_ARN.
// If the variable is unset, alerts are simply off. Sending never blocks or fails a booking.
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import type { Booking, ServiceRequest } from "../booking";
import { getSlot, type SupportOption, type TransportMode } from "../catalog";
import { formatRupees, formatYmd } from "../time";

export function alertsEnabled(): boolean {
  return Boolean(process.env.NOTIFY_SNS_TOPIC_ARN?.trim());
}

/** Dashboard address for staff emails, built from APP_BASE_URL (e.g. https://your-site/). Null when unset. */
export function adminDashboardUrl(): string | null {
  const base = process.env.APP_BASE_URL?.trim().replace(/\/+$/, "");
  return base ? `${base}/admin` : null;
}

let client: SNSClient | null = null;

function snsClient(): SNSClient {
  if (!client) {
    const region = process.env.AWS_REGION || "ap-south-1";
    const accessKeyId = process.env.APP_AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.APP_AWS_SECRET_ACCESS_KEY;
    const credentials = accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined;
    client = new SNSClient({ region, credentials });
  }
  return client;
}

const SUPPORT_LABEL: Record<SupportOption, string> = {
  seating: "Seating",
  seating_refreshment: "Seating + refreshment",
  waiting_place: "Waiting place",
  full_service: "Full service (stay)",
};

const TRANSPORT_LABEL: Record<TransportMode, string> = {
  PICKUP: "Pick-up only",
  DROP: "Drop-off only",
  BOTH: "Pick-up and drop-off",
};

function serviceSummary(s: ServiceRequest): string {
  if (s.kind === "SUPPORT") {
    const label = s.option ? SUPPORT_LABEL[s.option] : "Support";
    return `${label}, ${s.headcount} people${s.days ? `, ${s.days} day(s)` : ""}`;
  }
  const label = s.transportMode ? TRANSPORT_LABEL[s.transportMode] : "Transport";
  const places = [
    s.pickupPoint ? `pick-up at ${s.pickupPoint}` : "",
    s.dropPoint ? `drop at ${s.dropPoint}` : "",
    s.preferredTime ? `time: ${s.preferredTime}` : "",
  ].filter(Boolean);
  return `Transport (people only): ${label}, ${s.headcount} people${places.length ? `, ${places.join(", ")}` : ""}`;
}

function bookingEmail(b: Booking): { subject: string; body: string } {
  const slot = getSlot(b.arrivalSlot).label;
  const services = [b.packageId === "complete" ? "Complete Antyeshti Package" : "Essential Wood Pyre Slot"];
  if (b.addOns.includes("premium_wood")) services.push("Premium Wood Upgrade");
  if (b.addOns.includes("asthi_visarjan")) services.push("Ganga Asthi Visarjan Boat & Kalash");

  const subject = `New booking ${b.bookingId} for ${formatYmd(b.arrivalDate, "en")}`;
  const body = [
    `New booking request: ${b.bookingId}`,
    "",
    `Arrival:     ${formatYmd(b.arrivalDate, "en")}, ${slot}`,
    `Booker:      ${b.bookerName}`,
    `Phone:       +91 ${b.phone}${b.phoneVerified ? " (OTP verified)" : " (NOT verified: confirm on call)"}`,
    `Deceased:    ${b.deceasedName}, age ${b.deceasedAge}, ${b.deceasedGender}`,
    `Services:    ${services.join("; ")}`,
    `Estimated:   ${formatRupees(b.estimatedTotal, "en")}`,
    ...(b.services.length > 0
      ? ["Requested (coordinator to discuss; not priced online):", ...b.services.map((s) => `  - ${serviceSummary(s)}`)]
      : []),
    ...(b.specialRequests ? [`Other needs:  ${b.specialRequests}`] : []),
    "",
    ...(adminDashboardUrl() ? [`Open the dashboard to confirm the booking and update the status: ${adminDashboardUrl()}`] : []),
  ].join("\n");
  return { subject, body };
}

/** Sends one staff alert through the SNS topic. Errors are logged, never thrown. */
export async function publishStaffAlert(subject: string, body: string, logId: string): Promise<void> {
  const topicArn = process.env.NOTIFY_SNS_TOPIC_ARN?.trim();
  if (!topicArn) return;

  // Local development without AWS credentials: skip quietly instead of failing.
  if (!process.env.AWS_EXECUTION_ENV && !process.env.APP_AWS_ACCESS_KEY_ID) {
    console.info("[alerts] NOTIFY_SNS_TOPIC_ARN is set but no AWS credentials are configured; skipping email.");
    return;
  }

  try {
    await snsClient().send(new PublishCommand({ TopicArn: topicArn, Subject: subject, Message: body }));
    console.info(`[alerts] email sent for ${logId}`);
  } catch (err) {
    console.error("[alerts] email failed:", err instanceof Error ? err.message : err);
  }
}

/** Staff alert for a new booking. */
export async function notifyNewBookingEmail(booking: Booking): Promise<void> {
  const { subject, body } = bookingEmail(booking);
  await publishStaffAlert(subject, body, booking.bookingId);
}
