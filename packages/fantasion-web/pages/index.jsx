import Container from 'react-bootstrap/Container'
import React from 'react'

import { asPage, MetaPage } from '../components/meta'
import { ExpeditionList } from '../components/ExpeditionList'
import { GenericPage } from '../components/layout'
import { getArticleByKey } from '../server/articles'
import { withPageProps } from '../server/props'
import { HomeAbout, HomeFlavour } from '../components/home'
import { useTranslation } from 'next-i18next'

import styles from './index.module.scss'

const RING_EXPEDITION_IDS = [1, 2, 3]
const FALLBACK_RING_PHOTOS = [
  '/ring-fallback-1.jpg',
  '/ring-fallback-2.jpg',
  '/ring-fallback-3.jpg',
]

const photosFromExpedition = (expedition) =>
  (expedition?.media || [])
    .map((item) => item.localPhoto && item.localPhoto.galleryDecoration)
    .filter(Boolean)

const loadRingPhotos = async (fetch) => {
  const expeditions = await Promise.all(
    RING_EXPEDITION_IDS.map(async (id) => {
      try {
        return await fetch(`/expeditions/${id}`)
      } catch (error) {
        return null
      }
    })
  )
  for (const expedition of expeditions) {
    const photos = photosFromExpedition(expedition)
    if (photos.length) {
      return photos
    }
  }
  return FALLBACK_RING_PHOTOS
}

export const getServerSideProps = withPageProps(async ({ fetch }) => ({
  props: {
    aboutUs: await getArticleByKey(fetch, 'about-us'),
    expeditions: await fetch('/expeditions'),
    flavourTexts: await fetch('/flavour-texts'),
    ringPhotos: await loadRingPhotos(fetch),
  },
}))

const Home = ({ aboutUs, expeditions, flavourTexts, ringPhotos }) => {
  const { t } = useTranslation()
  return (
    <GenericPage>
      <MetaPage
        title={t('fantasion-title')}
        description={t('fantasion-general-description')}
      />
      <HomeFlavour
        flavourTexts={flavourTexts.results}
        ringPhotos={ringPhotos}
      />
      <ExpeditionList
        className={styles.expeditionList}
        expeditions={expeditions}
      />
      {aboutUs ? (
        <Container className="above-decoration mt-3">
          <HomeAbout article={aboutUs} />
        </Container>
      ) : null}
    </GenericPage>
  )
}

export default asPage(Home)
