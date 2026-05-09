# Postman Import

Import both files into Postman:

1. `FruitHarvest_API.postman_collection.json`
2. `FruitHarvest.postman_environment.json`

Set `baseUrl` to your backend URL:

```text
http://YOUR-ALB-DNS-NAME
```

or HTTPS production API domain:

```text
https://api.yourdomain.com
```

The write requests already include `Idempotency-Key` headers.
