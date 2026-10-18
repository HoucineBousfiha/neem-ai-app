import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { uploadAuth } from "@/lib/server/imagekit";

/**
 * Signed upload parameters for one product photo (ImageKit client upload). The app uploads it as
 * a private file into the user's scans folder; the private key never leaves the server.
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  return Response.json(uploadAuth(userId), { headers: noStore });
}
