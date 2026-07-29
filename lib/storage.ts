// S3-compatible storage for transcript uploads and exported reports
// Per spec: S3-compatible (Cloudflare R2) for transcript uploads and exported reports
// Phase 0-5: Mock implementation that returns local URL, logs action
// Phase 6 Production: Uncomment real S3 implementation after installing @aws-sdk/client-s3 and @aws-sdk/s3-request-presigner
//   npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
// Real implementation uses R2 endpoint, bucket, etc.

export async function uploadTranscript(params: {
  orgId: string;
  meetingId: string;
  buffer: Buffer;
  contentType?: string;
}): Promise<string> {
  const hasS3 = process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY;

  if (!hasS3) {
    console.log(`[MOCK S3] Would upload transcript for org ${params.orgId}, meeting ${params.meetingId}, size ${params.buffer.length} bytes`);
    return `local://${params.orgId}/${params.meetingId}/transcript-${Date.now()}.txt`;
  }

  // TODO: Production S3/R2 upload
  // Example (uncomment after installing SDK):
  // const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  // const client = new S3Client({ region: process.env.S3_REGION || "auto", endpoint: process.env.S3_ENDPOINT, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! } });
  // const key = `transcripts/${params.orgId}/${params.meetingId}/${Date.now()}.txt`;
  // await client.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key, Body: params.buffer, ContentType: params.contentType || "text/plain" }));
  // const base = process.env.S3_ENDPOINT ? `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}` : `https://${process.env.S3_BUCKET}.r2.cloudflarestorage.com`;
  // return `${base}/${key}`;

  console.log(`[S3 STUB] S3 configured but SDK not installed in build - returning mock URL. Install SDK for real upload.`);
  return `mock-s3://${params.orgId}/${params.meetingId}/${Date.now()}.txt`;
}

export async function getSignedTranscriptUrl(key: string, expiresSec = 3600): Promise<string> {
  if (!process.env.S3_BUCKET) throw new Error("S3 not configured");
  // TODO: Implement presigned URL with @aws-sdk/s3-request-presigner
  throw new Error("getSignedTranscriptUrl requires @aws-sdk/client-s3 to be installed - see lib/storage.ts TODO");
}
