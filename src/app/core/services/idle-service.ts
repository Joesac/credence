import { Service, NgZone, inject, signal } from '@angular/core';
import { Subject, Observable, fromEvent, merge, Subscription, timer } from 'rxjs';
import { switchMap, startWith, filter } from 'rxjs/operators';

@Service()
export class IdleService {
  private ngZone = inject(NgZone);

  // Time configurations in milliseconds
  private readonly TOTAL_SESSION_MINUTES = 15;
  private readonly WARNING_WINDOW_MINUTES = 1;

  readonly IDLE_TIMEOUT_MS = this.TOTAL_SESSION_MINUTES * 60 * 1000;
  readonly WARNING_DURATION_MS = this.WARNING_WINDOW_MINUTES * 60 * 1000;
  readonly WARNING_THRESHOLD_MS = (this.TOTAL_SESSION_MINUTES - this.WARNING_WINDOW_MINUTES) * 60 * 1000;

  private warningSubject = new Subject<number>();
  private timeoutSubject = new Subject<void>();

  readonly onWarning$: Observable<number> = this.warningSubject.asObservable();
  readonly onTimeout$: Observable<void> = this.timeoutSubject.asObservable();

  readonly isWarningActive = signal<boolean>(false);

  private idleSubscription?: Subscription;
  private countdownSubscription?: Subscription;
  private timeoutSubscription?: Subscription;
  private logoutCallback?: () => void;

  startMonitoring(onLogoutCallback?: () => void): void {
    // stopMonitoring() clears the callback, so capture it first: restarting
    // the idle timer (e.g. from reset()) must not silently disable the timeout.
    const previousLogoutCallback = this.logoutCallback;
    this.stopMonitoring();

    const logoutCallback = onLogoutCallback ?? previousLogoutCallback;
    if (logoutCallback) {
      this.logoutCallback = logoutCallback;
      this.timeoutSubscription = this.onTimeout$.subscribe(() => logoutCallback());
    }

    this.ngZone.runOutsideAngular(() => {
      const activityEvents$ = merge(
        fromEvent(document, 'mousemove'),
        fromEvent(document, 'click'),
        fromEvent(document, 'keydown'),
        fromEvent(document, 'scroll', { capture: true, passive: true }),
        fromEvent(document, 'touchstart', { passive: true })
      );

      this.idleSubscription = activityEvents$
        .pipe(
          startWith(null),
          filter(() => !this.isWarningActive()), // Ignore activity while warning modal is shown
          switchMap(() => {
            // Wait for 14 mins (WARNING_THRESHOLD_MS) of idle before emitting warning
            return timer(this.WARNING_THRESHOLD_MS);
          })
        )
        .subscribe(() => {
          this.ngZone.run(() => this.triggerWarning());
        });
    });
  }

  stopMonitoring(): void {
    this.idleSubscription?.unsubscribe();
    this.timeoutSubscription?.unsubscribe();
    this.stopCountdown();
    this.isWarningActive.set(false);
    this.logoutCallback = undefined; // Clear reference to component
  }

  /**
   * Manually resets the idle timer (e.g. from the warning modal)
   */
  reset(): void {
    this.ngZone.run(() => {
      // startMonitoring() begins with stopMonitoring(), which clears the
      // callback — keep a reference so the timeout keeps firing after a
      // "Stay Signed In".
      const onLogout = this.logoutCallback;
      this.cancelWarning();
      // Restart monitoring to reset the switchMap timer
      this.startMonitoring(onLogout);
    });
  }

  private triggerWarning(): void {
    this.isWarningActive.set(true);
    let secondsLeft = Math.ceil(this.WARNING_DURATION_MS / 1000);

    this.warningSubject.next(secondsLeft);

    // Tick once per second (not immediately) so the full warning window is
    // shown, and emit 0 before firing the timeout so the UI never freezes on
    // a stale value.
    this.countdownSubscription = timer(1000, 1000).subscribe(() => {
      this.ngZone.run(() => {
        secondsLeft--;
        this.warningSubject.next(Math.max(secondsLeft, 0));

        if (secondsLeft <= 0) {
          this.stopCountdown();
          this.isWarningActive.set(false);
          this.timeoutSubject.next(); // Full 15 minutes reached
        }
      });
    });
  }

  private cancelWarning(): void {
    this.stopCountdown();
    this.isWarningActive.set(false);
  }

  private stopCountdown(): void {
    this.countdownSubscription?.unsubscribe();
  }
}