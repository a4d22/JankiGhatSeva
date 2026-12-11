import { NextResponse } from "next/server";
import { validateEnquiry } from "@/lib/contact-validation";
import { createEnquiry } from "@/lib/server/log-service";
import { adminDashboardUrl, publishStaffAlert } from "@/lib/server/notify-email";
import { jsonError, readJson } from "@/lib/server/http";

/** POST /api/enquiries: a family's question or change request. Stored in the log and emailed to staff. */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("INVALID_BODY", 400);

  const validation = validateEnquiry(body);
  if (!validation.ok) return jsonError(validation.code, 400);
  const draft = validation.value;

  let enquiryId: string;
  try {
    enquiryId = await createEnquiry(draft);
  } catch (err) {
    console.error("[enquiries] create failed:", err instanceof Error ? err.message : err);
    return jsonError("CONFIG_MISSING", 500);
  }

  await publishStaffAlert(
    `New enquiry ${enquiryId} (${draft.category})`,
    [
      `New enquiry: ${enquiryId}`,
      `Category: ${draft.category}`,
      `Name: ${draft.name}`,
      `Phone: +91 ${draft.phone}`,
      "",
      draft.message,
      "",
      ...(adminDashboardUrl() ? [`Open the dashboard (Enquiries tab) to reply and update the status: ${adminDashboardUrl()}`] : []),
    ].join("\n"),
    enquiryId,
  );

  return NextResponse.json({ ok: true, enquiryId }, { status: 201 });
}
