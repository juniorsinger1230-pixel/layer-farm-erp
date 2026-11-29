import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { App as AntdApp, Alert, Button, Card, Drawer, Empty, Input, Select, Skeleton, Space, Tag } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { canCreatePage, canUpdatePage, getMappedContract, isGapPage } from '../auth/permissions';
import { useOnlineStatus } from '../auth/OnlineStatusContext';
import { useSession } from '../auth/SessionContext';
import { useOfflineDrafts } from '../data/OfflineDraftContext';
import { buildInitialValues, getPageFormSchema, type FormFieldSchema } from './form-schema';
import ApprovalTimeline from './ApprovalTimeline';
import MobileMasterDetailForm from './MobileMasterDetailForm';
import MobileSchemaForm from './MobileSchemaForm';
import PrintDesignerCard from './PrintDesignerCard';
import StatusTag from './StatusTag';
import { formatDisplayValue, getFieldLabel } from '../presentation/presentation';
import { useLanguage } from '../i18n/LanguageContext';
import type { PageDefinition } from '../types';

type BusinessRecord = Record<string, unknown>;
type ListResponse = { items: BusinessRecord[]; total: number };
type FilterMap = Record<string, string>;

function safeScalar(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' ? String(value) : '';
}

function primaryTitle(record: BusinessRecord): string {
  const key = ['name', 'code', 'no', 'id'].find((item) => Object.keys(record).some(
    (keyName) => keyName.endsWith(`_${item}`) || keyName === item,
  ));
  if (!key) return '';
  const fieldName = Object.keys(record).find(
    (keyName) => keyName.endsWith(`_${key}`) || keyName === key,
  );
  return fieldName ? safeScalar(record[fieldName]) : '';
}

function isFilterable(field: FormFieldSchema): boolean {
  return ['text', 'number', 'date', 'select'].includes(field.control) && !field.name.endsWith('company_code');
}

export default function MobileBusinessPage({ page }: { page: PageDefinition }): React.ReactNode {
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [draftFilters, setDraftFilters] = useState<FilterMap>({});
  const [appliedFilters, setAppliedFilters] = useState<FilterMap>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<BusinessRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formServerError, setFormServerError] = useState<unknown>(null);

  const filterFields = useMemo(
    () => formSchema?.fields.filter(isFilterable).slice(0, 3) ?? [],
    [formSchema],
  );

  const buildQuery = useCallback((nextPage: number): string => {
    const params = new URLSearchParams({ page: String(nextPage), pageSize: '10' });
    if (appliedKeyword) params.set('q', appliedKeyword);
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return params.toString();
  }, [appliedFilters, appliedKeyword]);

  const loadRecords = useCallback(async (nextPage = 1, append = false): Promise<void> => {
    if (!contract || unavailable) return;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const response = await api<ListResponse>(`${contract.path}?${buildQuery(nextPage)}`);
      const nextItems = response.items ?? [];
      setRecords((current) => append ? [...current, ...nextItems] : nextItems);
      setTotal(response.total ?? 0);
      setPageNo(nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('feedback.loadFailed'));
    } finally {
      if (append) setLoadingMore(false); else setLoading(false);
    }
  }, [buildQuery, contract, t, unavailable]);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  const canCreate = Boolean(profile && canCreatePage(profile, page.pageId) && formSchema);
  const canEdit = Boolean(profile && canUpdatePage(profile, page.pageId) && formSchema);
  const currentKeys = useMemo(() => currentRecord ? Object.keys(currentRecord) : [], [currentRecord]);
  const displayTitle = pageTitle(page.pageId, page.title);
  const masterDetailPatterns = ['sales-order', 'payment-voucher', 'payment-execution'] as const;
  const isMasterDetail = masterDetailPatterns.some((pattern) => pattern === page.pattern);
  const hasMore = records.length < total;

  const applyFilters = (): void => {
    setAppliedFilters(draftFilters);
    setAppliedKeyword(keyword.trim());
    setFilterOpen(false);
    void loadRecords(1);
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
    setSubmitting(true);
    setFormServerError(null);
    try {
      await api(`${contract.path}/${encodeURIComponent(String(currentRecord[itemKey]))}`, {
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
    return <Alert type="info" showIcon message={t('list.unavailableTitle')} description={t('list.unavailableDescription')} />;
  }

  return (
    <div className="mobile-business-page" data-page-id={page.pageId}>
      <div className="mobile-list-toolbar">
        <strong>{displayTitle}</strong>
        <Space>
          <Button icon={<SearchOutlined />} onClick={() => setFilterOpen(true)} aria-label={t('list.filterTitle')} />
          {canCreate ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)} /> : null}
        </Space>
      </div>

      {page.pageId === 'print-001' ? <PrintDesignerCard /> : null}
      {error ? <Alert type="error" showIcon message={error} action={<Button size="small" onClick={() => void loadRecords()}>{t('common.retry')}</Button>} /> : null}

      {loading ? (
        <Space direction="vertical" style={{ width: '100%' }}>
          {[0, 1, 2].map((item) => <Skeleton key={item} active paragraph={{ rows: 3 }} />)}
        </Space>
      ) : records.length ? (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          {records.map((record, index) => {
            const status = record.status ?? record.voucher_status ?? record.quality_status;
            const summaryKeys = Object.keys(record).filter((key) => !['id', 'status'].includes(key)).slice(0, 3);
            return (
              <Card
                key={safeScalar(record.id) || String(index)}
                size="small"
                hoverable
                onClick={() => { setCurrentRecord(record); setDetailOpen(true); }}
              >
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Space className="mobile-card-heading">
                    <strong>{primaryTitle(record) || displayTitle}</strong>
                    {status ? <StatusTag status={safeScalar(status)} /> : null}
                  </Space>
                  {summaryKeys.map((key) => (
                    <div key={key} className="mobile-record-line">
                      <span>{getFieldLabel(key)}</span><strong>{formatDisplayValue(record[key], key)}</strong>
                    </div>
                  ))}
                  {canEdit ? (
                    <Button
                      size="small"
                      onClick={(event) => {
                        event.stopPropagation();
                        setCurrentRecord(record);
                        setEditOpen(true);
                      }}
                    >
                      {t('table.edit')}
                    </Button>
                  ) : null}
                </Space>
              </Card>
            );
          })}
          {hasMore ? (
            <Button block loading={loadingMore} onClick={() => void loadRecords(pageNo + 1, true)}>
              {t('list.loadMore')}
            </Button>
          ) : <Tag style={{ width: '100%', textAlign: 'center' }}>{t('list.noMore')}</Tag>}
        </Space>
      ) : <Empty description={t('feedback.empty')} />}

      <Drawer title={t('list.filterTitle')} open={filterOpen} onClose={() => setFilterOpen(false)} destroyOnClose>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Input
            allowClear
            placeholder={t('list.keyword')}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {filterFields.map((field) => (
            field.control === 'select' && field.enum ? (
              <Select
                key={field.name}
                style={{ width: '100%' }}
                allowClear
                placeholder={field.label}
                value={draftFilters[field.name] ?? null}
                onChange={(value) => setDraftFilters((current) => ({ ...current, [field.name]: value ?? '' }))}
                options={field.enum.map((value) => ({ label: value, value }))}
              />
            ) : (
              <Input
                key={field.name}
                type={field.control === 'date' ? 'date' : field.control === 'number' ? 'number' : 'text'}
                placeholder={field.label}
                value={draftFilters[field.name] ?? ''}
                onChange={(event) => setDraftFilters((current) => ({ ...current, [field.name]: event.target.value }))}
              />
            )
          ))}
          <Space>
            <Button onClick={() => { setDraftFilters({}); setKeyword(''); }}>{t('table.clear')}</Button>
            <Button type="primary" onClick={applyFilters}>{t('list.apply')}</Button>
          </Space>
        </Space>
      </Drawer>

      <Drawer title={t('list.createTitle', { title: displayTitle })} width="100%" open={createOpen} onClose={() => setCreateOpen(false)} destroyOnClose>
        {formSchema ? (isMasterDetail ? (
          <MobileMasterDetailForm
            schema={formSchema}
            initialValues={buildInitialValues(formSchema)}
            submitting={submitting}
            serverError={formServerError}
            pattern={page.pattern as 'sales-order' | 'payment-voucher' | 'payment-execution'}
            onCancel={() => setCreateOpen(false)}
            onSubmit={(values) => void submitCreate(values)}
          />
        ) : (
          <MobileSchemaForm schema={formSchema} initialValues={buildInitialValues(formSchema)} submitting={submitting} serverError={formServerError} onCancel={() => setCreateOpen(false)} onSubmit={(values) => void submitCreate(values)} />
        )) : null}
      </Drawer>

      <Drawer title={t('list.editTitle', { title: displayTitle })} width="100%" open={editOpen} onClose={() => setEditOpen(false)} destroyOnClose>
        {formSchema && currentRecord ? (isMasterDetail ? (
          <MobileMasterDetailForm
            schema={formSchema}
            initialValues={buildInitialValues(formSchema, currentRecord)}
            submitting={submitting}
            serverError={formServerError}
            pattern={page.pattern as 'sales-order' | 'payment-voucher' | 'payment-execution'}
            onCancel={() => setEditOpen(false)}
            onSubmit={(values) => void submitEdit(values)}
          />
        ) : (
          <MobileSchemaForm schema={formSchema} initialValues={buildInitialValues(formSchema, currentRecord)} submitting={submitting} serverError={formServerError} onCancel={() => setEditOpen(false)} onSubmit={(values) => void submitEdit(values)} />
        )) : null}
      </Drawer>

      <Drawer title={t('list.detailTitle', { title: displayTitle })} width="100%" open={detailOpen} onClose={() => setDetailOpen(false)} destroyOnClose>
        {currentRecord ? (
          <>
          <Space direction="vertical" style={{ width: '100%' }}>
            {currentKeys.map((key) => (
              <div key={key} className="mobile-detail-row">
                <span>{getFieldLabel(key)}</span>
                <strong>
                  {key === 'status' || key.endsWith('_status')
                    ? <StatusTag status={String(currentRecord[key])} />
                    : formatDisplayValue(currentRecord[key], key)}
                </strong>
              </div>
            ))}
          </Space>
          <div style={{ marginTop: 16 }}>
            <ApprovalTimeline record={currentRecord} />
          </div>
          </>
        ) : null}
      </Drawer>
    </div>
  );
}
