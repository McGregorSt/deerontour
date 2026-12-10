jest.mock('maplibre-gl', () => ({
  setWorkerUrl: jest.fn(),
  LngLatBounds: class {
    extend = jest.fn()
  },
  Map: class {},
  Marker: class {},
}), { virtual: true })
jest.mock('../../maplibreWorker', () => ({}))

import { getLegCoordinates } from './PostRouteMap'

test('uses saved GeoJSON geometry for car legs and preserves [lng, lat]', () => {
  const stops = new Map([
    ['a', { id: 'a', order: 1, name: 'A', country: 'A', type: 'start' as const, coordinates: { lng: 16.9252, lat: 52.4064 } }],
    ['b', { id: 'b', order: 2, name: 'B', country: 'B', type: 'city' as const, coordinates: { lng: 13.405, lat: 52.52 } }],
  ])

  const coordinates = getLegCoordinates({
    from: 'a',
    to: 'b',
    transport: 'car',
    geometry: {
      type: 'LineString',
      coordinates: [[16.9252, 52.4064], [15.2, 52.3], [13.405, 52.52]],
    },
  }, stops)

  expect(coordinates).toEqual([
    [16.9252, 52.4064],
    [15.2, 52.3],
    [13.405, 52.52],
  ])
})

test('generates a curved great-circle arc for a plane leg without saved geometry', () => {
  const stops = new Map([
    ['a', { id: 'a', order: 1, name: 'A', country: 'A', type: 'start' as const, coordinates: { lng: 1, lat: 2 } }],
    ['b', { id: 'b', order: 2, name: 'B', country: 'B', type: 'finish' as const, coordinates: { lng: 3, lat: 4 } }],
  ])

  const coordinates = getLegCoordinates({
    from: 'a',
    to: 'b',
    transport: 'plane',
  }, stops)!

  expect(coordinates.length).toBeGreaterThan(2)
  expect(coordinates[0]).toEqual([1, 2])
  expect(coordinates[coordinates.length - 1]).toEqual([3, 4])
  expect(coordinates[Math.floor(coordinates.length / 2)]).not.toEqual([2, 3])
})

test('generates a curved arc for long-distance flights and preserves endpoint order', () => {
  const stops = new Map([
    ['a', { id: 'a', order: 1, name: 'New York', country: 'USA', type: 'start' as const, coordinates: { lng: -74.006, lat: 40.7128 } }],
    ['b', { id: 'b', order: 2, name: 'London', country: 'UK', type: 'finish' as const, coordinates: { lng: -0.1276, lat: 51.5072 } }],
  ])
  const coordinates = getLegCoordinates({
    from: 'a',
    to: 'b',
    transport: 'plane',
  }, stops)!

  expect(coordinates.length).toBeGreaterThan(32)
  expect(coordinates[0]).toEqual([-74.006, 40.7128])
  expect(coordinates[coordinates.length - 1]).toEqual([-0.1276, 51.5072])
  expect(coordinates.every(([longitude, latitude]) =>
    Number.isFinite(longitude) && Number.isFinite(latitude) &&
    longitude >= -180 && longitude <= 180 &&
    latitude >= -90 && latitude <= 90,
  )).toBe(true)
})
