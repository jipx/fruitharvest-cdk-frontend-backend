const { GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../config/aws');
const { config } = require('../config/env');

async function getInventory(productId, warehouseId = 'MAIN') {
  const result = await ddb.send(new GetCommand({
    TableName: config.inventoryTable,
    Key: { productId, warehouseId },
  }));

  return result.Item || { productId, warehouseId, stock: 0 };
}

async function saveInventory(item) {
  await ddb.send(new PutCommand({ TableName: config.inventoryTable, Item: item }));
  return item;
}

module.exports = { getInventory, saveInventory };
