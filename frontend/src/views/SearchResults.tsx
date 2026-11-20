import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import PostCard from '../components/organisms/PostCard'
import { useI18n } from '../i18n/I18nContext'
import { IPostSearchResponse, searchPosts } from '../support/api'
import UserPage from '../template/UserPage'

const StyledSearchPage = styled.main`
  width: min(calc(100% - 2.5rem), 1200px);
  margin: 0 auto;
  padding: clamp(2.5rem, 6vw, 5rem) 0;
  color: #292a24;

  @media (max-width: 600px) {
    width: calc(100% - 2rem);
  }
`

const StyledHeading = styled.header`
  margin-bottom: 2rem;

  h1 {
    margin: 0;
    font-family: 'Alumni Sans Pinstripe', Georgia, serif;
    font-size: clamp(2.75rem, 6vw, 4.5rem);
    font-weight: 400;
    line-height: 1;
  }

  p {
    margin: 0.75rem 0 0;
    color: #65665f;
    line-height: 1.5;
  }
`

const StyledResultsGrid = styled.div`
  display: grid;
  width: 100%;
  min-width: 0;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  justify-items: stretch;
  align-items: start;
  gap: 1.5rem;

  & > * {
    min-width: 0;
  }

  @media (max-width: 1024px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 600px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const StyledMessage = styled.p`
  margin: 1.5rem 0;
  color: #65665f;
  line-height: 1.6;
`

const StyledRetryButton = styled.button`
  min-height: 44px;
  padding: 0.65rem 1rem;
  border: 1px solid #292a24;
  background: transparent;
  color: #292a24;
  font: inherit;
  cursor: pointer;

  &:hover {
    background: #292a24;
    color: #fff;
  }

  &:focus-visible {
    outline: 2px solid #a33b2f;
    outline-offset: 3px;
  }
`

const StyledPagination = styled.nav`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  margin-top: 2.5rem;

  button {
    min-width: 44px;
    min-height: 44px;
    padding: 0.6rem 0.9rem;
    border: 1px solid #292a24;
    background: transparent;
    color: #292a24;
    font: inherit;
    cursor: pointer;
  }

  button:disabled {
    border-color: #c8c8c2;
    color: #888980;
    cursor: not-allowed;
  }

  button:not(:disabled):hover {
    background: #292a24;
    color: #fff;
  }

  button:focus-visible {
    outline: 2px solid #a33b2f;
    outline-offset: 3px;
  }
`

const MAX_PAGE = 100000

const SearchResults: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawQuery = searchParams.get('q') || ''
  const query = rawQuery.trim()
  const rawPage = searchParams.get('page')
  const parsedPage = rawPage && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1
  const page = Number.isSafeInteger(parsedPage) && parsedPage <= MAX_PAGE ? parsedPage : 1
  const validPageParam = rawPage === null || String(page) === rawPage
  const { language, t } = useI18n()
  const [result, setResult] = useState<IPostSearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    if (validPageParam) return

    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('page')
    setSearchParams(nextParams, { replace: true })
  }, [rawPage, searchParams, setSearchParams, validPageParam])

  useEffect(() => {
    let active = true
    if (!query) {
      setResult(null)
      setError(false)
      setLoading(false)
      return () => {
        active = false
      }
    }

    setResult(null)
    setError(false)
    setLoading(true)
    searchPosts(query, language, page)
      .then((response) => {
        if (!active) return
        if (response.total > 0 && page > response.totalPages) {
          const nextParams = new URLSearchParams(searchParams)
          if (response.totalPages > 1) {
            nextParams.set('page', String(response.totalPages))
          } else {
            nextParams.delete('page')
          }
          setSearchParams(nextParams, { replace: true })
          return
        }
        setResult(response)
      })
      .catch(() => {
        if (active) setError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [language, page, query, retryCount, searchParams, setSearchParams])

  const changePage = (nextPage: number) => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextPage > 1) {
      nextParams.set('page', String(nextPage))
    } else {
      nextParams.delete('page')
    }
    setSearchParams(nextParams)
  }

  return (
    <UserPage>
      <StyledSearchPage>
        <StyledHeading>
          <h1>{t('search.title')}</h1>
          {query && (
            <p>
              {t('search.for')} <strong>{query}</strong>
            </p>
          )}
          {result && (
            <p aria-live='polite'>
              {t('search.found').replace('{count}', String(result.total))}
            </p>
          )}
        </StyledHeading>

        {!query ? (
          <StyledMessage>{t('search.noQuery')}</StyledMessage>
        ) : loading ? (
          <StyledMessage role='status' aria-live='polite'>
            {t('search.loading')}
          </StyledMessage>
        ) : error ? (
          <div>
            <StyledMessage role='alert'>{t('search.error')}</StyledMessage>
            <StyledRetryButton type='button' onClick={() => setRetryCount((count) => count + 1)}>
              {t('search.retry')}
            </StyledRetryButton>
          </div>
        ) : result && result.posts.length === 0 ? (
          <div>
            <StyledMessage>{t('search.empty')}</StyledMessage>
            <StyledMessage>{t('search.emptyHint')}</StyledMessage>
          </div>
        ) : result ? (
          <>
            <StyledResultsGrid>
              {result.posts.map((post) => (
                <PostCard key={post.id} post={post} variant='grid' />
              ))}
            </StyledResultsGrid>
            {result.totalPages > 1 && (
              <StyledPagination aria-label={t('search.pagination')}>
                <button
                  type='button'
                  disabled={page <= 1}
                  onClick={() => changePage(page - 1)}
                >
                  {t('search.previous')}
                </button>
                <span>
                  {t('search.pageStatus')
                    .replace('{page}', String(page))
                    .replace('{total}', String(result.totalPages))}
                </span>
                <button
                  type='button'
                  disabled={page >= result.totalPages}
                  onClick={() => changePage(page + 1)}
                >
                  {t('search.next')}
                </button>
              </StyledPagination>
            )}
          </>
        ) : null}
      </StyledSearchPage>
    </UserPage>
  )
}

export default SearchResults
