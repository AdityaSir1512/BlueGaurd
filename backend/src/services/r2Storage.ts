import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import crypto from 'node:crypto';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
}

const r2Keys = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_BASE_URL'
] as const;

const imageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

let client: S3Client | undefined;

export const hasR2Settings = (env: NodeJS.ProcessEnv = process.env) =>
  r2Keys.some((key) => Boolean(env[key]?.trim()));

export const getUploadStorageMode = (env: NodeJS.ProcessEnv = process.env) =>
  env.NODE_ENV === 'production' || hasR2Settings(env) ? 'r2' : 'local';

export const getR2Config = (env: NodeJS.ProcessEnv = process.env): R2Config | undefined => {
  if (!hasR2Settings(env)) return undefined;

  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = env.R2_BUCKET_NAME?.trim();
  const configuredPublicBaseUrl = env.R2_PUBLIC_BASE_URL?.trim();
  const missingKeys = r2Keys.filter((key) => !env[key]?.trim());
  if (
    missingKeys.length ||
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucketName ||
    !configuredPublicBaseUrl
  ) {
    throw new Error(`Missing required R2 settings: ${missingKeys.join(', ')}`);
  }
  if (!/^[a-f0-9]{32}$/i.test(accountId)) {
    throw new Error('R2_ACCOUNT_ID must be a 32-character Cloudflare account ID');
  }

  const publicBaseUrl = new URL(configuredPublicBaseUrl);
  if (
    publicBaseUrl.protocol !== 'https:' ||
    publicBaseUrl.username ||
    publicBaseUrl.password ||
    publicBaseUrl.search ||
    publicBaseUrl.hash
  ) {
    throw new Error('R2_PUBLIC_BASE_URL must be an HTTPS URL without credentials, query, or fragment');
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicBaseUrl: publicBaseUrl.toString().replace(/\/+$/, '')
  };
};

export const uploadImageToR2 = async (
  file: Express.Multer.File,
  config: R2Config
): Promise<string> => {
  const extension = imageExtensions[file.mimetype];
  if (!extension) throw new Error(`Unsupported image content type: ${file.mimetype}`);

  client ??= new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey
    }
  });

  const key = `${crypto.randomUUID()}.${extension}`;
  await client.send(new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
    CacheControl: 'public, max-age=86400'
  }));

  return `${config.publicBaseUrl}/${key}`;
};
