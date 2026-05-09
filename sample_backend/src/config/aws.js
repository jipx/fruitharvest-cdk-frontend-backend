const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');
const { S3Client } = require('@aws-sdk/client-s3');
const { config } = require('./env');

const dynamoClient = new DynamoDBClient({ region: config.region });
const ddb = DynamoDBDocumentClient.from(dynamoClient);
const s3 = new S3Client({ region: config.region });

module.exports = { ddb, s3 };
