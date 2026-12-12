import { describe, expect, it } from "vitest";
import yaml from "js-yaml";
import {
  DEFAULT_PREFERENCES,
  validatePreferencesObject,
} from "../hooks/usePreferences";
import {
  buildGoogleTranslatePageUrl,
  compareVersions,
  getDeviceStatus,
  sortDevicesActionFirst,
} from "../utils/format";
import type { DeviceRecord } from "../types";

const makeDevice = (overrides: Partial<DeviceRecord> = {}): DeviceRecord => ({
  id: "iphone-16-pro",
  name: "iPhone 16 Pro",
  subtitle: "iOS",
  category: "Smartphone",
  owned: true,
  lifecycle: "owned",
  firmware_supported: true,
  adapter: "html_regex",
  source: "https://api.ipsw.me/v4/device/iPhone17,1",
  latest_version: "27.2.1",
  build: "24B156",
  published_at: "2026-12-10T00:00:00Z",
  release_url: "https://ipsw.me/iPhone17,1",
  title: "27.2.1",
  changelog: "Bug fixes",
  changelog_ko: "버그 수정",
  is_prerelease: false,
  tags: ["Fix"],
  history: [],
  beta: {
    version: "27.3 RC",
    published_at: "2026-12-11T00:00:00Z",
    url: "https://developer.apple.com",
    title: "iOS 27.3 RC",
    changelog: "RC notes",
    changelog_ko: "RC 노트",
    build: null,
    is_prerelease: true,
    tags: ["Beta"],
  },
  health: {
    status: "ok",
    last_checked_at: "2026-12-12T00:00:00Z",
    last_success_at: "2026-12-12T00:00:00Z",
    consecutive_failures: 0,
    error: null,
  },
  ...overrides,
});

describe("Gadget Radar v2 Frontend Utilities & Personalization", () => {
  it("orders firmware versions accurately including beta vs stable", () => {
    expect(compareVersions("27.2.0", "27.2.1")).toBe(-1);
    expect(compareVersions("27.2.1", "27.2.1")).toBe(0);
    expect(compareVersions("27.3 beta 1", "27.3")).toBe(-1);
    expect(compareVersions("26.08-14.40.00", "26.07-14.23.00")).toBe(1);
  });

  it("derives device update status without falsely flagging unset or beta-synced devices", () => {
    const dev = makeDevice();
    expect(getDeviceStatus(dev, {}, true)).toBe("recent");
    expect(
      getDeviceStatus(
        dev,
        { "iphone-16-pro": { version: "27.2.0", updatedAt: "2026-12-01" } },
        true
      )
    ).toBe("needs_update");
    expect(
      getDeviceStatus(
        dev,
        { "iphone-16-pro": { version: "27.2.1", updatedAt: "2026-12-12" } },
        true
      )
    ).toBe("up_to_date");
    expect(
      getDeviceStatus(
        dev,
        { "iphone-16-pro": { version: "27.3 RC", updatedAt: "2026-12-12" } },
        true
      )
    ).toBe("up_to_date");

    const upcoming = makeDevice({
      id: "iphone-18-pro",
      firmware_supported: false,
      health: {
        status: "unsupported",
        last_checked_at: null,
        last_success_at: null,
        consecutive_failures: 0,
        error: null,
      },
    });
    expect(getDeviceStatus(upcoming, {}, true)).toBe("unsupported");
  });

  it("sorts devices action-first (needs_update before error before up_to_date)", () => {
    const upToDate = makeDevice({ id: "d1", latest_version: "2.0" });
    const needsUpdate = makeDevice({ id: "d2", latest_version: "2.0" });
    const errored = makeDevice({
      id: "d3",
      health: {
        status: "error",
        last_checked_at: null,
        last_success_at: null,
        consecutive_failures: 2,
        error: "timeout",
      },
    });
    const installed = {
      d1: { version: "2.0", updatedAt: "2026-12-12" },
      d2: { version: "1.9", updatedAt: "2026-12-10" },
    };
    const sorted = sortDevicesActionFirst(
      [upToDate, errored, needsUpdate],
      installed,
      true
    );
    expect(sorted.map((d) => d.id)).toEqual(["d2", "d3", "d1"]);
  });

  it("validates YAML/JSON personalization preferences cleanly", () => {
    const dumped = yaml.dump(DEFAULT_PREFERENCES);
    const parsed = yaml.load(dumped);
    const okRes = validatePreferencesObject(parsed);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.data.owned_devices).toContain("galaxy-s26-ultra");
      expect(okRes.data.watchlist).toContain("galaxy-z-fold-9");
    }

    const badRes = validatePreferencesObject({ owned_devices: "not-array" });
    expect(badRes.ok).toBe(false);
  });

  it("builds a properly encoded full-page Korean translation broker URL", () => {
    const url = buildGoogleTranslatePageUrl("https://www.macrumors.com/2026/12/12/ios-27/?a=1&b=2");
    expect(url).toBe(
      "https://translate.google.com/translate?sl=auto&tl=ko&hl=ko&u=https%3A%2F%2Fwww.macrumors.com%2F2026%2F12%2F12%2Fios-27%2F%3Fa%3D1%26b%3D2"
    );
  });
});
