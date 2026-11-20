import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import { confirmNewsletterSubscription, NewsletterConfirmationResult } from '../support/api'
import { useI18n } from '../i18n/I18nContext'

type ConfirmationState = NewsletterConfirmationResult | 'loading'

const StyledConfirmation = styled.main`
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: clamp(1.25rem, 5vw, 4rem);
  background: #f7f6f2;
  color: #282923;
  font-family: 'Montserrat', sans-serif;

  section {
    width: min(100%, 38rem);
    padding: clamp(1.5rem, 6vw, 3.5rem);
    border: 1px solid rgba(38, 39, 32, 0.1);
    background: #fff;
    box-shadow: 0 12px 40px rgba(35, 37, 26, 0.08);
  }

  h1 {
    margin: 0 0 1rem;
    font-family: 'Alumni Sans Pinstripe', Georgia, serif;
    font-size: clamp(2.5rem, 8vw, 4rem);
    font-weight: 400;
    line-height: 1;
  }

  p {
    margin: 0;
    color: #696a62;
    font-size: 0.95rem;
    line-height: 1.7;
  }
`

const getMessageKey = (state: ConfirmationState) => {
  switch (state) {
    case 'confirmed':
      return 'newsletter.confirmed'
    case 'already_confirmed':
      return 'newsletter.alreadyConfirmed'
    case 'expired':
      return 'newsletter.expired'
    case 'invalid':
      return 'newsletter.invalidToken'
    case 'error':
      return 'newsletter.confirmError'
    default:
      return 'newsletter.confirmLoading'
  }
}

const NewsletterConfirmation: React.FC = () => {
  const { t } = useI18n()
  const [state, setState] = useState<ConfirmationState>('loading')

  useEffect(() => {
    let isMounted = true
    const query = new URLSearchParams(window.location.search)
    const token = query.get('token')
    window.history.replaceState(window.history.state, '', window.location.pathname)

    if (!token) {
      setState('invalid')
      return () => {
        isMounted = false
      }
    }

    confirmNewsletterSubscription(token)
      .then((result) => {
        if (isMounted) setState(result)
      })
      .catch(() => {
        if (isMounted) setState('error')
      })

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <StyledConfirmation>
      <section>
        <h1>Deer On Tour</h1>
        <p role='status' aria-live='polite'>{t(getMessageKey(state))}</p>
      </section>
    </StyledConfirmation>
  )
}

export default NewsletterConfirmation
