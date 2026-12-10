const nodemailer = require('nodemailer')

const content = {
  EN: {
    subject: 'Confirm your Deer On Tour newsletter subscription',
    intro: 'Please confirm your email address to receive the Deer On Tour newsletter.',
    action: 'Confirm my subscription',
    ignore: 'If you did not request this, you can safely ignore this message.',
    expiry: 'This confirmation link expires in 24 hours.',
  },
  PL: {
    subject: 'Potwierdź subskrypcję newslettera Deer On Tour',
    intro: 'Potwierdź swój adres e-mail, aby otrzymywać newsletter Deer On Tour.',
    action: 'Potwierdzam subskrypcję',
    ignore: 'Jeśli nie wysyłano prośby o zapis, możesz zignorować tę wiadomość.',
    expiry: 'Link potwierdzający wygaśnie za 24 godziny.',
  },
}

const getSettings = () => {
  const host = process.env.SMTP_HOST
  const port = Number(process.env.SMTP_PORT)
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD
  const from = process.env.NEWSLETTER_FROM_EMAIL
  const secureSetting = process.env.SMTP_SECURE
  const siteUrlSetting = process.env.NEWSLETTER_SITE_URL

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !user || !pass || !from || !['true', 'false'].includes(secureSetting) ||
      !siteUrlSetting) {
    throw new Error('Newsletter SMTP configuration is incomplete')
  }
  const siteUrl = new URL(siteUrlSetting)
  if (
    siteUrl.protocol !== 'https:' ||
    !['deerontour.com', 'www.deerontour.com'].includes(siteUrl.hostname)
  ) {
    throw new Error('Newsletter site URL must use https://deerontour.com')
  }

  return {
    host,
    port,
    user,
    pass,
    from,
    siteUrl: siteUrl.origin,
    secure: secureSetting === 'true',
  }
}

exports.sendConfirmationEmail = async ({ email, token, language }) => {
  const settings = getSettings()
  const copy = content[language] || content.EN
  const confirmationUrl = new URL('/newsletter/confirm', settings.siteUrl)
  confirmationUrl.searchParams.set('token', token)
  confirmationUrl.searchParams.set('lang', language === 'PL' ? 'PL' : 'EN')
  const link = confirmationUrl.toString()
  const transporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: settings.user, pass: settings.pass },
  })

  await transporter.sendMail({
    from: settings.from,
    to: email,
    subject: copy.subject,
    text: `${copy.intro}\n\n${copy.action}: ${link}\n\n${copy.expiry}\n${copy.ignore}`,
    html: `<p>${copy.intro}</p><p><a href="${link}">${copy.action}</a></p><p>${copy.expiry}</p><p>${copy.ignore}</p>`,
  })
}
