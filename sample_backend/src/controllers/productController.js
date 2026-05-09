const ProductModel = require('../models/productModel');
const productService = require('../services/productService');

async function list(req, res, next) {
  try {
    const items = await productService.listProducts();
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

async function get(req, res, next) {
  try {
    const item = await productService.getProduct(req.params.productId);
    if (!item) return res.status(404).json({ error: 'Product not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const item = ProductModel.createProduct(req.validatedBody);
    const saved = await productService.saveProduct(item);
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const item = ProductModel.updateProduct(req.params.productId, req.validatedBody);
    const saved = await productService.saveProduct(item);
    res.json(saved);
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const result = await productService.deleteProduct(req.params.productId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, get, create, update, remove };
