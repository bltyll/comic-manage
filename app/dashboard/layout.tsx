'use client';

import { useState } from 'react';
import { ConfigProvider, App as AntdApp, Layout, Menu, theme } from 'antd';
import {
  BookOutlined,
  UploadOutlined,
  SettingOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useRouter, usePathname } from 'next/navigation';

const { Header, Sider, Content } = Layout;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const menuItems = [
    {
      key: '/dashboard/manga/list',
      icon: <BookOutlined />,
      label: '漫画库',
    },
    {
      key: '/dashboard/manga/new',
      icon: <UploadOutlined />,
      label: '新建漫画',
    },
    {
      key: '/dashboard/tools',
      icon: <ToolOutlined />,
      label: '工具',
    },
    {
      key: '/dashboard/settings',
      icon: <SettingOutlined />,
      label: '系统配置',
    },
  ];

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
      }}
    >
      <AntdApp>
        <Layout style={{ minHeight: '100vh' }}>
          <Sider
            collapsible
            collapsed={collapsed}
            onCollapse={setCollapsed}
            theme="light"
          >
            <div
              style={{
                height: 32,
                margin: 16,
                background: 'rgba(0,0,0,0.2)',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontWeight: 'bold',
              }}
            >
              {collapsed ? '漫' : '漫画AI'}
            </div>
            <Menu
              mode="inline"
              selectedKeys={[pathname]}
              items={menuItems}
              onClick={({ key }) => router.push(key)}
            />
          </Sider>
          <Layout>
            <Header style={{ padding: '0 24px', background: '#fff' }}>
              <h1 style={{ margin: 0, fontSize: 18 }}>漫画AI解说生成系统</h1>
            </Header>
            <Content style={{ padding: 24, background: '#f0f2f5' }}>
              {children}
            </Content>
          </Layout>
        </Layout>
      </AntdApp>
    </ConfigProvider>
  );
}
