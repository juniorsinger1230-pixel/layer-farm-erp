import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Select, Space, Switch } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { PageFormSchema, FormFieldSchema } from './form-schema';
import { useReferenceOptions } from './reference-options';
import { getEnumLabel, getFieldLabel } from '../presentation/presentation';
import { normalizeServerFieldErrors } from '../utils/server-errors';
import { emptyLineItem, parseLineItems, safeText, type LineItem } from '../utils/line-items';

interface MasterDetailFormProps {
  schema: PageFormSchema;
  initialValues: Record<string, unknown>;
  submitting: boolean;
  serverError?: unknown;
  pattern: 'sales-order' | 'payment-voucher' | 'payment-execution';
  onCancel: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void> | void;
}

const targetFieldByPattern = {
  'sales-order': 'detail',
  'payment-voucher': 'payment_request',
  'payment-execution': 'payment_request',
} as const;

function renderHeaderControl(field: FormFieldSchema, optionsByPath: Record<string, { label: string; value: string | number }[]>, loading: boolean) {
  if (field.control === 'switch') return <Switch />;
  if (field.control === 'textarea') return <Input.TextArea rows={4} showCount maxLength={field.maxLength ?? undefined} />;
  if (field.control === 'number') {
    const numberProps: Parameters<typeof InputNumber>[0] = { style: { width: '100%' } };
    if (field.min !== null) numberProps.min = field.min;
    if (field.max !== null) numberProps.max = field.max;
    return <InputNumber {...numberProps} />;
  }
  if (field.control === 'select') {
    return <Select allowClear={!field.required} options={(field.enum ?? []).map((value) => ({ label: getEnumLabel(value), value }))} />;
  }
  if (field.control === 'reference' && field.reference) {
    return (
      <Select
        showSearch
        allowClear={!field.required}
        loading={loading}
        optionFilterProp="label"
        options={optionsByPath[field.reference.path] ?? []}
      />
    );
  }
  if (field.control === 'date' || field.control === 'date-time') {
    return <DatePicker style={{ width: '100%' }} showTime={field.control === 'date-time'} />;
  }
  return <Input maxLength={field.maxLength ?? undefined} />;
}

export default function MasterDetailForm({
  schema,
  initialValues,
  submitting,
  serverError,
  pattern,
  onCancel,
  onSubmit,
}: MasterDetailFormProps): React.ReactNode {
  const [form] = Form.useForm();
  const { t } = useLanguage();
  const { optionsByPath, loading, error: referenceError } = useReferenceOptions(schema.fields);
  const targetField = targetFieldByPattern[pattern];
  const [lines, setLines] = useState<LineItem[]>(() => parseLineItems(initialValues[targetField]));
  const [lineError, setLineError] = useState('');
  const serverFieldErrors = normalizeServerFieldErrors(serverError);

  useEffect(() => {
    if (Object.keys(serverFieldErrors).length) {
      form.setFields(Object.entries(serverFieldErrors).map(([name, message]) => ({ name, errors: [message] })));
    }
  }, [form, serverFieldErrors]);

  const headerFields = useMemo(
    () => schema.fields.filter((field) => field.name !== targetField),
    [schema.fields, targetField],
  );

  const normalizedInitialValues = useMemo(() => {
    const result: Record<string, unknown> = {};
    for (const field of headerFields) {
      const value = initialValues[field.name];
      if ((field.control === 'date' || field.control === 'date-time') && value && !dayjs.isDayjs(value)) {
        result[field.name] = dayjs(safeText(value));
      } else {
        result[field.name] = value;
      }
    }
    return result;
  }, [headerFields, initialValues]);

  const updateLine = (index: number, patch: Partial<LineItem>): void => {
    setLines((current) => current.map((line, lineIndex) => {
      if (lineIndex !== index) return line;
      const next = { ...line, ...patch };
      if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
        next.amount = Number((next.quantity * next.unitPrice).toFixed(2));
      }
      return next;
    }));
    setLineError('');
  };

  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const isSales = pattern === 'sales-order';

  const handleFinish = async (values: Record<string, unknown>): Promise<void> => {
    const validLines = lines.filter((line) => line.amount > 0 || (isSales && line.item));
    if (!validLines.length) {
      setLineError(t('masterDetail.noLines'));
      return;
    }
    const invalid = validLines.some((line) => line.amount <= 0 || (isSales && (!line.item || line.quantity <= 0)));
    if (invalid) {
      setLineError(t('masterDetail.crossField'));
      return;
    }

    const payload: Record<string, unknown> = {};
    for (const field of headerFields) {
      const value = values[field.name];
      if (value === undefined || value === null || value === '') continue;
      if (dayjs.isDayjs(value)) {
        payload[field.name] = field.control === 'date' ? value.format('YYYY-MM-DD') : value.toISOString();
      } else if (field.type === 'integer' || field.type === 'number') {
        payload[field.name] = Number(value);
      } else {
        payload[field.name] = value;
      }
    }
    payload[targetField] = JSON.stringify(validLines);
    await onSubmit(payload);
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={normalizedInitialValues}
      disabled={submitting}
      onFinish={(values: unknown) => void handleFinish(values as Record<string, unknown>)}
    >
      {referenceError ? <Alert type="error" showIcon message={referenceError} style={{ marginBottom: 16 }} /> : null}
      {serverError instanceof Error ? <Alert type="error" showIcon message={serverError.message} style={{ marginBottom: 16 }} /> : null}

      {headerFields.map((field) => (
        <Form.Item
          key={field.name}
          name={field.name}
          label={getFieldLabel(field.name)}
          tooltip={field.description || undefined}
          valuePropName={field.control === 'switch' ? 'checked' : 'value'}
          rules={field.required ? [{ required: true, message: t('form.required', { field: getFieldLabel(field.name) }) }] : []}
        >
          {renderHeaderControl(field, optionsByPath, loading)}
        </Form.Item>
      ))}

      <Card
        size="small"
        title={t('masterDetail.lineItems')}
        extra={<Button type="primary" ghost icon={<PlusOutlined />} onClick={() => setLines((current) => [...current, emptyLineItem()])}>{t('masterDetail.addLine')}</Button>}
      >
        {lineError ? <Alert type="error" showIcon message={lineError} style={{ marginBottom: 12 }} /> : null}
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {lines.map((line, index) => (
            <div className="line-item-editor" key={index}>
              <Space wrap align="end">
                <strong>{t('masterDetail.lineLabel', { count: index + 1 })}</strong>
                {isSales ? (
                  <>
                    <Form.Item label={t('masterDetail.item')}><Input value={line.item} onChange={(event) => updateLine(index, { item: event.target.value })} /></Form.Item>
                    <Form.Item label={t('masterDetail.quantity')}><InputNumber min={0} value={line.quantity} onChange={(value) => updateLine(index, { quantity: Number(value ?? 0) })} /></Form.Item>
                    <Form.Item label={t('masterDetail.unitPrice')}><InputNumber min={0} value={line.unitPrice} onChange={(value) => updateLine(index, { unitPrice: Number(value ?? 0) })} /></Form.Item>
                  </>
                ) : (
                  <Form.Item label={t('masterDetail.account')}><Input value={line.account} onChange={(event) => updateLine(index, { account: event.target.value })} /></Form.Item>
                )}
                <Form.Item label={t('masterDetail.amount')}><InputNumber min={0} value={line.amount} onChange={(value) => updateLine(index, { amount: Number(value ?? 0) })} /></Form.Item>
                <Form.Item label={t('masterDetail.description')}><Input value={line.description} onChange={(event) => updateLine(index, { description: event.target.value })} /></Form.Item>
                <Button danger icon={<DeleteOutlined />} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>{t('masterDetail.removeLine')}</Button>
              </Space>
            </div>
          ))}
        </Space>
        <div className="line-total">{t('masterDetail.total')}: <strong>{total.toFixed(2)}</strong></div>
      </Card>

      <Space style={{ width: '100%', justifyContent: 'flex-end', marginTop: 16 }}>
        <Button onClick={onCancel} disabled={submitting}>{t('common.cancel')}</Button>
        <Button type="primary" htmlType="submit" loading={submitting}>{t('common.save')}</Button>
      </Space>
    </Form>
  );
}
