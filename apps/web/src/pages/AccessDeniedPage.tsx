import { Button, Result, Space } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../auth/SessionContext';
import { roleLabel } from '../auth/roleLabels';
import { PAGE_MAP } from '../data/registry';
import { useLanguage } from '../i18n/LanguageContext';

export default function AccessDeniedPage({ pageId }: { pageId: string }): React.ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useSession();
  const { t, pageTitle } = useLanguage();
  const mobile = location.pathname.startsWith('/h5');
  const prefix = mobile ? '/h5' : '/app';
  const page = PAGE_MAP[pageId];
  const role = profile ? roleLabel(profile.roles[0] ?? 'admin') : t('common.roles');
  const title = page ? pageTitle(page.pageId, page.title) : t('common.noData');

  return (
    <div className="access-denied-page" data-testid="access-denied" data-page-id={pageId}>
      <Result
        status="403"
        icon={<LockOutlined />}
        title={t('permission.accessDenied')}
        subTitle={`${role} · ${title}`}
        extra={(
          <Space wrap>
            <Button type="primary" onClick={() => { void navigate(`${prefix}/workbench`); }}>{t('navigation.workbench')}</Button>
            <Button onClick={() => { void navigate(`${prefix}/journeys`); }}>{t('navigation.journeys')}</Button>
          </Space>
        )}
      />
    </div>
  );
}
