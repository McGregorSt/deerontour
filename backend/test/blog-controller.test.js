const { afterEach, test } = require('node:test')
const assert = require('node:assert/strict')

const Post = require('../models/post')
const PostTranslation = require('../models/postTranslation')
const sequelize = require('../util/database')
const blogController = require('../controllers/blog')

const originalFindAll = Post.findAll
const originalCreate = Post.create
const originalBulkCreate = PostTranslation.bulkCreate
const originalTransaction = sequelize.transaction
const originalQuery = sequelize.query

afterEach(() => {
  Post.findAll = originalFindAll
  Post.create = originalCreate
  PostTranslation.bulkCreate = originalBulkCreate
  sequelize.transaction = originalTransaction
  sequelize.query = originalQuery
})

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

test('getPostByCountry filters country case-insensitively and sorts newest first', async () => {
  let query
  Post.findAll = (options) => {
    query = options
    return Promise.resolve([])
  }

  const response = createResponse()
  blogController.getPostByCountry(
    { query: { country: '  Vietnam  ' } },
    response,
    assert.fail,
  )

  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(query.where.logic, 'vietnam')
  assert.equal(query.where.attribute.fn, 'LOWER')
  assert.deepEqual(query.order, [['createdAt', 'DESC']])
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body, { posts: [] })
})

test('getPostByCountry omits the country filter when country is not provided', async () => {
  let query
  Post.findAll = (options) => {
    query = options
    return Promise.resolve([])
  }

  const response = createResponse()
  blogController.getPostByCountry({ query: {} }, response, assert.fail)

  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(Object.hasOwn(query, 'where'), false)
  assert.deepEqual(query.order, [['createdAt', 'DESC']])
  assert.equal(response.statusCode, 200)
})

test('getPostByCountry rejects non-string or blank country values', () => {
  const response = createResponse()

  blogController.getPostByCountry(
    { query: { country: ['Vietnam', 'Poland'] } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 400)
  assert.equal(response.body.message, 'Parametr country musi być nazwą kraju')
})

test('getPostByCountry applies a valid limit and selected language', async () => {
  let query
  Post.findAll = (options) => {
    query = options
    return Promise.resolve([])
  }

  const response = createResponse()
  blogController.getPostByCountry(
    { query: { country: 'Vietnam', limit: '4', lang: 'PL' } },
    response,
    assert.fail,
  )

  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(query.limit, 4)
  assert.equal(query.include[0].where.language, 'PL')
  assert.deepEqual(query.order, [['createdAt', 'DESC']])
})

test('getPosts remains available for the existing posts endpoint', async () => {
  let query
  Post.findAll = (options) => {
    query = options
    return Promise.resolve([])
  }

  const response = createResponse()
  blogController.getPosts({ query: {} }, response, assert.fail)

  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(typeof blogController.getPosts, 'function')
  assert.equal(Object.hasOwn(query, 'where'), false)
  assert.deepEqual(query.order, [['createdAt', 'DESC']])
  assert.equal(response.statusCode, 200)
})

test('searchPosts searches the selected language, normalizes accents, and paginates', async () => {
  let query
  let options
  sequelize.query = (sql, queryOptions) => {
    query = sql
    options = queryOptions
    return Promise.resolve([{
      posts: [{ id: 'post-id', title: 'Łódź' }],
      total: '13',
    }])
  }

  const response = createResponse()
  await blogController.searchPosts(
    { query: { q: 'ŁÓDŹ   Kraków', lang: 'pl', page: '2' } },
    response,
  )

  assert.equal(options.replacements.language, 'PL')
  assert.equal(options.replacements.term0, '%lodz%')
  assert.equal(options.replacements.term1, '%krakow%')
  assert.equal(options.replacements.limit, 12)
  assert.equal(options.replacements.offset, 12)
  assert.match(query, /pt\.language = :language/)
  assert.match(query, /ORDER BY relevance ASC/)
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body, {
    posts: [{ id: 'post-id', title: 'Łódź' }],
    total: 13,
    page: 2,
    totalPages: 2,
  })
})

test('searchPosts rejects empty queries and invalid pagination without querying the database', async () => {
  let queryCalled = false
  sequelize.query = () => {
    queryCalled = true
    return Promise.resolve([])
  }

  const emptyQueryResponse = createResponse()
  await blogController.searchPosts({ query: { q: '  ' } }, emptyQueryResponse)
  assert.equal(emptyQueryResponse.statusCode, 400)

  const invalidPageResponse = createResponse()
  await blogController.searchPosts(
    { query: { q: 'Iceland', page: '0' } },
    invalidPageResponse,
  )
  assert.equal(invalidPageResponse.statusCode, 400)
  assert.equal(queryCalled, false)
})

test('createPost saves mapData coordinates', async () => {
  let createdPost
  Post.create = (postData) => {
    createdPost = postData
    return Promise.resolve({ id: 'post-id' })
  }
  PostTranslation.bulkCreate = () => Promise.resolve([])
  sequelize.transaction = (callback) => callback({})

  const response = createResponse()
  blogController.createPost(
    {
      body: {
        mapData: { x: 19.94, y: 50.06 },
        translations: {
          EN: { title: 'Title', countryLabel: 'Country' },
          PL: { title: 'Tytuł', countryLabel: 'Kraj' },
        },
      },
    },
    response,
    assert.fail,
  )

  await new Promise((resolve) => setImmediate(resolve))

  assert.deepEqual(createdPost.mapData, { x: 19.94, y: 50.06 })
  assert.equal(response.statusCode, 201)
})

test('createPost rejects mapData without numeric x and y coordinates', () => {
  const response = createResponse()
  blogController.createPost(
    {
      body: {
        mapData: { x: '19.94', y: 50.06 },
      },
    },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 400)
  assert.match(response.body.message, /mapData/)
})

test('createPost saves valid route data', async () => {
  let createdPost
  Post.create = (postData) => {
    createdPost = postData
    return Promise.resolve({ id: 'post-id' })
  }
  PostTranslation.bulkCreate = () => Promise.resolve([])
  sequelize.transaction = (callback) => callback({})

  const response = createResponse()
  blogController.createPost(
    {
      body: {
        routeData: {
          enabled: true,
          title: 'East Coast',
          stops: [
            {
              id: 'ny',
              order: 1,
              name: 'New York',
              country: 'USA',
              type: 'start',
              coordinates: { lng: -74, lat: 40.7 },
            },
          ],
          legs: [],
        },
        translations: {
          EN: { title: 'Title', countryLabel: 'Country' },
          PL: { title: 'Tytuł', countryLabel: 'Kraj' },
        },
      },
    },
    response,
    assert.fail,
  )

  await new Promise((resolve) => setImmediate(resolve))

  assert.deepEqual(createdPost.routeData.stops[0].coordinates, { lng: -74, lat: 40.7 })
  assert.equal(response.statusCode, 201)
})

test('createPost rejects invalid route transport data', () => {
  const response = createResponse()
  blogController.createPost(
    {
      body: {
        routeData: {
          enabled: true,
          stops: [
            { id: 'ny', order: 1, name: 'New York', country: 'USA', type: 'start' },
          ],
          legs: [{ from: 'ny', to: 'missing', transport: 'car' }],
        },
        translations: {
          EN: { title: 'Title', countryLabel: 'Country' },
          PL: { title: 'Tytuł', countryLabel: 'Kraj' },
        },
      },
    },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 400)
  assert.match(response.body.message, /trasy/)
})

test('updatePostRoute updates an existing post without replacing its article data', async () => {
  const updatedRoute = {
    enabled: true,
    title: 'Test route',
    stops: [
      { id: 'ny', order: 1, name: 'New York', country: 'USA', type: 'start', coordinates: { lng: -74.006, lat: 40.7128 } },
    ],
    legs: [],
  }
  let updatedData
  const post = {
    routeData: null,
    update: async (data) => {
      updatedData = data
      post.routeData = data.routeData
    },
  }
  const originalFindByPk = Post.findByPk
  Post.findByPk = async () => post

  try {
    const response = createResponse()
    await blogController.updatePostRoute(
      {
        params: { id: 'post-id' },
        body: { routeData: updatedRoute },
      },
      response,
    )

    assert.equal(response.statusCode, 200)
    assert.deepEqual(updatedData.routeData, updatedRoute)
  } finally {
    Post.findByPk = originalFindByPk
  }
})
