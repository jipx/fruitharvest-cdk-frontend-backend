const { GetCommand, PutCommand, ScanCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../config/aws');
const { config } = require('../config/env');

async function listProducts() {
  const result = await ddb.send(new ScanCommand({ TableName: config.productsTable }));
  return result.Items || [];
}

async function getProduct(productId) {
  const result = await ddb.send(new GetCommand({
    TableName: config.productsTable,
    Key: { productId },
  }));
  return result.Item;
}

async function saveProduct(item) {
  await ddb.send(new PutCommand({ TableName: config.productsTable, Item: item }));
  return item;
}

async function deleteProduct(productId) {
  await ddb.send(new DeleteCommand({
    TableName: config.productsTable,
    Key: { productId },
  }));
  return { deleted: true, productId };
}

module.exports = { listProducts, getProduct, saveProduct, deleteProduct };
