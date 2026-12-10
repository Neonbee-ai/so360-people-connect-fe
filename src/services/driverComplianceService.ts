import { api } from './apiClient';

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

export const driverComplianceApi = {
  async get(personId: string): Promise<DriverProfile> {
    return api.get<DriverProfile>(`/people/${personId}/driver-profile`);
  },

  async save(personId: string, payload: UpsertDriverProfilePayload): Promise<DriverProfile> {
    return api.put<DriverProfile>(`/people/${personId}/driver-profile`, payload);
  },
};
