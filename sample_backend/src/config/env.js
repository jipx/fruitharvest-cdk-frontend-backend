const config = {
  region: process.env.AWS_REGION || 'ap-southeast-1',
  productsTable: process.env.PRODUCTS_TABLE,
  inventoryTable: process.env.INVENTORY_TABLE,
  idempotencyTable: process.env.IDEMPOTENCY_TABLE,
  imageBucket: process.env.IMAGE_BUCKET || process.env.S3_BUCKET_NAME,
};

function requireConfig() {
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(`Missing required environment values: ${missing.join(', ')}`);
  }
}

module.exports = { config, requireConfig };
