import { TestBed } from '@angular/core/testing';

import { IdleService } from './idle-service';

describe('IdleService', () => {
  let service: IdleService;

  /** Reaches the private timeout stream to simulate the countdown hitting 0. */
  const fireTimeout = () =>
    (service as unknown as { timeoutSubject: { next(): void } }).timeoutSubject.next();

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(IdleService);
  });

  afterEach(() => {
    service.stopMonitoring();
  });

  it('calls the logout callback when the session times out', () => {
    let logouts = 0;
    service.startMonitoring(() => logouts++);

    fireTimeout();

    expect(logouts).toBe(1);
  });

  it('still logs out after the user continues the session', () => {
    let logouts = 0;
    service.startMonitoring(() => logouts++);

    service.reset(); // "Stay Signed In"
    fireTimeout();

    expect(logouts).toBe(1);
  });

  it('keeps the logout callback when monitoring is restarted without one', () => {
    let logouts = 0;
    service.startMonitoring(() => logouts++);

    service.startMonitoring();
    fireTimeout();

    expect(logouts).toBe(1);
  });
});
