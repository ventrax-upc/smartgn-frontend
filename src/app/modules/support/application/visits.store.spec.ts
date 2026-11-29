import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Visit } from '../domain/model/visit.entity';
import { VisitsStore } from './visits.store';

describe('VisitsStore', () => {
  it('schedules an assigned visit with its window before starting it', () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(VisitsStore);
    const http = TestBed.inject(HttpTestingController);
    const now = Date.now();
    const window = {
      requestedWindowStart: new Date(now + 60_000).toISOString(),
      requestedWindowEnd: new Date(now + 120_000).toISOString(),
    };
    const visit = new Visit({ id: 'visit-1', ticketId: 'ticket-1', status: 'ASSIGNED', ...window });
    const response = { visitId: visit.id, ticketId: visit.ticketId, completedAt: null, ...window };

    store.advanceVisit(visit);
    const schedule = http.expectOne('/api/v1/support/visits/visit-1/schedule');
    expect(schedule.request.method).toBe('POST');
    expect(schedule.request.body).toEqual(window);
    schedule.flush({ ...response, status: 'SCHEDULED' });
    expect(store.items()[0].status).toBe('SCHEDULED');

    store.advanceVisit(store.items()[0]);
    const start = http.expectOne('/api/v1/support/visits/visit-1/start');
    expect(start.request.method).toBe('POST');
    start.flush({ ...response, status: 'IN_PROGRESS' });
    expect(store.items()[0].status).toBe('IN_PROGRESS');
    expect(store.saving()).toBe(false);
    http.verify();
  });

  it('schedules only the future portion of an open window', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-29T15:00:00Z'));
    try {
      TestBed.configureTestingModule({});
      const store = TestBed.inject(VisitsStore);
      const http = TestBed.inject(HttpTestingController);
      const visit = new Visit({
        id: 'visit-1', ticketId: 'ticket-1', status: 'ASSIGNED',
        requestedWindowStart: '2026-11-29T14:00:00Z',
        requestedWindowEnd: '2026-11-29T16:00:00Z',
      });
      store.advanceVisit(visit);
      const schedule = http.expectOne('/api/v1/support/visits/visit-1/schedule');
      expect(schedule.request.body).toEqual({
        requestedWindowStart: '2026-11-29T15:00:30.000Z',
        requestedWindowEnd: visit.requestedWindowEnd,
      });
      schedule.flush({ visitId: visit.id, ticketId: visit.ticketId, status: 'SCHEDULED' });
      http.verify();
    } finally {
      clock.mockRestore();
    }
  });

  it('explains an expired window without submitting an invalid appointment', () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(VisitsStore);
    const http = TestBed.inject(HttpTestingController);
    const now = Date.now();
    store.advanceVisit(new Visit({
      id: 'visit-1', ticketId: 'ticket-1', status: 'ASSIGNED',
      requestedWindowStart: new Date(now - 120_000).toISOString(),
      requestedWindowEnd: new Date(now - 60_000).toISOString(),
    }));
    expect(store.error()).toBe('ui.visitWindowExpired');
    expect(store.saving()).toBe(false);
    http.expectNone('/api/v1/support/visits/visit-1/schedule');
    http.verify();
  });
});
