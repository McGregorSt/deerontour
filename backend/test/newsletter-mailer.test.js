const { afterEach, beforeEach, test } = require('node:test')
const assert = require('node:assert/strict')

const nodemailer = require('nodemailer')
const newsletterMailer = require('../util/newsletterMailer')

const envKeys = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'NEWSLETTER_FROM_EMAIL',
  'NEWSLETTER_SITE_URL',
]
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))
const originalCreateTransport = nodemailer.createTransport

beforeEach(() => {
  process.env.SMTP_HOST = 'smtp.example.test'
  process.env.SMTP_PORT = '587'
  process.env.SMTP_SECURE = 'false'
  process.env.SMTP_USER = 'smtp-user'
  process.env.SMTP_PASSWORD = 'smtp-password'
  process.env.NEWSLETTER_FROM_EMAIL = 'newsletter@deerontour.com'
  process.env.NEWSLETTER_SITE_URL = 'https://deerontour.com'
})

afterEach(() => {
  for (const key of envKeys) {
    if (originalEnv[key] === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = originalEnv[key]
    }
  }
  nodemailer.createTransport = originalCreateTransport
})

test('builds a localized HTML and text confirmation email without connecting to SMTP', async () => {
  let transportOptions
  let sentMessage
  nodemailer.createTransport = (options) => {
    transportOptions = options
    return {
      sendMail: async (message) => {
        sentMessage = message
      },
    }
  }

  await newsletterMailer.sendConfirmationEmail({
    email: 'reader@example.com',
    token: 'A'.repeat(43),
    language: 'PL',
  })

  assert.equal(transportOptions.host, 'smtp.example.test')
  assert.equal(transportOptions.port, 587)
  assert.equal(transportOptions.secure, false)
  assert.equal(sentMessage.to, 'reader@example.com')
  assert.match(sentMessage.subject, /Potwierdź/)
  assert.match(sentMessage.text, /https:\/\/deerontour\.com\/newsletter\/confirm\?token=/)
  assert.match(sentMessage.text, /&lang=PL/)
  assert.match(sentMessage.html, /<a href="https:\/\/deerontour\.com\/newsletter\/confirm\?token=/)
})

test('propagates SMTP delivery failures to the subscription controller', async () => {
  nodemailer.createTransport = () => ({
    sendMail: async () => {
      throw new Error('SMTP unavailable')
    },
  })

  await assert.rejects(
    newsletterMailer.sendConfirmationEmail({
      email: 'reader@example.com',
      token: 'B'.repeat(43),
      language: 'EN',
    }),
    /SMTP unavailable/,
  )
})
