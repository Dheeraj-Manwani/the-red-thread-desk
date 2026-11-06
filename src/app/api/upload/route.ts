import { requireAdmin } from "@/lib/auth";
import { uploadResponse } from "@/lib/upload-route";

/** Your uploads: proofs and final files. Behind the dashboard login. */
export async function POST(request: Request) {
  await requireAdmin();
  return uploadResponse(request, ["proof", "final"]);
}
