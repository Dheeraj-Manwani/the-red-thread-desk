import { db } from "@/lib/db";
import { uploadResponse } from "@/lib/upload-route";

/** Customer photos from the details form. Public, but only with a valid form link for an order still in progress. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await db.order.findUnique({ where: { formToken: token }, select: { stage: true } });
  if (!order || order.stage === "CANCELLED" || order.stage === "DELIVERED") {
    return Response.json({ error: "This form link is no longer valid." }, { status: 404 });
  }
  return uploadResponse(request, ["photo"]);
}
