import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the PostHog provider: we assert on what the telemetry facade *would*
// send without hitting the network. The provider's own payload is covered in
// tests/unit/telemetry/posthogProvider.test.js.
const mockPostHog = vi.hoisted(() => ({
  init: vi.fn(async () => {}),
  identify: vi.fn(),
  capture: vi.fn(),
  register: vi.fn(),
  optOut: vi.fn(),
  isReady: vi.fn(() => true),
}));
vi.mock('../../app/utilities/telemetry/posthog', () => ({ createPostHogProvider: () => mockPostHog }));

// jsdom runs on localhost in dev mode, which the real gate blocks. Treat it as
// production here; the gate itself is covered in telemetry/environment.test.js.
const mockEnv = vi.hoisted(() => ({ allowed: true }));
vi.mock('../../app/utilities/telemetry/environment', () => ({
  isTelemetryEnvironment: async () => mockEnv.allowed,
}));

// Load the module fresh per test (isolates its module-level `posthog`/queue
// state) and force a test key so the enabled path is exercised regardless of
// whether a real `.env` is present.
let telemetry;
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_key');
  vi.clearAllMocks();
  mockEnv.allowed = true;
  telemetry = await import('../../app/utilities/telemetry');
});

describe('telemetry (PostHog)', () => {
  it('buffers events captured before init and flushes them once ready', async () => {
    const { trackWidgetEvent, initTelemetry } = telemetry;

    // Fired during first render, before the async SDK load resolves.
    trackWidgetEvent('added', 'clock');
    trackWidgetEvent('removed', 'clock');
    expect(mockPostHog.capture).not.toHaveBeenCalled();

    await initTelemetry();

    expect(mockPostHog.init).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'phc_test_key', host: 'https://us.i.posthog.com' }),
    );
    // Buffered events are flushed (the first-event race is closed).
    expect(mockPostHog.capture).toHaveBeenCalledWith('widget_added', {
      widget_type: 'clock',
    });
    expect(mockPostHog.capture).toHaveBeenCalledWith('widget_removed', {
      widget_type: 'clock',
    });
    // A guaranteed per-session custom event so PostHog is never "waiting".
    expect(mockPostHog.capture).toHaveBeenCalledWith(
      'app_opened',
      expect.any(Object),
    );
  });

  it('captures immediately once the SDK is loaded', async () => {
    const { initTelemetry, trackWidgetEvent } = telemetry;
    await initTelemetry();
    mockPostHog.capture.mockClear();

    trackWidgetEvent('duplicated', 'pomodoro');

    expect(mockPostHog.capture).toHaveBeenCalledWith('widget_duplicated', {
      widget_type: 'pomodoro',
    });
  });

  it('identifies with a stable install id for unique-install counts', async () => {
    const { initTelemetry } = telemetry;
    await initTelemetry();
    expect(mockPostHog.identify).toHaveBeenCalledTimes(1);
    expect(mockPostHog.identify.mock.calls[0][0]).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  });
});

describe('telemetry super props, consent and widget source', () => {
  it('registers super properties', async () => {
    await telemetry.initTelemetry();
    expect(mockPostHog.register).toHaveBeenCalledWith(
      expect.objectContaining({ app_version: expect.any(String), browser: expect.any(String), platform: expect.any(String) }),
    );
  });

  it('does not load the SDK or send when Firefox consent is off', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Firefox/140.0' });
    globalThis.chrome = { runtime: {}, permissions: { getAll: async () => ({ data_collection: [] }) } };
    try {
      telemetry.track('x');
      await telemetry.initTelemetry();
      expect(mockPostHog.init).not.toHaveBeenCalled();
      expect(mockPostHog.capture).not.toHaveBeenCalled();
    } finally {
      delete globalThis.chrome;
      vi.unstubAllGlobals();
    }
  });

  it('sends nothing from a local or test build, even events tracked before init', async () => {
    mockEnv.allowed = false;
    telemetry.track('view_shown', { view: 'dashboard' });
    await telemetry.initTelemetry();
    telemetry.track('settings_opened');
    expect(mockPostHog.init).not.toHaveBeenCalled();
    expect(mockPostHog.capture).not.toHaveBeenCalled();
  });

  it('widget events carry source (default user, tour for commitTour)', async () => {
    const { useWidgetInstancesStore } = await import('../../app/store/useWidgetInstancesStore');
    await telemetry.initTelemetry();
    mockPostHog.capture.mockClear();
    const s = useWidgetInstancesStore.getState();
    const id = s.addInstance('clock');
    expect(mockPostHog.capture).toHaveBeenCalledWith('widget_added', { widget_type: 'clock', source: 'user' });
    useWidgetInstancesStore.getState().removeInstance(id, { source: 'tour' });
    expect(mockPostHog.capture).toHaveBeenCalledWith('widget_removed', { widget_type: 'clock', source: 'tour' });
  });
});
