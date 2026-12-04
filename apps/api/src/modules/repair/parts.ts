import { asc, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { repairAttachments, repairStatusLogs, repairTicketItems } from "@baiki/db/schema";
import { attachmentUrls } from "./workbench.service";

/** Items, attachments (+ presigned GET urls) and status logs for one ticket. */
export async function loadParts(ticketId: string) {
  const [items, attachments, logs] = await Promise.all([
    db.select().from(repairTicketItems).where(eq(repairTicketItems.ticketId, ticketId)).orderBy(asc(repairTicketItems.createdAt), asc(repairTicketItems.id)),
    db.select().from(repairAttachments).where(eq(repairAttachments.ticketId, ticketId)).orderBy(asc(repairAttachments.createdAt), asc(repairAttachments.id)),
    db.select().from(repairStatusLogs).where(eq(repairStatusLogs.ticketId, ticketId)).orderBy(asc(repairStatusLogs.createdAt), asc(repairStatusLogs.id)),
  ]);
  return { items, attachments, logs, urls: await attachmentUrls(attachments) };
}
