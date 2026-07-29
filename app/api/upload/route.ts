import { NextRequest, NextResponse } from "next/server";
import { requireOrgAccess } from "@/lib/auth";
import { uploadTranscript } from "@/lib/storage";

export async function POST(req: NextRequest) {
  try {
    // For transcript file uploads - expects multipart form or JSON with base64
    const orgId = req.nextUrl.searchParams.get("orgId");
    if (!orgId) return NextResponse.json({ error: "orgId query required" }, { status: 400 });

    const { orgId: verifiedOrgId } = await requireOrgAccess(orgId);

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const meetingId = formData.get("meetingId") as string | null;

    if (!file) return NextResponse.json({ error: "file required" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());

    const url = await uploadTranscript({
      orgId: verifiedOrgId,
      meetingId: meetingId || `upload-${Date.now()}`,
      buffer,
      contentType: file.type || "text/plain",
    });

    return NextResponse.json({ url, size: buffer.length });
  } catch (e: any) {
    console.error("upload error", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
