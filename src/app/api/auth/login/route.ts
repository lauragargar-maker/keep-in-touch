import { startOAuth } from "@/lib/auth/oauth-start";

export async function GET() {
  return startOAuth("login");
}
