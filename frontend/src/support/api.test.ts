import { fetchPostByCountry, fetchPostsByCountry, searchPosts, subscribeToNewsletter } from './api'

const originalFetch = global.fetch
const fetchMock = jest.fn()

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
})

afterAll(() => {
  global.fetch = originalFetch
})

test('posts the newsletter email as JSON and returns the backend response', async () => {
  fetchMock.mockResolvedValue({
    status: 200,
    headers: { get: () => 'application/json; charset=utf-8' },
    json: async () => ({ message: 'Żądanie zostało przyjęte' }),
  })

  await expect(subscribeToNewsletter('reader@example.com')).resolves.toEqual({
    status: 200,
    message: 'Żądanie zostało przyjęte',
  })
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/v1\/newsletter\/subscribe$/),
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com', language: 'EN' }),
    },
  )
})

test('rejects non-JSON API responses so the form can show a generic failure', async () => {
  fetchMock.mockResolvedValue({
    status: 500,
    headers: { get: () => 'text/html' },
  })

  await expect(
    subscribeToNewsletter('reader@example.com'),
  ).rejects.toThrow('Newsletter API returned a non-JSON response')
})

test('fetches recent posts for a country with language and limit', async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    headers: { get: () => 'application/json; charset=utf-8' },
    json: async () => ({
      posts: [{
        id: 'post-id',
        country: 'Iceland',
        continent: 'Europe',
        title: 'Iceland',
        subtitle: '',
        textLead: 'A trip',
        textParagraphs: [],
        language: 'PL',
        imageUrl: '/iceland.jpg',
        postGallery: [[{ src: '/iceland.jpg' }]],
        createdAt: '2026-01-01T00:00:00.000Z',
        tourStart: '2026-01-01T00:00:00.000Z',
        tourEnd: '2026-01-05T00:00:00.000Z',
        creator: { id: 'author-id', role: 'author' },
        author: 'Travel author',
      }],
    }),
  })

  await expect(fetchPostsByCountry('Iceland', 'PL', 4)).resolves.toMatchObject([
    { id: 'post-id', country: 'Iceland', language: 'PL' },
  ])
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/v1/posts?country=Iceland&lang=PL&limit=4',
    { method: 'get', headers: { Accept: 'application/json' } },
  )
})

test('does not replace a failed article API response with mock post data', async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    status: 503,
    headers: { get: () => 'application/json; charset=utf-8' },
  })

  await expect(fetchPostByCountry('iceland', 'EN')).rejects.toThrow(
    'API request failed for /blog/tours/details/iceland?lang=EN',
  )
})

test('searches posts with the selected language and page and returns pagination data', async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    headers: { get: () => 'application/json; charset=utf-8' },
    json: async () => ({
      posts: [{
        id: 'post-id',
        country: 'Iceland',
        continent: 'Europe',
        title: 'Iceland',
        subtitle: '',
        textLead: 'A trip',
        textParagraphs: [],
        language: 'PL',
      }],
      total: 13,
      page: 2,
      totalPages: 2,
    }),
  })

  await expect(searchPosts('Iceland', 'PL', 2)).resolves.toMatchObject({
    total: 13,
    page: 2,
    totalPages: 2,
    posts: [{ title: 'Iceland', language: 'PL' }],
  })
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/v1/posts/search?q=Iceland&lang=PL&page=2',
    { method: 'get', headers: { Accept: 'application/json' } },
  )
})
