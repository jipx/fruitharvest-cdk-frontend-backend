const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../config/aws');
const { config } = require('../config/env');

function health(req, res) {
  res.json({
    status: 'ok',
    service: 'fruitharvest-api',
    time: new Date().toISOString(),
  });
}

function ready(req, res) {
  res.json({ ready: true, service: 'fruitharvest-api' });
}

async function deepHealth(req, res, next) {
  try {
    await ddb.send(new ScanCommand({ TableName: config.productsTable, Limit: 1 }));
    res.json({
      status: 'ok',
      dynamodb: 'reachable',
      imageBucket: config.imageBucket,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { health, ready, deepHealth };
