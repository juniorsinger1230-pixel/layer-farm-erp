import { Alert, Button, Card, Col, List, Row, Space, Tag, Timeline, Typography } from 'antd';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { canReadPage } from '../auth/permissions';
import { realToUxRole } from '../auth/roleMapping';
import { useSession } from '../auth/SessionContext';
import { uxToRealRole } from '../auth/uxRoleMap';
import { PAGES } from '../data/registry';
import { uxDesign } from '../data/uxModel';
import { useLanguage } from '../i18n/LanguageContext';

export default function JourneyCenter(): React.ReactNode {
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { profile } = useSession();
  const { t, pageTitle } = useLanguage();
  const mobile = location.pathname.startsWith('/h5');
  const prefix = mobile ? '/h5' : '/app';
  const selectedId = params.get('journey') ?? uxDesign.journeys[0]?.id;
  const journey = uxDesign.journeys.find((item) => item.id === selectedId) ?? uxDesign.journeys[0];
  if (!profile || !journey) return null;

  const demoRoles = profile.roles.map((role) => realToUxRole[role]);
  const openPage = (pageId: string): void => {
    if (pageId === 'workbench') { void navigate(`${prefix}/workbench`); return; }
    if (!canReadPage(profile, pageId)) return;
    void navigate(`${prefix}/${pageId}`);
  };

  const resolvePageTitle = (pageId: string): string => {
    if (pageId === 'workbench') return t('journey.roleWorkbench');
    const page = PAGES.find((item) => item.pageId === pageId);
    return page ? pageTitle(page.pageId, page.title) : t('journey.businessPage');
  };

  return (
    <div className="journey-center" data-page-id="journeys" data-testid="journey-center">
      <section className="journey-hero">
        <h1>{t('journey.title')}</h1>
        <p>{t('journey.description')}</p>
      </section>

      <Row gutter={[16, 16]} className="journey-layout">
        <Col xs={24} xl={7}>
          <Card className="journey-index" title={t('journey.catalog')}>
            <List
              dataSource={uxDesign.journeys}
              renderItem={(item) => (
                <List.Item
                  className={item.id === journey.id ? 'selected' : ''}
                  onClick={() => setParams({ journey: item.id })}
                >
                  <List.Item.Meta
                    title={item.title}
                    description={t('journey.stepCount', { count: item.steps.length })}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} xl={17}>
          <Card className="journey-detail" title={journey.title}>
            <Alert
              type="info"
              showIcon
              message={journey.goal}
              description={`${t('journey.trigger')}: ${journey.trigger}`}
            />
            <Typography.Paragraph style={{ marginTop: 16 }}>
              {t('journey.preconditions')}: {journey.preconditions.join('；')}
            </Typography.Paragraph>
            <Space style={{ marginBottom: 12 }}>
              <span>{t('journey.entry')}:</span>
              <Button
                type="link"
                disabled={!canReadPage(profile, journey.entryPageId)}
                onClick={() => openPage(journey.entryPageId)}
              >
                {resolvePageTitle(journey.entryPageId)}
              </Button>
            </Space>
            <h3>{t('journey.steps')}</h3>
            <Timeline
              className="journey-timeline"
              items={journey.steps.map((step, index) => {
                const isCurrentRole = demoRoles.includes(step.roleId);
                const pageAllowed = step.pageId === 'workbench' || canReadPage(profile, step.pageId);
                const realRole = uxToRealRole[step.roleId];
                return {
                  color: isCurrentRole ? 'blue' : 'gray',
                  children: (
                    <div className="journey-step" data-testid={`${journey.id}-step-${index + 1}`}>
                      <Space wrap>
                        <Tag color={isCurrentRole ? 'blue' : 'default'}>
                          {realRole ? t(`roles.${realRole}`) : step.roleId}
                        </Tag>
                        <Typography.Text strong>{step.action}</Typography.Text>
                      </Space>
                      <p>{t('journey.evidence')}: {step.evidence}</p>
                      <Button size="small" disabled={!pageAllowed} onClick={() => openPage(step.pageId)}>
                        {resolvePageTitle(step.pageId)}
                      </Button>
                    </div>
                  ),
                };
              })}
            />
            <Alert type="info" showIcon message={t('journey.permission')} description={t('journey.permissionDescription')} />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
