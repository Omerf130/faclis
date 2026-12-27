import { clientReleaseSnapshot } from "@/lib/release/release-metadata";

const headers = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "CDN-Cache-Control": "no-store",
  Pragma: "no-cache",
};

export function GET() {
  return Response.json(clientReleaseSnapshot(), { headers });
}