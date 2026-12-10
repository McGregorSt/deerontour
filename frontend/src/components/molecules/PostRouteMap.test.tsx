jest.mock('maplibre-gl', () => ({
  setWorkerUrl: jest.fn(),
  LngLatBounds: class {
    extend = jest.fn()
  },
  Map: class {
    on = jest.fn()
    remove = jest.fn()
    resize = jest.fn()
  },
  Marker: class {},
}), { virtual: true })
jest.mock('../../maplibreWorker', () => ({}))

import { fireEvent, render, screen } from '@testing-library/react'
import { I18nProvider } from '../../i18n/I18nContext'
import PostRouteMap, { getLegCoordinates } from './PostRouteMap'
import { IPostRoute } from '../../support/types'

const routeWithEveryTransport: IPostRoute = {
  enabled: true,
  title: 'Test journey',
  stops: [
    { id: 'a', order: 1, name: 'A', country: 'A', type: 'start', coordinates: { lng: 1, lat: 2 } },
    { id: 'b', order: 2, name: 'B', country: 'B', type: 'city', coordinates: { lng: 3, lat: 4 } },
    { id: 'c', order: 3, name: 'C', country: 'C', type: 'city', coordinates: { lng: 5, lat: 6 } },
    { id: 'd', order: 4, name: 'D', country: 'D', type: 'city', coordinates: { lng: 7, lat: 8 } },
    { id: 'e', order: 5, name: 'E', country: 'E', type: 'city', coordinates: { lng: 9, lat: 10 } },
    { id: 'f', order: 6, name: 'F', country: 'F', type: 'finish', coordinates: { lng: 11, lat: 12 } },
  ],
  legs: [
    { from: 'a', to: 'b', transport: 'car' },
    { from: 'b', to: 'c', transport: 'plane' },
    { from: 'c', to: 'd', transport: 'train' },
    { from: 'd', to: 'e', transport: 'ferry' },
    { from: 'e', to: 'f', transport: 'walk' },
  ],
}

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

test('shows accessible transport icons and closes the modal with its Close button', () => {
  window.localStorage.removeItem('app-language')
  const previousBodyOverflow = document.body.style.overflow
  const previousDocumentOverflow = document.documentElement.style.overflow
  render(
    <I18nProvider>
      <PostRouteMap route={routeWithEveryTransport} />
    </I18nProvider>,
  )

  fireEvent.click(screen.getByRole('button', { name: 'View route' }))

  expect(document.body.style.overflow).toBe('hidden')
  expect(document.documentElement.style.overflow).toBe('hidden')
  expect(screen.getByRole('img', { name: 'Car' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Plane' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Train' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Ferry' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Walking' })).toBeInTheDocument()

  const closeButton = screen.getByRole('button', { name: 'Close route map' })
  expect(closeButton).toHaveTextContent('Close')
  fireEvent.click(closeButton)

  expect(screen.queryByRole('dialog', { name: 'Test journey' })).not.toBeInTheDocument()
  expect(document.body.style.overflow).toBe(previousBodyOverflow)
  expect(document.documentElement.style.overflow).toBe(previousDocumentOverflow)

  fireEvent.click(screen.getByRole('button', { name: 'View route' }))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Test journey' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'View route' }))
  fireEvent.mouseDown(screen.getByRole('presentation'))
  expect(screen.queryByRole('dialog', { name: 'Test journey' })).not.toBeInTheDocument()
})
