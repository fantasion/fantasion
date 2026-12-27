import classnames from 'classnames'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Row from 'react-bootstrap/Row'

import { HeroRing } from './heroRing'
import { useTranslation } from 'next-i18next'

import styles from './home.module.scss'

export const HomeFlavour = ({ ringPhotos = [] }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.bgShapes}>
      <Container className={styles.container} fluid="xl">
        <Row className="align-items-center">
          <Col xs={12} md={6} className="d-flex justify-content-center">
            <h1 className="d-none">{t('fantasion-title')}</h1>
            <div className={styles.flavour}>
              <p className={classnames('text-center', styles.missionText)}>
                {t('fantasion-general-description')}
              </p>
              <p className={classnames('text-center', styles.missionLead)}>
                {t('fantasion-mission-lead')}
              </p>
            </div>
          </Col>
          <Col xs={12} md={6}>
            <HeroRing photos={ringPhotos} />
          </Col>
        </Row>
      </Container>
    </div>
  )
}
