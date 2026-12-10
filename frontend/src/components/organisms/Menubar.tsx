import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { useI18n } from '../../i18n/I18nContext'
import { Language, TranslationKey } from '../../i18n/translations'
import Logo from '../molecules/Logo'

const StyledMenubar = styled.header<{
  $isHeroPage: boolean
  $isScrolled: boolean
  $mobileMenuOpen: boolean
}>`
  position: fixed;
  inset: ${({ $isScrolled }) => ($isScrolled ? '0.75rem 1.25rem auto' : '0 0 auto')};
  z-index: 990;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: ${({ $isScrolled }) => ($isScrolled ? 'calc(100% - 2.5rem)' : '100%')};
  height: ${({ $isScrolled }) => ($isScrolled ? '5.5rem' : '6.75rem')};
  border-radius: ${({ $isScrolled }) => ($isScrolled ? '50px' : '0')};
  padding: 0 clamp(1.25rem, 5vw, 5rem);
  background-color: ${({ $isHeroPage, $isScrolled, $mobileMenuOpen }) => {
    if ($mobileMenuOpen) return 'rgba(248, 247, 243, 0.98)'
    if ($isHeroPage && !$isScrolled) return 'transparent'
    return $isScrolled ? 'rgba(250, 249, 246, 0.58)' : '#fff'
  }};
  color: ${({ $isHeroPage, $isScrolled, $mobileMenuOpen }) =>
    !$isHeroPage || $isScrolled || $mobileMenuOpen ? '#262720' : '#fff'};
  backdrop-filter: ${({ $isScrolled }) => ($isScrolled ? 'blur(18px) saturate(180%)' : 'none')};
  -webkit-backdrop-filter: ${({ $isScrolled }) => ($isScrolled ? 'blur(18px) saturate(180%)' : 'none')};
  box-shadow: ${({ $isScrolled }) =>
    $isScrolled ? '0 8px 28px rgba(35, 37, 26, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.65)' : 'none'};
  border-bottom: ${({ $isScrolled }) =>
    $isScrolled ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid transparent'};
  isolation: isolate;
  font-family: 'Montserrat', sans-serif;
  transition:
    inset 300ms ease,
    width 300ms ease,
    height 300ms ease,
    border-radius 300ms ease,
    background-color 300ms ease,
    color 300ms ease,
    box-shadow 300ms ease,
    backdrop-filter 300ms ease,
    -webkit-backdrop-filter 300ms ease;

  &::before {
    position: absolute;
    z-index: 0;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(180deg, rgba(5, 8, 7, 0.78) 0%, rgba(5, 8, 7, 0.36) 68%, rgba(5, 8, 7, 0) 100%);
    content: '';
    opacity: ${({ $isHeroPage, $isScrolled, $mobileMenuOpen }) =>
      $isHeroPage && !$isScrolled && !$mobileMenuOpen ? 1 : 0};
    pointer-events: none;
    transition: opacity 300ms ease;
  }

  @media (max-width: 1024px) {
    inset: ${({ $isScrolled }) => ($isScrolled ? '0.5rem 0.5rem auto' : '0 0 auto')};
    width: ${({ $isScrolled }) => ($isScrolled ? 'calc(100% - 1rem)' : '100%')};
    height: ${({ $isScrolled }) => ($isScrolled ? '4.25rem' : '5rem')};
    min-height: 0;
    flex-wrap: nowrap;
    padding: 0 clamp(0.75rem, 3vw, 1.5rem);
  }

  @media (min-width: 1025px) and (max-width: 1100px) {
    padding-inline: 2rem;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &::before {
      transition: none;
    }
  }
`

const StyledMenubarSpacer = styled.div<{ $isHeroPage: boolean }>`
  flex: 0 0 ${({ $isHeroPage }) => ($isHeroPage ? '0' : '6.75rem')};
  height: ${({ $isHeroPage }) => ($isHeroPage ? '0' : '6.75rem')};

  @media (max-width: 1024px) {
    flex-basis: ${({ $isHeroPage }) => ($isHeroPage ? '0' : '5rem')};
    height: ${({ $isHeroPage }) => ($isHeroPage ? '0' : '5rem')};
  }
`

const StyledBrand = styled.div<{ $post: boolean }>`
  position: relative;
  z-index: 1003;
  flex: 0 0 auto;

  & > div > a {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: inherit;
  }

  & > div > a > div:first-child {
    width: 3.75rem;
    height: 4.5rem;
    scale: 1.5;
  }

  & > div > a > div:last-child {
    width: auto;
  }

  @media (max-width: 600px) {
    & > div > a > div:first-child {
      width: 2.7rem;
      height: 3rem;
    }

    & > div > a > div:last-child > div:first-child {
      font-size: 1.05rem;
    }

    & > div > a > div:last-child > div:last-child {
      font-size: 0.48rem;
    }
  }

  @media (max-width: 1024px) {
    ${({ $post }) =>
      $post &&
      `
      position: absolute;
      left: 50%;
      transform: translateX(-50%);

      & > div > a > div:first-child {
        width: 2rem;
        height: 2.5rem;
      }

      & > div > a > div:last-child {
        width: 7.5rem;
      }

      & > div > a > div:last-child > div:first-child {
        font-size: 0.82rem;
      }

      & > div > a > div:last-child > div:last-child {
        font-size: 0.38rem;
        letter-spacing: 0.22rem;
      }
    `}
  }
`

const StyledPostBackLink = styled(Link)`
  display: none;

  @media (max-width: 1024px) {
    display: inline-flex;
    position: relative;
    z-index: 1003;
    align-items: center;
    gap: 0.35rem;
    min-height: 44px;
    color: inherit;
    font-size: 0.75rem;
    text-decoration: none;

    &::before {
      content: '←';
      font-size: 1.2rem;
    }

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 3px;
    }
  }
`

const StyledNav = styled.nav<{ $mobileMenuOpen: boolean }>`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: clamp(2rem, 3vw, 2.75rem);
  position: relative;
  z-index: 1001;

  @media (max-width: 1024px) {
    position: fixed;
    inset: 0;
    z-index: 1001;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    box-sizing: border-box;
    flex-direction: column;
    justify-content: center;
    gap: 1.5rem;
    padding: 6rem 1.5rem 3rem;
    overflow-x: hidden;
    overflow-y: auto;
    background: rgba(248, 247, 243, 0.98);
    color: #262720;
    opacity: ${({ $mobileMenuOpen }) => ($mobileMenuOpen ? 1 : 0)};
    visibility: ${({ $mobileMenuOpen }) => ($mobileMenuOpen ? 'visible' : 'hidden')};
    pointer-events: ${({ $mobileMenuOpen }) => ($mobileMenuOpen ? 'auto' : 'none')};
    transform: ${({ $mobileMenuOpen }) => ($mobileMenuOpen ? 'translateY(0)' : 'translateY(-0.5rem)')};
    transition:
      opacity 280ms ease,
      transform 280ms ease,
      visibility 0s linear ${({ $mobileMenuOpen }) => ($mobileMenuOpen ? '0ms' : '280ms')};
  }

  @media (max-width: 600px) {
    gap: 1.5rem;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`

const StyledMenuLink = styled(NavLink)`
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0.35rem 0;
  color: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  line-height: 1.4;
  text-decoration: none;
  text-transform: uppercase;
  white-space: nowrap;

  &::after {
    position: absolute;
    right: 0;
    bottom: 0.25rem;
    left: 0;
    height: 1px;
    background: currentColor;
    content: '';
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 280ms ease;
  }

  &:hover::after,
  &[aria-current='page']::after {
    transform: scaleX(1);
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 5px;
  }

  @media (max-width: 1024px) {
    min-height: 48px;
    font-size: clamp(1.25rem, 4vw, 1.75rem);
    letter-spacing: 0.1em;
  }

  @media (max-width: 600px) {
    min-height: 48px;
    font-size: clamp(1.2rem, 5vw, 1.6rem);
    letter-spacing: 0.08em;
  }

  @media (prefers-reduced-motion: reduce) {
    &::after {
      transition: none;
    }
  }
`

const StyledLanguagePicker = styled.div`
  position: relative;
  margin-left: 0.3rem;

  @media (max-width: 1024px) {
    margin: 0;
  }
`

const StyledSearchForm = styled.form`
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.15rem;
`

const StyledSearchField = styled.div<{ $expanded: boolean }>`
  position: relative;
  width: 280px;
  max-width: ${({ $expanded }) => ($expanded ? 'min(280px, 30vw)' : '0')};
  transition:
    max-width 260ms ease,
    opacity 180ms ease,
    visibility 260ms;

  @media (max-width: 1024px) {
    max-width: ${({ $expanded }) => ($expanded ? 'min(280px, calc(100vw - 8rem))' : '0')};
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`

const StyledSearchInput = styled.input<{ $expanded: boolean; $hasValue: boolean }>`
  box-sizing: border-box;
  width: 100%;
  height: 40px;
  padding: ${({ $expanded, $hasValue }) =>
    $expanded ? ($hasValue ? '0 2.25rem 0 0.65rem' : '0 0.65rem') : '0'};
  border: 0;
  border-bottom: 1px solid currentColor;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  opacity: ${({ $expanded }) => ($expanded ? 1 : 0)};
  visibility: ${({ $expanded }) => ($expanded ? 'visible' : 'hidden')};
  transition:
    max-width 260ms ease,
    padding 260ms ease,
    opacity 180ms ease,
    visibility 260ms;

  &::placeholder {
    color: inherit;
    opacity: 0.68;
  }

  &::-webkit-search-cancel-button,
  &::-webkit-search-decoration {
    display: none;
    -webkit-appearance: none;
  }

  &::-ms-clear,
  &::-ms-reveal {
    display: none;
  }

  &:focus,
  &:focus-visible {
    outline: none;
    border: 0;
    border-bottom: 1px solid currentColor;
    box-shadow: none;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`

const StyledSearchClearButton = styled.button`
  position: absolute;
  top: 50%;
  right: 0.15rem;
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
  transform: translateY(-50%);

  &:hover,
  &:focus-visible {
    opacity: 0.65;
  }

  &:focus-visible {
    outline: 1px solid currentColor;
    outline-offset: 1px;
  }
`

const StyledSearchButton = styled.button`
  display: inline-flex;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }

  svg {
    width: 19px;
    height: 19px;
  }
`

const StyledMobileMenuToggle = styled.button`
  position: relative;
  z-index: 1003;
  display: none;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;

  @media (max-width: 1024px) {
    display: inline-flex;
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
`

const StyledToggleIcon = styled.span<{ $isOpen: boolean }>`
  position: relative;
  display: block;
  width: 21px;
  height: 1px;
  background: ${({ $isOpen }) => ($isOpen ? 'transparent' : 'currentColor')};
  transition: background-color 250ms ease;

  &::before,
  &::after {
    position: absolute;
    left: 0;
    width: 21px;
    height: 1px;
    background: currentColor;
    content: '';
    transition: transform 250ms ease;
  }

  &::before {
    transform: ${({ $isOpen }) => ($isOpen ? 'translateY(0) rotate(45deg)' : 'translateY(-6px)')};
  }

  &::after {
    transform: ${({ $isOpen }) => ($isOpen ? 'translateY(0) rotate(-45deg)' : 'translateY(6px)')};
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &::before,
    &::after {
      transition: none;
    }
  }
`

const StyledLanguageToggle = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 44px;
  min-height: 44px;
  padding: 0.4rem 0.55rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  cursor: pointer;

  &::after {
    width: 0.38rem;
    height: 0.38rem;
    border-right: 1px solid currentColor;
    border-bottom: 1px solid currentColor;
    content: '';
    transform: rotate(45deg) translateY(-0.1rem);
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
`

const StyledLanguageOptions = styled.div<{ $isOpen: boolean }>`
  position: absolute;
  top: calc(100% + 0.35rem);
  right: 0;
  z-index: 1004;
  display: ${({ $isOpen }) => ($isOpen ? 'grid' : 'none')};
  min-width: 5rem;
  padding: 0.35rem;
  border: 1px solid rgba(38, 39, 32, 0.08);
  background: #f8f7f3;
  box-shadow: 0 8px 24px rgba(35, 37, 26, 0.12);
  color: #262720;

  @media (max-width: 1024px) {
    right: 50%;
    transform: translateX(50%);
  }
`

const StyledLanguageOption = styled.button`
  min-height: 44px;
  padding: 0.65rem 1rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-align: center;
  cursor: pointer;

  &[aria-selected='true'],
  &:hover {
    background: rgba(38, 39, 32, 0.07);
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
`

const menuItems: { label: TranslationKey; path: string; end?: boolean }[] = [
  { label: 'nav.home', path: '/', end: true },
  { label: 'nav.tours', path: '/tours' },
  { label: 'nav.cooperation', path: '/cooperation', end: true },
  { label: 'nav.contact', path: '/contact', end: true },
  { label: 'nav.about', path: '/about-us', end: true },
]

const LanguagePicker: React.FC = () => {
  const { language, setLanguage, t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        toggleRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const chooseLanguage = (nextLanguage: Language) => {
    setLanguage(nextLanguage)
    setIsOpen(false)
  }

  return (
    <StyledLanguagePicker ref={pickerRef}>
      <StyledLanguageToggle
        ref={toggleRef}
        type='button'
        aria-label={t('language.label')}
        aria-expanded={isOpen}
        aria-controls='language-options'
        onClick={() => setIsOpen((open) => !open)}
      >
        {language}
      </StyledLanguageToggle>
      <StyledLanguageOptions
        id='language-options'
        role='group'
        aria-label={t('language.label')}
        aria-hidden={!isOpen}
        $isOpen={isOpen}
      >
        {(['EN', 'PL'] as const).map((option) => (
          <StyledLanguageOption
            key={option}
            type='button'
            aria-pressed={language === option}
            tabIndex={isOpen ? 0 : -1}
            onClick={() => chooseLanguage(option)}
          >
            {option}
          </StyledLanguageOption>
        ))}
      </StyledLanguageOptions>
    </StyledLanguagePicker>
  )
}

const Menubar: React.FC = () => {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isSearchExpanded, setIsSearchExpanded] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [hasScrolled, setHasScrolled] = useState(() => window.scrollY > 80)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchToggleRef = useRef<HTMLButtonElement>(null)
  const isPost = location.pathname.startsWith('/tours/details/')
  const isHeroPage = location.pathname === '/' || location.pathname === '/tours' || isPost
  const isScrolled = hasScrolled

  useLayoutEffect(() => {
    if (!isSearchExpanded) return

    searchInputRef.current?.focus()

    const animationFrame = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus()
    })

    return () => window.cancelAnimationFrame(animationFrame)
  }, [isSearchExpanded])

  useEffect(() => {
    const updateScrollState = () => setHasScrolled(window.scrollY > 80)
    window.addEventListener('scroll', updateScrollState, { passive: true })
    return () => window.removeEventListener('scroll', updateScrollState)
  }, [])

  useEffect(() => {
    if (!isMobileMenuOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.querySelector<HTMLAnchorElement>('#primary-navigation a')?.focus()

    const handleMenuKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const languageOptions = document.getElementById('language-options')
        if (languageOptions?.getAttribute('aria-hidden') === 'false') return

        setIsMobileMenuOpen(false)
        toggleRef.current?.focus()
        return
      }

      if (event.key === 'Tab') {
        const menu = document.getElementById('primary-navigation')
        const focusableElements = menu?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]):not([tabindex="-1"])',
        )
        const firstElement = focusableElements?.[0]
        const lastElement = focusableElements?.[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement?.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement?.focus()
        }
      }
    }
    document.addEventListener('keydown', handleMenuKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleMenuKeyDown)
    }
  }, [isMobileMenuOpen])

  useEffect(() => {
    setIsMobileMenuOpen(false)
    setIsSearchExpanded(false)
  }, [location.pathname])

  const closeSearch = () => {
    setIsSearchExpanded(false)
    searchToggleRef.current?.focus()
  }

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      submitSearch()
    }
  }

  const handleSearchEscape = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape' && isSearchExpanded) {
      event.preventDefault()
      event.stopPropagation()
      closeSearch()
    }
  }

  const submitSearch = () => {
    const query = searchQuery.trim()
    if (!query) return

    const params = new URLSearchParams({ q: query })
    navigate(`/blog/search?${params.toString()}`)
    setIsSearchExpanded(false)
    setIsMobileMenuOpen(false)
  }

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitSearch()
  }

  return (
    <>
      <StyledMenubar
        $isHeroPage={isHeroPage}
        $isScrolled={isScrolled}
        $mobileMenuOpen={isMobileMenuOpen}
      >
        {isPost && <StyledPostBackLink to='/tours'>{t('nav.back')}</StyledPostBackLink>}
        <StyledBrand $post={isPost}>
          <Logo
            large={true}
            light={false}
            lightText={isHeroPage && !isScrolled && !isMobileMenuOpen}
          />
        </StyledBrand>
        <StyledNav
          id='primary-navigation'
          aria-label={t('nav.label')}
          $mobileMenuOpen={isMobileMenuOpen}
        >
          {menuItems.map((item) => (
            <StyledMenuLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={() => setIsMobileMenuOpen(false)}
            >
              {t(item.label)}
            </StyledMenuLink>
          ))}
          <LanguagePicker />
          <StyledSearchForm
            role='search'
            aria-label={t('search.label')}
            onSubmit={handleSearchSubmit}
            onKeyDown={handleSearchEscape}
          >
            <StyledSearchField $expanded={isSearchExpanded}>
              <StyledSearchInput
                ref={searchInputRef}
                id='menu-search-input'
                type='search'
                aria-label={t('search.inputLabel')}
                aria-hidden={!isSearchExpanded}
                tabIndex={isSearchExpanded ? 0 : -1}
                placeholder={t('search.placeholder')}
                value={searchQuery}
                $expanded={isSearchExpanded}
                $hasValue={Boolean(searchQuery)}
                onKeyDown={handleSearchKeyDown}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setSearchQuery(event.target.value)}
              />
              {isSearchExpanded && searchQuery && (
                <StyledSearchClearButton
                  type='button'
                  aria-label={t('search.clear')}
                  onClick={() => {
                    setSearchQuery('')
                    searchInputRef.current?.focus()
                  }}
                >
                  <span aria-hidden='true'>×</span>
                </StyledSearchClearButton>
              )}
            </StyledSearchField>
            <StyledSearchButton
              ref={searchToggleRef}
              type='button'
              aria-label={isSearchExpanded ? t('search.close') : t('search.label')}
              aria-expanded={isSearchExpanded}
              aria-controls='menu-search-input'
              onClick={() => {
                if (isSearchExpanded) {
                  closeSearch()
                } else {
                  setIsSearchExpanded(true)
                }
              }}
            >
              <svg
                aria-hidden='true'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='1.7'
                strokeLinecap='round'
              >
                <circle cx='10.8' cy='10.8' r='6.4' />
                <path d='m15.5 15.5 4.2 4.2' />
              </svg>
            </StyledSearchButton>
          </StyledSearchForm>
        </StyledNav>
        <StyledMobileMenuToggle
          ref={toggleRef}
          type='button'
          aria-label={isMobileMenuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          aria-expanded={isMobileMenuOpen}
          aria-controls='primary-navigation'
          onClick={() => setIsMobileMenuOpen((open) => !open)}
        >
          <StyledToggleIcon
            $isOpen={isMobileMenuOpen}
            aria-hidden='true'
          />
        </StyledMobileMenuToggle>
      </StyledMenubar>
      <StyledMenubarSpacer
        $isHeroPage={isHeroPage}
        aria-hidden='true'
      />
    </>
  )
}

export default Menubar
