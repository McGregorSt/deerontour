const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')

const {
  createRoutingService,
  processRouteData,
  isValidLineString,
} = require('../services/routingService')

const originalFetch = global.fetch
afterEach(() => {
  global.fetch = originalFetch
})

test('GraphHopper sends [longitude, latitude] car coordinates and stores GeoJSON', async () => {
  let request
  const fetchImpl = async (url, options) => {
    request = { url, options }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        paths: [{
          points: {
            type: 'LineString',
            coordinates: [[16.9252, 52.4064], [14.0, 52.0], [13.405, 52.52]],
          },
          distance: 572000,
        }],
      }),
    }
  }
  const service = createRoutingService({ apiKey: 'test-key', fetchImpl })
  const result = await service.calculateCarRoute(
    { coordinates: { lng: 16.9252, lat: 52.4064 } },
    { coordinates: { lng: 13.405, lat: 52.52 } },
  )

  assert.match(request.url, /api\/1\/route/)
  assert.equal(request.url.includes('test-key'), true)
  const body = JSON.parse(request.options.body)
  assert.equal(body.profile, 'car')
  assert.deepEqual(body.points, [[16.9252, 52.4064], [13.405, 52.52]])
  assert.equal(body.points_encoded, false)
  assert.equal(body.instructions, false)
  assert.equal(body.calc_points, true)
  assert.equal(body.optimize, false)
  assert.equal(result.geometry.type, 'LineString')
  assert.equal(isValidLineString(result.geometry), true)
})

test('processRouteData routes only cars and preserves unchanged car geometry', async () => {
  let carRequests = 0
  const routingService = {
    calculateCarRoute: async () => {
      carRequests++
      return {
        geometry: {
          type: 'LineString',
          coordinates: [[16.9252, 52.4064], [13.405, 52.52]],
        },
        distance: 300,
      }
    },
  }
  const route = {
    enabled: true,
    stops: [
      { id: 'a', order: 1, name: 'Poznan', country: 'Poland', type: 'start', coordinates: { lng: 16.9252, lat: 52.4064 } },
      { id: 'b', order: 2, name: 'Berlin', country: 'Germany', type: 'city', coordinates: { lng: 13.405, lat: 52.52 } },
      { id: 'c', order: 3, name: 'Boston', country: 'USA', type: 'city', coordinates: { lng: -71.0589, lat: 42.3601 } },
    ],
    legs: [
      { from: 'a', to: 'b', transport: 'car' },
      { from: 'b', to: 'c', transport: 'plane' },
    ],
  }

  const first = await processRouteData(route, null, routingService)
  assert.equal(carRequests, 1)
  assert.equal(first.legs[0].routingStatus, 'success')
  assert.equal(first.legs[1].transport, 'plane')
  assert.equal(first.legs[1].routingStatus, 'not_applicable')

  const unchanged = await processRouteData(first, first, routingService)
  assert.equal(carRequests, 1)
  assert.equal(unchanged.legs[0].routingStatus, 'success')
})

test('GraphHopper errors are stored on the leg and do not discard the route', async () => {
  const routingService = {
    calculateCarRoute: async () => {
      throw new Error('GraphHopper request limit was exceeded')
    },
  }
  const route = {
    enabled: true,
    stops: [
      { id: 'a', order: 1, name: 'A', country: 'A', type: 'start', coordinates: { lng: 1, lat: 1 } },
      { id: 'b', order: 2, name: 'B', country: 'B', type: 'finish', coordinates: { lng: 2, lat: 2 } },
    ],
    legs: [{ from: 'a', to: 'b', transport: 'car' }],
  }

  const result = await processRouteData(route, null, routingService)
  assert.equal(result.stops.length, 2)
  assert.equal(result.legs[0].geometry, null)
  assert.equal(result.legs[0].routingStatus, 'error')
  assert.equal(typeof result.legs[0].routingError.message, 'string')
})

test('GraphHopper missing API key returns a safe routing error', async () => {
  const service = createRoutingService({ apiKey: '', fetchImpl: async () => {
    throw new Error('fetch should not be called')
  } })

  await assert.rejects(
    service.calculateCarRoute(
      { coordinates: { lng: 16.9252, lat: 52.4064 } },
      { coordinates: { lng: 13.405, lat: 52.52 } },
    ),
    (error) => error.code === 'missing_api_key',
  )
})

test('GraphHopper authorization response preserves provider message without exposing key', async () => {
  const service = createRoutingService({
    apiKey: 'test-secret',
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: 'API key authentication failed' }),
    }),
  })

  await assert.rejects(
    service.calculateCarRoute(
      { coordinates: { lng: 16.9252, lat: 52.4064 } },
      { coordinates: { lng: 13.405, lat: 52.52 } },
    ),
    (error) =>
      error.code === 'authorization_error' &&
      error.message === 'API key authentication failed',
  )
})
