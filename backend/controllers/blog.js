const Post = require('../models/post')
const PostTranslation = require('../models/postTranslation')
const sequelize = require('../util/database')
const { QueryTypes } = require('sequelize')
const { processRouteData, routingService } = require('../services/routingService')

const translationFields = [
  'language',
  'title',
  'subtitle',
  'countryLabel',
  'textLead',
  'textParagraphs',
  'metadata',
  'hero',
]

const getLanguage = (req, res) => {
  const language = req.query.lang === undefined ? 'EN' : req.query.lang
  const normalizedLanguage = typeof language === 'string' ? language.toUpperCase() : ''

  if (!['EN', 'PL'].includes(normalizedLanguage)) {
    res.status(400).json({ message: 'Parametr lang musi mieć wartość EN albo PL' })
    return null
  }

  return normalizedLanguage
}

const translationInclude = (language) => ({
  model: PostTranslation,
  as: 'translations',
  attributes: translationFields,
  where: { language },
  required: true,
})

const normalizeSearchText = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')

const escapeLikeTerm = (term) => term.replace(/[!%_]/g, '!$&')

const searchFields = [
  `translate(lower(COALESCE(pt.title, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(pt.subtitle, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(pt.country_label, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(p.country, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(p.continent, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(pt.text_lead, '')), 'ąćęłńóśźż', 'acelnoszz')`,
  `translate(lower(COALESCE(pt.text_paragraphs::text, '')), 'ąćęłńóśźż', 'acelnoszz')`,
]

const searchRankConditions = [
  `${searchFields[0]} LIKE :phrase ESCAPE '!'`,
  `${searchFields[1]} LIKE :phrase ESCAPE '!'`,
  `(${searchFields.slice(2, 5)
    .map((field) => `${field} LIKE :phrase ESCAPE '!'`)
    .join(' OR ')})`,
  `${searchFields[5]} LIKE :phrase ESCAPE '!'`,
  `${searchFields[6]} LIKE :phrase ESCAPE '!'`,
]

const parsePositiveInteger = (value, defaultValue, maximum) => {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null

  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : null
}

const serializePost = (post) => {
  const postData = post.toJSON()
  const translation = postData.translations[0]

  delete postData.translations
  return { ...postData, ...translation }
}

const isValidParagraphs = (paragraphs) =>
  Array.isArray(paragraphs) &&
  paragraphs.every(
    (paragraph) =>
      paragraph &&
      typeof paragraph.paragraphLead === 'string' &&
      Array.isArray(paragraph.paragraphText) &&
      paragraph.paragraphText.every((text) => typeof text === 'string'),
  )

const isValidMapData = (mapData) =>
  mapData === undefined ||
  mapData === null ||
  (typeof mapData === 'object' &&
    !Array.isArray(mapData) &&
    Number.isFinite(mapData.x) &&
    Number.isFinite(mapData.y))

const routeStopTypes = new Set(['start', 'city', 'national_park', 'attraction', 'finish'])
const routeTransportTypes = new Set(['car', 'plane', 'train', 'ferry', 'walk', 'walking'])

const isValidRouteData = (routeData) => {
  if (routeData === undefined || routeData === null) return true
  if (typeof routeData !== 'object' || Array.isArray(routeData)) return false
  if (typeof routeData.enabled !== 'boolean') return false
  if (!Array.isArray(routeData.stops) || !Array.isArray(routeData.legs)) return false

  const stopIds = new Set()
  for (const stop of routeData.stops) {
    if (
      !stop ||
      typeof stop.id !== 'string' ||
      !stop.id.trim() ||
      stopIds.has(stop.id) ||
      !Number.isSafeInteger(stop.order) ||
      stop.order < 1 ||
      typeof stop.name !== 'string' ||
      !stop.name.trim() ||
      typeof stop.country !== 'string' ||
      !stop.country.trim() ||
      !routeStopTypes.has(stop.type)
    ) {
      return false
    }
    stopIds.add(stop.id)
  }

  return routeData.legs.every((leg) =>
    leg &&
    typeof leg.from === 'string' &&
    stopIds.has(leg.from) &&
    typeof leg.to === 'string' &&
    stopIds.has(leg.to) &&
    routeTransportTypes.has(leg.transport),
  )
}

const geocodeLocation = async (name, country) => {
  const query = new URLSearchParams({
    format: 'jsonv2',
    limit: '1',
    q: `${name}, ${country}`,
  })

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'DeerOnTour/1.0',
    },
  })
  if (!response.ok) return null

  const data = await response.json()
  if (!Array.isArray(data) || data.length === 0) return null

  const lng = Number(data[0].lon)
  const lat = Number(data[0].lat)
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null

  return {
    coordinates: { lng, lat },
    geocodedName: typeof data[0].display_name === 'string' ? data[0].display_name : '',
  }
}

const prepareRouteData = async (routeData, previousRouteData = null) => {
  if (!routeData || !routeData.enabled) return routeData

  const stops = await Promise.all(routeData.stops.map(async (stop) => {
    const existing = stop.coordinates
    if (
      existing &&
      Number.isFinite(existing.lng) &&
      Number.isFinite(existing.lat)
    ) {
      return stop
    }

    const geocoded = await geocodeLocation(stop.name, stop.country)
    return geocoded
      ? { ...stop, ...geocoded }
      : { ...stop, coordinates: null }
  }))

  const withGeocodedStops = { ...routeData, stops }
  return processRouteData(withGeocodedStops, previousRouteData, routingService)
}

const listPosts = (req, res) => {
  const language = getLanguage(req, res)
  if (!language) return

  const country = req.query.country
  const limit = req.query.limit === undefined
    ? undefined
    : parsePositiveInteger(req.query.limit, undefined, 100)
  if (limit === null) {
    return res.status(400).json({
      message: 'Parametr limit musi być dodatnią liczbą całkowitą',
    })
  }
  if (
    country !== undefined &&
    (typeof country !== 'string' || !country.trim())
  ) {
    return res.status(400).json({
      message: 'Parametr country musi być nazwą kraju',
    })
  }

  const filters =
    country === undefined
      ? {}
      : {
          where: sequelize.where(
            sequelize.fn('LOWER', sequelize.col('country')),
            country.trim().toLowerCase(),
          ),
        }

  Post.findAll({
    ...filters,
    include: [translationInclude(language)],
    order: [['createdAt', 'DESC']],
    ...(limit ? { limit } : {}),
  })
    .then((posts) => {
      res.status(200).json({
        posts: posts.map(serializePost),
      })
    })
    .catch((err) => {
      console.log(err)
      res.status(500).json({ message: 'Błąd pobierania postów' })
    })
}

exports.getPosts = (req, res) => listPosts(req, res)
exports.getPostByCountry = (req, res) => listPosts(req, res)

exports.searchPosts = async (req, res) => {
  const language = getLanguage(req, res)
  if (!language) return

  const rawQuery = req.query.q
  if (typeof rawQuery !== 'string' || !rawQuery.trim() || rawQuery.trim().length > 200) {
    return res.status(400).json({
      message: 'Parametr q musi zawierać od 1 do 200 znaków',
    })
  }

  const page = parsePositiveInteger(req.query.page, 1, 100000)
  const limit = parsePositiveInteger(req.query.limit, 12, 100)
  if (page === null || limit === null) {
    return res.status(400).json({
      message: 'Parametry page i limit muszą być dodatnimi liczbami całkowitymi',
    })
  }

  const normalizedQuery = normalizeSearchText(rawQuery.trim()).replace(/\s+/g, ' ')
  const terms = [...new Set(normalizedQuery.split(' '))]
  const termConditions = terms.map((_, index) =>
    `(${searchFields.map((field) => `${field} LIKE :term${index} ESCAPE '!'`).join(' OR ')})`,
  )
  const rankCases = searchRankConditions
    .map((condition, index) => `WHEN ${condition} THEN ${index + 1}`)
    .join('\n      ')

  const replacements = {
    language,
    phrase: `%${escapeLikeTerm(normalizedQuery)}%`,
    limit,
    offset: (page - 1) * limit,
  }
  terms.forEach((term, index) => {
    replacements[`term${index}`] = `%${escapeLikeTerm(term)}%`
  })

  try {
    const [result] = await sequelize.query(
      `
        WITH matching_posts AS (
          SELECT
            p.id,
            p.country,
            p.image_url AS "imageUrl",
            p.post_gallery AS "postGallery",
            p.author,
            p.created_at AS "createdAt",
            pt.language,
            pt.title,
            pt.subtitle,
            pt.country_label AS "countryLabel",
            pt.text_lead AS "textLead",
            CASE
              ${rankCases}
              ELSE 6
            END AS relevance
          FROM posts AS p
          INNER JOIN post_translations AS pt
            ON pt.post_id = p.id AND pt.language = :language
          WHERE ${termConditions.join('\n          AND ')}
        ),
        paginated_posts AS (
          SELECT *
          FROM matching_posts
          ORDER BY relevance ASC, "createdAt" DESC, id ASC
          LIMIT :limit OFFSET :offset
        )
        SELECT
          COALESCE(
            jsonb_agg(
              to_jsonb(page_row) - 'relevance'
              ORDER BY page_row.relevance ASC, page_row."createdAt" DESC, page_row.id ASC
            ),
            '[]'::jsonb
          ) AS posts,
          (SELECT COUNT(*) FROM matching_posts) AS total
        FROM paginated_posts AS page_row
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      },
    )

    const total = Number(result.total)
    return res.status(200).json({
      posts: result.posts,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error('Error searching posts:', {
      name: error.name,
      code: error.parent && error.parent.code,
    })
    return res.status(500).json({ message: 'Błąd wyszukiwania postów' })
  }
}

exports.getPost = (req, res, next) => {
  const language = getLanguage(req, res)
  if (!language) return

  const country = req.params.country
  Post.findOne({
    where: { country },
    include: [translationInclude(language)],
  })
    .then((post) => {
      if (!post) {
        return res.status(404).json({ message: 'Nie znaleziono posta' })
      }
      res.status(200).json({
        post: serializePost(post),
      })
    })
    .catch((err) => {
      console.log(err)
      res.status(500).json({ message: 'Błąd pobierania posta' })
    })
}

exports.getPostsByContinent = (req, res, next) => {
  const language = getLanguage(req, res)
  if (!language) return

  const continent = req.params.continent
  Post.findAll({
    where: { continent },
    include: [translationInclude(language)],
    order: [['createdAt', 'DESC']],
  })
    .then((posts) => {
      res.status(200).json({
        posts: posts.map(serializePost),
      })
    })
    .catch((err) => {
      console.log(err)
      res.status(500).json({ message: 'Błąd filtrowania' })
    })
}

exports.getCountriesByContinent = (req, res, next) => {
  const language = getLanguage(req, res)
  if (!language) return

  const continent = req.params.continent

  Post.findAll({
    attributes: ['country'],
    where: { continent: continent },
    include: [
      {
        ...translationInclude(language),
        attributes: ['countryLabel'],
      },
    ],
    order: [['country', 'ASC']],
  })
    .then((posts) => {
      const countriesByCode = new Map()
      posts.forEach((post) => {
        const country = post.toJSON()
        if (!countriesByCode.has(country.country)) {
          countriesByCode.set(country.country, {
            code: country.country,
            label: country.translations[0].countryLabel,
          })
        }
      })

      res.status(200).json({
        continent: continent,
        countries: [...countriesByCode.values()],
      })
    })
    .catch((err) => {
      console.log(err)
      res.status(500).json({ message: 'Błąd pobierania krajów' })
    })
}

exports.createPost = async (req, res, next) => {
  const {
    country,
    continent,
    tourStart,
    tourEnd,
    imageUrl,
    postGallery,
    creator,
    author,
    modifiedAt,
    mapData,
    routeData,
    translations,
  } = req.body

  if (!isValidMapData(mapData)) {
    return res.status(400).json({
      message: 'Pole mapData musi zawierać współrzędne liczbowe x oraz y',
    })
  }

  if (!isValidRouteData(routeData)) {
    return res.status(400).json({
      message: 'Nieprawidłowe dane trasy podróży',
    })
  }

  const supportedLanguages = ['EN', 'PL']
  if (
    !translations ||
    supportedLanguages.some((language) => {
      const translation = translations[language]
      return (
        !translation ||
        typeof translation.title !== 'string' ||
        !translation.title.trim() ||
        typeof translation.countryLabel !== 'string' ||
        !translation.countryLabel.trim() ||
        (translation.subtitle !== undefined && typeof translation.subtitle !== 'string') ||
        (translation.textLead !== undefined && typeof translation.textLead !== 'string') ||
        !isValidParagraphs(translation.textParagraphs || [])
      )
    })
  ) {
    return res.status(400).json({
      message: 'Wymagane są tłumaczenia EN i PL z polami title oraz countryLabel',
    })
  }

  let preparedRouteData = routeData ?? null
  try {
    preparedRouteData = await prepareRouteData(routeData)
  } catch (error) {
    console.error('Route geocoding failed:', error)
  }

  sequelize
    .transaction(async (transaction) => {
      const post = await Post.create(
        {
          country,
          continent,
          tourStart,
          tourEnd,
          imageUrl,
          postGallery,
          creator,
          author,
          modifiedAt,
          mapData,
          routeData: preparedRouteData,
        },
        { transaction },
      )

      await PostTranslation.bulkCreate(
        supportedLanguages.map((language) => {
          const translation = translations[language]
          return {
            postId: post.id,
            language,
            title: translation.title,
            subtitle: translation.subtitle || '',
            countryLabel: translation.countryLabel,
            textLead: translation.textLead || '',
            textParagraphs: translation.textParagraphs || [],
            metadata: translation.metadata ?? null,
            hero: translation.hero ?? null,
          }
        }),
        { transaction },
      )

      return post
    })
    .then((post) => {
      res.status(201).json({
        message: 'Post created!',
        post: post,
      })
    })
    .catch((err) => {
      console.error('Sequelize Error:', err)
      res.status(500).json({
        message: 'Błąd tworzenia posta',
        error: err.message || err,
      })
    })
}

exports.updatePostRoute = async (req, res) => {
  const postId = req.params.id
  const routeData = req.body.routeData

  if (!isValidRouteData(routeData)) {
    return res.status(400).json({
      message: 'Nieprawidłowe dane trasy podróży',
    })
  }

  try {
    const post = await Post.findByPk(postId)
    if (!post) {
      return res.status(404).json({ message: 'Nie znaleziono posta' })
    }

    let preparedRouteData = routeData ?? null
    try {
      preparedRouteData = await prepareRouteData(routeData, post.routeData)
    } catch (error) {
      console.error('Route preparation failed:', error)
    }

    await post.update({ routeData: preparedRouteData })
    return res.status(200).json({
      message: 'Trasa posta została zaktualizowana',
      routeData: post.routeData,
    })
  } catch (error) {
    console.error('Error updating post route:', error)
    return res.status(500).json({
      message: 'Błąd aktualizacji trasy posta',
    })
  }
}
