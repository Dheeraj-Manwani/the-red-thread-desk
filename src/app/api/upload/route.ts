import { requireAdmin } from "@/lib/auth";
import { uploadResponse } from "@/lib/upload-route";

/** Your uploads: proofs, final files and videos to post. Behind the dashboard login. */
export async function POST(request: Request) {
  await requireAdmin();
  return uploadResponse(request, ["proof", "final", "post"]);
}
