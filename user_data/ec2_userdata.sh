#!/bin/bash
set -xe

exec > >(tee /var/log/fruitharvest-user-data.log | logger -t user-data -s 2>/dev/console) 2>&1

dnf update -y
dnf install -y git nginx nodejs npm

AWS_REGION="__AWS_REGION__"
S3_BUCKET_NAME="__S3_BUCKET_NAME__"
PRODUCTS_TABLE="__PRODUCTS_TABLE__"
INVENTORY_TABLE="__INVENTORY_TABLE__"
IDEMPOTENCY_TABLE="__IDEMPOTENCY_TABLE__"
BACKEND_REPO_URL="__BACKEND_REPO_URL__"
BACKEND_REPO_BRANCH="__BACKEND_REPO_BRANCH__"
APP_DIR="/opt/fruitharvest-api"

rm -rf "$APP_DIR"
mkdir -p "$APP_DIR"

# ------------------------------------------------------------
# Backend source code
# ------------------------------------------------------------
# Preferred path: clone backend code from GitHub.
# Fallback path: create a minimal Express backend directly from user data.
# The fallback always includes /health, /ready, and /health/deep so the ALB
# health check can pass even during classroom/lab troubleshooting.
# ------------------------------------------------------------
if [[ "$BACKEND_REPO_URL" == http* ]]; then
  git clone --branch "$BACKEND_REPO_BRANCH" "$BACKEND_REPO_URL" "$APP_DIR" || true
fi

if [ ! -f "$APP_DIR/package.json" ] || [ ! -f "$APP_DIR/server.js" ]; then
  echo "GitHub backend not found or invalid. Creating fallback backend with health APIs."

  cat > "$APP_DIR/package.json" <<'PKGEOF'
{
  "name": "fruitharvest-api-fallback",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "@aws-sdk/client-dynamodb": "^3.600.0",
    "@aws-sdk/lib-dynamodb": "^3.600.0",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.18.3"
  }
}
PKGEOF

  cat > "$APP_DIR/server.js" <<'SVREOF'
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const REGION = process.env.AWS_REGION || 'ap-southeast-1';
const PRODUCTS_TABLE = process.env.PRODUCTS_TABLE;
const IMAGE_BUCKET = process.env.IMAGE_BUCKET || process.env.S3_BUCKET_NAME;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'fruitharvest-api',
    source: 'user-data-fallback',
    time: new Date().toISOString(),
  });
});

app.get('/ready', (req, res) => {
  res.status(200).json({
    ready: true,
    service: 'fruitharvest-api',
    source: 'user-data-fallback',
  });
});

app.get('/health/deep', async (req, res) => {
  try {
    if (!PRODUCTS_TABLE) {
      return res.status(500).json({
        status: 'error',
        message: 'PRODUCTS_TABLE environment variable is missing',
      });
    }

    await ddb.send(new ScanCommand({ TableName: PRODUCTS_TABLE, Limit: 1 }));

    res.status(200).json({
      status: 'ok',
      dynamodb: 'reachable',
      imageBucket: IMAGE_BUCKET,
      source: 'user-data-fallback',
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      message: err.message,
    });
  }
});

app.get('/api/v1/products', (req, res) => {
  res.status(200).json({
    items: [],
    note: 'Fallback backend is running. Connect a full GitHub backend repo for product CRUD.',
  });
});

app.use((req, res) => {
  res.status(404).json({
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`FruitHarvest fallback API running on port ${PORT}`);
});
SVREOF
fi

cd "$APP_DIR"

cat > .env <<ENVEOF
AWS_REGION=$AWS_REGION
S3_BUCKET_NAME=$S3_BUCKET_NAME
IMAGE_BUCKET=$S3_BUCKET_NAME
PRODUCTS_TABLE=$PRODUCTS_TABLE
INVENTORY_TABLE=$INVENTORY_TABLE
IDEMPOTENCY_TABLE=$IDEMPOTENCY_TABLE
PORT=3000
NODE_ENV=production
ENVEOF

npm install

cat > /etc/systemd/system/fruitharvest-api.service <<SERVICEEOF
[Unit]
Description=FruitHarvest Backend API
After=network.target

[Service]
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
User=root
EnvironmentFile=$APP_DIR/.env

[Install]
WantedBy=multi-user.target
SERVICEEOF

systemctl daemon-reload
systemctl enable fruitharvest-api
systemctl restart fruitharvest-api

# Wait for Node.js backend /health before starting/restarting Nginx.
for i in {1..30}; do
  if curl -fsS http://127.0.0.1:3000/health; then
    echo "Node.js backend /health is OK"
    break
  fi
  echo "Waiting for Node.js backend /health... attempt $i"
  sleep 3
done

cat > /etc/nginx/conf.d/fruitharvest.conf <<NGINXEOF
server {
    listen 80;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINXEOF

rm -f /etc/nginx/conf.d/default.conf || true
systemctl enable nginx
systemctl restart nginx

# Final local health check through Nginx. This is the same path used by ALB.
curl -fsS http://127.0.0.1/health || true
