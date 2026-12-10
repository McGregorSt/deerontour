const crypto = require('node:crypto')
const { UniqueConstraintError } = require('sequelize')
const sequelize = require('../util/database')
const NewsletterSubscriber = require('../models/newsletterSubscriber')
const newsletterMailer = require('../util/newsletterMailer')

const TOKEN_BYTES = 32
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000
const RESEND_COOLDOWN_MS = 5 * 60 * 1000
const ACCEPTED_MESSAGE = 'Jeśli adres wymaga potwierdzenia, sprawdź skrzynkę i folder ze spamem. Jeśli wiadomość nie dotrze, ponów próbę później.'

const isValidEmail = (email) =>
  email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

const findSubscriber = (email, transaction) =>
  NewsletterSubscriber.findOne({
    where: sequelize.where(
      sequelize.fn('LOWER', sequelize.col('email')),
      email,
    ),
    transaction,
    lock: transaction.LOCK.UPDATE,
  })

const isUniqueConstraintError = (error) =>
  error instanceof UniqueConstraintError ||
  (error && error.name === 'SequelizeUniqueConstraintError')

const createToken = () => {
  const token = crypto.randomBytes(TOKEN_BYTES).toString('base64url')
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  return { token, tokenHash }
}

const prepareConfirmation = async (email) =>
  sequelize.transaction(async (transaction) => {
    let subscriber = await findSubscriber(email, transaction)
    if (subscriber && ['confirmed', 'active'].includes(subscriber.status)) {
      return null
    }

    const now = new Date()
    if (subscriber?.status === 'pending') {
      const lastSentAt = subscriber.confirmationLastSentAt
        ? new Date(subscriber.confirmationLastSentAt).getTime()
        : 0
      if (lastSentAt && now.getTime() - lastSentAt < RESEND_COOLDOWN_MS) {
        return null
      }
    } else if (subscriber?.status === 'unsubscribed') {
      await subscriber.update({
        status: 'pending',
        confirmedAt: null,
        unsubscribedAt: null,
        confirmationTokenHash: null,
        confirmationTokenExpiresAt: null,
        confirmationLastSentAt: null,
      }, { transaction })
    } else if (!subscriber) {
      subscriber = await NewsletterSubscriber.create({
        email,
        status: 'pending',
      }, { transaction })
    }

    const { token, tokenHash } = createToken()
    await subscriber.update({
      status: 'pending',
      confirmationTokenHash: tokenHash,
      confirmationTokenExpiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
      confirmationLastSentAt: now,
    }, { transaction })

    return { id: subscriber.id, token, tokenHash }
  })

const isSameHash = (storedHash, tokenHash) => {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false
  }
  const storedDigest = Buffer.from(storedHash, 'hex')
  const providedDigest = Buffer.from(tokenHash, 'hex')
  return storedDigest.length === providedDigest.length &&
    crypto.timingSafeEqual(storedDigest, providedDigest)
}

exports.subscribe = async (req, res) => {
  const rawEmail = req.body && req.body.email
  if (typeof rawEmail !== 'string') {
    return res.status(400).json({ message: 'Podaj prawidłowy adres e-mail' })
  }

  const email = rawEmail.trim().toLowerCase()
  if (!email || !isValidEmail(email)) {
    return res.status(400).json({ message: 'Podaj prawidłowy adres e-mail' })
  }

  let confirmation
  try {
    try {
      confirmation = await prepareConfirmation(email)
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error
      confirmation = await prepareConfirmation(email)
    }
  } catch (error) {
    console.error('Newsletter subscription preparation failed:', {
      code: error && (error.code || error.name) ? error.code || error.name : 'UNKNOWN',
    })
    return res.status(500).json({ message: 'Wystąpił błąd serwera' })
  }

  if (confirmation) {
    const language = req.body.language === 'PL' ? 'PL' : 'EN'
    try {
      await newsletterMailer.sendConfirmationEmail({
        email,
        token: confirmation.token,
        language,
      })
    } catch (error) {
      console.error('Newsletter confirmation email delivery failed:', {
        code: error && error.code ? error.code : 'UNKNOWN',
      })
      try {
        await NewsletterSubscriber.update(
          { confirmationLastSentAt: null },
          {
            where: {
              id: confirmation.id,
              confirmationTokenHash: confirmation.tokenHash,
            },
          },
        )
      } catch (updateError) {
        console.error('Newsletter retry state update failed:', {
          code: updateError && updateError.code ? updateError.code : 'UNKNOWN',
        })
      }
    }
  }

  return res.status(202).json({ message: ACCEPTED_MESSAGE })
}

exports.confirm = async (req, res) => {
  const { token } = req.query
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ result: 'invalid' })
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const subscriber = await NewsletterSubscriber.findOne({
        where: { confirmationTokenHash: tokenHash },
        transaction,
        lock: transaction.LOCK.UPDATE,
      })

      if (!subscriber || !isSameHash(subscriber.confirmationTokenHash, tokenHash)) {
        return 'invalid'
      }
      if (['confirmed', 'active'].includes(subscriber.status)) {
        return 'already_confirmed'
      }
      if (subscriber.status !== 'pending') {
        return 'invalid'
      }
      if (
        !subscriber.confirmationTokenExpiresAt ||
        new Date(subscriber.confirmationTokenExpiresAt).getTime() <= Date.now()
      ) {
        return 'expired'
      }

      await subscriber.update({
        status: 'confirmed',
        confirmedAt: new Date(),
        confirmationTokenHash: null,
        confirmationTokenExpiresAt: null,
        confirmationLastSentAt: null,
      }, { transaction })
      return 'confirmed'
    })

    const statusCode = result === 'expired' ? 410 : result === 'invalid' ? 400 : 200
    return res.status(statusCode).json({ result })
  } catch (error) {
    console.error('Newsletter confirmation failed:', {
      code: error && (error.code || error.name) ? error.code || error.name : 'UNKNOWN',
    })
    return res.status(500).json({ result: 'error' })
  }
}

exports.constants = {
  TOKEN_TTL_MS,
  RESEND_COOLDOWN_MS,
}
