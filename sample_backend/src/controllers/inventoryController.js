const InventoryModel = require('../models/inventoryModel');
const inventoryService = require('../services/inventoryService');

async function get(req, res, next) {
  try {
    const warehouseId = req.query.warehouseId || 'MAIN';
    const item = await inventoryService.getInventory(req.params.productId, warehouseId);
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const item = InventoryModel.createInventoryItem(req.params.productId, req.validatedBody);
    const saved = await inventoryService.saveInventory(item);
    res.json(saved);
  } catch (err) {
    next(err);
  }
}

module.exports = { get, update };
