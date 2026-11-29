import {
  BellOutlined,
  GlobalOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Dropdown,
  Empty,
  Input,
  Layout,
  Menu,
  Popover,
  Segmented,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { MenuProps } from 'antd';
import { useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { canReadPage } from '../auth/permissions';
import { useSession } from '../auth/SessionContext';
import { useOperationalItems } from '../data/operationalItems';
import { DOMAIN_GROUPS, PAGES } from '../data/registry';
import OnlineStatusBanner from '../components/OnlineStatusBanner';
import { useLanguage } from '../i18n/LanguageContext';
import type { LanguageCode } from '../i18n/messages';

const { Header, Sider, Content } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

export default function DesktopShell(): React.ReactNode {
  const { profile, logout } = useSession();
  const { language, setLanguage, t, pageTitle } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [openKeys, setOpenKeys] = useState<string[]>(DOMAIN_GROUPS.map((group) => group.domain));
  const operationalItems = useOperationalItems(profile, false);
  if (!profile) return null;

  const selectedPageId = location.pathname.split('/').filter(Boolean)[1] ?? 'workbench';
  const selectedPage = PAGES.find((page) => page.pageId === selectedPageId);
  const keyword = search.trim().toLowerCase();

  const menuItems = useMemo<MenuItem[]>(() => DOMAIN_GROUPS.map((group) => {
    const children = PAGES
      .filter((page) => page.domain === group.domain)
      .filter((page) => canReadPage(profile, page.pageId))
      .filter((page) => {
        if (!keyword) return true;
        const title = pageTitle(page.pageId, page.title).toLowerCase();
        const description = page.description.toLowerCase();
        return title.includes(keyword) || description.includes(keyword) || group.domain.toLowerCase().includes(keyword);
      })
      .map<MenuItem>((page) => ({
        key: page.pageId,
        label: <Link to={`/app/${page.pageId}`}>{pageTitle(page.pageId, page.title)}</Link>,
      }));

    if (!children.length) return null;
    return {
      key: group.domain,
      label: t(`domain.${group.domain}`),
      children,
    };
  }).filter(Boolean), [keyword, pageTitle, profile, t]);

  const handleLogout = (): void => {
    void (async () => {
      await logout();
      await navigate('/login');
    })();
  };

  const notificationContent = (
    <div className="notification-panel">
      {operationalItems.length ? operationalItems.slice(0, 8).map((item) => (
        <button
          type="button"
          className="notification-item"
          key={item.id}
          onClick={() => { void navigate(item.route); }}
        >
          <Space direction="vertical" size={2}>
            <Space size={6}>
              <Tag color={item.priority === 'P0' ? 'red' : item.priority === 'P1' ? 'orange' : 'blue'}>
                {item.priority}
              </Tag>
              <Typography.Text strong>{item.title}</Typography.Text>
            </Space>
            <Typography.Text type="secondary" ellipsis>{item.description}</Typography.Text>
          </Space>
        </button>
      )) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('feedback.empty')} />}
    </div>
  );

  const userMenu: MenuProps = {
    items: [
      {
        key: 'roles',
        label: (
          <Space direction="vertical" size={0}>
            {profile.roles.map((role) => (
              <Typography.Text key={role}>{t(`roles.${role}`)}</Typography.Text>
            ))}
          </Space>
        ),
      },
      { type: 'divider' },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: t('common.logout'),
        onClick: handleLogout,
      },
    ],
  };

  return (
    <Layout className="app-shell">
      <a className="skip-link" href="#main-content">{t('navigation.skipToContent')}</a>
      <Sider
        width={240}
        collapsedWidth={64}
        collapsible
        collapsed={collapsed}
        trigger={null}
        className="app-sider"
      >
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">G</div>
          {!collapsed ? <Typography.Text strong ellipsis>{t('common.platformName')}</Typography.Text> : null}
        </div>

        <div className="menu-search">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('navigation.searchPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t('navigation.searchPlaceholder')}
          />
        </div>

        <Menu
          theme="light"
          mode="inline"
          selectedKeys={[selectedPageId]}
          openKeys={collapsed ? [] : openKeys}
          onOpenChange={setOpenKeys}
          items={menuItems}
        />
      </Sider>

      <Layout>
        <Header className="app-header">
          <Button
            type="text"
            aria-label={collapsed ? t('navigation.expand') : t('navigation.collapse')}
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed((value) => !value)}
          />

          <Breadcrumb
            items={[
              { title: t('navigation.home') },
              { title: selectedPage ? pageTitle(selectedPage.pageId, selectedPage.title) : t('navigation.workbench') },
            ]}
          />

          <div className="header-actions">
            <Space>
              <Segmented<LanguageCode>
                size="small"
                value={language}
                onChange={setLanguage}
                options={[
                  { label: '简', value: 'zh-CN' },
                  { label: '繁', value: 'zh-TW' },
                  { label: 'EN', value: 'en-US' },
                ]}
              />
              <Popover
                placement="bottomRight"
                trigger="click"
                title={t('navigation.notices')}
                content={notificationContent}
              >
                <Badge count={operationalItems.length} size="small">
                  <Button type="text" icon={<BellOutlined />} aria-label={t('navigation.notices')} />
                </Badge>
              </Popover>
              <Dropdown menu={userMenu} placement="bottomRight">
                <Button type="text" className="user-button">
                  <Avatar size="small" icon={<UserOutlined />} />
                  <span>{profile.employeeNo}</span>
                  <GlobalOutlined />
                </Button>
              </Dropdown>
            </Space>
          </div>
        </Header>

        <Content id="main-content" className="app-content" tabIndex={-1}>
          <OnlineStatusBanner />
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
