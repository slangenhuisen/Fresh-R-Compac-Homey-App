# Fresh-R Compac — Homey App

Monitor your [Fresh-R Compac](https://www.fresh-r.com) ventilation unit from Homey. The app polls the device's local HTTP API and exposes all sensor values as Homey capabilities for use in flows and insights.

---

## Capabilities

| Capability | Description | Unit |
|---|---|---|
| Heat Recovery Efficiency | Calculated efficiency: (T4−T2) / (T1−T2) × 100 | % |
| Ventilation Mode | Current operating mode (Manual, Auto) | — |
| CO₂ | Carbon dioxide level | ppm |
| Humidity (room air) | Relative humidity at the unit's sensor, in the extract air stream | % |
| Extract Air Temperature (T1) | Air extracted from the room | °C |
| Outdoor Air Temperature (T2) | Fresh outdoor air entering the unit | °C |
| Exhaust Air Temperature (T3) | Air leaving the unit to outside | °C |
| Supply Air Temperature (T4) | Filtered air supplied into the room | °C |
| Room Air Temperature (sensor) | Temperature at the CO₂/humidity sensor, in the extract air stream | °C |
| Dew Point (room air) | Dew point at the CO₂/humidity sensor | °C |
| Fan 1 Speed (PWM) | Fan 1 duty cycle (raw 0–1023 scaled to %) | % |
| Fan 2 Speed (PWM) | Fan 2 duty cycle | % |
| Fan 1 Speed (RPM) | Fan 1 rotational speed | rpm |
| Fan 2 Speed (RPM) | Fan 2 rotational speed | rpm |
| Airflow | Calibrated airflow | m³/h |
| Heater Temperature In | Inlet temperature of the heater | °C |
| Heater Temperature Out | Outlet temperature of the heater | °C |
| Heater Power | Heater power consumption | W |
| PM10 / PM2.5 / PM1 (indoor, outdoor, supply) | Particulate matter, per sensor location ¹ | µg/m³ |
| Particles ≥0.3 µm (indoor, outdoor, supply) | Particle count, per sensor location ¹ | /0.1 L |

¹ Particulate sensors are optional hardware. A sensor location's four capabilities are added automatically the first time that sensor reports a non-zero value.

---

## Requirements

### To build and develop the app

- **Node.js** v18 or higher — [nodejs.org](https://nodejs.org)
- **npm** v8 or higher (included with Node.js)
- **Homey CLI** — install globally:
  ```bash
  npm install -g homey
  ```
- A **Homey developer account** — register at [homey.app](https://homey.app) and enable developer mode on your Homey

### To run the app on Homey

- **Homey Pro** (2019 or 2023 model) running firmware **≥ 5.0.0**
- Your Fresh-R Compac unit must be **connected to your local network** (Wi-Fi)
- The Fresh-R Compac must be **reachable by IP address** from the Homey (same network or routed)
- The device's `/diagnostics` HTTP endpoint must be accessible (no authentication required by default)

---

## Project structure

```
homey-freshr/
├── app.js                                      # App entry point
├── app.json                                    # App manifest (capabilities, driver, settings)
├── lib/
│   └── diagnostics.js                          # /diagnostics protocol parser
├── test/
│   └── diagnostics.test.js                     # Parser tests (npm test)
├── package.json
├── assets/
│   └── images/
│       ├── large.png                           # App icon 500×500
│       └── small.png                           # App icon 135×135
└── drivers/
    └── freshr-compac/
        ├── driver.js                           # Pairing logic
        ├── device.js                           # Polling + capability updates
        ├── driver.settings.compose.json        # Settings definition (reference)
        └── assets/
            └── images/
                ├── large.png                   # Driver icon 500×500
                └── small.png                   # Driver icon 135×135
```

---

## Getting started

### 1. Install dependencies

```bash
npm install
```

### 2. Log in to your Homey account

```bash
homey login
```

### 3. Validate the app

```bash
homey app validate
```

### 4. Run on your Homey (development mode)

```bash
homey app run
```

This installs the app on your Homey temporarily. Logs stream to your terminal. The app is removed when you stop the process.

### 5. Install permanently

```bash
homey app install
```

---

## Adding the device

1. Open the **Homey app** on your phone or tablet
2. Go to **Devices** → **+** → search for **Fresh-R Compac**
3. Enter the **IP address** of your Fresh-R unit (e.g. `192.168.1.50`)
4. Homey will connect to the device and add it

---

## Device settings

After pairing, open the device settings in the Homey app to adjust:

| Setting | Default | Description |
|---|---|---|
| IP Address | set during pairing | Local IP of the Fresh-R unit |
| Poll Interval | `30` seconds | How often Homey fetches data (10–300 s) |

Changing either setting takes effect immediately without restarting the app.

---

## How it works

The Fresh-R Compac exposes a local HTTP endpoint at `http://<ip>/diagnostics` that returns a JSON array of integer values (as strings). The app polls this endpoint on a configurable interval and converts it in [`lib/diagnostics.js`](lib/diagnostics.js).

Element 0 is the **protocol version**. The app supports version `8` and marks the device unavailable for any other version, so a firmware change can't silently produce wrong values. The column names and conversions come from the protocol table embedded in the device's own web interface (`http://<ip>/main`).

T1–T4 are generic sensor names in the firmware. Their physical position matches the vendor's dashboard code (t1 indoor, t2 outdoor, t3 exhaust, t4 supply). Cold-weather readings confirm it: the extract-side temperature drop (T1−T3) equals the supply-side rise (T4−T2).

Example values below are from a cold day (2026-12-12):

| Index | Device name | Raw example | Capability | Conversion |
|---|---|---|---|---|
| 0 | protocol version | `8` | — | must be `8` |
| 1 | T1 | `197` | Extract Air Temp (T1) | ÷ 10 → 19.7 °C |
| 2 | T2 | `116` | Outdoor Air Temp (T2) | ÷ 10 → 11.6 °C |
| 3 | T3 | `141` | Exhaust Air Temp (T3) | ÷ 10 → 14.1 °C |
| 4 | T4 | `173` | Supply Air Temp (T4) | ÷ 10 → 17.3 °C |
| 5 | Tbal | `-1` | — (meaning unknown) | integer °C |
| 6 | CO2 | `625` | CO₂ | direct → 625 ppm |
| 7 | T sh | `193` | Room Air Temperature (sensor) | ÷ 10 → 19.3 °C |
| 8 | hum sh | `4926` | Humidity (room air) | ÷ 100 → 49.26 % |
| 9 | dp sh | `76` | Dew Point (room air) | ÷ 10 → 7.6 °C |
| 10 | fan1 pwm | `49` | Fan 1 PWM | ÷ 10.23 → 4.8 % |
| 11 | fan2 pwm | `18` | Fan 2 PWM | ÷ 10.23 → 1.8 % |
| 12 | fan1 rpm | `911` | Fan 1 RPM | direct |
| 13 | fan2 rpm | `704` | Fan 2 RPM | direct |
| 14 | flow | `812` | Airflow | if > 200: (raw − 700) / 30 + 20 → 23.7 m³/h |
| 15 | htrTempIn | `0` | Heater Temp In | ÷ 10 |
| 16 | htrTempOut | `0` | Heater Temp Out | ÷ 10 |
| 17 | htrPower | `0` | Heater Power | ÷ 10 |
| 18 | mode | `1` | Ventilation Mode | `0` = Manual, `1` = Auto |
| 19–21 | D1/D4/D5 ST10.0 | `3`, `0`, `0` | PM10 (indoor/outdoor/supply) | direct, µg/m³ |
| 22–24 | D1/D4/D5 ST02.5 | `0` | PM2.5 (indoor/outdoor/supply) | direct, µg/m³ |
| 25–27 | D1/D4/D5 ST01.0 | `0` | PM1 (indoor/outdoor/supply) | direct, µg/m³ |
| 28–30 | D1/D4/D5 NM00.3 | `0` | Particles ≥0.3 µm (indoor/outdoor/supply) | direct, count per 0.1 L |

Particulate sensor locations follow the vendor dashboard: D1 indoor, D4 outdoor (before the filter), D5 supply (after the filter). The vendor itself compares D4 with D5 to show the filter's effect.

> **Security note:** the device's `/info` endpoint returns the configured Wi-Fi credentials without authentication. This app never calls it. Consider placing the unit on an isolated IoT or guest network.

### Running the tests

```bash
npm test
```

The tests in `test/` use real device responses as fixtures and check the mapping, including the T2/T3 heat-balance check.

---

## Releasing a new version

### 1. Bump the version number

Edit `app.json` and increment `"version"` following [semver](https://semver.org):

| Change type | Example | When to use |
|---|---|---|
| Patch `x.x.1` | `1.0.0` → `1.0.1` | Bug fix, no new capabilities |
| Minor `x.1.x` | `1.0.1` → `1.1.0` | New capability or feature, backwards compatible |
| Major `1.x.x` | `1.1.0` → `2.0.0` | Breaking change (e.g. removed capability) |

### 2. Validate

```bash
homey app validate
```

### 3. Install over the existing version

```bash
homey app install
```

Homey will overwrite the installed app in-place. Your paired devices, flows, and settings are preserved as long as:
- The `"id"` in `app.json` has not changed (`com.freshr.compac`)
- No capabilities were removed (removing a capability that a flow uses will break that flow)
- The driver `"id"` has not changed (`freshr-compac`)

> **If you added a new capability**, existing paired devices will **not** automatically get it. You need to re-pair the device, or add the capability programmatically in `device.js` using `this.addCapability('capability_name')` inside `onInit`.

### 4. Commit and push to GitHub

```bash
git add app.json           # always include the version bump
git add -p                 # review and stage other changed files
git commit -m "v1.1.0: <short description of changes>"
git push
```

### 5. Tag the release (optional but recommended)

```bash
git tag v1.1.0
git push origin v1.1.0
```

Then create a GitHub release from the tag at [github.com/slangenhuisen/Fresh-R-Compac-Homey-App/releases](https://github.com/slangenhuisen/Fresh-R-Compac-Homey-App/releases).

---

## Troubleshooting

**Device not found during pairing**
- Check the IP address is correct: open `http://<ip>/diagnostics` in a browser — you should see a JSON array
- Make sure Homey and the Fresh-R are on the same network
- Check that no firewall is blocking port 80

**Device shows as unavailable**
- The Fresh-R may have gotten a new IP address from DHCP — assign a static IP in your router for the device's MAC address, then update the IP in device settings
- Try reducing the poll interval temporarily to confirm connectivity is the issue

**Values not updating**
- Increase the poll interval if the Homey CPU is under load
- Check the Homey developer tools for app logs: `homey app logs`
