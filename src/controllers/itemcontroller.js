// Example resource controller — replace Item with your own domain model.
const boom = require('@hapi/boom')
const Item = require('../models/item')

// List with pagination, title search, and sorting:
//   GET /api/v1/items?page=2&limit=10&q=foo&sort=-createdAt
exports.getItems = async (req) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  const filter = req.query.q
    ? { title: { $regex: req.query.q, $options: 'i' } }
    : {}
  const sort = req.query.sort || '-createdAt'
  const [data, total] = await Promise.all([
    Item.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Item.countDocuments(filter)
  ])
  return { data, page, limit, total, totalPages: Math.ceil(total / limit) }
}

exports.getSingleItem = async (req) => {
  const item = await Item.findById(req.params.id)
  if (!item) throw boom.notFound('Item not found')
  return item
}

exports.addItem = async (req, reply) => {
  const item = await new Item(req.body).save()
  return reply.code(201).send(item)
}

exports.updateItem = async (req) => {
  const update = await Item.findByIdAndUpdate(req.params.id, req.body, {
    returnDocument: 'after',
    runValidators: true
  })
  if (!update) throw boom.notFound('Item not found')
  return update
}

// Admin-only route (see routes): role example.
exports.deleteItem = async (req) => {
  const item = await Item.findByIdAndDelete(req.params.id)
  if (!item) throw boom.notFound('Item not found')
  return item
}
