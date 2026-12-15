# Poultry Track dashboard

The mobile and tablet app follows the simulated poultry farm. An operator can identify what needs attention, trace a reading to equipment in the Canvas, and verify the response.

## Start here

1. Open **App** with `renderMode=off` and pick a scenario and stage. The dashboard runs over the static background with fixture timing. [App preview](../../../../README-app.md)
2. Open the Canvas walkthrough to follow the same dashboard alongside the farm. The host owns scenario selection and stage navigation. [Canvas page](../../../pages/CanvasPage.tsx)
3. Edit [dashboard.json](config/dashboard.json) to change the initial readings, history, default theme, palette or operator.

## Dashboard scope

- **Mi Granja** opens with General, Reservas, Clima, Aire and Cámaras. General shows the air status and its meter under the animated sensor SVG, with compact numeric readings beside it. Air meters drift by one percent of their reference position, capped at 0.65 percentage points, while numeric readings vary gently with independent pauses. Range changes transition smoothly. `simulation.overviewAirBands` supplies the display ranges and NH₃ follows the configured notification threshold. Water and feed levels appear directly below the air card, followed by the forecast and up to four recent alerts.
- **Control** replaces the former Monitoreo destination. Its manual ventilation switch updates the simulated fan animation and dashboard state for the current session; returning to the scenario restores scripted behavior. Water and maize notification thresholds are independent, and the ammonia notification threshold does not change automatic fan activation. Validated thresholds persist in browser storage and drive alerts, recovery checks and sensor chart thresholds. Category notification toggles remain in Ajustes. No physical equipment is connected.
- **Cámaras** shows the selected camera feed, with optical and infrared views and an entity scan. Camera names are numbered independently by placement inside or outside the corral. **Control** can open the camera view and start the same scan. Its outdoor motion rule uses local browser time, supports overnight windows, and saves alerts in browser storage while the 3D scene is running.
- **Dispositivos** groups the farm's simulated equipment by type, with eight-character hexadecimal device IDs, active Wi-Fi or Ethernet, and the last reading time. Each device refreshes independently at its configured interval, with up to 20% variation on each reading. The inventory includes an offline camera and independent switches for ventilation and the corral windows.
- **Alertas** combines active conditions, events recorded during the walkthrough and a sample activity log. Filter by category and status. An event stops contributing to the notification badge when its title is visible in the alert center.
- **Reportes** compares the last 24 hours or 7 days for environmental, inventory and production indicators. The summary, chart and downloadable CSV use the same samples. Production data such as feed consumption and egg collection is illustrative.
- **Configuración** controls which categories can notify. The event log remains available for every category. The browser stores notification preferences and seen events.
- **Perfil** shows the operator portrait and allows editing the name, role and recovery contact details in local browser storage. Account recovery requires a connected account service.
- **Navigation** highlights the focus of each stage. The **En esta etapa** shortcut opens the relevant section without automatically moving the operator away from their current screen. Mobile and tablet panels use bottom navigation and put reports and settings under **Más**.

The legacy dashboard is a functional reference for current values, temperature and humidity histories, water supply and flow, air measurements, alerts and thermal monitoring. Reuse the ideas and design new components and styles for the smaller Canvas farm. [Legacy dashboard](../../../../../deprecated/ia-agro/src/pages/Dashboard.jsx) · [Legacy infrastructure panels](../../../../../deprecated/ia-agro/src/components/Dashboard/Infrastructura)

## Sensors and Canvas scenarios

| Scenario ID | Prioritize in the app | Match to the Canvas |
| --- | --- | --- |
| `system` | Online sensors, signal and latency | The connected-apps stage highlights the availability of readings. |
| `supplies` | Animated water and maize gauges in `%` | Follow the level reported by the tank and silo during the refill. |
| `storm` | Time of day, animated sky, wind, rain and temperature/humidity history | Share the Canvas weather illustration and follow stage overrides. The two history series use separate axes. |
| `air-quality` | O₂ and CO₂ in volume percent, CO and NH₃ in ppm, particles in µg/m³ and air speed in m/s | Display six simulated measurements. Ventilation mode follows the authored fan rule. |
| `entities` | Camera selector, optical and infrared views, and detected birds | Use the installed camera's position and animated orientation. The 3D walkthrough renders the camera feed, and the UI-only preview lists cameras. |

Use the scenario and step IDs from the story and Canvas stage data. For example, `air-quality/detect` shows elevated readings and `air-quality/respond` shows the ventilation response. The scenarios describe behavior. The dashboard JSON defines the numeric demo readings, display order and alert thresholds. [Scenario story](../../canvas/data/environment-story.json) · [Stage data](../../canvas/data/stages.json)

## Feature structure

The feature uses the existing React, TypeScript and Vite app, with Recharts for history and Zod for startup validation.

```text
app/main/
├── FarmDashboard.tsx           # Dashboard composition and mount entry
├── config/
│   ├── dashboard.json          # Initial settings and demo fixtures
│   └── dashboard.ts            # Validation and inferred config types
├── data/dashboardSnapshot.ts   # Typed readings, alerts and chart samples
├── ui/                         # Overview, monitoring, alerts, reports and shared chart
└── styles/
    └── dashboard.css           # Scoped theme variables, layout and motion
```

The dashboard receives a typed snapshot from the Canvas adapter. The App section drives the same snapshot with fixture timing. The live walkthrough derives weather, infrared and fan state from stage boundaries, then reads rounded supply levels and rescue confirmation from the stage store. `data/farmControls.ts` shares the transient manual fan override with the Canvas adapter and presentation, and validates persisted notification thresholds. It never rewrites the authored scene or stage databases. The camera view renders one selected camera into a small offscreen target using the existing WebGL renderer. [Dashboard adapter](../../canvas/ui/FarmDashboardBridge.tsx) · [Camera feed](../../canvas/core/FarmCameraFeed.tsx)

## Initial settings

Put all app startup defaults in **`config/dashboard.json`** and validate the file once at startup. Keep the existing Canvas files as the source for stage behavior and geometry. Store only operator overrides such as the chosen theme as local preferences.

| JSON section | Contents |
| --- | --- |
| `schemaVersion`, `initial` | Version, default preview scenario and theme, locale, simulation clock and report period. |
| `farm`, `operator` | Display names, zones, flock size and simulated operator name, initials and role. |
| `sensors`, `scenarios` | Stable IDs, units, historical samples, zones and reading order. |
| `stageFocus` | Navigation destination and focus label for each scenario step. |
| `overview`, `devices`, `alerts`, `reports` | Key indicators, device types and telemetry cadence, activity log and seven-day series. |
| `simulation` | Demo readings, reference values, warning thresholds and timing for the static preview. |
| `appearance` | Default palette by theme and transition duration, exposed as scoped CSS custom properties. |

Sensor variation in `data/sensorSampling.ts` continues in every scenario and after cooling completes. Each sensor independently holds its sample for a randomized 2–4 seconds; rounding may keep a displayed value unchanged longer. Temperature stays within ±0.4 °C, apparent temperature within ±0.5 °C and humidity within ±2 percentage points of the authored reading; other continuous measurements use unit-specific bounds. Samples never accumulate drift. Shared readings agree across views. Counts, empty reserves and zero rain remain exact; notifications follow authored scenario conditions.

The 24-hour history combines configured samples with the current simulated reading. In the live walkthrough, the authored fan rule supplies the ammonia reading and setpoint while the rule is active.

## Visual system and responsive layout

- The dashboard uses mint and lime for interaction highlights. Accent text uses a muted seafoam green, with a darker shade in the light theme for contrast. Components consume scoped variables such as `--farm-surface`, `--farm-accent-ink`, `--farm-warning` and `--farm-motion`. Use the header switch for the light theme.
- The weather card reuses the Canvas SVG and its time-of-day palette. The circular supply meters follow the refill and the air cards show historical trends. Motion respects `prefers-reduced-motion`.
- General uses an animated air-sensor card with chemical readings instead of a trend chart, lightweight SVG reserve illustrations and a forecast configured in `simulation.forecast`. Display ranges, forecast offsets and rain probabilities are demonstration data, not a live weather feed or certified air-quality standard. Reduced motion keeps the sensor streams visible without animation.
- Adapt to the panel width. Use a compact layout around 390 px and a multi-column layout when the 768 px tablet panel can accommodate it. Keep priority readings above the fold, the dashboard in one scroll area, and tap targets accessible. Give the chart a text summary and support keyboard interaction with the same details available by touch.

## Tablet layout exploration

The four ImageGen images are standalone studies for discussion. The dashboard follows the Canvas configuration panel and reuses the introduction sensor vectors. Each study uses the same illustrative air-quality incident to make its layout easier to compare.

| Option | What the layout emphasizes |
| --- | --- |
| 01 · Sensor overview | Six illustrated cards make the main readings easy to scan in a consistent order. |
| 02 · Farm zones | Callouts tie readings to the coop, tank and hopper. |
| 03 · Incident and response | The active alert, ventilation state and response timeline take priority. |
| 04 · Sensor history | A larger plot shows the trend and threshold, with the remaining readings in a compact list. |

Some concept chart axes cover part of the labeled 24-hour period. The dashboard chart uses the range in the JSON.

## Verification

- Open the App section at 390 × 844 and 768 × 1024 with `renderMode=off`. Check stage focus, equipment search, automatic notification dismissal, filters, persistent preferences and the report CSV. The static preview must load zero 3D canvases and model requests.
- Exercise each scenario from detection through response. Verify that the chart endpoint, alert state and equipment status agree.
- In the production presentation, explicitly enable 3D and verify the five scenarios against the live scene. Check that the same dashboard reflects refills, storm actions, fan activation and the infrared scan without exposing development tools.
