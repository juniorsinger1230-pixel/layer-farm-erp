import { EllipsisOutlined, PlusOutlined } from '@ant-design/icons';
import { App as AntdApp, Alert, Button, Card, Descriptions, Drawer, Dropdown, Input, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType, TableProps } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { canCreatePage, canUpdatePage, getMappedContract, isGapPage } from '../auth/permissions';
import { useOnlineStatus } from '../auth/OnlineStatusContext';
import { useSession } from '../auth/SessionContext';
import { useOfflineDrafts } from '../data/OfflineDraftContext';
import { buildInitialValues, getPageFormSchema, type FormFieldSchema } from './form-schema';
import ApprovalTimeline from './ApprovalTimeline';
import MasterDetailForm from './MasterDetailForm';
import PrintDesignerCard from './PrintDesignerCard';
import SchemaForm from './SchemaForm';
import StatusTag from './StatusTag';
import { formatDisplayValue, getColumnWidth, getFieldLabel } from '../presentation/presentation';
import { useLanguage } from '../i18n/LanguageContext';
import type { PageDefinition } from '../types';

type BusinessRecord = Record<string, unknown>;
type ListResponse = { items: BusinessRecord[]; total: number };
type FilterMap = Record<string, string>;

const preferredKeys = ['id', 'company_code', 'company', 'code', 'name', 'status', 'business_date', 'owner', 'updated_at'];

function safeScalar(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' ? String(value) : '';
}

function recordKeys(records: BusinessRecord[]): string[] {
  const keys = new Set<string>();
  for (const record of records) Object.keys(record).forEach((key) => keys.add(key));
  return [...keys].sort((a, b) => {
    const ai = preferredKeys.indexOf(a);
    const bi = preferredKeys.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    return a.localeCompare(b);
  });
}

function isFilterable(field: FormFieldSchema): boolean {
  return ['text', 'number', 'date', 'select'].includes(field.control) && !field.name.endsWith('company_code');
}

export default function BusinessPage({ page }: { page: PageDefinition }): React.ReactNode {
  const { profile } = useSession();
  const { isOnline } = useOnlineStatus();
  const { saveDraft } = useOfflineDrafts();
  const { message } = AntdApp.useApp();
  const { t, pageTitle } = useLanguage();
  const contract = getMappedContract(page.pageId);
  const formSchema = getPageFormSchema(page.pageId);
  const unavailable = isGapPage(page.pageId) || !contract;
  const [records, setRecords] = useState<BusinessRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [draftFilters, setDraftFilters] = useState<FilterMap>({});
  const [appliedFilters, setAppliedFilters] = useState<FilterMap>({});
  const [sortField, setSortField] = useState('');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('ascend');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<BusinessRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formServerError, setFormServerError] = useState<unknown>(null);

  const filterFields = useMemo(
    () => formSchema?.fields.filter(isFilterable).slice(0, 4) ?? [],
    [formSchema],
  );

  const buildQuery = useCallback((): string => {
    const params = new URLSearchParams({ page: String(pageNo), pageSize: String(pageSize) });
    if (appliedKeyword) params.set('q', appliedKeyword);
    if (sortField) {
      params.set('sortBy', sortField);
      params.set('sortOrder', sortOrder === 'ascend' ? 'asc' : 'desc');
    }
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return params.toString();
  }, [appliedFilters, appliedKeyword, pageNo, pageSize, sortField, sortOrder]);

  const loadRecords = useCallback(async () => {
    if (!contract || unavailable) return;
    setLoading(true);
    setError('');
    try {
      const response = await api<ListResponse>(`${contract.path}?${buildQuery()}`);
      setRecords(response.items ?? []);
      setTotal(response.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('feedback.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [buildQuery, contract, t, unavailable]);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  const keys = useMemo(() => recordKeys(records), [records]);
  const canCreate = Boolean(profile && canCreatePage(profile, page.pageId) && formSchema);
  const canEdit = Boolean(profile && canUpdatePage(profile, page.pageId) && formSchema);
  const displayTitle = pageTitle(page.pageId, page.title);
  const masterDetailPatterns = ['sales-order', 'payment-voucher', 'payment-execution'] as const;
  const isMasterDetail = masterDetailPatterns.some((pattern) => pattern === page.pattern);

  const columns: ColumnsType<BusinessRecord> = useMemo(() => keys.map((key) => ({
    title: getFieldLabel(key),
    dataIndex: key,
    key,
    width: getColumnWidth(key),
    ellipsis: true,
    sorter: key === sortField,
    sortOrder: key === sortField ? sortOrder : null,
    render: (value: unknown) => key === 'status' || key.endsWith('_status')
      ? <StatusTag status={safeScalar(value)} />
      : formatDisplayValue(value, key),
  })), [keys, sortField, sortOrder]);

  columns.push({
    title: t('common.actions'),
    key: 'actions',
    fixed: 'right',
    width: 150,
    render: (_, record) => (
      <Space size={4}>
        <Button type="link" size="small" onClick={() => { setCurrentRecord(record); setDetailOpen(true); }}>
          {t('table.detail')}
        </Button>
        <Dropdown
          menu={{
            items: [
              ...(canEdit ? [{ key: 'edit', label: t('table.edit') }] : []),
              { key: 'refresh', label: t('common.refresh') },
            ],
            onClick: ({ key }) => {
              if (key === 'edit') { setCurrentRecord(record); setEditOpen(true); }
              if (key === 'refresh') void loadRecords();
            },
          }}
        >
          <Button type="link" size="small">{t('common.more')}<EllipsisOutlined /></Button>
        </Dropdown>
      </Space>
    ),
  });

  const applyConditions = (): void => {
    setAppliedFilters(draftFilters);
    setAppliedKeyword(keyword.trim());
    setPageNo(1);
    setSelectedRowKeys([]);
  };

  const resetConditions = (): void => {
    setDraftFilters({});
    setAppliedFilters({});
    setKeyword('');
    setAppliedKeyword('');
    setSortField('');
    setPageNo(1);
  };

  const handleTableChange: TableProps<BusinessRecord>['onChange'] = (pagination, _filters, sorter) => {
    setPageNo(pagination.current ?? 1);
    setPageSize(pagination.pageSize ?? 10);
    const activeSorter = Array.isArray(sorter) ? sorter[0] : sorter;
    setSortField(typeof activeSorter?.field === 'string' ? activeSorter.field : '');
    setSortOrder(activeSorter?.order === 'descend' ? 'descend' : 'ascend');
  };

  const submitCreate = async (values: Record<string, unknown>): Promise<void> => {
    if (!contract) return;
    setSubmitting(true);
    setFormServerError(null);
    try {
      await api(contract.path, { method: 'POST', body: JSON.stringify(values) });
      message.success(t('form.saveSucceeded'));
      setCreateOpen(false);
      await loadRecords();
    } catch (err) {
      if (!isOnline) {
        saveDraft(page.pageId, values);
        message.info(t('offline.saved'));
        setCreateOpen(false);
      } else {
        setFormServerError(err);
        message.error(err instanceof Error ? err.message : t('form.saveFailed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitEdit = async (values: Record<string, unknown>): Promise<void> => {
    if (!contract || !currentRecord) return;
    const itemKey = contract.itemKey ?? 'id';
    const itemValue = currentRecord[itemKey];
    setSubmitting(true);
    setFormServerError(null);
    try {
      await api(`${contract.path}/${encodeURIComponent(String(itemValue))}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      message.success(t('list.updateSucceeded'));
      setEditOpen(false);
      await loadRecords();
    } catch (err) {
      setFormServerError(err);
      message.error(err instanceof Error ? err.message : t('form.saveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (unavailable) {
    return (
      <Card className="business-page" data-page-id={page.pageId}>
        <Alert type="info" showIcon message={t('list.unavailableTitle')} description={t('list.unavailableDescription')} />
      </Card>
    );
  }

  const activeConditions = Object.entries(appliedFilters).filter(([, value]) => value);

  return (
    <div className="business-page" data-page-id={page.pageId}>
      {page.pageId === 'print-001' ? <PrintDesignerCard /> : null}

      <Card className="filter-card" title={t('list.filterTitle')}>
        <Space wrap align="end">
          <Input
            allowClear
            style={{ width: 220 }}
            placeholder={t('list.keyword')}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {filterFields.map((field) => (
            field.control === 'select' && field.enum ? (
              <Select
                key={field.name}
                allowClear
                style={{ width: 180 }}
                placeholder={field.label}
                value={draftFilters[field.name] ?? null}
                onChange={(value) => setDraftFilters((current) => ({ ...current, [field.name]: value ?? '' }))}
                options={field.enum.map((value) => ({ label: value, value }))}
              />
            ) : (
              <Input
                key={field.name}
                style={{ width: 180 }}
                type={field.control === 'date' ? 'date' : field.control === 'number' ? 'number' : 'text'}
                placeholder={field.label}
                value={draftFilters[field.name] ?? ''}
                onChange={(event) => setDraftFilters((current) => ({ ...current, [field.name]: event.target.value }))}
              />
            )
          ))}
          <Select
            style={{ width: 210 }}
            value={sortField ? `${sortField}:${sortOrder}` : undefined}
            placeholder={t('list.noSort')}
            allowClear
            onChange={(value) => {
              const [field, order] = String(value ?? '').split(':');
              setSortField(field ?? '');
              setSortOrder(order === 'descend' ? 'descend' : 'ascend');
            }}
            options={[
              ...keys.map((key) => ({ label: `${getFieldLabel(key)} · ${t('list.ascending')}`, value: `${key}:ascend` })),
              ...keys.map((key) => ({ label: `${getFieldLabel(key)} · ${t('list.descending')}`, value: `${key}:descend` })),
            ]}
          />
          <Space>
            <Button onClick={resetConditions}>{t('table.clear')}</Button>
            <Button type="primary" onClick={applyConditions}>{t('list.apply')}</Button>
          </Space>
        </Space>
        {activeConditions.length || appliedKeyword ? (
          <Space wrap style={{ marginTop: 12 }}>
            {appliedKeyword ? <Tag closable onClose={() => setAppliedKeyword('')}>{appliedKeyword}</Tag> : null}
            {activeConditions.map(([key, value]) => <Tag key={key}>{getFieldLabel(key)}: {value}</Tag>)}
          </Space>
        ) : null}
      </Card>

      <Card
        className="table-card"
        title={displayTitle}
        extra={canCreate ? <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>{t('table.create')}</Button> : null}
      >
        {error ? <Alert className="page-error" type="error" showIcon message={error} action={<Button onClick={() => void loadRecords()}>{t('common.retry')}</Button>} /> : null}
        {selectedRowKeys.length ? (
          <Alert
            style={{ marginBottom: 12 }}
            type="warning"
            showIcon
            message={t('list.selectedRows', { count: selectedRowKeys.length })}
            description={t('list.batchUnavailable')}
          />
        ) : null}
        <Table<BusinessRecord>
          rowKey={(record) => safeScalar(record[contract?.itemKey ?? 'id']) || crypto.randomUUID()}
          columns={columns}
          dataSource={records}
          loading={loading}
          scroll={{ x: 'max-content' }}
          rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }}
          onChange={handleTableChange}
          pagination={{
            current: pageNo,
            pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count) => t('table.total', { count }),
          }}
        />
      </Card>

      <Drawer title={t('list.createTitle', { title: displayTitle })} width={720} open={createOpen} onClose={() => setCreateOpen(false)} destroyOnClose>
        {formSchema ? (isMasterDetail ? (
          <MasterDetailForm
            schema={formSchema}
            initialValues={buildInitialValues(formSchema)}
            submitting={submitting}
            serverError={formServerError}
            pattern={page.pattern as 'sales-order' | 'payment-voucher' | 'payment-execution'}
            onCancel={() => setCreateOpen(false)}
            onSubmit={(values) => void submitCreate(values)}
          />
        ) : (
          <SchemaForm schema={formSchema} initialValues={buildInitialValues(formSchema)} submitting={submitting} serverError={formServerError} onCancel={() => setCreateOpen(false)} onSubmit={(values) => void submitCreate(values)} />
        )) : null}
      </Drawer>

      <Drawer title={t('list.editTitle', { title: displayTitle })} width={720} open={editOpen} onClose={() => setEditOpen(false)} destroyOnClose>
        {formSchema && currentRecord ? (isMasterDetail ? (
          <MasterDetailForm
            schema={formSchema}
            initialValues={buildInitialValues(formSchema, currentRecord)}
            submitting={submitting}
            serverError={formServerError}
            pattern={page.pattern as 'sales-order' | 'payment-voucher' | 'payment-execution'}
            onCancel={() => setEditOpen(false)}
            onSubmit={(values) => void submitEdit(values)}
          />
        ) : (
          <SchemaForm schema={formSchema} initialValues={buildInitialValues(formSchema, currentRecord)} submitting={submitting} serverError={formServerError} onCancel={() => setEditOpen(false)} onSubmit={(values) => void submitEdit(values)} />
        )) : null}
      </Drawer>

      <Drawer title={t('list.detailTitle', { title: displayTitle })} width={720} open={detailOpen} onClose={() => setDetailOpen(false)} destroyOnClose>
        {currentRecord ? (
          <>
          <Descriptions bordered column={1} size="small">
            {keys.map((key) => (
              <Descriptions.Item key={key} label={getFieldLabel(key)}>
                {key === 'status' || key.endsWith('_status')
                  ? <StatusTag status={safeScalar(currentRecord[key])} />
                  : formatDisplayValue(currentRecord[key], key)}
              </Descriptions.Item>
            ))}
          </Descriptions>
          <div style={{ marginTop: 16 }}>
            <ApprovalTimeline record={currentRecord} />
          </div>
          </>
        ) : null}
      </Drawer>
    </div>
  );
}
