import React from 'react'
import { Link } from 'react-router-dom'
import styled, { css } from 'styled-components'
import { useI18n } from '../../i18n/I18nContext'

interface LogoProps {
  large: boolean
  light?: boolean
  lightText?: boolean
}

const StyledWrapper = styled.div`
  * {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    text-decoration: none;
  }
  text-decoration: none;
`
const StyledLogo = styled.div<{ $large: boolean; $light: boolean }>`
  /* border: 2px solid red; */
  /* display: block; */
  width: ${({ $large }) => ($large ? '10rem' : '7rem')};
  height: ${({ $large }) => ($large ? '15rem' : '9rem')};
  background-image: url('/assets/logoDeer.png');
  background-size: contain;
  background-repeat: no-repeat;
  filter: ${({ $light }) => ($light ? 'brightness(0) invert(1)' : 'none')};
  transition: filter 300ms ease;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }

  /* @media (max-width: 768px) {
    width: 26vw;
  } */
`
const StyledNameWrapper = styled.div`
  width: 15vw;
  display: flex;
  flex-direction: column;
  align-items: self-start;
  @media (max-width: 768px) {
    width: 46vw;
    /* border: 2px solid red; */
  }
  @media (max-width: 480px) {
  }
  `

const StyledName = styled.div<{ $light: boolean }>`
  /* width: 10vw; */
  width: fit-content;
  font-family: 'underground', sans-serif;
  font-size: 1.9rem;
  letter-spacing: 0.1rem;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  transition: color 300ms ease;

  ${({ $light }) =>
    $light
      ? css`
          color: transparent;
          background-image:
            linear-gradient(
              90deg,
              #afb3b7 0%,
              #76787c 12%,
              #afb3b7 30%,
              #92969a 48%,
              /* #afb3b7 52%, */
              #828589 74%,
              #bdbfc1 88%,
              #5e6165 100%
            ),
            linear-gradient(
              180deg,
              rgba(255, 255, 255, 0.14) 0%,
              rgba(255, 255, 255, 0) 46%,
              rgba(45, 48, 51, 0.08) 100%
            );
          background-blend-mode: screen;
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        `
      : css`
          color: #23251a;
          background: none;
          background-clip: border-box;
          -webkit-background-clip: border-box;
          -webkit-text-fill-color: #23251a;
        `}

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
  /* border: 2px solid blue; */
  @media (max-width: 768px) {
    font-size: 2.4rem;
    /* border: 2px solid red; */
  }
  `

const StyledDesc = styled.div<{ $light: boolean }>`
  font-family:
  apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans',
  'Helvetica Neue', sans-serif;
  font-size: 1rem;
  color: ${({ $light }) => ($light ? '#fff' : '#23251a')};
  text-transform: uppercase;
  letter-spacing: 0.4rem;
  font-weight: 100;
  transition: color 300ms ease;
  
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    font-weight: 400;
  }
  /* transform: scaleX(1.1);
  transform-origin: left; */
`

const Logo: React.FC<LogoProps> = ({ large, light = false, lightText = light }) => {
  const { t } = useI18n()
  return (
    <StyledWrapper>
      <Link
        key='1'
        to='/'
      >
        <StyledLogo $large={large} $light={light}></StyledLogo>
        <StyledNameWrapper>
          <StyledName $light={lightText}>Deer On Tour</StyledName>
          <StyledDesc $light={lightText}>{t('brand.tagline')}</StyledDesc>
        </StyledNameWrapper>
      </Link>
    </StyledWrapper>
  )
}

export default Logo
