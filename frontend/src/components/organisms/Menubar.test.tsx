import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import Menubar from './Menubar'
import { I18nProvider } from '../../i18n/I18nContext'

jest.mock('react-router-dom', () => {
  const { TextDecoder, TextEncoder } = require('util')
  Object.assign(globalThis, { TextDecoder, TextEncoder })
  return jest.requireActual('react-router')
})

const LocationDisplay: React.FC = () => {
  const location = useLocation()
  return <output data-testid='current-location'>{`${location.pathname}${location.search}`}</output>
}

const renderMenubar = (initialPath = '/') => render(
  <MemoryRouter initialEntries={[initialPath]}>
    <I18nProvider>
      <Menubar />
      <LocationDisplay />
    </I18nProvider>
  </MemoryRouter>,
)

beforeEach(() => {
  window.localStorage.clear()
})

test('renders navigation and the mobile menu toggle', () => {
  renderMenubar()

  expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /contact/i })).toHaveAttribute('href', '/contact')
  expect(screen.getByRole('button', { name: /open navigation menu/i })).toHaveAttribute('aria-expanded', 'false')
})

test('uses the homepage hero navbar treatment on the tours landing page', () => {
  renderMenubar('/tours')

  const header = screen.getByRole('banner')
  const styles = window.getComputedStyle(header)

  expect(styles.position).toBe('fixed')
  expect(styles.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(header.nextElementSibling).toHaveStyle({ height: '0' })
  expect(screen.getByRole('button', { name: /open navigation menu/i })).toHaveAttribute('aria-expanded', 'false')
})

test('uses a solid header and reserves its layout space on other internal pages', () => {
  renderMenubar('/contact')

  const header = screen.getByRole('banner')
  const styles = window.getComputedStyle(header)

  expect(styles.position).toBe('fixed')
  expect(styles.backgroundColor).toBe('rgb(255, 255, 255)')
  expect(header.nextElementSibling).toHaveStyle({ height: '6.75rem' })
  expect(screen.getByRole('button', { name: /open navigation menu/i })).toHaveAttribute('aria-expanded', 'false')
})

test('shows a contextual back link on individual posts', () => {
  renderMenubar('/tours/details/iceland')

  expect(screen.getByRole('link', { name: /back/i })).toHaveAttribute('href', '/tours')

  const header = screen.getByRole('banner')
  expect(window.getComputedStyle(header).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(header.nextElementSibling).toHaveStyle({ height: '0' })
})

test('opens the mobile menu and locks background scrolling', async () => {
  renderMenubar()

  const toggle = screen.getByRole('button', { name: /open navigation menu/i })
  await userEvent.click(toggle)

  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(document.body.style.overflow).toBe('hidden')
  expect(screen.getByRole('link', { name: /contact/i })).toHaveAttribute('href', '/contact')
})

test('closes the mobile menu with Escape and restores focus', async () => {
  renderMenubar()

  const toggle = screen.getByRole('button', { name: /open navigation menu/i })
  await userEvent.click(toggle)
  fireEvent.keyDown(document, { key: 'Escape' })

  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(document.body.style.overflow).toBe('')
  expect(toggle).toHaveFocus()
})

test('closes the mobile menu after choosing a route', async () => {
  renderMenubar()

  const toggle = screen.getByRole('button', { name: /open navigation menu/i })
  await userEvent.click(toggle)
  await userEvent.click(screen.getByRole('link', { name: /contact/i }))

  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(document.body.style.overflow).toBe('')
})

test('keeps the mobile navigation open until a route is selected or Escape is pressed', async () => {
  renderMenubar()

  const toggle = screen.getByRole('button', { name: /open navigation menu/i })
  await userEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(document.body.style.overflow).toBe('hidden')

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(document.body.style.overflow).toBe('')
  expect(toggle).toHaveFocus()

  await userEvent.click(toggle)
  await userEvent.click(screen.getByRole('link', { name: /contact/i }))
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(document.body.style.overflow).toBe('')
})

test('changes language and closes the language list with Escape', async () => {
  renderMenubar()

  const languageToggle = screen.getByRole('button', { name: 'Language' })
  await userEvent.click(languageToggle)
  const languageOptions = screen.getByRole('group', { name: 'Language', hidden: true })
  expect(languageOptions).toBeVisible()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(languageOptions).not.toBeVisible()
  expect(languageToggle).toHaveFocus()

  await userEvent.click(languageToggle)
  await userEvent.click(screen.getByRole('button', { name: 'PL' }))

  expect(screen.getByRole('link', { name: /strona główna/i })).toBeInTheDocument()
  expect(window.localStorage.getItem('app-language')).toBe('PL')
})

test('closes the language list when clicking outside it', async () => {
  renderMenubar()

  await userEvent.click(screen.getByRole('button', { name: 'Language' }))
  const languageOptions = screen.getByRole('group', { name: 'Language', hidden: true })
  fireEvent.pointerDown(document.body)

  expect(languageOptions).not.toBeVisible()
})

test('opens the search input with focus, clears it, and closes it with Escape', async () => {
  renderMenubar()

  const searchToggle = screen.getByRole('button', { name: 'Search' })
  await userEvent.click(searchToggle)
  const input = screen.getByRole('searchbox', { name: 'Search articles' })
  expect(input).toHaveFocus()

  await userEvent.type(input, 'Iceland')
  expect(input).toHaveValue('Iceland')
  await userEvent.click(screen.getByRole('button', { name: 'Clear search query' }))
  expect(input).toHaveValue('')

  fireEvent.keyDown(input, { key: 'Escape' })
  expect(searchToggle).toHaveFocus()
  expect(screen.queryByRole('searchbox', { name: 'Search articles' })).not.toBeInTheDocument()

  await userEvent.click(searchToggle)
  expect(screen.getByRole('searchbox', { name: 'Search articles' })).toHaveFocus()
})

test('submits the search phrase to the results URL on Enter', async () => {
  renderMenubar()

  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  const input = screen.getByRole('searchbox', { name: 'Search articles' })
  await userEvent.type(input, 'Iceland{enter}')

  expect(screen.getByTestId('current-location')).toHaveTextContent('/blog/search?q=Iceland')
})
