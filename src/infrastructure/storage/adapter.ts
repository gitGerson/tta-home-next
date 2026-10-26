import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";

const s3Client = new S3Client({
  region: env.AWS_DEFAULT_REGION,
  endpoint: env.AWS_ENDPOINT || undefined,
  forcePathStyle: env.AWS_USE_PATH_STYLE_ENDPOINT,
  credentials:
    env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        }
      : undefined,
});

export interface StorageAdapter {
  upload(params: {
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
  }): Promise<{ key: string }>;

  getObject(key: string): Promise<{
    body: unknown;
    contentType?: string;
    contentLength?: number;
  }>;

  getSignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string>;

  getSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
  }): Promise<string>;

  delete(key: string): Promise<void>;
}

export const storageAdapter: StorageAdapter = {
  async upload({ key, body, contentType }) {
    const command = new PutObjectCommand({
      Bucket: env.AWS_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    });
    await s3Client.send(command);
    return { key };
  },

  async getObject(key: string) {
    const command = new GetObjectCommand({
      Bucket: env.AWS_BUCKET,
      Key: key,
    });
    const response = await s3Client.send(command);
    return {
      body: response.Body,
      contentType: response.ContentType,
      contentLength: response.ContentLength,
    };
  },

  async getSignedDownloadUrl(key: string, expiresInSeconds = 900) {
    const command = new GetObjectCommand({
      Bucket: env.AWS_BUCKET,
      Key: key,
    });
    return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  },

  async getSignedUploadUrl({ key, contentType, expiresInSeconds = 900 }) {
    const command = new PutObjectCommand({
      Bucket: env.AWS_BUCKET,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  },

  async delete(key: string) {
    const command = new DeleteObjectCommand({
      Bucket: env.AWS_BUCKET,
      Key: key,
    });
    await s3Client.send(command);
  },
};

