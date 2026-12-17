import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('../services/driverComplianceService', async () => {
  const actual = await vi.importActual<any>('../services/driverComplianceService');
  return { ...actual, driverComplianceApi: { get: vi.fn(), save: vi.fn(), uploadScan: vi.fn() } };
});

import PersonDriverSection from './PersonDriverSection';
import { driverComplianceApi } from '../services/driverComplianceService';
const api = driverComplianceApi as any;

const profile = (over: any = {}) => ({
  profile: { id: 'dp1', is_active_driver: true, licence_classes: ['C1'], licence_country: 'AE', notes: null },
  licence: { document_number: 'L-123', issue_date: '2020-01-01', expiry_date: '2027-01-01', file_url: null, status: 'valid' },
  medical: { expiry_date: '2027-01-01', file_url: null, status: 'valid' },
  eligibility: { eligible: true, reasons: [], compliance_checked: true, licence_classes: ['C1'], licence_expiry: '2027-01-01', medical_expiry: '2027-01-01' },
  ...over,
});
const scan = (name = 'licence.pdf') => new File(['%PDF'], name, { type: 'application/pdf' });

async function openEditor() {
  fireEvent.click(await screen.findByRole('button', { name: /Edit/ }));
}
function pick(label: RegExp, file: File) {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue(profile());
});

describe('Given PersonDriverSection data states', () => {
  it('When the profile is loading / Then a skeleton shows and no Edit button yet', () => {
    api.get.mockReturnValue(new Promise(() => {}));
    render(<PersonDriverSection personId="p1" />);
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
  });

  it('When the person has no driver profile / Then an empty state offers Set up driver', async () => {
    api.get.mockResolvedValue(profile({ profile: null }));
    render(<PersonDriverSection personId="p1" />);
    expect(await screen.findByText(/Set up driver/)).toBeInTheDocument();
  });

  it('When the profile is read-only / Then no Edit or Set up action is offered', async () => {
    render(<PersonDriverSection personId="p1" readOnly />);
    expect(await screen.findByText('L-123')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit|Set up/ })).not.toBeInTheDocument();
  });

  it('When loading fails / Then an error message is shown instead of the profile', async () => {
    api.get.mockRejectedValue(new Error('boom'));
    render(<PersonDriverSection personId="p1" />);
    await waitFor(() => expect(screen.queryByText('L-123')).not.toBeInTheDocument());
    expect(await screen.findByText(/boom|could not|failed|error/i)).toBeInTheDocument();
  });

  it('When the licence is expired / Then the ineligible reason is visible', async () => {
    api.get.mockResolvedValue(profile({
      licence: { document_number: 'L-123', issue_date: null, expiry_date: '2020-01-01', file_url: null, status: 'expired' },
      eligibility: { eligible: false, reasons: ['LICENCE_EXPIRED'], compliance_checked: true, licence_classes: ['C1'], licence_expiry: '2020-01-01', medical_expiry: '2027-01-01' },
    }));
    render(<PersonDriverSection personId="p1" />);
    expect((await screen.findAllByText(/expired/i)).length).toBeGreaterThan(0);
  });
});

describe('Given the driver editor with scan uploads', () => {
  it('When a licence scan is chosen / Then it uploads with kind licence and the file', async () => {
    api.uploadScan.mockResolvedValue({ document_id: 'd1', file_url: 'documents://d1' });
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    const f = scan();
    pick(/Licence scan/, f);
    await waitFor(() => expect(api.uploadScan).toHaveBeenCalledWith('p1', 'licence', f));
  });

  it('When a medical scan is chosen / Then it uploads with kind medical', async () => {
    api.uploadScan.mockResolvedValue({ document_id: 'd2', file_url: 'documents://d2' });
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    const f = scan('medical.pdf');
    pick(/Medical scan/, f);
    await waitFor(() => expect(api.uploadScan).toHaveBeenCalledWith('p1', 'medical', f));
  });

  it('When an upload is in progress / Then Save is disabled until it finishes', async () => {
    let resolve!: (v: any) => void;
    api.uploadScan.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    pick(/Licence scan/, scan());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    resolve({ document_id: 'd1', file_url: 'documents://d1' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });

  it('When the upload succeeds and Save is pressed / Then the returned file_url is stored on the licence', async () => {
    api.uploadScan.mockResolvedValue({ document_id: 'd1', file_url: 'documents://d1' });
    api.save.mockResolvedValue(profile());
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    pick(/Licence scan/, scan());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save.mock.calls[0][0]).toBe('p1');
    expect(api.save.mock.calls[0][1].licence.file_url).toBe('documents://d1');
  });

  it('When the medical upload succeeds and Save is pressed / Then file_url is stored on the medical', async () => {
    api.uploadScan.mockResolvedValue({ document_id: 'd2', file_url: 'documents://d2' });
    api.save.mockResolvedValue(profile());
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    pick(/Medical scan/, scan('m.pdf'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1].medical.file_url).toBe('documents://d2');
  });

  it('When the upload fails / Then an error shows on the field and no file_url is saved', async () => {
    api.uploadScan.mockRejectedValue(new Error('Document storage is not available'));
    api.save.mockResolvedValue(profile());
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    pick(/Licence scan/, scan());
    expect(await screen.findByText(/Document storage is not available/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.save).toHaveBeenCalled());
    expect(api.save.mock.calls[0][1].licence?.file_url).toBeUndefined();
  });

  it('When Cancel is pressed / Then nothing is saved and the editor closes', async () => {
    render(<PersonDriverSection personId="p1" />);
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.save).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /Edit/ })).toBeInTheDocument();
  });
});
