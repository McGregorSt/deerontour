import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { useI18n } from '../../i18n/I18nContext'
import { fetchPostsByCountry } from '../../support/api'
import { IPost } from '../../support/types'

interface MapPointProps {
  countryCode: string
  countryName: string
  country: string
  continent: string
  countrySlug: string
  x: string
  y: string
  description?: string
}

const StyledPoint = styled.div<{ $x: string; $y: string }>`
  position: absolute;
  top: ${({ $y }) => $y};
  left: ${({ $x }) => $x};
  transform: translate(-50%, -50%);
`

const StyledMarker = styled.button`
  position: relative;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;

  &::before {
    width: 11px;
    height: 11px;
    border: 2px solid #fff;
    border-radius: 50%;
    background: #d72f26;
    box-shadow: 0 0 0 4px rgba(215, 47, 38, 0.18);
    content: '';
    transition: box-shadow 180ms ease, transform 180ms ease;
  }

  &:hover::before,
  &[aria-expanded='true']::before {
    box-shadow: 0 0 0 7px rgba(215, 47, 38, 0.2);
    transform: scale(1.12);
  }

  &:focus-visible {
    outline: 2px solid #a33b2f;
    outline-offset: 0;
  }
`

const StyledPopup = styled.div<{ $visible: boolean; $active: boolean; $alignRight: boolean }>`
  position: absolute;
  z-index: 3;
  bottom: calc(100% + 0.35rem);
  ${({ $alignRight }) => ($alignRight ? 'right: 0;' : 'left: 50%;')}
  width: ${({ $active }) => ($active ? 'min(31rem, 82vw)' : 'max-content')};
  max-width: ${({ $active }) => ($active ? '82vw' : '18rem')};
  min-width: ${({ $active }) => ($active ? '0' : '8rem')};
  max-height: ${({ $active }) => ($active ? 'min(22rem, 70vh)' : '4rem')};
  overflow-y: auto;
  padding: ${({ $active }) => ($active ? '1rem' : '0.55rem 0.75rem')};
  border: 1px solid rgba(38, 39, 32, 0.08);
  border-radius: 0.35rem;
  background: rgba(250, 249, 246, 0.98);
  box-shadow: 0 8px 24px rgba(35, 37, 26, 0.14);
  color: #282923;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  pointer-events: ${({ $visible }) => ($visible ? 'auto' : 'none')};
  transform-origin: ${({ $alignRight }) => ($alignRight ? 'bottom right' : 'bottom center')};
  transform: ${({ $alignRight, $visible }) => (
    `${$alignRight ? 'translateX(0)' : 'translateX(-50%)'}`
    + ` translateY(${$visible ? '0' : '0.35rem'})`
    + ` scale(${$visible ? 1 : 0.97})`
  )};
  transition:
    width 300ms ease-out,
    max-width 300ms ease-out,
    min-width 300ms ease-out,
    max-height 300ms ease-out,
    padding 300ms ease-out,
    opacity 260ms ease-out,
    transform 260ms ease-out,
    visibility 260ms;
  visibility: ${({ $visible }) => ($visible ? 'visible' : 'hidden')};

  h3 {
    overflow: hidden;
    margin: 0;
    font-family: 'Alumni Sans Pinstripe', Georgia, serif;
    font-size: ${({ $active }) => ($active ? '1.65rem' : '1.15rem')};
    font-weight: 400;
    line-height: 1;
    text-overflow: ellipsis;
    white-space: ${({ $active }) => ($active ? 'normal' : 'nowrap')};
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  @media (max-width: 600px) {
    width: ${({ $active }) => ($active ? 'min(20rem, 82vw)' : 'max-content')};
    max-width: ${({ $active }) => ($active ? '82vw' : '18rem')};
  }
`

const StyledDescription = styled.p`
  margin: 0.45rem 0 0.75rem;
  color: #696a62;
  font-size: 0.78rem;
  line-height: 1.4;
`

const StyledActiveContent = styled.div`
  animation: map-popup-content-in 300ms ease-out both;

  @keyframes map-popup-content-in {
    from {
      opacity: 0;
      transform: translateY(0.25rem);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

const StyledCards = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
  margin-top: 0.75rem;

  @media (max-width: 600px) {
    grid-template-columns: repeat(3, minmax(9.5rem, 1fr));
    overflow-x: auto;
    padding-bottom: 0.25rem;
  }
`

const StyledPostCard = styled(Link)`
  min-width: 0;
  overflow: hidden;
  border: 1px solid rgba(38, 39, 32, 0.08);
  border-radius: 0.25rem;
  background: #fff;
  color: #292a24;
  text-decoration: none;
  transition: box-shadow 180ms ease, transform 180ms ease;

  &:hover {
    box-shadow: 0 6px 16px rgba(35, 37, 26, 0.12);
    transform: translateY(-1px);
  }

  &:focus-visible {
    outline: 2px solid #a33b2f;
    outline-offset: 2px;
  }
`

const StyledCardImage = styled.img`
  width: 100%;
  height: 5.5rem;
  object-fit: cover;
`

const StyledCardTitle = styled.span`
  display: -webkit-box;
  overflow: hidden;
  min-height: 2.25rem;
  padding: 0.55rem 0.55rem 0.65rem;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
`

const StyledPopupFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.75rem;
`

const StyledCountryLink = styled(Link)`
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 0.55rem;
  padding: 0 0.85rem;
  border: 1px solid #292a24;
  border-radius: 0.25rem;
  color: #8e332b;
  font-family: 'Montserrat', sans-serif;
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-decoration: none;
  text-transform: uppercase;

  &:hover {
    background: #292a24;
    color: #fff;
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }
`

const MapPoint: React.FC<MapPointProps> = ({
  countryCode,
  countryName,
  country,
  continent,
  countrySlug,
  x,
  y,
  description,
}) => {
  const { language, t } = useI18n()
  const [isHovered, setIsHovered] = useState(false)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [posts, setPosts] = useState<IPost[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const pointRef = useRef<HTMLDivElement>(null)
  const requestedPostsKey = useRef('')
  const isPopupVisible = isHovered || isDetailsOpen
  const countryPostsPath = `/tours?continent=${encodeURIComponent(continent)}&country=${encodeURIComponent(countrySlug)}`

  useEffect(() => {
    if (!isDetailsOpen) return

    const requestKey = `${country}|${language}`
    if (requestedPostsKey.current === requestKey) return
    requestedPostsKey.current = requestKey

    let active = true
    setLoading(true)
    setLoadError(false)
    setPosts([])

    fetchPostsByCountry(country, language, 3)
      .then((result) => {
        if (active) {
          setPosts(result.slice(0, 3))
        }
      })
      .catch((error) => {
        console.error(`Error fetching posts for ${country}:`, error)
        if (active) setLoadError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [country, isDetailsOpen, language])

  useEffect(() => {
    if (!isDetailsOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !pointRef.current?.contains(event.target)) {
        setIsDetailsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isDetailsOpen])

  const handleMarkerClick = () => {
    setIsDetailsOpen((open) => !open)
  }

  return (
    <StyledPoint
      ref={pointRef}
      $x={x}
      $y={y}
      data-country={countryCode}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={(event: React.FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsHovered(false)
          setIsDetailsOpen(false)
        }
      }}
    >
      <StyledMarker
        type='button'
        aria-label={countryName}
        aria-expanded={isDetailsOpen}
        aria-controls={`map-country-${countryCode}`}
        title={countryName}
        onClick={handleMarkerClick}
      />
      <StyledPopup
        id={`map-country-${countryCode}`}
        $visible={isPopupVisible}
        $active={isDetailsOpen}
        $alignRight={Number.parseFloat(x) > 60}
      >
        <h3>{countryName}</h3>
        {isDetailsOpen && (
          <StyledActiveContent>
            {description && <StyledDescription>{description}</StyledDescription>}
            {loading ? (
              <StyledDescription role='status'>{t('map.loading')}</StyledDescription>
            ) : loadError ? (
              <StyledDescription role='alert'>{t('map.loadError')}</StyledDescription>
            ) : posts.length === 0 ? (
              <StyledDescription>{t('map.empty')}</StyledDescription>
            ) : (
              <StyledCards>
                {posts.map((post) => (
                  <StyledPostCard
                    key={post.id}
                    to={`/tours/details/${encodeURIComponent(post.country.toLowerCase())}?postId=${encodeURIComponent(post.id)}`}
                  >
                    <StyledCardImage
                      src={
                        post.postGallery?.[0]?.[0]?.src ||
                        post.imageUrl ||
                        '/assets/6761b2f4d2ca643ca99c2d90/header.jpg'
                      }
                      alt={post.title}
                    />
                    <StyledCardTitle>{post.title}</StyledCardTitle>
                  </StyledPostCard>
                ))}
              </StyledCards>
            )}
            <StyledPopupFooter>
              <StyledCountryLink to={countryPostsPath}>
                {t('map.toursByCountry')} <span aria-hidden='true'>→</span>
              </StyledCountryLink>
            </StyledPopupFooter>
          </StyledActiveContent>
        )}
      </StyledPopup>
    </StyledPoint>
  )
}

export default MapPoint
