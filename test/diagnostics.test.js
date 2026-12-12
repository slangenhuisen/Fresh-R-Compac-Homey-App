'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseDiagnostics } = require('../lib/diagnostics');

// Real /diagnostics response, captured 2026-12-12 on a cold day (protocol 8).
const COLD_DAY = [
  '8', '197', '116', '141', '173', '-1', '625', '193', '4926', '76',
  '49', '18', '911', '704', '812', '0', '0', '0', '1',
  '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0',
];

const withValue = (idx, value) => COLD_DAY.map((v, i) => (i === idx ? value : v));

test('parses a real protocol 8 response', () => {
  assert.deepEqual(parseDiagnostics(COLD_DAY), {
    ventilation_mode:           'auto',
    measure_temperature_t1:     19.7,
    measure_temperature_t2:     11.6,
    measure_temperature_t3:     14.1,
    measure_temperature_t4:     17.3,
    measure_temperature_supply: 19.3,
    measure_dewpoint:           7.6,
    measure_efficiency:         70.4,
    measure_co2:                625,
    measure_humidity:           49.26,
    measure_fan1_pwm:           4.8,
    measure_fan2_pwm:           1.8,
    measure_fan1_rpm:           911,
    measure_fan2_rpm:           704,
    measure_flow:               23.7,
    measure_heater_temp_in:     0,
    measure_heater_temp_out:    0,
    measure_heater_power:       0,
  });
});

test('T2 is outdoor and T3 is exhaust (heat balance holds)', () => {
  const p = parseDiagnostics(COLD_DAY);
  // Outdoor air is the coldest stream; exhaust can never be colder than outdoor.
  assert.ok(p.measure_temperature_t2 < p.measure_temperature_t3);
  // With balanced fans, extract-side drop ≈ supply-side rise.
  const extractDrop = p.measure_temperature_t1 - p.measure_temperature_t3;
  const supplyRise = p.measure_temperature_t4 - p.measure_temperature_t2;
  assert.ok(Math.abs(extractDrop - supplyRise) < 0.5);
});

test('mode is read from index 18, not the protocol version', () => {
  assert.equal(parseDiagnostics(withValue(18, '0')).ventilation_mode, 'manual');
  assert.equal(parseDiagnostics(withValue(18, '7')).ventilation_mode, null);
});

test('fan PWM scales 0..1023 to 0..100 %', () => {
  assert.equal(parseDiagnostics(withValue(10, '1023')).measure_fan1_pwm, 100);
});

test('flow at or below the calibration threshold is not reported', () => {
  assert.equal(parseDiagnostics(withValue(14, '200')).measure_flow, null);
});

test('efficiency is null when extract and outdoor are equal', () => {
  assert.equal(parseDiagnostics(withValue(2, '197')).measure_efficiency, null);
});

test('rejects unknown protocol versions', () => {
  assert.throws(() => parseDiagnostics(withValue(0, '9')), /protocol version 9/);
});

test('rejects short or non-array responses', () => {
  assert.throws(() => parseDiagnostics(COLD_DAY.slice(0, 18)), /Unexpected response format/);
  assert.throws(() => parseDiagnostics({}), /Unexpected response format/);
});
