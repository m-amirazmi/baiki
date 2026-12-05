import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { allowedOrigins, env } from "./env";
import { buildPublicUrl } from "./object-key";

export const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
});

const PRESIGN_EXPIRES_SECONDS = 300;

/** Creates S3_BUCKET if missing, then applies the browser CORS policy. Never throws: storage being down must not crash the API. */
export async function ensureBucket(): Promise<boolean> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
  } catch {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
    } catch (error) {
      console.warn(`[storage] Could not ensure bucket "${env.S3_BUCKET}" at ${env.S3_ENDPOINT}:`, error);
      return false;
    }
  }
  return ensureBucketCors();
}

/**
 * Browsers PUT photos straight to presigned URLs from the admin, counter and tracker origins, so the bucket must
 * answer CORS preflights for them. Applied on every start so origin changes in .env take effect.
 */
async function ensureBucketCors(): Promise<boolean> {
  try {
    await s3.send(
      new PutBucketCorsCommand({
        Bucket: env.S3_BUCKET,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: allowedOrigins,
              AllowedMethods: ["PUT", "GET", "HEAD"],
              AllowedHeaders: ["*"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
    return true;
  } catch (error) {
    console.warn(`[storage] Could not set CORS on bucket "${env.S3_BUCKET}"; browser uploads will fail:`, error);
    return false;
  }
}

export async function presignUpload(objectKey: string, contentType: string) {
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey, ContentType: contentType }),
    { expiresIn: PRESIGN_EXPIRES_SECONDS },
  );
  return { uploadUrl, objectKey, publicUrl: buildPublicUrl(env.S3_ENDPOINT, env.S3_BUCKET, objectKey) };
}

const DOWNLOAD_EXPIRES_SECONDS = 900;

export function presignDownload(objectKey: string): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }), {
    expiresIn: DOWNLOAD_EXPIRES_SECONDS,
  });
}
