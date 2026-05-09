require('dotenv').config();
const express = require('express');
const cors = require('cors');
const apiRoutes = require('./src/routes');
const { errorHandler, notFoundHandler } = require('./src/middleware/errorMiddleware');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use('/', apiRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, '127.0.0.1', () => {
  console.log(`FruitHarvest API running on port ${PORT}`);
});
