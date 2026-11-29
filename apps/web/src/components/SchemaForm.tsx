import { Modal } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Form, Input, InputNumber, Select, Space, Switch } from 'antd';
import type { FormFieldSchema, PageFormSchema } from './form-schema';
import { useReferenceOptions } from './reference-options';
import { getEnumLabel, getFieldLabel } from '../presentation/presentation';
import { useLanguage } from '../i18n/LanguageContext';
import { normalizeServerFieldErrors } from '../utils/server-errors';
import { validateCrossFields } from '../utils/cross-field';

function displayInputValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  return JSON.stringify(value);
}

interface SchemaFormProps {
  schema: PageFormSchema;
  initialValues: Record<string, unknown>;
  submitting: boolean;
  serverError?: unknown;
  onCancel: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void> | void;
}

export default function SchemaForm({ schema, initialValues, submitting, serverError, onCancel, onSubmit }: SchemaFormProps) {
  const [form] = Form.useForm();
  const { t } = useLanguage();
  const { optionsByPath, loading, error } = useReferenceOptions(schema.fields);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const serverFieldErrors = normalizeServerFieldErrors(serverError);

  useEffect(() => {
    if (Object.keys(serverFieldErrors).length) {
      form.setFields(Object.entries(serverFieldErrors).map(([name, message]) => ({ name, errors: [message] })));
    }
  }, [form, serverFieldErrors]);

  const normalizedInitialValues = { ...initialValues };
  for (const field of schema.fields) {
    const value = initialValues[field.name];
    if ((field.control === 'date' || field.control === 'date-time') && value !== undefined && value !== null && value !== '' && !dayjs.isDayjs(value)) {
      normalizedInitialValues[field.name] = dayjs(displayInputValue(value));
    }
  }

  const fieldRules = (field: FormFieldSchema) => {
    const rules: NonNullable<NonNullable<Parameters<typeof Form.Item>[0]>['rules']> = [];
    if (field.required) rules.push({ required: true, message: t('form.required', { field: getFieldLabel(field.name) }) });
    if (field.minLength !== null) rules.push({ min: field.minLength, message: t('form.minLength', { count: field.minLength }) });
    if (field.maxLength !== null) rules.push({ max: field.maxLength, message: t('form.maxLength', { count: field.maxLength }) });
    if (field.control === 'json') {
      rules.push({
        validator: (_rule, value: unknown) => {
          if (value === undefined || value === null || value === '') return Promise.resolve();
          try {
            const parsed = JSON.parse(displayInputValue(value)) as unknown;
            if (field.jsonShape === 'array' && !Array.isArray(parsed)) return Promise.reject(new Error(t('form.invalidJsonArray')));
            return Promise.resolve();
          } catch {
            return Promise.reject(new Error(t('form.invalidJson')));
          }
        },
      });
    }
    return rules;
  };

  const transformValues = (values: Record<string, unknown>): Record<string, unknown> => {
    const result: Record<string, unknown> = {};
    for (const field of schema.fields) {
      const value = values[field.name];
      if (value === undefined || value === null || value === '') continue;
      if (dayjs.isDayjs(value)) {
        result[field.name] = field.control === 'date' ? value.format('YYYY-MM-DD') : value.toISOString();
      } else if (field.control === 'json') {
        result[field.name] = JSON.parse(displayInputValue(value));
      } else if (field.type === 'integer' || field.type === 'number') {
        result[field.name] = Number(value);
      } else {
        result[field.name] = value;
      }
    }
    return result;
  };

  const requestCancel = (): void => {
    if (form.isFieldsTouched() && !submitting) {
      Modal.confirm({
        title: t('form.unsavedChanges'),
        okText: t('common.confirm'),
        cancelText: t('common.cancel'),
        onOk: onCancel,
      });
      return;
    }
    onCancel();
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={normalizedInitialValues}
      disabled={submitting}
      onFinish={(values: Record<string, unknown>) => {
        const crossFieldErrors = validateCrossFields(schema, values, t);
        if (Object.keys(crossFieldErrors).length) {
          form.setFields(Object.entries(crossFieldErrors).map(([name, message]) => ({ name, errors: [message] })));
          setSubmitAttempted(true);
          return;
        }
        setSubmitAttempted(false);
        void onSubmit(transformValues(values));
      }}
      onFinishFailed={() => setSubmitAttempted(true)}
    >
      {error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} /> : null}
      {submitAttempted ? <Alert type="error" showIcon message={t('form.errorSummary')} style={{ marginBottom: 16 }} /> : null}
      {serverError instanceof Error ? <Alert type="error" showIcon message={serverError.message} style={{ marginBottom: 16 }} /> : null}
      {schema.fields.map((field) => (
        <Form.Item
          key={field.name}
          name={field.name}
          label={getFieldLabel(field.name)}
          tooltip={field.description || undefined}
          valuePropName={field.control === 'switch' ? 'checked' : 'value'}
          rules={fieldRules(field)}
        >
          {renderControl(field, optionsByPath, loading, t)}
        </Form.Item>
      ))}
      <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
        <Button onClick={requestCancel} disabled={submitting}>{t('common.cancel')}</Button>
        <Button type="primary" htmlType="submit" loading={submitting}>{t('common.save')}</Button>
      </Space>
    </Form>
  );
}

function renderControl(
  field: FormFieldSchema,
  optionsByPath: Record<string, { label: string; value: string | number }[]>,
  referenceLoading: boolean,
  t: (path: string, params?: Record<string, string | number>) => string,
) {
  const placeholder = `${field.control === 'select' || field.control === 'reference' ? t('form.pleaseSelect') : t('form.pleaseInput')}${getFieldLabel(field.name)}`;
  if (field.control === 'switch') return <Switch />;
  if (field.control === 'textarea') {
    return <Input.TextArea rows={4} maxLength={field.maxLength ?? undefined} showCount placeholder={placeholder} />;
  }
  if (field.control === 'json') return <Input.TextArea rows={6} placeholder='{"key":"value"}' />;
  if (field.control === 'number') {
    const numberProps: Parameters<typeof InputNumber>[0] = {
      style: { width: '100%' },
      step: field.scale === null ? 1 : 1 / (10 ** field.scale),
      placeholder,
    };
    if (field.min !== null) numberProps.min = field.min;
    if (field.max !== null) numberProps.max = field.max;
    if (field.type === 'integer') numberProps.precision = 0;
    else if (field.scale !== null) numberProps.precision = field.scale;
    return <InputNumber {...numberProps} />;
  }
  if (field.control === 'select') {
    return (
      <Select
        allowClear={!field.required}
        virtual={false}
        placeholder={placeholder}
        options={(field.enum ?? []).map((value) => ({ label: getEnumLabel(value), value }))}
      />
    );
  }
  if (field.control === 'reference' && field.reference) {
    return (
      <Select
        showSearch
        allowClear={!field.required}
        virtual={false}
        loading={referenceLoading}
        placeholder={placeholder}
        optionFilterProp="label"
        options={optionsByPath[field.reference.path] ?? []}
      />
    );
  }
  if (field.control === 'date' || field.control === 'date-time') {
    return (
      <DatePicker
        style={{ width: '100%' }}
        showTime={field.control === 'date-time' ? { format: 'HH:mm:ss' } : false}
        format={field.control === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss'}
      />
    );
  }
  return <Input maxLength={field.maxLength ?? undefined} placeholder={placeholder} />;
}
