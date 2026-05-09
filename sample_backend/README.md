# FruitHarvest Backend Sample

This sample backend uses a clean MVC-style Node.js Express structure with reusable server-side validation middleware.

```text
sample_backend/
├── package.json
├── server.js
└── src/
    ├── config/
    │   ├── aws.js
    │   └── env.js
    ├── controllers/
    │   ├── healthController.js
    │   ├── inventoryController.js
    │   ├── productController.js
    │   └── uploadController.js
    ├── middleware/
    │   ├── errorMiddleware.js
    │   └── validationMiddleware.js
    ├── models/
    │   ├── inventoryModel.js
    │   └── productModel.js
    ├── routes/
    │   ├── healthRoutes.js
    │   ├── index.js
    │   ├── inventoryRoutes.js
    │   ├── productRoutes.js
    │   └── uploadRoutes.js
    └── services/
        ├── inventoryService.js
        ├── productService.js
        └── uploadService.js
```

## Responsibility split

- `routes`: URL mapping and request validation middleware composition.
- `controllers`: HTTP request/response handling only.
- `models`: object construction and final defensive validation.
- `services`: AWS DynamoDB/S3 access.
- `config`: environment and AWS SDK clients.
- `middleware`: common error handling and server-side request validation.

## Validation middleware

`src/middleware/validationMiddleware.js` validates requests before they reach controllers.

Covered validation rules:

- Product body validation for `POST /api/v1/products` and `PUT /api/v1/products/:productId`
- Product ID path parameter validation for product and inventory routes
- Inventory body validation for `PUT /api/v1/inventory/:productId`
- Upload body validation for `POST /api/v1/upload-url`
- Content type allow-list for image uploads: `image/jpeg`, `image/png`, `image/webp`, `image/gif`
- Safe filename, SKU, warehouse ID, and image key patterns
- Numeric validation for `price` and `stock`
- Length limits for common text fields

Invalid requests return HTTP `400` with a structured response:

```json
{
  "statusCode": 400,
  "message": "Product validation failed",
  "details": [
    {
      "field": "price",
      "message": "price must be a valid non-negative number"
    }
  ]
}
```

## Example invalid product request

```bash
curl -X POST http://localhost:3000/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Apple","sku":"bad sku with space","price":-1}'
```

Expected response: `400 Bad Request`.

## Local run

```bash
npm install
cp .env.example .env
npm start
```

On EC2, the CDK user data writes `.env` automatically.

## Idempotency Design

Write APIs require an `Idempotency-Key` header so retries do not create duplicate products or duplicate inventory updates.

Protected routes:

```text
POST /api/v1/products
PUT  /api/v1/products/:productId
PUT  /api/v1/inventory/:productId
POST /api/v1/upload-url
```

Example header:

```http
Idempotency-Key: product-create-apple-001
```

Expected behavior:

1. First request with a new key is processed normally.
2. Retry with the same key and the same body returns the original saved response.
3. Reuse of the same key with a different body returns `409 Conflict`.
4. Concurrent duplicate requests return `409` while the first request is in progress.

The middleware stores retry state in DynamoDB using the `IDEMPOTENCY_TABLE` environment variable. The table uses TTL through the `expiresAt` attribute.
