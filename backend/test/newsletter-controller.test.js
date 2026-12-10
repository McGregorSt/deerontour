const { afterEach, beforeEach, test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')

const NewsletterSubscriber = require('../models/newsletterSubscriber')
const sequelize = require('../util/database')
const newsletterController = require('../controllers/newsletter')
const newsletterMailer = require('../util/newsletterMailer')

const originalFindOne = NewsletterSubscriber.findOne
const originalCreate = NewsletterSubscriber.create
const originalUpdate = NewsletterSubscriber.update
const originalTransaction = sequelize.transaction
const originalSendConfirmationEmail = newsletterMailer.sendConfirmationEmail

let findResult
let createdSubscribers
let sentMessages
let findCalls

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode
    return this
  },
  json(body) {
    this.body = body
    return this
  },
})

const createSubscriber = (attributes = {}) => ({
  id: 1,
  ...attributes,
  async update(values) {
    Object.assign(this, values)
    return this
  },
})

const submit = (body) => newsletterController.subscribe({ body }, createResponse())

beforeEach(() => {
  findResult = null
  createdSubscribers = []
  sentMessages = []
  findCalls = 0

  sequelize.transaction = async (callback) =>
    callback({ LOCK: { UPDATE: 'UPDATE' } })
  NewsletterSubscriber.findOne = async () => {
    findCalls += 1
    return findResult
  }
  NewsletterSubscriber.create = async (attributes) => {
    const subscriber = createSubscriber(attributes)
    createdSubscribers.push(subscriber)
    return subscriber
  }
  NewsletterSubscriber.update = async (attributes, options) => {
    const subscriber = createdSubscribers.find(
      (item) => item.id === options.where.id &&
        item.confirmationTokenHash === options.where.confirmationTokenHash,
    )
    if (subscriber) Object.assign(subscriber, attributes)
    return [subscriber ? 1 : 0]
  }
  newsletterMailer.sendConfirmationEmail = async (message) => {
    sentMessages.push(message)
  }
})

afterEach(() => {
  NewsletterSubscriber.findOne = originalFindOne
  NewsletterSubscriber.create = originalCreate
  NewsletterSubscriber.update = originalUpdate
  sequelize.transaction = originalTransaction
  newsletterMailer.sendConfirmationEmail = originalSendConfirmationEmail
})

test('saves a new subscriber as pending and sends a hashed-token confirmation', async () => {
  const response = await submit({ email: 'reader@example.com', language: 'EN' })
  const subscriber = createdSubscribers[0]
  const message = sentMessages[0]
  const hash = crypto.createHash('sha256').update(message.token).digest('hex')

  assert.equal(subscriber.status, 'pending')
  assert.equal(subscriber.confirmationTokenHash, hash)
  assert.notEqual(subscriber.confirmationTokenHash, message.token)
  assert.equal(subscriber.confirmationTokenHash.length, 64)
  assert.ok(subscriber.confirmationTokenExpiresAt instanceof Date)
  assert.equal(message.email, 'reader@example.com')
  assert.equal(response.statusCode, 202)
})

test('trims and lowercases email addresses before database lookup and mail delivery', async () => {
  const response = await submit({ email: '  READER@Example.COM  ' })

  assert.equal(createdSubscribers[0].email, 'reader@example.com')
  assert.equal(sentMessages[0].email, 'reader@example.com')
  assert.equal(response.statusCode, 202)
})

for (const body of [
  {},
  { email: '' },
  { email: '   ' },
  { email: 'not-an-email' },
  { email: 'reader@example.com'.repeat(20) },
  { email: ['reader@example.com'] },
]) {
  test(`rejects invalid email input (${JSON.stringify(body)})`, async () => {
    const response = await submit(body)

    assert.equal(findCalls, 0)
    assert.equal(response.statusCode, 400)
    assert.equal(sentMessages.length, 0)
  })
}

test('does not create a duplicate or resend to a pending address within the cooldown', async () => {
  findResult = createSubscriber({
    email: 'reader@example.com',
    status: 'pending',
    confirmationLastSentAt: new Date(),
  })

  const response = await submit({ email: 'reader@example.com' })

  assert.equal(createdSubscribers.length, 0)
  assert.equal(sentMessages.length, 0)
  assert.equal(response.statusCode, 202)
})

test('does not resend confirmation to a confirmed address', async () => {
  findResult = createSubscriber({
    email: 'reader@example.com',
    status: 'confirmed',
    confirmedAt: new Date(),
  })

  const response = await submit({ email: 'reader@example.com' })

  assert.equal(createdSubscribers.length, 0)
  assert.equal(sentMessages.length, 0)
  assert.equal(response.statusCode, 202)
})

test('resends to a pending address with a new token and invalidates the previous hash', async () => {
  const previousHash = crypto.createHash('sha256').update('old-token').digest('hex')
  findResult = createSubscriber({
    email: 'reader@example.com',
    status: 'pending',
    confirmationTokenHash: previousHash,
    confirmationLastSentAt: new Date(Date.now() - 6 * 60 * 1000),
  })

  await submit({ email: 'reader@example.com', language: 'PL' })

  const nextHash = crypto.createHash('sha256').update(sentMessages[0].token).digest('hex')
  assert.equal(createdSubscribers.length, 0)
  assert.equal(findResult.confirmationTokenHash, nextHash)
  assert.notEqual(findResult.confirmationTokenHash, previousHash)
  assert.equal(sentMessages[0].language, 'PL')
})

test('confirms a valid token, records the date, and clears token fields', async () => {
  const token = 'A'.repeat(43)
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  findResult = createSubscriber({
    status: 'pending',
    confirmationTokenHash: tokenHash,
    confirmationTokenExpiresAt: new Date(Date.now() + 60_000),
  })

  const response = createResponse()
  await newsletterController.confirm({ query: { token } }, response)

  assert.equal(response.body.result, 'confirmed')
  assert.equal(response.statusCode, 200)
  assert.equal(findResult.status, 'confirmed')
  assert.ok(findResult.confirmedAt instanceof Date)
  assert.equal(findResult.confirmationTokenHash, null)
  assert.equal(findResult.confirmationTokenExpiresAt, null)
})

test('rejects malformed or unknown confirmation tokens', async () => {
  const response = createResponse()
  await newsletterController.confirm({ query: { token: 'invalid' } }, response)

  assert.equal(response.statusCode, 400)
  assert.equal(response.body.result, 'invalid')
  assert.equal(findCalls, 0)
})

test('rejects expired confirmation tokens without confirming the subscriber', async () => {
  const token = 'B'.repeat(43)
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  findResult = createSubscriber({
    status: 'pending',
    confirmationTokenHash: tokenHash,
    confirmationTokenExpiresAt: new Date(Date.now() - 1),
  })

  const response = createResponse()
  await newsletterController.confirm({ query: { token } }, response)

  assert.equal(response.statusCode, 410)
  assert.equal(response.body.result, 'expired')
  assert.equal(findResult.status, 'pending')
})

test('does not allow a successfully confirmed token to be reused', async () => {
  const token = 'C'.repeat(43)
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  findResult = createSubscriber({
    status: 'pending',
    confirmationTokenHash: tokenHash,
    confirmationTokenExpiresAt: new Date(Date.now() + 60_000),
  })

  const firstResponse = createResponse()
  await newsletterController.confirm({ query: { token } }, firstResponse)
  const secondResponse = createResponse()
  await newsletterController.confirm({ query: { token } }, secondResponse)

  assert.equal(firstResponse.body.result, 'confirmed')
  assert.equal(secondResponse.body.result, 'invalid')
  assert.equal(findResult.status, 'confirmed')
})

test('a resend invalidates the previous confirmation token', async () => {
  const previousToken = 'D'.repeat(43)
  const previousHash = crypto.createHash('sha256').update(previousToken).digest('hex')
  findResult = createSubscriber({
    status: 'pending',
    confirmationTokenHash: previousHash,
    confirmationTokenExpiresAt: new Date(Date.now() + 60_000),
    confirmationLastSentAt: new Date(Date.now() - 6 * 60 * 1000),
  })
  await submit({ email: 'reader@example.com' })

  const response = createResponse()
  await newsletterController.confirm({ query: { token: previousToken } }, response)

  assert.equal(response.body.result, 'invalid')
  assert.equal(findResult.status, 'pending')
})

test('an SMTP failure leaves the address pending and permits an immediate retry', async () => {
  newsletterMailer.sendConfirmationEmail = async () => {
    const error = new Error('SMTP unavailable')
    error.code = 'ECONNECTION'
    throw error
  }

  const firstResponse = await submit({ email: 'reader@example.com' })
  const subscriber = createdSubscribers[0]
  assert.equal(firstResponse.statusCode, 202)
  assert.equal(subscriber.status, 'pending')
  assert.equal(subscriber.confirmationLastSentAt, null)
  assert.ok(subscriber.confirmationTokenHash)

  newsletterMailer.sendConfirmationEmail = async (message) => {
    sentMessages.push(message)
  }
  findResult = subscriber
  const retryResponse = await submit({ email: 'reader@example.com' })

  assert.equal(retryResponse.statusCode, 202)
  assert.equal(sentMessages.length, 1)
  assert.ok(subscriber.confirmationLastSentAt instanceof Date)
})
