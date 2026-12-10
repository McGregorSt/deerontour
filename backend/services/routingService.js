const DEFAULT_TIMEOUT_MS = 15000

class RoutingError extends Error {
  constructor(code, message, statusCode) {
    super(message)
    this.name = 'RoutingError'
    this.code = code
    this.statusCode = statusCode
  }
}

const isValidCoordinatePair = (coordinate) =>
  Array.isArray(coordinate) &&
  coordinate.length === 2 &&
  Number.isFinite(coordinate[0]) &&
  Number.isFinite(coordinate[1]) &&
  coordinate[0] >= -180 &&
  coordinate[0] <= 180 &&
  coordinate[1] >= -90 &&
  coordinate[1] <= 90

const isValidLineString = (geometry) =>
  geometry &&
  geometry.type === 'LineString' &&
  Array.isArray(geometry.coordinates) &&
  geometry.coordinates.length >= 2 &&
  geometry.coordinates.every(isValidCoordinatePair)

const getStopCoordinates = (stop) => {
  const coordinates = stop && stop.coordinates
  if (
    !coordinates ||
    !Number.isFinite(coordinates.lng) ||
    !Number.isFinite(coordinates.lat)
  ) {
    return null
  }
  return [coordinates.lng, coordinates.lat]
}

const graphHopperError = (responseStatus, data) => {
  if (responseStatus === 401 || responseStatus === 403) {
    const message = data && typeof data.message === 'string'
      ? data.message
      : 'GraphHopper rejected the API key.'
    return new RoutingError('authorization_error', message, responseStatus)
  }
  if (responseStatus === 429) {
    const message = data && typeof data.message === 'string'
      ? data.message
      : 'GraphHopper API request limit was exceeded.'
    return new RoutingError('rate_limit', message, responseStatus)
  }
  if (responseStatus === 400) {
    const message = data && typeof data.message === 'string'
      ? data.message
      : 'GraphHopper could not route the supplied coordinates.'
    return new RoutingError('invalid_request', message, responseStatus)
  }
  if (responseStatus >= 500) {
    const message = data && typeof data.message === 'string'
      ? data.message
      : 'GraphHopper is currently unavailable.'
    return new RoutingError('provider_error', message, responseStatus)
  }
  const message = data && typeof data.message === 'string'
    ? data.message
    : 'GraphHopper could not calculate the route.'
  return new RoutingError('routing_error', message, responseStatus)
}

const createRoutingService = ({
  apiKey = process.env.GRAPHHOPPER_API_KEY,
  fetchImpl = global.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) => ({
  async calculateCarRoute(start, end) {
    const startPoint = getStopCoordinates(start)
    const endPoint = getStopCoordinates(end)
    if (!startPoint || !endPoint) {
      throw new RoutingError('invalid_coordinates', 'A route stop has invalid or missing coordinates.')
    }
    if (!apiKey || !apiKey.trim()) {
      throw new RoutingError('missing_api_key', 'GraphHopper API key is not configured.')
    }
    if (typeof fetchImpl !== 'function') {
      throw new RoutingError('provider_error', 'GraphHopper HTTP client is unavailable.')
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)

    let response
    let data
    try {
      response = await fetchImpl(
        `https://graphhopper.com/api/1/route?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            profile: 'car',
            points: [startPoint, endPoint],
            points_encoded: false,
            instructions: false,
            calc_points: true,
            optimize: false,
          }),
          signal: controller.signal,
        },
      )
      data = await response.json()
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw new RoutingError('timeout', 'GraphHopper route calculation timed out.')
      }
      throw new RoutingError('connection_error', 'Could not connect to GraphHopper.')
    } finally {
      clearTimeout(timeout)
    }

    if (!response.ok) {
      throw graphHopperError(response.status, data)
    }

    const path = data && Array.isArray(data.paths) ? data.paths[0] : null
    const rawGeometry = path && path.points
    let geometry = null

    if (rawGeometry && rawGeometry.type === 'LineString') {
      geometry = rawGeometry
    } else if (rawGeometry && Array.isArray(rawGeometry.coordinates)) {
      geometry = { type: 'LineString', coordinates: rawGeometry.coordinates }
    } else if (Array.isArray(rawGeometry)) {
      geometry = { type: 'LineString', coordinates: rawGeometry }
    }

    if (!isValidLineString(geometry)) {
      throw new RoutingError('no_route', 'GraphHopper did not return a usable route geometry.')
    }

    return {
      geometry,
      distance: Number.isFinite(path.distance) ? path.distance : undefined,
      time: Number.isFinite(path.time) ? path.time : undefined,
    }
  },
})

const normalizeTransport = (transport) => transport === 'walking' ? 'walk' : transport

const processRouteData = async (routeData, previousRouteData, routingService) => {
  if (!routeData || !routeData.enabled) return routeData

  const previousStops = new Map(
    (previousRouteData && Array.isArray(previousRouteData.stops) ? previousRouteData.stops : [])
      .map((stop) => [stop.id, stop]),
  )
  const currentStops = new Map(routeData.stops.map((stop) => [stop.id, stop]))
  const previousLegs = new Map(
    (previousRouteData && Array.isArray(previousRouteData.legs) ? previousRouteData.legs : [])
      .map((leg) => [`${leg.from}->${leg.to}`, leg]),
  )

  const legs = await Promise.all(routeData.legs.map(async (leg) => {
    const transport = normalizeTransport(leg.transport)
    if (transport !== 'car') {
      return {
        ...leg,
        transport,
        geometry: leg.geometry && isValidLineString(leg.geometry) ? leg.geometry : null,
        routingStatus: 'not_applicable',
      }
    }

    const start = currentStops.get(leg.from)
    const end = currentStops.get(leg.to)
    const previousLeg = previousLegs.get(`${leg.from}->${leg.to}`)
    const previousStart = previousStops.get(leg.from)
    const previousEnd = previousStops.get(leg.to)
    const coordinatesChanged =
      JSON.stringify(start && start.coordinates) !== JSON.stringify(previousStart && previousStart.coordinates) ||
      JSON.stringify(end && end.coordinates) !== JSON.stringify(previousEnd && previousEnd.coordinates)
    const transportChanged = previousLeg && normalizeTransport(previousLeg.transport) !== 'car'
    const existingGeometry = previousLeg && isValidLineString(previousLeg.geometry)
      ? previousLeg.geometry
      : isValidLineString(leg.geometry) ? leg.geometry : null

    if (!coordinatesChanged && !transportChanged && existingGeometry) {
      return {
        ...leg,
        transport,
        geometry: existingGeometry,
        routingStatus: 'success',
        ...(previousLeg && previousLeg.distance !== undefined ? { distance: previousLeg.distance } : {}),
      }
    }

    try {
      const result = await routingService.calculateCarRoute(start, end)
      return {
        ...leg,
        transport,
        geometry: result.geometry,
        routingStatus: 'success',
        ...(result.distance !== undefined ? { distance: result.distance } : {}),
      }
    } catch (error) {
      console.error('GraphHopper route calculation failed:', {
        leg: `${leg.from}->${leg.to}`,
        code: error && error.code ? error.code : 'routing_error',
        message: error && error.message ? error.message : 'Could not calculate the car route.',
      })
      return {
        ...leg,
        transport,
        geometry: null,
        routingStatus: 'error',
        routingError: {
          code: error && error.code ? error.code : 'routing_error',
          message: error && error.message ? error.message : 'Could not calculate the car route.',
        },
      }
    }
  }))

  return { ...routeData, stops: routeData.stops, legs }
}

const routingService = createRoutingService()

module.exports = {
  RoutingError,
  createRoutingService,
  processRouteData,
  isValidLineString,
  routingService,
}
