require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') })

const sequelize = require('../util/database')
const Post = require('../models/post')
const PostTranslation = require('../models/postTranslation')

const routeData = {
  enabled: true,
  title: 'East Coast Adventure',
  stops: [
    { id: 'ny-start', order: 1, name: 'New York', country: 'USA', type: 'start', coordinates: { lng: -74.006, lat: 40.7128 } },
    { id: 'boston', order: 2, name: 'Boston', country: 'USA', type: 'city', coordinates: { lng: -71.0589, lat: 42.3601 } },
    { id: 'acadia', order: 3, name: 'Acadia National Park', country: 'USA', type: 'national_park', coordinates: { lng: -68.2733, lat: 44.3386 } },
    { id: 'quebec', order: 4, name: 'Quebec City', country: 'Canada', type: 'city', coordinates: { lng: -71.208, lat: 46.8139 } },
    { id: 'montreal', order: 5, name: 'Montreal', country: 'Canada', type: 'city', coordinates: { lng: -73.5673, lat: 45.5019 } },
    { id: 'toronto', order: 6, name: 'Toronto', country: 'Canada', type: 'city', coordinates: { lng: -79.3832, lat: 43.6532 } },
    { id: 'niagara', order: 7, name: 'Niagara Falls', country: 'USA/Canada', type: 'attraction', coordinates: { lng: -79.0748, lat: 43.0896 } },
    { id: 'washington', order: 8, name: 'Washington D.C.', country: 'USA', type: 'city', coordinates: { lng: -77.0369, lat: 38.9072 } },
    { id: 'ny-return', order: 9, name: 'New York', country: 'USA', type: 'finish', coordinates: { lng: -74.006, lat: 40.7128 } },
  ],
  legs: [
    { from: 'ny-start', to: 'boston', transport: 'car' },
    { from: 'boston', to: 'acadia', transport: 'car' },
    { from: 'acadia', to: 'quebec', transport: 'car' },
    { from: 'quebec', to: 'montreal', transport: 'car' },
    { from: 'montreal', to: 'toronto', transport: 'car' },
    { from: 'toronto', to: 'niagara', transport: 'car' },
    { from: 'niagara', to: 'washington', transport: 'car' },
    { from: 'washington', to: 'ny-return', transport: 'car' },
  ],
}

async function seedRoutePost() {
  await sequelize.authenticate()

  const existing = await Post.findOne({
    where: { country: 'east-coast-route-test' },
  })
  if (existing) {
    await existing.update({ routeData })
    console.log(`Zaktualizowano istniejący post testowy: ${existing.id}`)
    return existing.id
  }

  const post = await sequelize.transaction(async (transaction) => {
    const created = await Post.create({
      country: 'east-coast-route-test',
      continent: 'North America',
      tourStart: new Date('2025-06-01'),
      tourEnd: new Date('2025-06-12'),
      imageUrl: '/assets/iceland/IMG_2606.JPG',
      postGallery: [[{ src: '/assets/iceland/IMG_2606.JPG' }]],
      creator: { id: 'local-seed', role: 'admin' },
      author: 'Deer on Tour',
      routeData,
    }, { transaction })

    await PostTranslation.bulkCreate([
      {
        postId: created.id,
        language: 'EN',
        title: 'East Coast Route Test',
        countryLabel: 'East Coast',
        subtitle: 'Local MapLibre route test',
        textLead: 'A local test article for route map diagnostics.',
        textParagraphs: [],
      },
      {
        postId: created.id,
        language: 'PL',
        title: 'Testowa trasa Wschodniego Wybrzeża',
        countryLabel: 'Wschodnie Wybrzeże',
        subtitle: 'Lokalny test mapy trasy',
        textLead: 'Lokalny testowy artykuł do diagnostyki mapy trasy.',
        textParagraphs: [],
      },
    ], { transaction })

    return created
  })

  console.log(`Utworzono lokalny post testowy: ${post.id}`)
  return post.id
}

seedRoutePost()
  .catch((error) => {
    console.error('Seed route post failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await sequelize.close()
  })
