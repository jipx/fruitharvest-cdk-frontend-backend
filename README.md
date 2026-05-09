# FruitHarvest Frontend + Backend CDK Project

This project contains a complete **Python AWS CDK v2** deployment for a FruitHarvest teaching application.

It includes:

- Frontend: S3 private bucket + CloudFront
- Backend: Public ALB + private EC2 Auto Scaling Group
- Backend runtime: Nginx reverse proxy + Node.js Express API
- Data: DynamoDB products, inventory, and idempotency tables
- Images: S3 product image bucket with presigned upload URL support
- Operations: SSM Session Manager, CloudWatch agent policy, health checks
- Security: IMDSv2, private EC2, least-privilege access to S3/DynamoDB
- Optional HTTPS: ALB HTTPS listener using ACM certificate ARN
- Backend code deployment: EC2 user data clones your backend repo from GitHub
- Backend architecture: routes, controllers, models, services, config, middleware
- API safety: server-side validation middleware + idempotency middleware

---

## Architecture


```text
Browser
  ├── CloudFront frontend
  │     └── Private S3 frontend bucket
  │
  └── ALB backend
        ├── HTTP :80 for lab mode
        └── Optional HTTPS :443 with ACM certificate
              └── Private EC2 Auto Scaling Group
                    └── Nginx :80 -> Node.js Express :3000
                          ├── DynamoDB Products table
                          ├── DynamoDB Inventory table
                          ├── DynamoDB Idempotency table
                          └── S3 Product Image bucket
```

---

## Project Structure

```text
fruitharvest-cdk-frontend-backend/
├── app.py
├── cdk.json
├── requirements.txt
├── frontend/
│   ├── index.html
│   └── config.js
├── sample_backend/
│   ├── package.json
│   ├── server.js
│   ├── .env.example
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       │   ├── errorMiddleware.js
│       │   ├── validationMiddleware.js
│       │   └── idempotencyMiddleware.js
│       ├── models/
│       ├── routes/
│       └── services/
├── user_data/
│   └── ec2_userdata.sh
└── fruitharvest_cdk/
    ├── network_stack.py
    ├── storage_stack.py
    ├── backend_stack.py
    └── frontend_stack.py
```

---

## 1. Setup Python CDK

Windows PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS/Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

---

## 2. Confirm AWS Account

```bash
aws sts get-caller-identity
```

Expected account example:

```text
628902727523
```

---

## 3. Bootstrap CDK

This project uses the custom bootstrap qualifier `fh2026` to avoid the old inaccessible default bootstrap bucket.

Singapore:

```bash
cdk bootstrap aws://628902727523/ap-southeast-1 --qualifier fh2026
```

Tokyo:

```bash
cdk bootstrap aws://628902727523/ap-northeast-1 --qualifier fh2026
```

The bucket should look like:

```text
cdk-fh2026-assets-628902727523-REGION
```

---

## 4. Deploy HTTP Lab Version

Use this when you do not have an ACM certificate yet.

```powershell
cdk deploy --all `
  -c region=ap-southeast-1 `
  -c backendRepoUrl="https://github.com/YOUR_USERNAME/YOUR_BACKEND_REPO.git" `
  -c backendRepoBranch="main"
```

For Tokyo:

```powershell
cdk deploy --all `
  -c region=ap-northeast-1 `
  -c backendRepoUrl="https://github.com/YOUR_USERNAME/YOUR_BACKEND_REPO.git" `
  -c backendRepoBranch="main"
```

---

## 5. Deploy HTTPS Backend with ACM

Create an ACM certificate manually in the AWS Console first. The certificate must be in the **same region as the ALB**.

Then deploy:

```powershell
cdk deploy --all `
  -c region=ap-southeast-1 `
  -c backendRepoUrl="https://github.com/YOUR_USERNAME/YOUR_BACKEND_REPO.git" `
  -c backendRepoBranch="main" `
  -c certificateArn="arn:aws:acm:ap-southeast-1:628902727523:certificate/YOUR_CERTIFICATE_ID" `
  -c apiDomainName="api.yourdomain.com"
```

Production frontend config should use HTTPS:

```js
window.FRUIT_HARVEST_CONFIG = {
  API_URL: "https://api.yourdomain.com"
};
```

---

## 6. Backend GitHub Repo Requirement

The EC2 user data clones your backend code from GitHub.

Your backend repo root should contain:

```text
package.json
server.js
src/
```

The included `sample_backend/` folder is ready to be pushed as a backend repo.

Example:

```bash
cd sample_backend
git init
git add .
git commit -m "FruitHarvest MVC backend with validation and idempotency"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_BACKEND_REPO.git
git push -u origin main
```

---

## 7. Frontend Upload

After deployment, update `frontend/config.js` with the backend URL.

For HTTP lab mode:

```js
window.FRUIT_HARVEST_CONFIG = {
  API_URL: "http://YOUR-ALB-DNS-NAME"
};
```

For HTTPS production mode:

```js
window.FRUIT_HARVEST_CONFIG = {
  API_URL: "https://api.yourdomain.com"
};
```

Production-friendly upload:

```powershell
$BUCKET="YOUR-FRONTEND-BUCKET-NAME"
$DIST_ID="YOUR_CLOUDFRONT_DISTRIBUTION_ID"

aws s3 sync frontend/ s3://$BUCKET/ `
  --exclude "index.html" `
  --exclude "config.js" `
  --cache-control "public, max-age=31536000, immutable" `
  --delete

aws s3 cp frontend/index.html s3://$BUCKET/index.html `
  --cache-control "no-cache, no-store, must-revalidate" `
  --content-type "text/html"

aws s3 cp frontend/config.js s3://$BUCKET/config.js `
  --cache-control "no-cache, no-store, must-revalidate" `
  --content-type "application/javascript"

aws cloudfront create-invalidation `
  --distribution-id $DIST_ID `
  --paths "/index.html" "/config.js"
```

---

## 8. Idempotent API Design

The backend includes `src/middleware/idempotencyMiddleware.js`.

Protected write routes:

```text
POST /api/v1/products
PUT  /api/v1/products/:productId
PUT  /api/v1/inventory/:productId
POST /api/v1/upload-url
```

Clients must send:

```http
Idempotency-Key: unique-client-generated-key
```

Behavior:

- Same key + same request body returns the original response.
- Same key + different body returns `409 Conflict`.
- Concurrent duplicate key returns `409` while the first request is still in progress.
- Completed responses are stored in DynamoDB and expire through TTL.

Example create product:

```bash
curl -X POST "$API/api/v1/products" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: product-create-apple-001" \
  -d '{"name":"Fuji Apple","sku":"APPLE-FUJI-001","price":3.8,"category":"Fruit","unit":"kg"}'
```

---

## 9. API Tests

Health:

```bash
curl http://YOUR-ALB-DNS-NAME/health
curl http://YOUR-ALB-DNS-NAME/ready
curl http://YOUR-ALB-DNS-NAME/health/deep
```

List products:

```bash
curl http://YOUR-ALB-DNS-NAME/api/v1/products
```

---

## 10. Mixed Content Note

If CloudFront is opened with HTTPS and your ALB is only HTTP, the browser will block API calls.

For lab:

```text
Open CloudFront using http:// and set frontendViewerProtocolPolicy=allow-all
```

Deploy lab HTTP CloudFront behavior:

```powershell
cdk deploy FruitHarvestFrontendStack `
  -c region=ap-southeast-1 `
  -c frontendViewerProtocolPolicy="allow-all"
```

For production:

```text
CloudFront HTTPS frontend -> HTTPS API domain -> ALB HTTPS listener :443
```


### EC2 user data health API fallback

The EC2 user data now guarantees a basic backend health API. It first tries to clone the backend from GitHub. If the repo URL is missing, unreachable, or does not contain `package.json` and `server.js`, user data creates a fallback Express backend with:

```text
GET /health
GET /ready
GET /health/deep
GET /api/v1/products
```

This helps the ALB health check pass during lab troubleshooting. For the full product/inventory/upload/idempotency API, point `backendRepoUrl` to the complete `sample_backend` repo.
