# HSE IoT Sensor Module: Plan

Status: draft plan, 2026-11-30. Nothing here is built yet. Edit freely.

The full point-by-point map (every machine, existing vs new data, units, how it is read, alarm levels and combined
rules) is in [`02_SENSOR_DATA_MAP.md`](02_SENSOR_DATA_MAP.md).

## Purpose

Factories in **textile, chemical and fertilizer** plants already have a lot of machine data in their PLCs, DCS and SCADA
systems, but that data was set up to run production, not to keep people safe. This module will:

1. **Reuse** the machine data a plant already has (read-only).
2. **Add** low-cost sensors where the existing data has HSE gaps: gas where people stand, dust, noise, heat, leaks,
   guards and lockout, emergency equipment and the environment.
3. Show everything per **zone** in Visual HSE, raise events, and link them with the camera module (for example
   "ammonia high in Zone 3 **and** the camera sees two people there").

## Ground rules (safety)

- **Monitoring and alerting only.** This module never replaces certified safety systems: fixed gas and fire alarm panels,
  the Safety Instrumented System (SIS) and emergency shutdowns. Those keep working on their own.
- **Read-only to machines.** We never write to a PLC or DCS and never stop or start a machine from the app.
- **Certified hardware in hazardous areas.** Any sensor in a flammable zone (solvent stores, reactor halls, ammonia areas)
  must be ATEX or IECEx certified for that zone. Cheap sensors go only in safe areas.
- **Thresholds are set by the site's HSE officer** under local law. The numbers in this plan are starting points only.
- **Sensors drift.** Gas sensors need a bump test and calibration (usually every 3 to 6 months). The app tracks
  calibration due dates, and a sensor that is overdue is shown as "not trusted".

---

## 1. Data machines usually already have

Most of this data is already in the control system and can be read without new hardware. The plant's IT and
instrumentation team must confirm what each machine actually exposes.

| Source | Typical data | How we read it |
|---|---|---|
| Machine PLC (looms, spinning frames, stenters, bagging, conveyors, presses) | Run/stop, speed, motor current, fault and alarm codes, e-stop pressed, guard door open/closed, setpoint vs actual temperature | Modbus TCP/RTU, OPC UA, Siemens S7 or EtherNet/IP through a gateway |
| DCS / SCADA (chemical and fertilizer process units) | Reactor temperature and pressure, tank levels, flows, agitator speed, valve positions, process alarms, SIS trip events | OPC UA (preferred) or historian export (PI, Wonderware, etc.) |
| Boiler and thermic fluid heater controls | Steam pressure, water level, flue gas temperature and O₂, burner trips | Modbus, or the boiler panel's own output |
| Fixed gas detection panel (common in ammonia and chemical plants) | Gas readings and alarm states per detector | Modbus or relay outputs from the panel (often installed but **not connected to anything**) |
| Fire alarm panel | Zone alarms, faults | Relay or Modbus output, read-only |
| Energy meters and MCCs | Power, current, run hours per motor | Modbus RTU |
| Compressors and chillers | Pressure, temperature, run hours, faults | Modbus or vendor cloud |

**The gap:** this data describes the **process**, not the **people**. It rarely tells us gas levels at the operator's
position, dust or noise exposure, heat stress, whether lockout was applied, whether an eyewash was used, or who is in
the area.

---

## 2. Machines and rooms by industry

For each machine or room: what data probably already exists, the main HSE hazards, and which new sensors to add.

### Textile (spinning, weaving, knitting, dyeing, finishing)

| Machine / room | Already available | Main HSE hazards | New sensors to add |
|---|---|---|---|
| Blowroom and carding | Run/stop, speed, motor current, faults | Cotton dust (lung disease), **lint fires** in ducts, nip points | PM10 and thoracic dust, spark detector in ducts, bearing temperature, guard switches |
| Ring spinning, winding | Speed, breaks, run status | Dust, noise, heat and humidity | Dust, noise (dBA), temperature and humidity |
| Weaving looms (air-jet, rapier) | Speed, stops, efficiency | **Noise often 95–105 dBA**, moving parts | Noise per hall, guard switches |
| Dyeing machines (jet, jigger, beam) | Temperature, pressure, liquor level, program step | Hot liquor, pressure vessel opening, chemical splash | Door-lock and pressure state (if not in PLC), WBGT heat, eyewash flow switch |
| Chemical kitchen / dye store | Usually nothing | Chemical spills, chlorine and hydrogen peroxide fumes, dye dust | Cl₂ or VOC sensor, leak sensor in bund, ventilation fan status |
| Stenter and heat setting | Chamber temperature, fan speed, fabric speed | **Stenter fires** (lint and oil), heat, fumes | Exhaust duct temperature, flame/spark detector, WBGT near the operator |
| Boiler house / thermic fluid heater | Pressure, level, temperature, trips | Explosion, CO, burns | CO, WBGT, gas leak (if gas-fired: LEL) |
| Effluent treatment plant (ETP) | Pump run status, sometimes pH | **H₂S in pits and sumps**, drowning, discharge limits | H₂S and O₂ (confined space), pH, temperature, flow, TSS/COD at outlet |
| Compressor room | Pressure, temperature | Noise, heat | Noise, room temperature |

### Chemical (batch and continuous plants)

| Machine / room | Already available | Main HSE hazards | New sensors to add |
|---|---|---|---|
| Reactors | Temperature, pressure, jacket temperature, agitator, SIS trips (DCS) | Runaway reaction, toxic and flammable release | Gas at operator level (LEL plus the specific toxic gas), read the SIS trip state |
| Solvent / raw material store | Often nothing | Flammable vapour, spills | LEL (certified), VOC (PID), leak cable in bund, temperature |
| Tank farm | Levels, sometimes temperature | Overfill, leaks, fire | Independent high-level switch status, bund leak sensor, temperature, wind (for release direction) |
| Pumps and pipe racks | Run status, pressure | Seal leaks | Gas near seals, vibration on pumps |
| Filling and drumming | Weights, counts | Vapour exposure, static, splash | VOC, LEL, earthing/bonding clamp status, eyewash flow switch |
| Scrubbers and stacks | Fan status, sometimes pH | Emissions, toxic release if scrubber fails | Scrubber pH and flow, stack emissions (CEMS) where required by law |
| Labs and QC | Nothing | Fume hood failure | Fume hood airflow sensor |
| Nitrogen / inert gas areas | Supply pressure | **Oxygen depletion (silent killer)** | O₂ sensors at low level |

### Fertilizer (ammonia, urea, NPK, ammonium nitrate)

| Machine / room | Already available | Main HSE hazards | New sensors to add |
|---|---|---|---|
| Ammonia synthesis and compressors | Full DCS data, SIS, often fixed NH₃ detectors | **Ammonia release**, high pressure | Connect the existing NH₃ detectors, add NH₃ where people actually work, weather station (wind) |
| Ammonia storage (spheres, refrigerated tanks) | Level, pressure, temperature | Large toxic release | Perimeter NH₃ ring, wind speed and direction, safety shower activation |
| Urea plant, prilling tower | Process data | Ammonia, urea dust, heat | NH₃, dust, WBGT |
| Granulation, dryer, cooler | Temperatures, motor loads | Dust, heat, dryer fires | Dust (PM10), WBGT, CO in dryer exhaust |
| Nitric acid plant (if present) | DCS | NOx release | NO₂ sensors |
| Conveyors and bucket elevators | Run status, belt speed | Entanglement, dust | Pull-cord and guard status, belt misalignment, dust |
| Bagging and warehouse | Bag counts, weights | Dust, forklift strikes, **ammonium nitrate heating** | Dust, temperature probes in AN piles, CO (smouldering), forklift-pedestrian proximity |
| Sulfuric / phosphoric acid areas | DCS | SO₂, acid splash | SO₂, eyewash and shower flow switches |

---

## 3. New sensors, grouped by hazard

One list across all three industries. "Starting threshold" values are common occupational limits (ACGIH/OSHA) for the
team to begin with. **The site HSE officer confirms the real values against local law.**

| Hazard | Sensor | Where | Starting threshold (example) |
|---|---|---|---|
| Ammonia (NH₃) | Electrochemical, fixed | Fertilizer plants, refrigeration, some dyeing | Warn 25 ppm (8 h), alarm 35 ppm (15 min) |
| Hydrogen sulfide (H₂S) | Electrochemical | ETP pits, sumps, drains | Warn 1 ppm, alarm 5 ppm |
| Chlorine (Cl₂) | Electrochemical | Bleaching, water treatment | Warn 0.5 ppm, alarm 1 ppm |
| Carbon monoxide (CO) | Electrochemical | Boilers, dryers, generators, warehouses | Warn 25 ppm |
| Flammable gas or vapour | Catalytic or infrared LEL (certified) | Solvent stores, reactors, gas-fired boilers | Warn 10 % LEL, alarm 20 % LEL |
| Oxygen | Electrochemical O₂ | Nitrogen areas, confined spaces, pits | Alarm below 19.5 % or above 23.5 % |
| VOCs | PID sensor | Chemical filling, dye kitchen, finishing | Set per chemical |
| Dust | Laser particle sensor (indicative) plus periodic gravimetric sampling | Blowroom, carding, bagging, granulation | Cotton dust 0.2 mg/m³ (OSHA, yarn manufacturing) |
| Noise | Class 2 sound level meter | Weaving, compressors, spinning | 85 dBA (8 h average) means hearing protection is required |
| Heat stress | WBGT (globe + humidity + air temperature) | Dyeing, stenter, boiler house, prilling | Already in the HeatShield module |
| Fire and lint | Spark detector, flame detector, duct temperature | Carding ducts, stenter exhaust, dryers | Any spark, or a sharp rise in temperature |
| Leaks | Leak-detection cable, bund level switch | Under chemical tanks, in bunds, pump bases | Any liquid detected |
| Machine guarding | Guard door switch, light curtain state | Presses, carding, conveyors | Guard open while the machine is running |
| Lockout (LOTO) | Isolator position sensor or smart padlock | Every machine needing a permit | Work started with no lockout applied (links to Permits) |
| Emergency equipment | Flow switch on eyewash and shower, extinguisher presence/pressure | Chemical areas | Any activation means a possible exposure |
| Effluent | pH, temperature, flow, TSS/COD | ETP outlet | Local discharge limits (for example pH 6–9) |
| Stack emissions | CEMS (PM, SO₂, NOx) | Boilers, fertilizer stacks | Per permit, where the law requires it |
| Weather | Wind speed and direction, temperature | Roof or mast at chemical and fertilizer sites | Used to show which way a gas cloud will move and which muster point is safe |
| People (later phase) | Personal 4-gas badge, man-down wearable, BLE/UWB location tags | Lone workers, confined spaces, muster | Man-down, gas alarm on the person, headcount at muster |

---

## 4. How it fits into Visual HSE

### Data flow

```
Existing PLC / DCS / panels ──(OPC UA, Modbus, read-only)──┐
                                                           ├──> Edge gateway ──MQTT──> Ingest API ──> Readings store
New sensors ──(LoRaWAN, 4–20 mA I/O module, Wi-Fi)─────────┘    (on site)                (web app)      (SQLite → time-series DB later)
                                                                                                          │
                                                                    Rules (thresholds, rate of rise, combined with camera)
                                                                                                          │
                                                                    Events ──> Control room, zone pages, 3D spatial view, alerts
```

- **Edge gateway:** a small industrial PC or Raspberry Pi-class box per site, running a Python service (in the same
  style as `vision-service/`) or Node-RED. It talks to machines and sensors, buffers data when the network drops, and
  publishes to an MQTT broker (Mosquitto).
- **Connectivity:** LoRaWAN suits battery sensors spread over a large site (fertilizer and chemical plants). Wired
  4–20 mA into an I/O module suits sensors near a panel. Avoid Wi-Fi in big metal halls.

### What we reuse in the code

| Existing code | Reuse |
|---|---|
| `web/lib/heat/gateway.ts`, `feed.ts`, `/api/heat/stream` | The simulated WBGT gateway and live stream are the model for a general sensor feed. Generalize it to any sensor type, and keep WBGT as one type. |
| `zones` in `web/lib/data.ts` (`sensors` field) | Sensors are attached to zones. Replace the free-text `sensors` string with real sensor records. |
| Control room (`components/views/control.tsx`) | Already has "IoT sensors" and "Chemical & sensors" event sources. Sensor events land there. |
| Camera `events` table and `refreshEvents` (`web/lib/server/camera-db.ts`) | Same pattern for sensor events: deterministic ids, with reviews kept in their own table. |
| Spatial 3D view (`/spatial`) | Show sensors as markers that change color with their state. |
| Permits and inspections | LOTO and guard states check against open permits. Calibration due dates become inspection tasks. |

### Data model (first version)

- **Sensor**: id, kind (gas, dust, noise, WBGT, leak, guard, LOTO, ...), gas or quantity, unit, zone, position,
  source (`plc` or `new`), protocol, warn and alarm thresholds, calibration due date.
- **Reading**: sensor id, time, value, quality (good, stale, out-of-range, not calibrated).
- **Rule**: a threshold, a rate of rise, or a combination (for example "guard open AND machine running", or
  "gas warn AND camera sees a person in the zone").
- **Event**: same shape as camera events, so the control room treats both the same way.

### Combined camera and sensor rules (where this product adds the most value)

| Sensor says | Camera says | Event |
|---|---|---|
| NH₃ or H₂S above warn level | People in the zone | **High**: tell people to leave, show which way the wind blows |
| Guard open and machine running | Person at the machine | **High** (the Press 3 scenario) |
| Machine isolated (LOTO applied) | Person inside the guard | OK, no alert (matches a valid permit) |
| Eyewash or shower activated | Person at the station | Possible chemical exposure: start an incident report |
| O₂ low in a pit | Person entering | Confined space alarm |
| Noise above 85 dBA | No ear protection detected | Possible missing hearing protection (when the PPE model supports it) |

---

## 5. Phases

| Phase | What | Outcome |
|---|---|---|
| 0. Site survey (1–2 weeks per site) | Walk the plant with the maintenance and instrumentation team. Fill in the survey table below for every machine and room. | A real list of available signals, protocols and gaps |
| 1. Software with simulated sensors | Generalize the heat gateway into a sensor module: data model, ingest API (MQTT and HTTP), a simulator for every sensor type, zone and control room views, threshold rules | Working demo with no hardware, like HeatShield today |
| 2. Pilot: one hazard per industry | **Textile:** dust in the blowroom and noise in weaving. **Chemical:** LEL and toxic gas in one reactor hall, plus a bund leak sensor. **Fertilizer:** connect the existing NH₃ detectors and add a weather station and dust in bagging. | Real readings from 5–15 sensors at one site |
| 3. Read existing machine data | Read-only OPC UA and Modbus connection to PLC, DCS, gas panel and fire panel. Guard, e-stop and run states. | Machine state combined with camera and permits |
| 4. People and environment | Wearables and location, ETP and stack data, calibration tracking, reports for regulators | Full HSE picture |

### Site survey table (fill in during phase 0)

| Zone / room | Machine | Make and model | Controller (PLC, DCS) | Protocol | Signals available | Hazards | Sensors to add | Owner |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

---

## Open questions

1. Which plant and which industry is the first pilot site?
2. Will the plant's instrumentation team allow read-only access to the PLC or DCS? Do they have an OPC UA server?
3. Do the existing gas detector and fire panels have Modbus outputs?
4. Connectivity on site: is there a LAN in the production halls? Is 4G available? Is a LoRaWAN gateway allowed?
5. Who calibrates and maintains the sensors, the plant or us?
6. Which local regulations set the limits (occupational exposure, effluent and emission permits)?
7. Hardware budget per pilot site?
