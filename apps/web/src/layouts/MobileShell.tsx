import {
  BellOutlined,
  HomeOutlined,
  LogoutOutlined,
  MenuOutlined,
  NodeIndexOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Drawer, Empty, Segmented, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../auth/SessionContext';
import { canReadPage } from '../auth/permissions';
import { useOperationalItems } from '../data/operationalItems';
import { DOMAIN_GROUPS, PAGES } from '../data/registry';
import OnlineStatusBanner from '../components/OnlineStatusBanner';
import { useLanguage } from '../i18n/LanguageContext';
import type { LanguageCode } from '../i18n/messages';

export default function MobileShell(): React.ReactNode {
  const { profile, logout } = useSession();
  const { language, setLanguage, t, pageTitle } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const operationalItems = useOperationalItems(profile, true);
  if (!profile) return null;

  const currentPageId = location.pathname.split('/').filter(Boolean)[1] ?? 'workbench';
  const currentPage = PAGES.find((page) => page.pageId === currentPageId);
  const title = currentPage ? pageTitle(currentPage.pageId, currentPage.title) : t('navigation.workbench');

  const navItems = [
    { to: '/h5/workbench', label: t('navigation.workbench'), icon: <HomeOutlined /> },
    { to: '/h5/journeys', label: t('navigation.journeys'), icon: <NodeIndexOutlined /> },
    { to: '/h5/notices', label: t('navigation.notices'), icon: <BellOutlined /> },
    { to: '/h5/me', label: t('navigation.me'), icon: <UserOutlined /> },
  ];

  const handleLogout = (): void => {
    void (async () => {
      await logout();
      await navigate('/login');
    })();
  };

  return (
    <div className="mobile-shell">
      <header className="mobile-navbar">
        <Button type="text" icon={<MenuOutlined />} aria-label={t('navigation.menu')} onClick={() => setDrawerOpen(true)} />
        <Typography.Text strong ellipsis>{title}</Typography.Text>
      </header>

      <main className="mobile-content" id="main-content">
        <OnlineStatusBanner />
        <Outlet />
      </main>

      <nav className="mobile-bottom-nav" aria-label={t('navigation.menu')}>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `mobile-nav-item${isActive ? ' active' : ''}`}
          >
            {item.label === t('navigation.notices') && operationalItems.length ? (
              <span className="mobile-nav-badge">{operationalItems.length > 99 ? '99+' : operationalItems.length}</span>
            ) : null}
            <span className="mobile-nav-icon">{item.icon}</span>
            <span className="mobile-nav-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <Drawer
        title={t('navigation.menu')}
        placement="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        className="mobile-menu-drawer"
      >
        <Space direction="vertical" size="small" className="mobile-profile-summary">
          <Avatar icon={<UserOutlined />} />
          <Typography.Text strong>{profile.employeeNo}</Typography.Text>
          <Space size={4} wrap>
            {profile.roles.map((role) => <Tag key={role}>{t(`roles.${role}`)}</Tag>)}
          </Space>
          <Segmented<LanguageCode>
            block
            value={language}
            onChange={setLanguage}
            options={[
              { label: '简体', value: 'zh-CN' },
              { label: '繁體', value: 'zh-TW' },
              { label: 'EN', value: 'en-US' },
            ]}
          />
        </Space>

        <div className="mobile-menu-groups">
          {DOMAIN_GROUPS.map((group) => {
            const pages = PAGES
              .filter((page) => page.domain === group.domain)
              .filter((page) => canReadPage(profile, page.pageId));
            if (!pages.length) return null;
            return (
              <section className="mobile-menu-group" key={group.domain}>
                <Typography.Text type="secondary" strong>{t(`domain.${group.domain}`)}</Typography.Text>
                {pages.map((page) => (
                  <Link
                    key={page.pageId}
                    className="mobile-menu-link"
                    to={`/h5/${page.pageId}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    {pageTitle(page.pageId, page.title)}
                  </Link>
                ))}
              </section>
            );
          })}
        </div>

        <Button
          block
          danger
          icon={<LogoutOutlined />}
          onClick={handleLogout}
        >
          {t('common.logout')}
        </Button>
      </Drawer>
    </div>
  );
}

export function MobileNoticesPanel(): React.ReactElement {
  const { profile } = useSession();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const items = useOperationalItems(profile, true);

  return (
    <section className="mobile-card-list" aria-label={t('navigation.notices')}>
      {items.length ? items.map((item) => (
        <button type="button" className="mobile-action-card" key={item.id} onClick={() => { void navigate(item.route); }}>
          <Space size={6}>
            <Tag color={item.priority === 'P0' ? 'red' : item.priority === 'P1' ? 'orange' : 'blue'}>
              {item.priority}
            </Tag>
            <Typography.Text strong>{item.title}</Typography.Text>
          </Space>
          <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }}>{item.description}</Typography.Paragraph>
        </button>
      )) : <Empty description={t('feedback.empty')} />}
    </section>
  );
}
