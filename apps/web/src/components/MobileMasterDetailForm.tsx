import { AddCircleOutline, DeleteOutline } from 'antd-mobile-icons';
import { Button, Card, DatePicker, Input, Selector, Switch, TextArea } from 'antd-mobile';
import { useMemo, useState } from 'react';
import type { PageFormSchema, FormFieldSchema } from './form-schema';
import { useReferenceOptions } from './reference-options';
import { getEnumLabel, getFieldLabel } from '../presentation/presentation';
import { useLanguage } from '../i18n/LanguageContext';
import { normalizeServerFieldErrors } from '../utils/server-errors';
import { emptyLineItem, parseLineItems, safeText, type LineItem } from '../utils/line-items';

interface MobileMasterDetailFormProps {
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

export default function MobileMasterDetailForm({
  schema,
  initialValues,
  submitting,
  serverError,
  pattern,
  onCancel,
  onSubmit,
}: MobileMasterDetailFormProps) {
  const targetField = targetFieldByPattern[pattern];
  const headerFields = useMemo(() => schema.fields.filter((field) => field.name !== targetField), [schema.fields, targetField]);
  const [values, setValues] = useState<Record<string, unknown>>({ ...initialValues });
  const [lines, setLines] = useState<LineItem[]>(() => parseLineItems(initialValues[targetField]));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lineError, setLineError] = useState('');
  const [dateField, setDateField] = useState<string | null>(null);
  const { optionsByPath, loading, error: referenceError } = useReferenceOptions(headerFields);
  const serverFieldErrors = normalizeServerFieldErrors(serverError);
  const { t } = useLanguage();
  const isSales = pattern === 'sales-order';

  const updateValue = (name: string, value: unknown): void => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: '' }));
  };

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

  const submit = (): void => {
    const nextErrors: Record<string, string> = {};
    for (const field of headerFields) {
      const value = values[field.name];
      if (field.required && (value === undefined || value === null || value === '')) {
        nextErrors[field.name] = t('form.required', { field: getFieldLabel(field.name) });
      }
    }
    const validLines = lines.filter((line) => line.amount > 0 || (isSales && line.item));
    if (!validLines.length) setLineError(t('masterDetail.noLines'));
    else if (validLines.some((line) => line.amount <= 0 || (isSales && (!line.item || line.quantity <= 0)))) {
      setLineError(t('masterDetail.crossField'));
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length || lineError) return;

    const payload: Record<string, unknown> = {};
    for (const field of headerFields) {
      const value = values[field.name];
      if (value === undefined || value === null || value === '') continue;
      if (field.type === 'number' || field.type === 'integer') payload[field.name] = Number(value);
      else if (field.control === 'date') payload[field.name] = safeText(value).slice(0, 10);
      else if (field.control === 'date-time') payload[field.name] = new Date(safeText(value)).toISOString();
      else payload[field.name] = value;
    }
    payload[targetField] = JSON.stringify(validLines);
    void onSubmit(payload);
  };

  return (
    <div className="mobile-master-detail">
      {referenceError ? <div className="mobile-form-error">{referenceError}</div> : null}
      {serverError instanceof Error ? <div className="mobile-form-error">{serverError.message}</div> : null}
      {Object.values(serverFieldErrors).map((message) => <div className="mobile-form-error" key={message}>{message}</div>)}
      {Object.keys(errors).length ? <div className="mobile-form-error">{t('form.errorSummary')}</div> : null}
      {loading ? <div className="mobile-form-hint">{t('common.loading')}</div> : null}

      {headerFields.map((field) => (
        <div className="mobile-field" key={field.name}>
          <div className="mobile-field-label">{getFieldLabel(field.name)}{field.required ? <span className="mobile-required-mark"> *</span> : null}</div>
          {renderHeaderField(field, values, updateValue, optionsByPath, setDateField, t)}
          {errors[field.name] ? <div className="mobile-form-error">{errors[field.name]}</div> : null}
        </div>
      ))}

      <DatePicker
        visible={dateField !== null}
        precision={dateField && fieldByName(headerFields, dateField)?.control === 'date-time' ? 'second' : 'day'}
        onConfirm={(date) => {
          if (dateField) updateValue(dateField, date.toISOString());
          setDateField(null);
        }}
      />

      <Card title={t('masterDetail.lineItems')} extra={<Button size="small" onClick={() => setLines((current) => [...current, emptyLineItem()])}><AddCircleOutline /> {t('masterDetail.addLine')}</Button>}>
        {lineError ? <div className="mobile-form-error">{lineError}</div> : null}
        {lines.map((line, index) => (
          <div className="mobile-line-card" key={index}>
            <strong>{t('masterDetail.lineLabel', { count: index + 1 })}</strong>
            {isSales ? (
              <>
                <Input placeholder={t('masterDetail.item')} value={line.item} onChange={(value) => updateLine(index, { item: value })} />
                <Input type="number" placeholder={t('masterDetail.quantity')} value={String(line.quantity)} onChange={(value) => updateLine(index, { quantity: Number(value) })} />
                <Input type="number" placeholder={t('masterDetail.unitPrice')} value={String(line.unitPrice)} onChange={(value) => updateLine(index, { unitPrice: Number(value) })} />
              </>
            ) : (
              <Input placeholder={t('masterDetail.account')} value={line.account} onChange={(value) => updateLine(index, { account: value })} />
            )}
            <Input type="number" placeholder={t('masterDetail.amount')} value={String(line.amount)} onChange={(value) => updateLine(index, { amount: Number(value) })} />
            <TextArea placeholder={t('masterDetail.description')} value={line.description} onChange={(value) => updateLine(index, { description: value })} />
            <Button color="danger" fill="none" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}><DeleteOutline /> {t('masterDetail.removeLine')}</Button>
          </div>
        ))}
        <div className="line-total">{t('masterDetail.total')}: <strong>{total.toFixed(2)}</strong></div>
      </Card>

      <div className="mobile-form-actions">
        <Button block disabled={submitting} onClick={onCancel}>{t('common.cancel')}</Button>
        <Button block color="primary" loading={submitting} onClick={submit}>{t('common.save')}</Button>
      </div>
    </div>
  );
}

function fieldByName(fields: FormFieldSchema[], name: string): FormFieldSchema | undefined {
  return fields.find((field) => field.name === name);
}

function renderHeaderField(
  field: FormFieldSchema,
  values: Record<string, unknown>,
  updateValue: (name: string, value: unknown) => void,
  optionsByPath: Record<string, { label: string; value: string | number }[]>,
  setDateField: (name: string | null) => void,
  t: (path: string, params?: Record<string, string | number>) => string,
) {
  const value = values[field.name];
  if (field.control === 'switch') return <Switch checked={Boolean(value)} onChange={(checked) => updateValue(field.name, checked)} />;
  if (field.control === 'textarea') return <TextArea value={safeText(value)} onChange={(next) => updateValue(field.name, next)} />;
  if (field.control === 'number') return <Input type="number" value={safeText(value)} onChange={(next) => updateValue(field.name, next)} />;
  if (field.control === 'date' || field.control === 'date-time') {
    return <Button block fill="outline" onClick={() => setDateField(field.name)}>{value ? safeText(value) : t('form.pleaseSelect')}</Button>;
  }
  if (field.control === 'select') {
    return <Selector options={(field.enum ?? []).map((item) => ({ label: getEnumLabel(item), value: item }))} value={value === undefined || value === null ? [] : [value as string | number]} onChange={(selected) => updateValue(field.name, selected[0])} />;
  }
  if (field.control === 'reference' && field.reference) {
    return <Selector options={optionsByPath[field.reference.path] ?? []} value={value === undefined || value === null ? [] : [value as string | number]} onChange={(selected) => updateValue(field.name, selected[0])} />;
  }
  return <Input value={safeText(value)} onChange={(next) => updateValue(field.name, next)} />;
}
