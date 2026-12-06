import { google } from "googleapis";
import type { Credentials } from "google-auth-library";
import { decrypt, encrypt } from "@/lib/crypto";
import type { DB } from "@/lib/db/client";
import { getSettings, saveSettings } from "@/lib/db/repo";
import { env } from "@/lib/env";
import { createOAuthClient } from "@/lib/auth/google";
import { parseAddressList, type GmailApi } from "./types";

/** Cliente real de Gmail con tokens cifrados en BD; persiste los tokens refrescados. */
export async function createGmailApi(db: DB): Promise<GmailApi | null> {
  const s = await getSettings(db);
  if (!s.gmailTokens) return null;
  const key = env.encryptionKey();
  const tokens = JSON.parse(decrypt(s.gmailTokens, key)) as Credentials;
  const auth = createOAuthClient();
  auth.setCredentials(tokens);
  auth.on("tokens", (fresh) => {
    const merged = { ...tokens, ...fresh };
    void saveSettings(db, { gmailTokens: encrypt(JSON.stringify(merged), key) });
  });
  const gmail = google.gmail({ version: "v1", auth });
  return {
    async listMessageIds(q, pageToken) {
      const res = await gmail.users.messages.list({ userId: "me", q, pageToken: pageToken ?? undefined, maxResults: 100 });
      return { ids: (res.data.messages ?? []).map((m) => m.id!).filter(Boolean), nextPageToken: res.data.nextPageToken ?? null };
    },
    async getMessage(id) {
      const res = await gmail.users.messages.get({ userId: "me", id, format: "metadata", metadataHeaders: ["From", "To", "Cc", "Date", "Subject"] });
      const headers = new Map((res.data.payload?.headers ?? []).map((h) => [h.name?.toLowerCase() ?? "", h.value ?? ""]));
      const internal = res.data.internalDate ? new Date(Number(res.data.internalDate)) : new Date(headers.get("date") ?? Date.now());
      return {
        id,
        from: parseAddressList(headers.get("from"))[0] ?? "",
        to: parseAddressList(headers.get("to")),
        cc: parseAddressList(headers.get("cc")),
        date: internal,
        subject: headers.get("subject") ?? "",
        snippet: res.data.snippet ?? "",
      };
    },
  };
}
