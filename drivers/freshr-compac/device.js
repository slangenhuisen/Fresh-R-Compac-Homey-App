'use strict';

const Homey = require('homey');

const { parseDiagnostics } = require('../../lib/diagnostics');

class FreshRDevice extends Homey.Device {

  async onInit() {
    this.log(`Fresh-R Compac device initialized: ${this.getName()}`);
    this._pollInterval = null;

    // Ensure capabilities added after initial pairing are present on existing devices
    if (!this.hasCapability('measure_efficiency')) {
      await this.addCapability('measure_efficiency');
    }

    this._startPolling();
  }

  async onDeleted() {
    this._stopPolling();
  }

  async onSettings({ newSettings, changedKeys }) {
    // Settings are stored only after this resolves, so use newSettings.
    if (changedKeys.includes('poll_interval') || changedKeys.includes('ip_address')) {
      this._stopPolling();
      this._startPolling(newSettings);
    }
  }

  _startPolling(settings = this.getSettings()) {
    this._settings = settings;
    const intervalSeconds = settings.poll_interval || 30;
    this.log(`Starting polling every ${intervalSeconds}s`);

    // Poll immediately on start
    this._poll();

    this._pollInterval = this.homey.setInterval(() => {
      this._poll();
    }, intervalSeconds * 1000);
  }

  _stopPolling() {
    if (this._pollInterval) {
      this.homey.clearInterval(this._pollInterval);
      this._pollInterval = null;
    }
  }

  _poll() {
    const ip = this._settings.ip_address;
    if (!ip) {
      this.log('No IP address configured');
      return;
    }

    this._fetchDiagnostics(ip)
      .then((values) => {
        const parsed = parseDiagnostics(values);
        this.setAvailable().catch(this.error);
        this._updateCapabilities(parsed);
      })
      .catch((err) => {
        this.log(`Poll error: ${err.message}`);
        this.setUnavailable(err.message).catch(this.error);
      });
  }

  _updateCapabilities(parsed) {
    for (const [capability, value] of Object.entries(parsed)) {
      if (value === null || value === undefined || Number.isNaN(value)) continue;
      if (!this.hasCapability(capability)) continue;
      this.setCapabilityValue(capability, value).catch((err) => {
        this.log(`Failed to set ${capability}: ${err.message}`);
      });
    }
  }

  async _fetchDiagnostics(ip) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(`http://${ip}/diagnostics`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

}

module.exports = FreshRDevice;
