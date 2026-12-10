import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as maplibregl from 'maplibre-gl'
import { LngLatBoundsLike, Map as MapLibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../../maplibreWorker'
import styled from 'styled-components'
import { useI18n } from '../../i18n/I18nContext'
import { IPostRoute, IPostRouteLeg, IPostRouteStop, RouteTransport } from '../../support/types'
import closeIcon from '../../assets/share/close.svg'
import { StyledCloseButton } from '../atoms/CloseButton'

const MAP_STYLE_URL =
  process.env.REACT_APP_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/bright'

const StyledPreview = styled.button`
  position: absolute;
  right: clamp(1rem, 4vw, 4rem);
  bottom: 1.75rem;
  z-index: 3;
  width: clamp(280px, 28vw, 340px);
  height: 190px;
  overflow: hidden;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 0.45rem;
  background: #e8ebe8;
  box-shadow: 0 10px 30px rgba(20, 24, 20, 0.24);
  cursor: pointer;

  &:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 3px;
  }

  @media (max-width: 768px) {
    right: 1.25rem;
    bottom: 1.25rem;
    width: 220px;
    height: 145px;
  }

  @media (max-width: 480px) {
    width: 180px;
    height: 118px;
  }

  @media (max-height: 640px) {
    width: 220px;
    height: 145px;
  }
`

const StyledPreviewMap = styled.div`
  width: 100%;
  height: 100%;
  pointer-events: none;

  .maplibregl-control-container,
  .maplibregl-ctrl-attrib {
    display: none;
  }
`

const StyledPreviewLabel = styled.span`
  position: absolute;
  right: 0.55rem;
  bottom: 0.55rem;
  min-height: 30px;
  display: inline-flex;
  align-items: center;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  background: rgba(38, 39, 32, 0.86);
  color: #fff;
  font-family: 'Montserrat', sans-serif;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.04em;
`

const StyledOverlay = styled.div`
  position: fixed;
  z-index: 1200;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  background: rgba(20, 22, 18, 0.72);
  backdrop-filter: blur(8px);
  overscroll-behavior: none;
  animation: route-modal-in 220ms ease-out;

  @keyframes route-modal-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    inset: 0 0 auto;
    height: 100vh;
    height: 100dvh;
    padding: 0;
    place-items: stretch;
  }
`

const StyledModal = styled.div`
  position: relative;
  width: min(1400px, calc(100vw - 2.5rem));
  height: min(90vh, 820px);
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  overflow: hidden;
  border-radius: 0.55rem;
  background: #f8f7f3;
  box-shadow: 0 24px 70px rgba(10, 12, 9, 0.32);
  animation: route-modal-panel-in 220ms ease-out;

  @keyframes route-modal-panel-in {
    from {
      opacity: 0;
      transform: translateY(0.5rem) scale(0.985);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    animation: none;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

const StyledRouteClose = styled(StyledCloseButton)`
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  z-index: 5;
  width: auto;
  min-width: 44px;
  height: 44px;
  min-height: 44px;
  gap: 0.45rem;
  padding: 0.5rem 0.75rem;
  scale: 1;
  opacity: 1;
  color: #fff;
  font-family: 'Montserrat', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  background-color: rgba(204, 52, 52, 0.82);
  backdrop-filter: blur(6px);

  &:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }

  &:hover {
    background-color: rgba(204, 52, 52, 0.96);
  }

  img {
    width: 16px;
    height: 16px;
    filter: brightness(0) invert(1);
  }

  span {
    white-space: nowrap;
  }

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    top: calc(0.75rem + env(safe-area-inset-top, 0px));
    right: calc(0.75rem + env(safe-area-inset-right, 0px));
    padding: 0.35rem 0.55rem;
    gap: 0.3rem;
  }
`

const StyledModalMap = styled.div`
  min-width: 0;
  height: 100%;

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    position: absolute;
    z-index: 0;
    inset: 0;

    .maplibregl-ctrl-top-right {
      top: calc(4.5rem + env(safe-area-inset-top, 0px));
      right: calc(0.75rem + env(safe-area-inset-right, 0px));
    }

    .maplibregl-ctrl-bottom-left,
    .maplibregl-ctrl-bottom-right {
      bottom: calc(38vh + 1.25rem + env(safe-area-inset-bottom, 0px));
    }

    @supports (height: 100dvh) {
      .maplibregl-ctrl-bottom-left,
      .maplibregl-ctrl-bottom-right {
        bottom: calc(38dvh + 1.25rem + env(safe-area-inset-bottom, 0px));
      }
    }
  }
`

const StyledSidePanel = styled.aside`
  min-width: 0;
  /* margin-top: 3rem; */
  overflow-y: auto;
  padding: 1.25rem 1.1rem;
  border-left: 1px solid rgba(38, 39, 32, 0.08);
  background: #f8f7f3;

  h2 {
    margin: 0 0 0.9rem;
    font-family: Georgia, serif;
    font-size: 1.15rem;
    font-weight: 400;
  }

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    position: absolute;
    z-index: 3;
    right: calc(0.75rem + env(safe-area-inset-right, 0px));
    bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));
    left: calc(0.75rem + env(safe-area-inset-left, 0px));
    max-height: 38vh;
    max-height: 38dvh;
    overflow-y: auto;
    scrollbar-width: none;
    -ms-overflow-style: none;
    padding: 0.7rem 0.8rem;
    border: 0;
    border-radius: 0.75rem;
    background: rgba(248, 247, 243, 0.9);
    box-shadow: 0 6px 24px rgba(10, 12, 9, 0.16);
    backdrop-filter: blur(8px);

    &::-webkit-scrollbar {
      display: none;
    }
  }
`

const StyledLegend = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.7rem;
  margin-bottom: 1rem;

  span {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: #62655d;
    font-size: 0.72rem;
  }

  @media (max-width: 900px), (max-height: 500px) and (pointer: coarse) {
    gap: 0.25rem 0.65rem;
    margin-bottom: 0.55rem;

    span {
      min-height: 36px;
      gap: 0.35rem;
    }
  }
`

const StyledLegendLine = styled.i<{ $transport: RouteTransport }>`
  width: 1.5rem;
  height: 0;
  display: inline-block;
  border-top: ${({ $transport }) => {
    if ($transport === 'plane') return '2px dashed #c94a3a'
    if ($transport === 'train') return '3px dotted #45484c'
    if ($transport === 'ferry') return '2px solid #4d78a0'
    if ($transport === 'walk' || $transport === 'walking') return '2px dashed #7a8068'
    return '3px solid #c94a3a'
  }};
`

const StyledLegendIcon = styled.svg`
  width: 1.25rem;
  height: 1.25rem;
  flex: 0 0 auto;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
`

const StyledStops = styled.ol`
  display: grid;
  gap: 0.45rem;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr);
    align-items: center;
    gap: 0.55rem;
    color: #343730;
    font-size: 0.78rem;
  }

  strong {
    display: grid;
    width: 24px;
    height: 24px;
    place-items: center;
    border-radius: 50%;
    background: #c94a3a;
    color: #fff;
    font-size: 0.68rem;
  }
`

const transportKeys: Record<RouteTransport, 'route.transport.car' | 'route.transport.plane' | 'route.transport.train' | 'route.transport.ferry' | 'route.transport.walking'> = {
  car: 'route.transport.car',
  plane: 'route.transport.plane',
  train: 'route.transport.train',
  ferry: 'route.transport.ferry',
  walk: 'route.transport.walking',
  walking: 'route.transport.walking',
}

const transportColors: Record<RouteTransport, string> = {
  car: '#c94a3a',
  plane: '#c94a3a',
  train: '#45484c',
  ferry: '#4d78a0',
  walk: '#7a8068',
  walking: '#7a8068',
}

const TransportLegendIcon: React.FC<{ transport: RouteTransport }> = ({ transport }) => {
  const icon = transport === 'walking' ? 'walk' : transport

  return (
    <StyledLegendIcon
      color={transportColors[transport]}
      viewBox='0 0 24 24'
      aria-hidden='true'
      focusable='false'
    >
      {icon === 'car' && (
        <>
          <path d='M4 13l1.8-5.3A2 2 0 0 1 7.7 6h8.6a2 2 0 0 1 1.9 1.7L20 13v4h-2v-2H6v2H4v-4z' />
          <path d='M5 12h14M7 9h10' />
          <circle cx='7.5' cy='14' r='0.5' />
          <circle cx='16.5' cy='14' r='0.5' />
        </>
      )}
      {icon === 'plane' && (
        <path d='M2.5 13.5 10 12l2.1-8 1.8-.5 1.1 8 6.5 2.2v1.6l-7.5-1-2.2 5.2-1.5.4-.5-5.1-7.3.4z' />
      )}
      {icon === 'train' && (
        <>
          <rect x='5' y='3' width='14' height='15' rx='3' />
          <path d='M8 6h8v5H8zM8 14h.01M16 14h.01M8 18l-2 3M16 18l2 3' />
        </>
      )}
      {icon === 'ferry' && (
        <>
          <path d='M8 5h8v5h3l2 6H4l2-6h2zM8 10h8M3 19c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0' />
        </>
      )}
      {icon === 'walk' && (
        <>
          <circle cx='14' cy='4.5' r='2' />
          <path d='m12 8-2 5 3 2 1 5M12 9l4 2 3 1M10 13l-3 5M12 8l-3 2' />
        </>
      )}
    </StyledLegendIcon>
  )
}

export const getLegCoordinates = (
  leg: IPostRouteLeg,
  stopsById: Map<string, IPostRouteStop>,
): [number, number][] | null => {
  const from = stopsById.get(leg.from)?.coordinates
  const to = stopsById.get(leg.to)?.coordinates
  if (!from || !to) return null
  if (
    leg.geometry &&
    leg.geometry.type === 'LineString' &&
    Array.isArray(leg.geometry.coordinates) &&
    leg.geometry.coordinates.length >= 2 &&
    leg.geometry.coordinates.every((coordinate) =>
      Array.isArray(coordinate) &&
      coordinate.length === 2 &&
      Number.isFinite(coordinate[0]) &&
      Number.isFinite(coordinate[1]),
    )
  ) {
    return leg.geometry.coordinates
  }
  if (leg.transport === 'plane') {
    return getFlightArc([from.lng, from.lat], [to.lng, to.lat])
  }
  return [
    [from.lng, from.lat],
    [to.lng, to.lat],
  ]
}

const getFlightArc = (
  start: [number, number],
  end: [number, number],
): [number, number][] => {
  const toVector = ([longitude, latitude]: [number, number]): [number, number, number] => {
    const lng = longitude * Math.PI / 180
    const lat = latitude * Math.PI / 180
    return [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)]
  }
  const normalize = (vector: [number, number, number]): [number, number, number] => {
    const length = Math.hypot(...vector)
    return length === 0 ? [0, 0, 0] : [vector[0] / length, vector[1] / length, vector[2] / length]
  }
  const dot = (
    first: [number, number, number],
    second: [number, number, number],
  ) => first[0] * second[0] + first[1] * second[1] + first[2] * second[2]
  const cross = (
    first: [number, number, number],
    second: [number, number, number],
  ): [number, number, number] => [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0],
  ]

  const startVector = toVector(start)
  const endVector = toVector(end)
  const cosine = Math.max(-1, Math.min(1, dot(startVector, endVector)))
  const angle = Math.acos(cosine)
  if (angle < 1e-8) return [start, end]

  let normal = normalize(cross(startVector, endVector))
  if (Math.hypot(...normal) === 0) {
    const reference: [number, number, number] =
      Math.abs(startVector[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]
    normal = normalize(cross(startVector, reference))
  }

  const steps = Math.max(32, Math.ceil(angle * 48))
  const arcHeight = Math.min(0.08, angle * 0.12)
  const points: [number, number][] = []

  for (let index = 0; index <= steps; index++) {
    const fraction = index / steps
    const sine = Math.sin(angle)
    const base = Math.abs(sine) < 1e-8
      ? [
          startVector[0] * (1 - fraction) + endVector[0] * fraction,
          startVector[1] * (1 - fraction) + endVector[1] * fraction,
          startVector[2] * (1 - fraction) + endVector[2] * fraction,
        ] as [number, number, number]
      : [
          startVector[0] * Math.sin((1 - fraction) * angle) / sine + endVector[0] * Math.sin(fraction * angle) / sine,
          startVector[1] * Math.sin((1 - fraction) * angle) / sine + endVector[1] * Math.sin(fraction * angle) / sine,
          startVector[2] * Math.sin((1 - fraction) * angle) / sine + endVector[2] * Math.sin(fraction * angle) / sine,
        ] as [number, number, number]
    const height = arcHeight * Math.sin(Math.PI * fraction)
    const curved = normalize([
      base[0] * Math.cos(height) + normal[0] * Math.sin(height),
      base[1] * Math.cos(height) + normal[1] * Math.sin(height),
      base[2] * Math.cos(height) + normal[2] * Math.sin(height),
    ])
    const longitude = Math.atan2(curved[1], curved[0]) * 180 / Math.PI
    const latitude = Math.atan2(curved[2], Math.hypot(curved[0], curved[1])) * 180 / Math.PI
    points.push([longitude, latitude])
  }

  points[0] = start
  points[points.length - 1] = end
  return points
}

interface PostRouteMapProps {
  route: IPostRoute
}

const PostRouteMap: React.FC<PostRouteMapProps> = ({ route }) => {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [mapError, setMapError] = useState(false)
  const previewContainerRef = useRef<HTMLDivElement>(null)
  const modalContainerRef = useRef<HTMLDivElement>(null)
  const previewMapRef = useRef<MapLibreMap | null>(null)
  const modalMapRef = useRef<MapLibreMap | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const stops = useMemo(
    () => route.stops.slice().sort((first, second) => first.order - second.order),
    [route.stops],
  )
  const locatedStops = useMemo(
    () => stops.filter((stop) => (
      stop.coordinates &&
      Number.isFinite(stop.coordinates.lng) &&
      Number.isFinite(stop.coordinates.lat)
    )),
    [stops],
  )

  useEffect(() => {
    if (!previewContainerRef.current || locatedStops.length === 0) return

    const map = new maplibregl.Map({
      container: previewContainerRef.current,
      style: MAP_STYLE_URL,
      attributionControl: false,
      interactive: false,
      dragPan: false,
      scrollZoom: false,
      doubleClickZoom: false,
      touchZoomRotate: false,
    })
    previewMapRef.current = map

    map.on('error', (event) => {
      setMapError(true)
      console.error('PostRouteMap preview MapLibre error:', event.error || event)
    })

    map.on('load', () => {
      setMapError(false)
      addRouteLayers(map, locatedStops, route.legs)
      fitRouteBounds(map, locatedStops, route.legs)
    })

    return () => {
      map.remove()
      previewMapRef.current = null
    }
  }, [locatedStops, route.legs])

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    const previousDocumentOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    previousFocusRef.current = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.documentElement.style.overflow = previousDocumentOverflow
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open || !modalContainerRef.current || locatedStops.length === 0) return

    const map = new maplibregl.Map({
      container: modalContainerRef.current,
      style: MAP_STYLE_URL,
      attributionControl: {},
    })
    modalMapRef.current = map

    map.on('error', (event) => {
      setMapError(true)
      console.error('PostRouteMap modal MapLibre error:', event.error || event)
    })

    map.on('load', () => {
      setMapError(false)
      addRouteLayers(map, locatedStops, route.legs)
      fitRouteBounds(map, locatedStops, route.legs)
      map.resize()
    })

    const resizeFrame = window.requestAnimationFrame(() => map.resize())
    const handleResize = () => {
      map.resize()
      fitRouteBounds(map, locatedStops, route.legs)
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)

    return () => {
      window.cancelAnimationFrame(resizeFrame)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
      map.remove()
      modalMapRef.current = null
    }
  }, [locatedStops, open, route.legs])

  if (!route.enabled || locatedStops.length === 0) return null

  const uniqueTransports = Array.from(new Set(route.legs.map((leg) => leg.transport)))

  return (
    <>
      <StyledPreview
        type='button'
        aria-label={t('route.viewRoute')}
        onClick={() => setOpen(true)}
      >
        <StyledPreviewMap ref={previewContainerRef} />
        <StyledPreviewLabel>
          {mapError ? t('route.mapUnavailable') : `${t('route.viewRoute')} →`}
        </StyledPreviewLabel>
      </StyledPreview>

      {open && createPortal(
        <StyledOverlay
          role='presentation'
          onMouseDown={(event: React.MouseEvent<HTMLDivElement>) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <StyledModal
            role='dialog'
            aria-modal='true'
            aria-label={route.title || t('route.title')}
          >
            <StyledRouteClose
              ref={closeButtonRef}
              type='button'
              aria-label={t('route.close')}
              onClick={() => setOpen(false)}
            >
              <img src={closeIcon} alt='' />
              <span>{t('route.closeButton')}</span>
            </StyledRouteClose>
            <StyledModalMap ref={modalContainerRef} />
            <StyledSidePanel>
              {/* <h2>{route.title || t('route.title')}</h2> */}
              <StyledLegend role='group' aria-label={t('route.legend')}>
                {uniqueTransports.map((transport) => (
                  <span
                    key={transport}
                    role='img'
                    aria-label={t(transportKeys[transport])}
                    title={t(transportKeys[transport])}
                  >
                    <StyledLegendLine $transport={transport} aria-hidden='true' />
                    <TransportLegendIcon transport={transport} />
                  </span>
                ))}
              </StyledLegend>
              <StyledStops>
                {stops.map((stop, index) => (
                  <li key={stop.id}>
                    <strong>{index + 1}</strong>
                    <span>{stop.name}</span>
                  </li>
                ))}
              </StyledStops>
            </StyledSidePanel>
          </StyledModal>
        </StyledOverlay>,
        document.body,
      )}
    </>
  )
}

const fitRouteBounds = (
  map: MapLibreMap,
  stops: IPostRouteStop[],
  legs: IPostRouteLeg[] = [],
) => {
  const stopsById = new Map(stops.map((stop) => [stop.id, stop]))
  const coordinates: [number, number][] = []

  stops.forEach((stop) => {
    if (stop.coordinates) coordinates.push([stop.coordinates.lng, stop.coordinates.lat])
  })
  legs.forEach((leg) => {
    const legCoordinates = getLegCoordinates(leg, stopsById)
    if (legCoordinates) coordinates.push(...legCoordinates)
  })

  if (coordinates.length === 0) return
  if (coordinates.length === 1) {
    const coordinate = coordinates[0]
    if (coordinate) map.setCenter(coordinate)
    map.setZoom(11)
    return
  }

  const bounds = coordinates.reduce(
    (result, coordinate) => result.extend(coordinate),
    new maplibregl.LngLatBounds(
      coordinates[0],
      coordinates[0],
    ),
  )
  map.fitBounds(bounds as LngLatBoundsLike, {
    padding: 32,
    maxZoom: 12,
  })
}

const addRouteLayers = (
  map: MapLibreMap,
  stops: IPostRouteStop[],
  legs: IPostRouteLeg[],
) => {
  const stopsById = new Map(stops.map((stop) => [stop.id, stop]))
  const legFeatures = legs
    .map((leg) => ({
      leg,
      coordinates: getLegCoordinates(leg, stopsById),
    }))
    .filter((item): item is { leg: IPostRouteLeg; coordinates: [number, number][] } =>
      Boolean(item.coordinates && item.coordinates.length >= 2),
    )

  if (legFeatures.length > 0 && !map.getSource('post-route-legs')) {
    map.addSource('post-route-legs', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: legFeatures.map(({ leg, coordinates }) => ({
          type: 'Feature',
          properties: { transport: leg.transport },
          geometry: { type: 'LineString', coordinates },
        })),
      },
    })

    const transportTypes: RouteTransport[] = ['car', 'plane', 'train', 'ferry', 'walk', 'walking']
    transportTypes.forEach((transport) => {
      map.addLayer({
        id: `post-route-leg-${transport}`,
        type: 'line',
        source: 'post-route-legs',
        filter: ['==', ['get', 'transport'], transport],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': transportColors[transport],
          'line-width':
            transport === 'plane'
              ? 2
              : transport === 'train'
                ? 3
                : transport === 'walk' || transport === 'walking'
                  ? 1.5
                  : 3,
          'line-dasharray':
            transport === 'plane'
              ? [4, 3]
              : transport === 'train'
                ? [2, 2]
                : transport === 'walk' || transport === 'walking'
                  ? [1, 3]
                  : [1, 0],
          'line-opacity': transport === 'plane' ? 0.82 : 1,
        },
      })
    })
  }

  const duplicateCounts = new Map<string, number>()
  stops.forEach((stop, index) => {
    const coordinateKey = `${stop.coordinates!.lng},${stop.coordinates!.lat}`
    const occurrence = duplicateCounts.get(coordinateKey) || 0
    duplicateCounts.set(coordinateKey, occurrence + 1)

    const marker = document.createElement('div')
    marker.textContent = String(index + 1)
    marker.style.width = '28px'
    marker.style.height = '28px'
    marker.style.display = 'grid'
    marker.style.placeItems = 'center'
    marker.style.border = '2px solid #fff'
    marker.style.borderRadius = '50%'
    marker.style.background = '#c94a3a'
    marker.style.color = '#fff'
    marker.style.font = '700 12px Montserrat, sans-serif'
    marker.style.boxShadow = '0 3px 10px rgba(20,22,18,.22)'
    marker.title = stop.name

    new maplibregl.Marker({ element: marker, offset: [occurrence * 8, -occurrence * 8] })
      .setLngLat([stop.coordinates!.lng, stop.coordinates!.lat])
      .addTo(map)
  })
}

export default PostRouteMap
