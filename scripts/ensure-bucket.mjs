/**
 * Creates the private S3/MinIO bucket when it does not exist yet.
 * Never deletes a bucket and never changes its access policy.
 */
import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

const bucket = process.env.AWS_BUCKET;
if (!bucket) {
  console.error("> [bucket] AWS_BUCKET is not set.");
  process.exit(1);
}

const s3 = new S3Client({
  region: process.env.AWS_DEFAULT_REGION || "us-east-1",
  endpoint: process.env.AWS_ENDPOINT || undefined,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  },
});

try {
  await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log(`> [bucket] "${bucket}" already exists.`);
} catch (err) {
  if (err?.$metadata?.httpStatusCode !== 404) throw err;
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`> [bucket] Created private bucket "${bucket}".`);
}
