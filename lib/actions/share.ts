"use server";

// The one client-callable read on the public share page. The token is the
// capability; lib/sharedFolder.ts checks that the slug is filed inside that
// token's subtree before any row is returned. Nothing else is exported here.
import { readSharedFile as readSharedFileByToken } from "@/lib/sharedFolder";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

export async function readSharedFile(
  token: string,
  slug: string
): Promise<ActionResult<{ title: string; language: string; code: string }>> {
  const row = await readSharedFileByToken(token, slug);
  if (!row) {
    return { success: false, error: "File not found" };
  }
  return { success: true, data: row };
}
