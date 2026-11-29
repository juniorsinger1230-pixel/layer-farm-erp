import { Button, DatePicker, Input, Picker, Selector, Switch, TextArea } from 'antd-mobile';
import { useMemo, useState } from 'react';
import type { FormFieldSchema, PageFormSchema } from './form-schema';
import { useReferenceOptions } from './reference-options';
import { getEnumLabel, getFieldLabel } from '../presentation/presentation';
import { useLanguage } from '../i18n/LanguageContext';
import { normalizeServerFieldErrors } from '../utils/server-errors';
import { validateCrossFields } from '../utils/cross-field';

interface MobileSchemaFormProps {
  schema: PageFormSchema;
  initialValues: Record<string, unknown>;
  submitting: boolean;
  serverError?: unknown;
  onCancel: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void> | void;
}

type FieldErrors = Record<string, string>;

function displayInputValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  return JSON.stringify(value);
}

function pickerValue(value: unknown): (string | number)[] {
  return typeof value === 'string' || typeof value === 'number' ? [value] : [];
}

function asDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export default function MobileSchemaForm({
  schema,
  initialValues,
  submitting,
  serverError,
  onCancel,
  onSubmit,
}: MobileSchemaFormProps) {
  const [values, setValues] = useState<Record<string, unknown>>({ ...initialValues });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [openPicker, setOpenPicker] = useState<string | null>(null);
  const [openDate, setOpenDate] = useState<string | null>(null);
  const { optionsByPath, loading, error: referenceError } = useReferenceOptions(schema.fields);
  const serverFieldErrors = normalizeServerFieldErrors(serverError);
  const { t } = useLanguage();
  const fieldByName = useMemo(() => new Map(schema.fields.map((field) => [field.name, field])), [schema.fields]);

  const updateValue = (name: string, value: unknown): void => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: '' }));
  };

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};
    for (const field of schema.fields) {
      const value = values[field.name];
      if (field.required && (value === undefined || value === null || value === '')) {
        nextErrors[field.name] = t('form.required', { field: getFieldLabel(field.name) });
      }
      if (field.control === 'number' && value !== undefined && value !== null && value !== '') {
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) nextErrors[field.name] = t('form.invalidJson');
        else if (field.type === 'integer' && !Number.isInteger(numericValue)) nextErrors[field.name] = t('form.minLength', { count: 1 });
      }
      if (field.control === 'json' && value !== undefined && value !== null && value !== '') {
        try {
          const parsed = JSON.parse(displayInputValue(value)) as unknown;
          if (field.jsonShape === 'array' && !Array.isArray(parsed)) nextErrors[field.name] = t('form.invalidJsonArray');
        } catch { nextErrors[field.name] = t('form.invalidJson'); }
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = (): void => {
    if (!validate()) return;
    const crossFieldErrors = validateCrossFields(schema, values, t);
    if (Object.keys(crossFieldErrors).length) {
      setErrors(crossFieldErrors);
      return;
    }
    const payload: Record<string, unknown> = {};
    for (const field of schema.fields) {
      const value = values[field.name];
      if (value === undefined || value === null || value === '') continue;
      if (field.control === 'number') {
        payload[field.name] = field.type === 'integer'
          ? Number.parseInt(displayInputValue(value), 10)
          : Number.parseFloat(displayInputValue(value));
      } else if (field.control === 'json') {
        payload[field.name] = JSON.parse(displayInputValue(value));
      } else if (field.control === 'date') {
        payload[field.name] = displayInputValue(value).slice(0, 10);
      } else if (field.control === 'date-time') {
        payload[field.name] = new Date(displayInputValue(value)).toISOString();
      } else {
        payload[field.name] = value;
      }
    }
    void onSubmit(payload);
  };

  return (
    <div className="mobile-schema-form">
      {referenceError ? <div className="mobile-form-error">{referenceError}</div> : null}
      {serverError instanceof Error ? <div className="mobile-form-error">{serverError.message}</div> : null}
      {Object.values(serverFieldErrors).map((message) => <div className="mobile-form-error" key={message}>{message}</div>)}
      {Object.keys(errors).length ? <div className="mobile-form-error">{t('form.errorSummary')}</div> : null}
      {loading ? <div className="mobile-form-hint">{t('common.loading')}</div> : null}
      {schema.fields.map((field) => (
        <div key={field.name} data-field={field.name} className="mobile-field">
          <div className="mobile-field-label">
            {getFieldLabel(field.name)}{field.required ? <span className="mobile-required-mark"> *</span> : null}
          </div>
          {field.description ? <div className="mobile-field-hint">{field.description}</div> : null}
          {renderField(field, values, updateValue, optionsByPath, setOpenPicker, setOpenDate, t)}
          {errors[field.name] ? <div className="mobile-form-error">{errors[field.name]}</div> : null}
        </div>
      ))}
      <Picker
        visible={openPicker !== null && fieldByName.get(openPicker)?.control !== 'date' && fieldByName.get(openPicker)?.control !== 'date-time'}
        title={openPicker ? getFieldLabel(openPicker) : ''}
        columns={[pickerColumns(openPicker, fieldByName, optionsByPath, values)]}
        value={openPicker ? pickerValue(values[openPicker]) : []}
        onConfirm={(selected) => {
          if (openPicker) updateValue(openPicker, selected[0]);
          setOpenPicker(null);
        }}
        onCancel={() => setOpenPicker(null)}
        onClose={() => setOpenPicker(null)}
      />
      <DatePicker
        visible={openDate !== null}
        title={openDate ? getFieldLabel(openDate) : ''}
        precision={fieldByName.get(openDate ?? '')?.control === 'date-time' ? 'second' : 'day'}
        value={openDate ? asDate(values[openDate]) : new Date()}
        onConfirm={(date) => {
          if (!openDate) return;
          const field = fieldByName.get(openDate);
          updateValue(openDate, field?.control === 'date' ? date.toISOString().slice(0, 10) : date.toISOString());
          setOpenDate(null);
        }}
        onCancel={() => setOpenDate(null)}
      />
      <div className="mobile-form-actions">
        <Button block disabled={submitting} onClick={onCancel}>{t('common.cancel')}</Button>
        <Button block color="primary" loading={submitting} onClick={submit}>{t('common.save')}</Button>
      </div>
    </div>
  );
}

function renderField(
  field: FormFieldSchema,
  values: Record<string, unknown>,
  updateValue: (name: string, value: unknown) => void,
  optionsByPath: Record<string, { label: string; value: string | number }[]>,
  setOpenPicker: (value: string | null) => void,
  setOpenDate: (value: string | null) => void,
  t: (path: string, params?: Record<string, string | number>) => string,
) {
  const value = values[field.name];
  const placeholder = `${field.control === 'select' || field.control === 'reference' ? t('form.pleaseSelect') : t('form.pleaseInput')}${getFieldLabel(field.name)}`;
  if (field.control === 'switch') return <Switch checked={Boolean(value)} onChange={(checked) => updateValue(field.name, checked)} />;
  if (field.control === 'textarea' || field.control === 'json') {
    return <TextArea rows={field.control === 'json' ? 6 : 4} value={displayInputValue(value)} onChange={(event) => updateValue(field.name, event)} />;
  }
  if (field.control === 'number') return <Input type="number" value={displayInputValue(value)} placeholder={placeholder} onChange={(event) => updateValue(field.name, event)} />;
  if (field.control === 'date' || field.control === 'date-time') {
    return <Button block fill="outline" onClick={() => setOpenDate(field.name)}>{value ? displayInputValue(value) : t('form.pleaseSelect')}</Button>;
  }
  if (field.control === 'select') {
    const options = (field.enum ?? []).map((item) => ({ label: getEnumLabel(item), value: item }));
    if (options.length <= 6) {
      return <Selector options={options} value={value === undefined || value === null ? [] : [value as string | number]} onChange={(selected) => updateValue(field.name, selected[0])} />;
    }
    return <Button block fill="outline" onClick={() => setOpenPicker(field.name)}>{value ? displayInputValue(value) : t('form.pleaseSelect')}</Button>;
  }
  if (field.control === 'reference' && field.reference) {
    return <Button block fill="outline" onClick={() => setOpenPicker(field.name)}>{value ? displayInputValue(value) : t('form.pleaseSelect')}</Button>;
  }
  return <Input value={displayInputValue(value)} maxLength={field.maxLength ?? undefined} placeholder={placeholder} onChange={(event) => updateValue(field.name, event)} />;
}

function pickerColumns(
  openPicker: string | null,
  fieldByName: Map<string, FormFieldSchema>,
  optionsByPath: Record<string, { label: string; value: string | number }[]>,
  values: Record<string, unknown>,
): { label: string; value: string | number }[] {
  if (!openPicker) return [];
  const field = fieldByName.get(openPicker);
  if (field?.control === 'reference' && field.reference) return optionsByPath[field.reference.path] ?? [];
  if (field?.control === 'select') return (field.enum ?? []).map((value) => ({ label: getEnumLabel(value), value }));
  const current = values[openPicker];
  return current === undefined ? [] : [{ label: displayInputValue(current), value: current as string | number }];
}
