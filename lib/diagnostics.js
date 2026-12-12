'use strict';

// Parser for the Fresh-R `/diagnostics` endpoint.
//
// The endpoint returns a JSON array of strings. Element 0 is the protocol
// version; elements 1..n follow the column spec embedded in the device's own
// web UI (http://<ip>/main, `diagnosticsProtocols`). Data types from that spec:
//   X = int / 10, C = int / 100, U/I = int, E = enum index.
//
// T1..T4 are generic sensor names in the firmware. Their physical location was
// determined from the vendor dashboard code (t1 indoor, t2 outdoor, t3 exhaust,
// t4 supply) and verified with a heat balance on live data: with equal fan
// flows, (T1 - T3) ≈ (T4 - T2).

const SUPPORTED_PROTOCOL = 8;
const MIN_LENGTH = 19; // version + 18 columns up to and including `mode`

const IDX = {
  PROTOCOL:      0,
  T1:            1,  // X  extract air from room
  T2:            2,  // X  outdoor air entering unit
  T3:            3,  // X  exhaust air leaving unit to outside
  T4:            4,  // X  supply air into room
  T_BAL:         5,  // I  "Tbal", meaning unknown (not exposed)
  CO2:           6,  // U  ppm
  T_SENSOR:      7,  // X  "T sh"   temperature at the CO2/RH sensor (room/extract air)
  HUMIDITY:      8,  // C  "hum sh" relative humidity (room/extract air)
  DEWPOINT:      9,  // X  "dp sh"  dew point (room/extract air)
  FAN1_PWM:     10,  // U  0..1023 → %
  FAN2_PWM:     11,  // U  0..1023 → %
  FAN1_RPM:     12,  // U
  FAN2_RPM:     13,  // U
  FLOW:         14,  // U  raw, calibrated below
  HTR_TEMP_IN:  15,  // X
  HTR_TEMP_OUT: 16,  // X
  HTR_POWER:    17,  // X
  MODE:         18,  // E  0 = manual, 1 = auto
};

const MODES = ['manual', 'auto'];

// Particulate matter, indices 19..30. Firmware names: "<sensor> ST10.0",
// "ST02.5", "ST01.0" (mass, µg/m³) and "NM00.3" (count of particles ≥ 0.3 µm
// per 0.1 L). Sensor locations follow the vendor dashboard: D1 indoor,
// D4 outdoor (before the filter), D5 supply (after the filter).
const PM_SENSORS = [
  { id: 'indoor',  title: 'Indoor',  offset: 0 }, // D1
  { id: 'outdoor', title: 'Outdoor', offset: 1 }, // D4
  { id: 'supply',  title: 'Supply',  offset: 2 }, // D5
];
const PM_MEASUREMENTS = [
  { capability: 'measure_pm10',         title: 'PM10',               start: 19 },
  { capability: 'measure_pm25',         title: 'PM2.5',              start: 22 },
  { capability: 'measure_pm1',          title: 'PM1',                start: 25 },
  { capability: 'measure_particles_03', title: 'Particles ≥0.3 µm', start: 28 },
];

// All particulate capabilities, grouped per sensor location.
const PM_CAPABILITIES = PM_SENSORS.map((sensor) => ({
  sensor: sensor.id,
  capabilities: PM_MEASUREMENTS.map((m) => ({
    id: `${m.capability}.${sensor.id}`,
    index: m.start + sensor.offset,
    title: `${m.title} (${sensor.title.toLowerCase()})`,
  })),
}));

// Vendor dashboard calibration for the raw flow value.
const FLOW_CALIBRATION_THRESHOLD = 200;
const FLOW_CALIBRATION_OFFSET    = 700;
const FLOW_CALIBRATION_DIVISOR   = 30;
const FLOW_CALIBRATION_BASE      = 20;

const round1 = (n) => Math.round(n * 10) / 10;

function validate(values) {
  if (!Array.isArray(values) || values.length < MIN_LENGTH) {
    throw new Error('Unexpected response format');
  }
  const protocol = parseInt(values[IDX.PROTOCOL], 10);
  if (protocol !== SUPPORTED_PROTOCOL) {
    throw new Error(`Unsupported diagnostics protocol version ${values[IDX.PROTOCOL]}`);
  }
}

/**
 * Convert a raw diagnostics array into capability values.
 * Values that cannot be determined are returned as null.
 */
function parseDiagnostics(values) {
  validate(values);

  const int = (idx) => parseInt(values[idx], 10);
  const tenth = (idx) => int(idx) / 10;
  const pwm = (idx) => round1(int(idx) / 10.23);

  const t1 = tenth(IDX.T1);
  const t2 = tenth(IDX.T2);
  const t3 = tenth(IDX.T3);
  const t4 = tenth(IDX.T4);

  // Heat recovery efficiency: (supply - outdoor) / (extract - outdoor)
  let efficiency = null;
  const denominator = t1 - t2;
  if (Math.abs(denominator) > 0.01) {
    efficiency = round1(((t4 - t2) / denominator) * 100);
  }

  let flow = null;
  const rawFlow = int(IDX.FLOW);
  if (rawFlow > FLOW_CALIBRATION_THRESHOLD) {
    flow = round1((rawFlow - FLOW_CALIBRATION_OFFSET) / FLOW_CALIBRATION_DIVISOR + FLOW_CALIBRATION_BASE);
  }

  const particulates = {};
  for (const group of PM_CAPABILITIES) {
    for (const cap of group.capabilities) {
      particulates[cap.id] = cap.index < values.length ? int(cap.index) : null;
    }
  }

  return {
    ...particulates,
    ventilation_mode:           MODES[int(IDX.MODE)] ?? null,
    measure_temperature_t1:     t1,
    measure_temperature_t2:     t2,
    measure_temperature_t3:     t3,
    measure_temperature_t4:     t4,
    measure_temperature_supply: tenth(IDX.T_SENSOR),
    measure_dewpoint:           tenth(IDX.DEWPOINT),
    measure_efficiency:         efficiency,
    measure_co2:                int(IDX.CO2),
    measure_humidity:           int(IDX.HUMIDITY) / 100,
    measure_fan1_pwm:           pwm(IDX.FAN1_PWM),
    measure_fan2_pwm:           pwm(IDX.FAN2_PWM),
    measure_fan1_rpm:           int(IDX.FAN1_RPM),
    measure_fan2_rpm:           int(IDX.FAN2_RPM),
    measure_flow:               flow,
    measure_heater_temp_in:     tenth(IDX.HTR_TEMP_IN),
    measure_heater_temp_out:    tenth(IDX.HTR_TEMP_OUT),
    measure_heater_power:       tenth(IDX.HTR_POWER),
  };
}

module.exports = { parseDiagnostics, validate, IDX, PM_CAPABILITIES, SUPPORTED_PROTOCOL };
