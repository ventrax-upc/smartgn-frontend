import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { AuthStore } from '../../iam/application/auth.store';
import { DevicesStore } from './devices.store';

describe('DevicesStore', () => {
  it('queries devices only for meters with an assigned function when delegated', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { isSuperAdmin: () => false, isDelegated: () => true } },
      ],
    });
    const store = TestBed.inject(DevicesStore);
    const http = TestBed.inject(HttpTestingController);

    store.load('ACTIVE');
    http.expectOne('/api/v1/meters').flush([
      { meter: { id: 'allowed-meter' }, permissions: ['VIEW_HISTORY'] },
      { meter: { id: 'unassigned-meter' }, permissions: [] },
    ]);

    const request = http.expectOne(
      '/api/v1/devices?pointId=allowed-meter&function=VIEW_HISTORY&status=ACTIVE',
    );
    expect(request.request.method).toBe('GET');
    request.flush([{ device: { id: 'device-1', serialNumber: 'SGN-01', status: 'ACTIVE' } }]);
    expect(store.items()[0]?.id).toBe('device-1');
    expect(store.activeCount()).toBe(1);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
    http.verify();
  });

  it('submits a reassociation without overriding a telemetry gap and shows conflicts', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthStore, useValue: { isSuperAdmin: () => true } }],
    });
    const store = TestBed.inject(DevicesStore);
    const http = TestBed.inject(HttpTestingController);
    store.load();
    http.expectOne('/api/v1/devices').flush([
      { device: { id: 'device-1', serialNumber: 'SGN-01', status: 'REVOKED' } },
    ]);

    store.reassociate(store.items()[0], 'installation-2', () => {
      throw new Error('A rejected reassociation must not succeed');
    });
    const request = http.expectOne('/api/v1/devices/device-1/associations');
    expect(request.request.body).toEqual({ installationId: 'installation-2', resolveGap: false });
    request.flush({ message: 'Previous association has an unconfirmed telemetry buffer' }, {
      status: 409, statusText: 'Conflict',
    });
    expect(store.error()).toBe('Previous association has an unconfirmed telemetry buffer');
    expect(store.items()[0].status).toBe('REVOKED');
    expect(store.saving()).toBe(false);
    http.verify();
  });
});
