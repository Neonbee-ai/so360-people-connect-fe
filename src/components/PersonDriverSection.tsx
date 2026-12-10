import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Truck } from 'lucide-react';
import {
  toast, getErrorMessage, Button, Badge, SectionCard, DescriptionList, Skeleton, Stack, Cluster,
  TextField, DateInput, Checkbox,
} from '@so360/design-system';
import EmptyState from './EmptyState';
import {
  driverComplianceApi,
  type DriverDocStatus,
  type DriverIneligibleReason,
  type DriverProfile,
} from '../services/driverComplianceService';

const STATUS_TONES: Record<DriverDocStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  valid: 'success',
  expiring: 'warning',
  expired: 'danger',
  missing: 'neutral',
};

const STATUS_LABELS: Record<DriverDocStatus, string> = {
  valid: 'Valid',
  expiring: 'Expiring soon',
  expired: 'Expired',
  missing: 'Not recorded',
};

const REASON_LABELS: Record<DriverIneligibleReason, string> = {
  NOT_A_DRIVER: 'Not set up as a driver',
  LICENCE_MISSING: 'No licence on record',
  LICENCE_EXPIRED: 'Licence expired',
  MEDICAL_EXPIRED: 'Medical expired',
  CLASS_MISMATCH: 'Licence class does not match',
  PERSON_INACTIVE: 'Person is not active',
};

const StatusBadge: React.FC<{ status: DriverDocStatus }> = ({ status }) => (
  <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>
);

interface FormState {
  isActiveDriver: boolean;
  classes: string;
  country: string;
  licenceNumber: string;
  licenceIssue: string;
  licenceExpiry: string;
  licenceFile: string;
  medicalExpiry: string;
  medicalFile: string;
}

const emptyForm: FormState = {
  isActiveDriver: true,
  classes: '',
  country: '',
  licenceNumber: '',
  licenceIssue: '',
  licenceExpiry: '',
  licenceFile: '',
  medicalExpiry: '',
  medicalFile: '',
};

function toForm(data: DriverProfile): FormState {
  return {
    isActiveDriver: data.profile?.is_active_driver ?? true,
    classes: (data.profile?.licence_classes ?? []).join(', '),
    country: data.profile?.licence_country ?? '',
    licenceNumber: data.licence.document_number ?? '',
    licenceIssue: data.licence.issue_date ?? '',
    licenceExpiry: data.licence.expiry_date ?? '',
    licenceFile: data.licence.file_url ?? '',
    medicalExpiry: data.medical.expiry_date ?? '',
    medicalFile: data.medical.file_url ?? '',
  };
}

/**
 * Driver compliance section on the person record: licence classes, licence and
 * medical expiry, scan links and dispatch eligibility. Rendered by
 * PersonDetailPage only when submodule:people:driver_compliance is enabled.
 */
const PersonDriverSection: React.FC<{ personId: string; readOnly?: boolean }> = ({ personId, readOnly = false }) => {
  const [data, setData] = useState<DriverProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setData(await driverComplianceApi.get(personId));
    } catch (err) {
      setLoadFailed(true);
      toast.error(getErrorMessage(err, 'Failed to load driver compliance'));
    } finally {
      setLoading(false);
    }
  }, [personId]);

  useEffect(() => {
    void load();
  }, [load]);

  const startEdit = () => {
    setForm(data ? toForm(data) : emptyForm);
    setEditing(true);
  };

  const handleSave = async () => {
    const classes = form.classes.split(',').map(c => c.trim()).filter(c => c.length > 0);
    if (form.isActiveDriver && classes.length === 0) {
      toast.error('Enter at least one licence class');
      return;
    }
    if (form.licenceExpiry && !form.licenceNumber.trim()) {
      toast.error('Enter the licence number');
      return;
    }
    setSaving(true);
    try {
      const saved = await driverComplianceApi.save(personId, {
        is_active_driver: form.isActiveDriver,
        licence_classes: classes,
        ...(form.country.trim() ? { licence_country: form.country.trim() } : {}),
        ...(form.licenceExpiry
          ? {
              licence: {
                document_number: form.licenceNumber.trim(),
                expiry_date: form.licenceExpiry,
                ...(form.licenceIssue ? { issue_date: form.licenceIssue } : {}),
                ...(form.licenceFile.trim() ? { file_url: form.licenceFile.trim() } : {}),
              },
            }
          : {}),
        ...(form.medicalExpiry
          ? {
              medical: {
                expiry_date: form.medicalExpiry,
                ...(form.medicalFile.trim() ? { file_url: form.medicalFile.trim() } : {}),
              },
            }
          : {}),
      });
      setData(saved);
      setEditing(false);
      toast.success('Driver details saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save driver details'));
    } finally {
      setSaving(false);
    }
  };

  const editAction = !readOnly && !editing && data ? (
    <Button variant="secondary" size="sm" onClick={startEdit}>
      <Edit2 size={12} /> {data.profile ? 'Edit' : 'Set up'}
    </Button>
  ) : undefined;

  return (
    <SectionCard title="Driver" actions={editAction}>
      {loading && <Skeleton lines={4} />}

      {!loading && loadFailed && (
        <EmptyState
          icon={Truck}
          title="Driver details could not be loaded"
          description="Check your connection and try again."
          action={{ label: 'Retry', onClick: () => void load() }}
        />
      )}

      {!loading && !loadFailed && data && !data.profile && !editing && (
        <EmptyState
          icon={Truck}
          title="Not set up as a driver"
          description="Record licence classes, licence and medical expiry to make this person eligible for dispatch."
          action={readOnly ? undefined : { label: 'Set up driver', onClick: startEdit }}
        />
      )}

      {!loading && !loadFailed && data && data.profile && !editing && (
        <Stack gap="tight">
          <Cluster>
            <Badge tone={data.eligibility.eligible ? 'success' : 'danger'}>
              {data.eligibility.eligible ? 'Eligible for dispatch' : 'Not eligible'}
            </Badge>
            {data.eligibility.reasons.map(reason => (
              <Badge key={reason} tone="warning">{REASON_LABELS[reason]}</Badge>
            ))}
          </Cluster>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Licence classes', value: data.profile.licence_classes.join(', ') || '—' },
              { label: 'Licence country', value: data.profile.licence_country ?? '—' },
              { label: 'Active driver', value: data.profile.is_active_driver ? 'Yes' : 'No' },
              { label: 'Licence number', value: data.licence.document_number ?? '—' },
              { label: 'Licence expiry', value: data.licence.expiry_date ?? '—' },
              { label: 'Licence status', value: <StatusBadge status={data.licence.status} /> },
              { label: 'Medical expiry', value: data.medical.expiry_date ?? '—' },
              { label: 'Medical status', value: <StatusBadge status={data.medical.status} /> },
              { label: 'Licence scan', value: data.licence.file_url ?? '—', hidden: !data.licence.file_url },
              { label: 'Medical scan', value: data.medical.file_url ?? '—', hidden: !data.medical.file_url },
            ]}
          />
        </Stack>
      )}

      {!loading && !loadFailed && editing && (
        <Stack gap="tight">
          <Checkbox
            label="Active driver"
            name="driver-active"
            checked={form.isActiveDriver}
            onChange={e => setForm(f => ({ ...f, isActiveDriver: e.target.checked }))}
          />
          <TextField
            label="Licence classes"
            name="driver-classes"
            value={form.classes}
            onChange={e => setForm(f => ({ ...f, classes: e.target.value }))}
            hint="Comma separated, e.g. B, C1"
          />
          <TextField
            label="Licence country"
            name="driver-country"
            value={form.country}
            onChange={e => setForm(f => ({ ...f, country: e.target.value }))}
            placeholder="Two-letter code, e.g. AE"
          />
          <TextField
            label="Licence number"
            name="driver-licence-number"
            value={form.licenceNumber}
            onChange={e => setForm(f => ({ ...f, licenceNumber: e.target.value }))}
          />
          <DateInput
            label="Licence issue date"
            name="driver-licence-issue"
            value={form.licenceIssue}
            onChange={licenceIssue => setForm(f => ({ ...f, licenceIssue }))}
          />
          <DateInput
            label="Licence expiry date"
            name="driver-licence-expiry"
            value={form.licenceExpiry}
            onChange={licenceExpiry => setForm(f => ({ ...f, licenceExpiry }))}
          />
          <TextField
            label="Licence scan link"
            name="driver-licence-file"
            value={form.licenceFile}
            onChange={e => setForm(f => ({ ...f, licenceFile: e.target.value }))}
          />
          <DateInput
            label="Medical expiry date"
            name="driver-medical-expiry"
            value={form.medicalExpiry}
            onChange={medicalExpiry => setForm(f => ({ ...f, medicalExpiry }))}
          />
          <TextField
            label="Medical scan link"
            name="driver-medical-file"
            value={form.medicalFile}
            onChange={e => setForm(f => ({ ...f, medicalFile: e.target.value }))}
          />
          <Cluster justify="end">
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void handleSave()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </Cluster>
        </Stack>
      )}
    </SectionCard>
  );
};

export default PersonDriverSection;
