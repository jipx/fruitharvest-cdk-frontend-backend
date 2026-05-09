const crypto = require('crypto');
const {
  GetCommand,
  PutCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');

const { docClient } = require('../config/aws');
const { config } = require('../config/env');

function normalizeBody(body) {
  return JSON.stringify(body || {}, Object.keys(body || {}).sort());
}

function hashRequest(req) {
  const raw = `${req.method}:${req.originalUrl}:${normalizeBody(req.body)}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function nowEpochSeconds() {
  return Math.floor(Date.now() / 1000);
}

function isValidKey(key) {
  return typeof key === 'string' && /^[A-Za-z0-9._:-]{8,128}$/.test(key);
}

function conflict(message, details) {
  return {
    statusCode: 409,
    message,
    ...(details ? { details } : {}),
  };
}

function requireIdempotency(options = {}) {
  const ttlHours = options.ttlHours || 24;
  const lockSeconds = options.lockSeconds || 120;

  return async function idempotencyMiddleware(req, res, next) {
    try {
      const idempotencyKey = req.header('Idempotency-Key');

      if (!idempotencyKey) {
        return res.status(400).json({
          statusCode: 400,
          message: 'Missing required Idempotency-Key header',
        });
      }

      if (!isValidKey(idempotencyKey)) {
        return res.status(400).json({
          statusCode: 400,
          message: 'Invalid Idempotency-Key. Use 8-128 characters: letters, numbers, dot, underscore, colon, or dash.',
        });
      }

      const requestHash = hashRequest(req);
      const currentEpoch = nowEpochSeconds();
      const expiresAt = currentEpoch + ttlHours * 60 * 60;
      const lockedUntil = currentEpoch + lockSeconds;

      try {
        await docClient.send(new PutCommand({
          TableName: config.idempotencyTable,
          Item: {
            idempotencyKey,
            requestHash,
            status: 'IN_PROGRESS',
            method: req.method,
            path: req.originalUrl,
            createdAt: new Date().toISOString(),
            lockedUntil,
            expiresAt,
          },
          ConditionExpression: 'attribute_not_exists(idempotencyKey)',
        }));
      } catch (err) {
        if (err.name !== 'ConditionalCheckFailedException') {
          throw err;
        }

        const existing = await docClient.send(new GetCommand({
          TableName: config.idempotencyTable,
          Key: { idempotencyKey },
        }));

        const item = existing.Item;
        if (!item) {
          return res.status(409).json(conflict('Idempotency record changed during retry. Please retry with the same key.'));
        }

        if (item.requestHash !== requestHash) {
          return res.status(409).json(conflict('Idempotency key reused with different request payload'));
        }

        if (item.status === 'COMPLETED') {
          return res.status(item.statusCode || 200).json(item.responseBody || {});
        }

        return res.status(409).json(conflict('Request with this Idempotency-Key is already in progress. Retry shortly with the same key.', {
          retryAfterSeconds: Math.max(1, (item.lockedUntil || currentEpoch + 5) - currentEpoch),
        }));
      }

      const originalJson = res.json.bind(res);

      res.json = function patchedJson(body) {
        const statusCode = res.statusCode || 200;

        if (statusCode >= 200 && statusCode < 300) {
          docClient.send(new UpdateCommand({
            TableName: config.idempotencyTable,
            Key: { idempotencyKey },
            UpdateExpression: 'SET #status = :status, #statusCode = :statusCode, #responseBody = :responseBody, #completedAt = :completedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
              '#statusCode': 'statusCode',
              '#responseBody': 'responseBody',
              '#completedAt': 'completedAt',
            },
            ExpressionAttributeValues: {
              ':status': 'COMPLETED',
              ':statusCode': statusCode,
              ':responseBody': body || {},
              ':completedAt': new Date().toISOString(),
            },
          })).catch((err) => {
            console.error('Failed to persist idempotency response', err);
          });
        }

        return originalJson(body);
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  requireIdempotency,
};
