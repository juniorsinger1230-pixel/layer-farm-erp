import { LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Card, Descriptions, Segmented, Space, Tag } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../auth/SessionContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { LanguageCode } from '../i18n/messages';

export default function MePage(): React.ReactNode {
  const { profile, logout } = useSession();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();
  if (!profile) return null;

  const handleLogout = (): void => {
    void (async () => {
      await logout();
      await navigate('/login');
    })();
  };

  return (
    <Space direction="vertical" size="middle" className="page-stack">
      <Card>
        <Space direction="vertical" size="middle">
          <Avatar size={56} icon={<UserOutlined />} />
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('login.accountAria')}>{profile.employeeNo}</Descriptions.Item>
            <Descriptions.Item label={t('common.company')}>{profile.companyCode}</Descriptions.Item>
            <Descriptions.Item label={t('common.roles')}>
              <Space wrap>
                {profile.roles.map((role) => <Tag key={role}>{t(`roles.${role}`)}</Tag>)}
              </Space>
            </Descriptions.Item>
          </Descriptions>
        </Space>
      </Card>

      <Card title={t('common.language')}>
        <Segmented<LanguageCode>
          block
          value={language}
          onChange={setLanguage}
          options={[
            { label: '简体中文', value: 'zh-CN' },
            { label: '繁體中文', value: 'zh-TW' },
            { label: 'English', value: 'en-US' },
          ]}
        />
      </Card>

      <Button
        block
        danger
        icon={<LogoutOutlined />}
        onClick={handleLogout}
      >
        {t('common.logout')}
      </Button>
    </Space>
  );
}
