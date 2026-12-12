import { api, apiContext } from './apiClient';
import { notifyQuotaExceeded } from './quotaExceeded';

export type DriverDocStatus = 'missing' | 'valid' | 'expiring' | 'expired';

export type DriverIneligibleReason =
  | 'NOT_A_DRIVER'
  | 'LICENCE_MISSING'
  | 'LICENCE_EXPIRED'
  | 'MEDICAL_EXPIRED'
  | 'CLASS_MISMATCH'
  | 'PERSON_INACTIVE';

export interface DriverEligibility {
  eligible: boolean;
  reasons: DriverIneligibleReason[];
  compliance_checked: boolean;
  licence_classes: string[];
  licence_expiry: string | null;
  medical_expiry: string | null;
}

export interface DriverProfile {
  profile: {
    id: string;
    is_active_driver: boolean;
    licence_classes: string[];
    licence_country: string | null;
    notes: string | null;
  } | null;
  licence: {
    document_number: string | null;
    issue_date: string | null;
    expiry_date: string | null;
    file_url: string | null;
    status: DriverDocStatus;
  };
  medical: {
    expiry_date: string | null;
    file_url: string | null;
    status: DriverDocStatus;
  };
  eligibility: DriverEligibility;
}

export interface UpsertDriverProfilePayload {
  is_active_driver: boolean;
  licence_classes: string[];
  licence_country?: string;
  notes?: string;
  licence?: {
    document_number: string;
    issue_date?: string;
    expiry_date: string;
    file_url?: string;
  };
  medical?: {
    expiry_date: string;
    file_url?: string;
  };
}

export type DriverScanKind = 'licence' | 'medical';

export interface DriverScanUpload {
  document_id: string;
  file_url: string;
}

export const driverComplianceApi = {
  async uploadScan(personId: string, kind: DriverScanKind, file: File): Promise<DriverScanUpload> {
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    const response = await fetch(`${apiContext.getBaseUrl()}/people/${personId}/driver-compliance/files`, {
      method: 'POST',
      headers: api.getHeadersRaw(),
      body,
    });
    await notifyQuotaExceeded(response);
    const text = await response.text();
    if (!response.ok) {
      let message = `Upload failed: ${response.status}`;
      try {
        const parsed = JSON.parse(text) as { message?: string | string[] };
        message = Array.isArray(parsed.message) ? parsed.message.join('; ') : parsed.message || message;
      } catch {
        message = text || message;
      }
      throw new Error(message);
    }
    return JSON.parse(text) as DriverScanUpload;
  },

  async get(personId: string): Promise<DriverProfile> {
    return api.get<DriverProfile>(`/people/${personId}/driver-profile`);
  },

  async save(personId: string, payload: UpsertDriverProfilePayload): Promise<DriverProfile> {
    return api.put<DriverProfile>(`/people/${personId}/driver-profile`, payload);
  },
};
