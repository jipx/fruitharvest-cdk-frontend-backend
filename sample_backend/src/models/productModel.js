const { v4: uuidv4 } = require('uuid');

function assertValidProductInput(body) {
  if (!body || typeof body !== 'object') {
    const err = new Error('Request body must be a JSON object');
    err.statusCode = 400;
    throw err;
  }

  if (!body.name || !body.sku || body.price === undefined) {
    const err = new Error('name, sku and price are required');
    err.statusCode = 400;
    throw err;
  }

  const price = Number(body.price);
  if (Number.isNaN(price) || price < 0) {
    const err = new Error('price must be a valid non-negative number');
    err.statusCode = 400;
    throw err;
  }
}

function createProduct(body) {
  assertValidProductInput(body);
  const now = new Date().toISOString();

  return {
    productId: uuidv4(),
    name: String(body.name).trim(),
    sku: String(body.sku).trim(),
    price: Number(body.price),
    category: body.category || 'General',
    unit: body.unit || 'each',
    description: body.description || '',
    imageKey: body.imageKey || '',
    status: body.status || 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
}

function updateProduct(productId, body) {
  assertValidProductInput(body);
  const now = new Date().toISOString();

  return {
    productId,
    name: String(body.name).trim(),
    sku: String(body.sku).trim(),
    price: Number(body.price),
    category: body.category || 'General',
    unit: body.unit || 'each',
    description: body.description || '',
    imageKey: body.imageKey || '',
    status: body.status || 'ACTIVE',
    updatedAt: now,
  };
}

module.exports = { createProduct, updateProduct };
