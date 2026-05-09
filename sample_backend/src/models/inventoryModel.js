function createInventoryItem(productId, body = {}) {
  const stock = Number(body.stock || 0);

  if (Number.isNaN(stock) || stock < 0) {
    const err = new Error('stock must be a valid non-negative number');
    err.statusCode = 400;
    throw err;
  }

  return {
    productId,
    warehouseId: body.warehouseId || 'MAIN',
    stock,
    updatedAt: new Date().toISOString(),
  };
}

module.exports = { createInventoryItem };
