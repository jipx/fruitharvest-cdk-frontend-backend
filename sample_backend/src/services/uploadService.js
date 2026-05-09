const { v4: uuidv4 } = require('uuid');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { s3 } = require('../config/aws');
const { config } = require('../config/env');

async function createUploadUrl({ fileName = 'product-image.jpg', contentType = 'image/jpeg' }) {
  const safeFileName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '-');
  const imageKey = `products/${uuidv4()}-${safeFileName}`;

  const command = new PutObjectCommand({
    Bucket: config.imageBucket,
    Key: imageKey,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
  return { uploadUrl, imageKey, expiresIn: 300 };
}

module.exports = { createUploadUrl };
