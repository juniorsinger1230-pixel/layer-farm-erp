import { ArrowRightOutlined, BellOutlined, ProfileOutlined } from '@ant-design/icons';
import { Button, Card, Col, List, Row, Space, Statistic, Tag } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { canCreatePage, canReadPage, canUpdatePage } from '../auth/permissions';
import { useSession } from '../auth/SessionContext';
import { useOperationalItems } from '../data/operationalItems';
import { PAGES } from '../data/registry';
import OfflineQueueCard from '../components/OfflineQueueCard';
import { useLanguage } from '../i18n/LanguageContext';

const objectShortcutIds = [
  'trace-001', 'inv-002', 'proc-002', 'sales-003',
  'log-002', 'fin-009', 'eqp-003', 'org-005',
];

export default function RoleWorkbench(): React.ReactNode {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useSession();
  const { t, pageTitle } = useLanguage();
  const mobile = location.pathname.startsWith('/h5');
  const prefix = mobile ? '/h5' : '/app';
  const operationalItems = useOperationalItems(profile, mobile);
  if (!profile) return null;

  const accessiblePages = PAGES.filter((page) => canReadPage(profile, page.pageId));
  const writablePages = accessiblePages.filter(
    (page) => canCreatePage(profile, page.pageId) || canUpdatePage(profile, page.pageId),
  );
  const priorityWeight = { P0: 0, P1: 1, P2: 2 };
  const tasks = [...accessiblePages].sort(
    (a, b) => priorityWeight[a.priority] - priorityWeight[b.priority] || a.index - b.index,
  );
  const role = t(`roles.${profile.roles[0] ?? 'admin'}`);
  const openPage = (pageId: string): void => { void navigate(`${prefix}/${pageId}`); };

  return (
    <div className="role-workbench" data-page-id="workbench" data-testid="role-workbench">
      <section className="workbench-hero">
        <div>
          <Space wrap>
            <Tag>{profile.companyCode}</Tag>
            <Tag>{role}</Tag>
          </Space>
          <h1>{t('workbench.workbenchTitle', { role })}</h1>
          <p>{t('workbench.description')}</p>
          <div className="workbench-scope">
            {t('workbench.companyScope')}: {profile.companyScope === '*' ? t('workbench.allCompanies') : profile.companyScope.join(', ')}
            {' · '}{t('workbench.houseScope')}: {profile.houseScope.length ? profile.houseScope.join(', ') : t('workbench.notLimited')}
            {' · '}{t('workbench.warehouseScope')}: {profile.warehouseScope.length ? profile.warehouseScope.join(', ') : t('workbench.notLimited')}
          </div>
        </div>
      </section>

      <Row gutter={[16, 16]} className="workbench-metrics">
        <Col xs={12} lg={6}>
          <Card><Statistic title={t('workbench.accessible')} value={accessiblePages.length} prefix={<ProfileOutlined />} /></Card>
        </Col>
        <Col xs={12} lg={6}><Card><Statistic title={t('workbench.actionable')} value={writablePages.length} /></Card></Col>
        <Col xs={12} lg={6}><Card><Statistic title={t('workbench.tasks')} value={writablePages.length} /></Card></Col>
        <Col xs={12} lg={6}><Card><Statistic title={t('workbench.notices')} value={operationalItems.length} prefix={<BellOutlined />} /></Card></Col>
      </Row>

      <OfflineQueueCard />

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card className="workbench-panel" title={t('workbench.myTasks')}>
            <List
              dataSource={tasks.slice(0, mobile ? 6 : 10)}
              renderItem={(page) => (
                <List.Item
                  actions={[
                    <Button key="open" type="link" onClick={() => openPage(page.pageId)}>
                      {t('common.open')}<ArrowRightOutlined />
                    </Button>,
                  ]}
                >
                  <List.Item.Meta
                    title={pageTitle(page.pageId, page.title)}
                    description={t(`domain.${page.domain}`)}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card className="workbench-panel" title={t('workbench.account')}>
            <List>
              <List.Item>{t('workbench.employeeNo')}: {profile.employeeNo}</List.Item>
              <List.Item>{t('workbench.companyScope')}: {profile.companyCode}</List.Item>
              <List.Item>{t('workbench.permissionCount')}: {profile.permissions.length}</List.Item>
            </List>
          </Card>
        </Col>
      </Row>

      <Card className="workbench-panel" title={t('workbench.objects')}>
        <div className="object-grid">
          {objectShortcutIds.map((pageId) => {
            const page = PAGES.find((item) => item.pageId === pageId);
            const allowed = Boolean(page && canReadPage(profile, pageId));
            if (!page) return null;
            return (
              <button type="button" key={pageId} disabled={!allowed} onClick={() => openPage(pageId)}>
                <strong>{pageTitle(page.pageId, page.title)}</strong>
                <span>{page.description}</span>
                <small>{allowed ? t('workbench.enter') : t('workbench.unauthorized')}</small>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
