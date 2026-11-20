import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../i18n/I18nContext'
import { IPost } from '../support/types'
import { searchPosts } from '../support/api'
import SearchResults from './SearchResults'

jest.mock('react-router-dom', () => {
  const { TextDecoder, TextEncoder } = require('util')
  Object.assign(globalThis, { TextDecoder, TextEncoder })
  return jest.requireActual('react-router')
})

jest.mock('../support/api', () => ({
  searchPosts: jest.fn(),
}))

const searchMock = searchPosts as jest.MockedFunction<typeof searchPosts>
const post: IPost = {
  id: 'post-id',
  title: 'Iceland journey',
  subtitle: 'A volcanic island',
  country: 'Iceland',
  countryLabel: 'Iceland',
  continent: 'Europe',
  tourStart: new Date('2024-01-01T00:00:00Z'),
  tourEnd: new Date('2024-01-05T00:00:00Z'),
  imageUrl: '/travel.jpg',
  postGallery: [[{ src: '/travel.jpg' }]],
  textLead: 'A journey around the island',
  textParagraphs: [],
  creator: { id: 'author-id', role: 'author' },
  author: 'Travel author',
  createdAt: new Date('2024-01-01T00:00:00Z'),
  updatedAt: new Date('2024-01-01T00:00:00Z'),
}

const renderSearchResults = (initialPath: string) => render(
  <MemoryRouter initialEntries={[initialPath]}>
    <I18nProvider>
      <SearchResults />
    </I18nProvider>
  </MemoryRouter>,
)

beforeEach(() => {
  window.localStorage.clear()
  searchMock.mockReset()
  searchMock.mockResolvedValue({
    posts: [post],
    total: 13,
    page: 2,
    totalPages: 2,
  })
})

test('loads the URL query and page, updates language, and paginates without losing the query', async () => {
  renderSearchResults('/blog/search?q=Iceland&page=2')

  expect(await screen.findByRole('heading', { name: 'Search results' })).toBeInTheDocument()
  expect(await screen.findByText('Iceland journey')).toBeInTheDocument()
  expect(screen.getByText('13 articles found')).toBeInTheDocument()
  expect(searchMock).toHaveBeenCalledWith('Iceland', 'EN', 2)

  await userEvent.click(screen.getByRole('button', { name: 'Language' }))
  await userEvent.click(screen.getByRole('button', { name: 'PL' }))
  await waitFor(() => expect(searchMock).toHaveBeenLastCalledWith('Iceland', 'PL', 2))
  expect(screen.getByRole('heading', { name: 'Wyniki wyszukiwania' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Poprzednia' }))
  await waitFor(() => expect(searchMock).toHaveBeenLastCalledWith('Iceland', 'PL', 1))
})

test('does not request empty queries and provides an empty-query message', () => {
  renderSearchResults('/blog/search')

  expect(screen.getByText('Enter a phrase to search for articles.')).toBeInTheDocument()
  expect(searchMock).not.toHaveBeenCalled()
})

test('shows a no-results message when the API returns no matching posts', async () => {
  searchMock.mockResolvedValue({
    posts: [],
    total: 0,
    page: 1,
    totalPages: 0,
  })
  renderSearchResults('/blog/search?q=not-found')

  expect(await screen.findByText('No articles found for your search.')).toBeInTheDocument()
  expect(screen.getByText('Try using different keywords.')).toBeInTheDocument()
})

test('shows an error and retries the failed request', async () => {
  searchMock.mockRejectedValueOnce(new Error('Network error'))
  renderSearchResults('/blog/search?q=Iceland')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Search could not be completed. Please try again.',
  )

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(searchMock).toHaveBeenCalledTimes(2))
})
