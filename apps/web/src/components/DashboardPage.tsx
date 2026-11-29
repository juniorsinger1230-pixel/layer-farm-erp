import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { ColumnConfig, PieConfig } from '@ant-design/plots';
import { Alert, Button, Card, Col, Row, Select, Space, Spin, Statistic, Table, Tag } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { api } from '../api';
import type { MappedPageContract } from '../auth/permissions';
import { CHART_PALETTE } from '../designTokens';
import { useLanguage } from '../i18n/LanguageContext';
import pageApiMap from '../generated/page-api-map.json';
import type { PageDefinition } from '../types';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type DashboardRecord = {
  company_id: number;
  read_model_key: string;
  source_event_version: number;
  source_updated_at?: string;
  projection_payload: Record<string, JsonValue>;
  projected_at: string;
};

type DashboardResponse = { items: DashboardRecord[]; total: number };
type FlatMetric = { record: DashboardRecord; path: string; label: string; value: number };

const LazyColumn = lazy(() => import('@ant-design/plots').then(({ Column: ColumnChart }) => ({ default: ColumnChart })));
const LazyPie = lazy(() => import('@ant-design/plots').then(({ Pie: PieChart }) => ({ default: PieChart })));

function ColumnChart(props: ColumnConfig) {
  return <Suspense fallback={<Spin className="chart-loading" />}><LazyColumn {...props} /></Suspense>;
}

function PieChart(props: PieConfig) {
  return <Suspense fallback={<Spin className="chart-loading" />}><LazyPie {...props} /></Suspense>;
}

function isRecord(value: JsonValue): value is Record<string, JsonValue> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function humanizeKey(value: string): string {
  return value.split(/[_.]+/).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function flattenMetrics(record: DashboardRecord): FlatMetric[] {
  const result: FlatMetric[] = [];
  const walk = (value: JsonValue, path: string): void => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      result.push({ record, path, label: humanizeKey(path), value: value });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, path ? `${path}.${index}` : String(index)));
      return;
    }
    if (isRecord(value)) {
      Object.entries(value).forEach(([key, child]) => walk(child, path ? `${path}.${key}` : key));
    }
  };
  walk(record.projection_payload, '');
  return result;
}

function formatTime(value?: string): string {
  return value ? new Date(value).toLocaleString() : '—';
}

function csvCell(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export default function DashboardPage({ page }: { page: PageDefinition }) {
  const { t, pageTitle } = useLanguage();
  const [items, setItems] = useState<DashboardRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const contract = (pageApiMap.mapped as Record<string, MappedPageContract>)[page.pageId];

  const load = async (): Promise<void> => {
    if (!contract?.path) {
      setError(t('dashboard.noData'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api<DashboardResponse>(`${contract.path}?page=1&pageSize=200`);
      setItems(response.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('feedback.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [page.pageId]);

  const modelOptions = useMemo(() => [...new Set(items.map((item) => item.read_model_key))], [items]);
  const filteredItems = useMemo(
    () => selectedModel ? items.filter((item) => item.read_model_key === selectedModel) : items,
    [items, selectedModel],
  );
  const flatMetrics = useMemo(() => filteredItems.flatMap(flattenMetrics), [filteredItems]);

  const latestMetrics = useMemo(() => {
    const byPath = new Map<string, FlatMetric>();
    for (const metric of flatMetrics) {
      const current = byPath.get(metric.path);
      if (!current || metric.record.projected_at > current.record.projected_at) byPath.set(metric.path, metric);
    }
    return [...byPath.values()].slice(0, 8);
  }, [flatMetrics]);

  const trendData = useMemo(() => latestMetrics.map((metric) => ({ label: metric.label, value: metric.value })), [latestMetrics]);
  const distributionData = useMemo(() => {
    const groups = new Map<string, number>();
    filteredItems.forEach((item) => groups.set(item.read_model_key, (groups.get(item.read_model_key) ?? 0) + 1));
    return [...groups].map(([type, count]) => ({ type, count }));
  }, [filteredItems]);

  const qualityIssues = useMemo(
    () => filteredItems.filter((item) => !item.projection_payload || !item.source_event_version || !item.projected_at).length,
    [filteredItems],
  );
  const latestProjection = useMemo(() => filteredItems.map((item) => item.projected_at).sort().at(-1), [filteredItems]);

  const exportCsv = (): void => {
    const rows = [
      ['read_model_key', 'source_event_version', 'source_updated_at', 'projected_at', 'projection_payload'],
      ...filteredItems.map((item) => [
        item.read_model_key, String(item.source_event_version), item.source_updated_at ?? '', item.projected_at, JSON.stringify(item.projection_payload),
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${page.pageId}-snapshot.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="business-page dashboard-page" data-page-id={page.pageId}>
      <Card className="page-intro">
        <Space wrap>
          <Tag color="blue">{t('dashboard.reportScope')}</Tag>
          <Tag>{page.pageId}</Tag>
        </Space>
        <h2>{pageTitle(page.pageId, page.title)}</h2>
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>{t('dashboard.refresh')}</Button>
          <Button onClick={exportCsv} disabled={!filteredItems.length}>{t('dashboard.exportCsv')}</Button>
          <Select
            style={{ minWidth: 220 }}
            value={selectedModel || undefined}
            placeholder={t('dashboard.filterModel')}
            allowClear
            onChange={(value) => setSelectedModel(value ?? '')}
            options={[{ label: t('dashboard.allModels'), value: '' }, ...modelOptions.map((value) => ({ label: value, value }))]}
          />
        </Space>
      </Card>

      {error ? <Alert type="error" showIcon message={error} style={{ marginTop: 16 }} /> : null}
      <Alert
        style={{ marginTop: 16 }}
        type={qualityIssues ? 'warning' : 'success'}
        showIcon
        message={qualityIssues ? t('dashboard.dqWarning') : t('dashboard.dqPass')}
      />

      <Row gutter={[16, 16]} className="metric-row" style={{ marginTop: 16 }}>
        <Col xs={12} xl={6}><Card><Statistic title="快照数量" value={filteredItems.length} loading={loading} /></Card></Col>
        <Col xs={12} xl={6}><Card><Statistic title={t('dashboard.lastUpdated')} value={formatTime(latestProjection)} /></Card></Col>
        <Col xs={12} xl={6}><Card><Statistic title="指标数量" value={latestMetrics.length} loading={loading} /></Card></Col>
        <Col xs={12} xl={6}><Card><Statistic title="数据质量问题" value={qualityIssues} loading={loading} /></Card></Col>
      </Row>

      <Card title={t('dashboard.kpi')} style={{ marginTop: 16 }}>
        <p>{t('dashboard.drilldown')}</p>
        <Row gutter={[12, 12]}>
          {latestMetrics.map((metric) => (
            <Col xs={24} sm={12} lg={8} xl={6} key={metric.path}>
              <Card
                size="small"
                hoverable
                role="button"
                tabIndex={0}
                aria-label={`${metric.label}: ${metric.value}`}
                onClick={() => setSelectedModel(metric.record.read_model_key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setSelectedModel(metric.record.read_model_key);
                }}
              >
                <Statistic title={metric.label} value={metric.value} precision={2} />
                <div className="metric-context">{metric.record.read_model_key}</div>
              </Card>
            </Col>
          ))}
        </Row>
      </Card>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={14}>
          <Card title={t('dashboard.trend')} role="img" aria-label={t('dashboard.trend')}>
            <ColumnChart
              height={300}
              data={trendData}
              xField="label"
              yField="value"
              color={CHART_PALETTE[0]}
              label={{ position: 'top' }}
              axis={{ x: { labelAutoRotate: true } }}
            />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title={t('dashboard.distribution')} role="img" aria-label={t('dashboard.distribution')}>
            <PieChart
              height={300}
              data={distributionData}
              angleField="count"
              colorField="type"
              color={CHART_PALETTE}
              radius={0.8}
              innerRadius={0.55}
              label={{ text: 'count' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title={t('dashboard.snapshots')} className="table-card" style={{ marginTop: 16 }}>
        <Table
          rowKey={(record) => `${record.read_model_key}-${record.projected_at}`}
          loading={loading}
          dataSource={filteredItems}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          expandable={{
            expandedRowRender: (record) => (
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {JSON.stringify(record.projection_payload, null, 2)}
              </pre>
            ),
          }}
          columns={[
            { title: 'Read model', dataIndex: 'read_model_key' },
            { title: t('dashboard.sourceVersion'), dataIndex: 'source_event_version', width: 120 },
            { title: 'Source updated', dataIndex: 'source_updated_at', width: 200, render: formatTime },
            { title: t('dashboard.projectedAt'), dataIndex: 'projected_at', width: 200, render: formatTime },
          ]}
        />
      </Card>
    </div>
  );
}
