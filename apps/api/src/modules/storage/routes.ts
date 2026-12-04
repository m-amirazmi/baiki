import { Elysia } from "elysia";
import { apiErrorSchema, presignUploadResponseSchema, presignUploadSchema } from "@baiki/shared";
import { env } from "../../lib/env";
import { buildObjectKey } from "../../lib/object-key";
import { presignUpload } from "../../lib/storage";
import { resolveAdmin, resolveCounter } from "../../middleware/guards";

const err = apiErrorSchema;

interface CookieJar {
  [name: string]: { value?: unknown } | undefined;
}

/** Admin origin -> admin session; otherwise counter staff (any role). */
async function assertUploader(cookie: CookieJar, request: Request): Promise<void> {
  if (request.headers.get("origin") === env.ADMIN_ORIGIN) {
    await resolveAdmin(request, true);
    return;
  }
  await resolveCounter(cookie, request, true);
}

export const storageRoutes = new Elysia({ prefix: "/storage", name: "storage-routes" }).post(
  "/presign-upload",
  async ({ body, cookie, request, status }) => {
    await assertUploader(cookie as CookieJar, request);
    return status(200, await presignUpload(buildObjectKey(body.folder, body.fileName), body.contentType));
  },
  {
    body: presignUploadSchema,
    response: { 200: presignUploadResponseSchema, 400: err, 401: err, 403: err },
    detail: { tags: ["Storage"], summary: "Create a presigned image upload URL" },
  },
);
