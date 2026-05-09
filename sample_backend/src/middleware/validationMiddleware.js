function validationError(message, details = []) {
  return {
    statusCode: 400,
    message,
    details,
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeString(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function requireJsonObject(req, res, next) {
  if (!isPlainObject(req.body)) {
    return res.status(400).json(validationError('Request body must be a JSON object'));
  }
  return next();
}

function validateProductIdParam(req, res, next) {
  const productId = normalizeString(req.params.productId);
  const errors = [];

  if (!productId) {
    errors.push({ field: 'productId', message: 'productId is required' });
  }

  // UUID is preferred because the API creates products using uuidv4.
  // This still allows classroom-created legacy IDs if needed by relaxing the regex slightly.
  const safeIdPattern = /^[a-zA-Z0-9._:-]{3,120}$/;
  if (productId && !safeIdPattern.test(productId)) {
    errors.push({
      field: 'productId',
      message: 'productId may only contain letters, numbers, dot, underscore, colon, or hyphen',
    });
  }

  if (errors.length > 0) {
    return res.status(400).json(validationError('Invalid path parameter', errors));
  }

  req.params.productId = productId;
  return next();
}

function validateProductBody(req, res, next) {
  const errors = [];
  const body = req.body;

  if (!isPlainObject(body)) {
    return res.status(400).json(validationError('Request body must be a JSON object'));
  }

  const name = normalizeString(body.name);
  const sku = normalizeString(body.sku);
  const category = normalizeString(body.category || 'General');
  const unit = normalizeString(body.unit || 'each');
  const description = normalizeString(body.description || '');
  const imageKey = normalizeString(body.imageKey || '');
  const status = normalizeString(body.status || 'ACTIVE').toUpperCase();
  const price = Number(body.price);

  if (!name) errors.push({ field: 'name', message: 'name is required' });
  if (name.length > 120) errors.push({ field: 'name', message: 'name must be 120 characters or fewer' });

  if (!sku) errors.push({ field: 'sku', message: 'sku is required' });
  if (sku && !/^[A-Z0-9._-]{2,64}$/i.test(sku)) {
    errors.push({ field: 'sku', message: 'sku must be 2-64 characters and contain only letters, numbers, dot, underscore, or hyphen' });
  }

  if (body.price === undefined || body.price === null || body.price === '') {
    errors.push({ field: 'price', message: 'price is required' });
  } else if (Number.isNaN(price) || price < 0) {
    errors.push({ field: 'price', message: 'price must be a valid non-negative number' });
  }

  if (category.length > 80) errors.push({ field: 'category', message: 'category must be 80 characters or fewer' });
  if (unit.length > 30) errors.push({ field: 'unit', message: 'unit must be 30 characters or fewer' });
  if (description.length > 500) errors.push({ field: 'description', message: 'description must be 500 characters or fewer' });

  if (imageKey && !/^products\/[a-zA-Z0-9._/-]+$/.test(imageKey)) {
    errors.push({ field: 'imageKey', message: 'imageKey must start with products/ and contain safe path characters only' });
  }

  const allowedStatuses = ['ACTIVE', 'INACTIVE', 'DRAFT'];
  if (!allowedStatuses.includes(status)) {
    errors.push({ field: 'status', message: `status must be one of: ${allowedStatuses.join(', ')}` });
  }

  if (errors.length > 0) {
    return res.status(400).json(validationError('Product validation failed', errors));
  }

  req.validatedBody = {
    name,
    sku: sku.toUpperCase(),
    price,
    category,
    unit,
    description,
    imageKey,
    status,
  };

  return next();
}

function validateInventoryBody(req, res, next) {
  const errors = [];
  const body = req.body;

  if (!isPlainObject(body)) {
    return res.status(400).json(validationError('Request body must be a JSON object'));
  }

  const warehouseId = normalizeString(body.warehouseId || 'MAIN').toUpperCase();
  const stock = Number(body.stock);

  if (!warehouseId) errors.push({ field: 'warehouseId', message: 'warehouseId is required' });
  if (warehouseId && !/^[A-Z0-9._-]{2,40}$/.test(warehouseId)) {
    errors.push({ field: 'warehouseId', message: 'warehouseId must be 2-40 characters and contain only letters, numbers, dot, underscore, or hyphen' });
  }

  if (body.stock === undefined || body.stock === null || body.stock === '') {
    errors.push({ field: 'stock', message: 'stock is required' });
  } else if (Number.isNaN(stock) || stock < 0 || !Number.isFinite(stock)) {
    errors.push({ field: 'stock', message: 'stock must be a valid non-negative number' });
  }

  if (errors.length > 0) {
    return res.status(400).json(validationError('Inventory validation failed', errors));
  }

  req.validatedBody = { warehouseId, stock };
  return next();
}

function validateUploadBody(req, res, next) {
  const errors = [];
  const body = req.body || {};

  if (!isPlainObject(body)) {
    return res.status(400).json(validationError('Request body must be a JSON object'));
  }

  const fileName = normalizeString(body.fileName || 'product-image.jpg');
  const contentType = normalizeString(body.contentType || 'image/jpeg').toLowerCase();

  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(fileName)) {
    errors.push({ field: 'fileName', message: 'fileName must be 1-120 safe characters: letters, numbers, dot, underscore, or hyphen' });
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(contentType)) {
    errors.push({ field: 'contentType', message: `contentType must be one of: ${allowedTypes.join(', ')}` });
  }

  if (errors.length > 0) {
    return res.status(400).json(validationError('Upload validation failed', errors));
  }

  req.validatedBody = { fileName, contentType };
  return next();
}

module.exports = {
  requireJsonObject,
  validateProductIdParam,
  validateProductBody,
  validateInventoryBody,
  validateUploadBody,
};
