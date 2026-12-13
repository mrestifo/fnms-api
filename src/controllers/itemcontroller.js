// Example resource controller — replace Item with your own domain model.
const boom = require('@hapi/boom')
const Item = require('../models/item')

exports.getItems = async () => Item.find()

exports.getSingleItem = async (req) => {
  const item = await Item.findById(req.params.id)
  if (!item) throw boom.notFound('Item not found')
  return item
}

exports.getSingleItemSchema = {
  description: 'Get item data by id',
  tags: ['Item'],
  summary: 'Retrieve all information for a specific item',
  params: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'item id' }
    },
    required: ['id']
  },
  response: {
    200: {
      description: 'Successful response',
      type: 'object',
      properties: {
        title: { type: 'string', example: 'Item 01' },
        age: { type: 'number', example: 21 },
        services: {
          type: 'object',
          additionalProperties: { type: 'string' },
          example: {
            Service1: '1/2/2020',
            Service2: '3/2/2020',
            AdditionalItem: 'Any String'
          }
        }
      }
    }
  }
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

exports.deleteItem = async (req) => {
  const item = await Item.findByIdAndDelete(req.params.id)
  if (!item) throw boom.notFound('Item not found')
  return item
}
