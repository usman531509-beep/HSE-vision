# Sensor data map

Status: draft, 2026-11-30. The app reads this map from `web/lib/iot/sensor-map.ts` (Sensor map page, /sensors); change both together. Every row is one **data point** (one tag). It shows whether the machine already measures it
or we add a new sensor, how we read it, and what it is used for in HSE. Confirm each row during the site survey
(see `README.md`, phase 0) and update its status.

## How to read this map

**Status**

| Status | Meaning |
|---|---|
| **Existing** | The machine or control system already measures it. We only read it. No new hardware. |
| **Sometimes** | Present on some brands or newer machines. Check on site. If it is missing, it becomes **New**. |
| **New** | Not measured today. We install a sensor. |

**Read via**

| Code | Meaning |
|---|---|
| PLC | Machine controller, read with Modbus TCP/RTU, OPC UA or S7 through the edge gateway |
| DCS | Plant control system (chemical and fertilizer), read with OPC UA or from the historian |
| VFD / MCC | Motor drive or motor control centre, read with Modbus |
| Panel | Existing fixed gas or fire alarm panel, read with Modbus or relay outputs |
| LoRa | New battery sensor over LoRaWAN |
| I/O | New wired sensor (4–20 mA or dry contact) into an I/O module next to the gateway |

All reading is **read-only**. Nothing is ever written to a PLC, DCS or panel.

**Tag names:** `<PLANT>-<AREA>-<MACHINE>-<POINT>`, for example `TX-CRD-C01-PM10` (textile, carding, card 1, dust)
or `FZ-NH3S-T01-NH3` (fertilizer, ammonia storage, tank 1, ammonia). Plant codes: `TX` textile, `CH` chemical,
`FZ` fertilizer. The point codes are listed in the two catalogues below.

---

## 1. Catalogue: data machines already have

These are the point codes for signals that already exist in machines and control systems.

| Point | Data | Unit | Usually from | HSE use |
|---|---|---|---|---|
| RUN | Running or stopped | on/off | PLC, MCC | A running machine makes guard, lockout and person-near-machine rules apply |
| SPD | Speed | rpm, m/min, picks/min | PLC, VFD | Jam clearing, abnormal stops |
| AMP | Motor current | A | VFD, MCC | Overload and jams (people clear jams by hand, which is a major injury cause) |
| FLT | Fault or stop code | code | PLC | Reason for a stop, links to incidents |
| ESTOP | Emergency stop pressed | on/off | PLC | Every press is a possible near-miss |
| GUARD | Guard or door interlock | open/closed | PLC | Guard open while running |
| TMP | Process temperature | °C | PLC, DCS | Fire and runaway precursors, hot surfaces |
| PRS | Process pressure | bar | PLC, DCS | Pressure vessel safety, door-open-under-pressure |
| LVL | Tank or vessel level | % or m | PLC, DCS | Overfill, spills |
| FLOW | Process flow | m³/h | DCS | Process upset, effluent volume |
| VIB | Vibration (large machines only) | mm/s, µm | Machine protection system | Failure that can cause release or fire |
| SIS | Safety system trip | event | DCS / SIS | Every trip opens an event for review |
| GASP | Existing fixed gas detector | ppm or %LEL | Gas panel | Same use as the new gas sensors (often installed but not connected) |
| FIREP | Fire alarm zone | alarm/fault | Fire panel | Fire events per zone |
| KW | Power and energy | kW, kWh | Energy meter | Electrical load, energy reports |

## 2. Catalogue: new sensors we add

Alarm levels are **starting points** from common occupational limits (ACGIH/OSHA). The site HSE officer sets the real
ones under local law. "Certified" means an ATEX or IECEx version is required where the sensor goes in a flammable zone.

| Point | Sensor | Technology | Unit | Range | Warn / alarm (start) | Calibrate | Connect | Certified needed |
|---|---|---|---|---|---|---|---|---|
| NH3 | Ammonia | Electrochemical | ppm | 0–100 (0–1000 at storage) | 25 / 35 | Bump monthly, calibrate 6-monthly | I/O or LoRa | Yes near process |
| H2S | Hydrogen sulfide | Electrochemical | ppm | 0–50 | 1 / 5 | 6-monthly | LoRa | If flammable zone |
| CL2 | Chlorine | Electrochemical | ppm | 0–10 | 0.5 / 1 | 6-monthly | LoRa | No |
| CO | Carbon monoxide | Electrochemical | ppm | 0–500 | 25 / 100 | 6-monthly | LoRa | If flammable zone |
| NO2 | Nitrogen dioxide | Electrochemical | ppm | 0–20 | HSE to set | 6-monthly | I/O or LoRa | Yes near process |
| SO2 | Sulfur dioxide | Electrochemical | ppm | 0–20 | HSE to set | 6-monthly | I/O or LoRa | Yes near process |
| TOX | Toxic gas specific to the process (NH₃, Cl₂, H₂S…) | Electrochemical, one per gas | ppm | Per gas | Per gas (see its own row) | 6-monthly | I/O | Yes near process |
| LEL | Flammable gas or vapour | Catalytic bead or infrared | %LEL | 0–100 | 10 / 20 | 3–6-monthly (infrared 12) | I/O | **Always** |
| O2 | Oxygen | Electrochemical | % vol | 0–25 | Below 19.5 or above 23.5 | 6-monthly | LoRa | If flammable zone |
| VOC | Solvent vapour | PID | ppm | 0–1000 | HSE to set per chemical | 3-monthly | I/O | Yes |
| PM10 | Dust | Laser particle counter | mg/m³ | 0–10 | Cotton dust 0.2 (indicative) | Clean quarterly, check against gravimetric sampling | LoRa | Only in combustible dust zones |
| DBA | Noise | Class 2 sound level meter | dBA (LAeq) | 30–130 | 80 / 85 (8 h average) | Yearly | LoRa or I/O | No |
| WBGT | Heat stress | Globe + humidity + air temperature | °C WBGT | 10–50 | By work rate (HeatShield module) | Yearly | LoRa | No |
| RH | Temperature and humidity | Digital sensor | °C, %RH | — | For comfort and process | Yearly | LoRa | No |
| DTMP | Duct or surface temperature | PT100 or thermocouple | °C | 0–400 | Rate of rise, set per duct | Yearly | I/O | Depends on area |
| SPARK | Spark in duct | Infrared spark detector | count | — | Any spark | Yearly test | I/O (relay) | Depends on area |
| FLAME | Flame | UV/IR flame detector | alarm | — | Any flame | 6-monthly test | I/O (relay) | Yes where flammable |
| LEAK | Liquid leak | Leak cable or bund level switch | wet/dry | — | Any wet | Test 6-monthly | I/O or LoRa | Depends on area |
| EYE | Eyewash or safety shower used | Flow switch | on/off | — | Any activation | Weekly flush test | LoRa | No |
| DOOR | Door or lid lock (if not in PLC) | Safety switch | open/closed | — | Open under pressure or while running | Yearly | I/O | Depends on area |
| LOTO | Lockout applied | Isolator position switch or smart padlock | isolated yes/no | — | Work without lockout | Yearly | I/O or LoRa | Depends on area |
| EARTH | Earthing clamp on drum or tanker | Static earthing monitor | ok/not ok | — | Filling without earth | Yearly | I/O | **Always** |
| PULL | Conveyor pull-cord (if not in PLC) | Contact from the existing switch | pulled/normal | — | Any pull | Yearly | I/O | Depends on area |
| BTMP | Bearing temperature | PT100 or wireless sensor | °C | 0–150 | Rise above normal | Yearly | LoRa | Depends on area |
| VIBN | Vibration (small machines) | Wireless accelerometer | mm/s RMS | 0–50 | Per ISO 10816 class | Yearly | LoRa | Depends on area |
| PTMP | Pile temperature (bulk fertilizer) | Probe thermometer | °C | 0–200 | Rise above normal | Yearly | LoRa | No |
| PH | pH | pH probe | pH | 0–14 | Permit limit (often 6–9) | Monthly | I/O | No |
| COD | COD / TSS | Online analyzer | mg/L | — | Permit limit | Per maker | I/O | No |
| EFLOW | Effluent flow | Flow meter | m³/h | — | Permit volume | Yearly | I/O | No |
| WIND | Wind speed and direction | Weather station | m/s, ° | — | Used to choose the safe muster point | Yearly | LoRa | No |
| PROX | Forklift near person | UWB tag pair | m | — | Warn under 3 m | — | Gateway | No |
| AIRF | Fume hood airflow | Air velocity sensor | m/s | 0–2 | Below 0.4 | Yearly | LoRa | No |

---

## 3. Shared areas (every plant)

These appear in textile, chemical and fertilizer plants alike, so they are mapped once here.

| Machine | Point | Data | Status | Sensor / source | Unit | Read via | HSE use |
|---|---|---|---|---|---|---|---|
| Steam boiler | PRS | Steam pressure | Existing | Pressure transmitter | bar | PLC | Over-pressure |
| Steam boiler | LVL | Drum water level | Existing | Level transmitter | % | PLC | Low water causes explosion risk |
| Steam boiler | TMP | Flue gas temperature | Existing | Thermocouple | °C | PLC | Combustion fault |
| Steam boiler | FLT | Burner trip, flame failure | Existing | Burner controller | code | PLC | Trip events |
| Steam boiler | CO | CO in boiler house | **New** | Electrochemical | ppm | LoRa | Poisoning |
| Steam boiler | LEL | Gas near burner train (gas-fired only) | **New** | Catalytic / IR, certified | %LEL | I/O | Gas leak, explosion |
| Steam boiler | WBGT | Heat at operator position | **New** | WBGT | °C | LoRa | Heat stress |
| Thermic fluid heater | TMP | Oil inlet and outlet temperature | Existing | PT100 | °C | PLC | Overheating, fire |
| Thermic fluid heater | FLOW | Oil flow | Existing | Flow switch or meter | m³/h | PLC | Low flow causes oil cracking and fire |
| Thermic fluid heater | FLAME | Fire near the heater | **New** | UV/IR | alarm | I/O | Hot-oil fire |
| Air compressor | PRS, TMP, RUN | Pressure, temperature, run hours | Existing | Compressor controller | bar, °C | Modbus | Maintenance, faults |
| Air compressor | DBA | Room noise | **New** | Sound level meter | dBA | LoRa | Hearing |
| Diesel generator | RUN, KW | Running, load | Existing | Generator controller | kW | Modbus | Power events |
| Diesel generator | CO | CO in generator room | **New** | Electrochemical | ppm | LoRa | Poisoning |
| Substation / MCC room | KW | Load per feeder | Existing | Energy meters | kW, A | Modbus | Overload |
| Substation / MCC room | TMP | Panel hot spots | **New** | Panel temperature sensors | °C | LoRa | Electrical fire |
| Substation / MCC room | LOTO | Isolator state per motor | **New** | Isolator position switch | isolated | I/O | Lockout before maintenance |
| Effluent plant (ETP) | RUN | Pumps and blowers | Existing | MCC | on/off | MCC | Process |
| Effluent plant (ETP) | PH | Inlet / outlet pH | Sometimes | pH probe | pH | PLC or I/O | Discharge limit |
| Effluent plant (ETP) | EFLOW | Outlet flow | Sometimes | Flow meter | m³/h | PLC or I/O | Discharge volume |
| Effluent plant (ETP) | COD | Outlet COD / TSS | **New** | Online analyzer | mg/L | I/O | Discharge limit, buyer audits |
| Effluent plant (ETP) | H2S | Gas at pits and sumps | **New** | Electrochemical | ppm | LoRa | Confined space, fatal |
| Effluent plant (ETP) | O2 | Oxygen in pits | **New** | Electrochemical | % vol | LoRa | Confined space |
| Cooling tower | CL2 | Chlorine at dosing point | **New** | Electrochemical | ppm | LoRa | Chlorine leak |
| Site | FIREP | Fire alarm zones | Existing | Fire panel | alarm | Panel | Fire events |
| Site | GASP | Fixed gas detectors | Sometimes | Gas panel | ppm, %LEL | Panel | Gas events |
| Site | WIND | Wind speed and direction | **New** (chemical, fertilizer) | Weather station | m/s, ° | LoRa | Gas cloud direction, safe muster point |

---

## 4. Textile

| Area | Machine | Point | Data | Status | Sensor / source | Unit | Read via | HSE use |
|---|---|---|---|---|---|---|---|---|
| Blowroom | Bale opener, cleaners | RUN, SPD | Running, speed | Existing | Machine controller | on/off, rpm | PLC | Guard rules |
| Blowroom | Bale opener, cleaners | AMP | Motor current | Existing | VFD | A | VFD | Jams cleared by hand |
| Blowroom | Line | FLT | Fire and metal detector trip | Sometimes | Built-in spark / metal detector | event | PLC | Fire event |
| Blowroom | Line | GUARD | Door interlocks | Existing | Safety switch | open/closed | PLC | Guard open while running |
| Blowroom | Hall | PM10 | Cotton dust | **New** | Laser particle | mg/m³ | LoRa | Lung disease (byssinosis) |
| Blowroom | Duct | SPARK | Spark in transport duct | **New** if no built-in | IR spark detector | count | I/O | Fire early warning |
| Carding | Card | RUN, SPD | Running, delivery speed | Existing | Machine controller | m/min | PLC | Guard rules |
| Carding | Card | AMP | Motor current | Existing | VFD | A | VFD | Chokes, overload |
| Carding | Card | FLT | Stop codes (choke, sliver break) | Existing | Machine controller | code | PLC | Jam clearing |
| Carding | Card | GUARD | Cover interlocks | Existing | Safety switch | open/closed | PLC | Guard open while running |
| Carding | Card | BTMP | Cylinder bearing temperature | **New** | PT100 / wireless | °C | LoRa | Friction fire |
| Carding | Hall | PM10 | Cotton dust | **New** | Laser particle | mg/m³ | LoRa | Lung disease |
| Carding | Hall | RH | Temperature and humidity | Sometimes | Humidification plant | °C, %RH | PLC | Comfort, static |
| Ring spinning | Ring frame | RUN, SPD | Running, spindle speed | Existing | Machine controller | rpm | PLC | Guard rules |
| Ring spinning | Ring frame | FLT | End breaks, stops | Sometimes | Mill monitoring system | count | PLC | Process |
| Ring spinning | Hall | DBA | Noise | **New** | Sound level meter | dBA | LoRa | Hearing |
| Ring spinning | Hall | WBGT | Heat stress | **New** | WBGT | °C | LoRa | Heat stress |
| Winding | Winder | RUN, FLT | Running, faults | Existing | Machine controller | on/off | PLC | Process |
| Winding | Hall | DBA | Noise | **New** | Sound level meter | dBA | LoRa | Hearing |
| Weaving | Loom | RUN, SPD | Running, picks per minute | Existing | Loom controller / loom monitoring | ppm | PLC | Process |
| Weaving | Loom | FLT | Stop reason (warp, weft) | Existing | Loom controller | code | PLC | Process |
| Weaving | Hall | DBA | Noise (grid of points) | **New** | Sound level meter | dBA | LoRa | Hearing, often 95–105 dBA |
| Weaving | Hall | RH | Temperature and humidity | Sometimes | Humidification plant | °C, %RH | PLC | Comfort |
| Knitting | Machine | RUN, SPD, FLT | Running, speed, needle faults | Existing | Machine controller | rpm | PLC | Process |
| Knitting | Hall | DBA | Noise | **New** | Sound level meter | dBA | LoRa | Hearing |
| Dyeing | Jet / beam / package machine | TMP | Liquor temperature | Existing | PT100 | °C | PLC | Burns |
| Dyeing | Jet / beam / package machine | PRS | Vessel pressure | Existing | Pressure transmitter | bar | PLC | Pressure vessel |
| Dyeing | Jet / beam / package machine | LVL | Liquor level | Existing | Level sensor | % | PLC | Overflow |
| Dyeing | Jet / beam / package machine | FLT | Program step, alarms | Existing | Machine controller | code | PLC | Process |
| Dyeing | Jet / beam / package machine | DOOR | Lid / door lock | Sometimes | Safety switch | open/closed | PLC or I/O | **Lid opened under pressure** |
| Dyeing | Hall | WBGT | Heat stress at operators | **New** | WBGT | °C | LoRa | Heat stress |
| Dyeing | Hall | EYE | Eyewash and shower used | **New** | Flow switch | on/off | LoRa | Chemical splash |
| Chemical kitchen | Dosing system | LVL | Chemical tank levels | Sometimes | Dosing controller | % | PLC | Spills |
| Chemical kitchen | Room | RUN | Ventilation fan | Existing | MCC | on/off | MCC | Fumes |
| Chemical kitchen | Room | CL2 / VOC | Chlorine or solvent vapour | **New** | Electrochemical / PID | ppm | LoRa | Exposure |
| Chemical kitchen | Bund | LEAK | Spill in bund | **New** | Leak cable | wet/dry | LoRa | Spill |
| Mercerizing | Range | TMP, SPD | Bath temperature, speed | Existing | Machine controller | °C, m/min | PLC | Process |
| Mercerizing | Range | EYE | Eyewash used (caustic) | **New** | Flow switch | on/off | LoRa | Caustic splash |
| Singeing | Machine | RUN, FLT | Burner on, flame failure | Existing | Burner controller | on/off | PLC | Fire |
| Singeing | Gas train | LEL | Gas near burner | **New** | Catalytic / IR, certified | %LEL | I/O | Gas leak |
| Stenter | Stenter | TMP | Chamber temperature (per chamber) | Existing | Thermocouple | °C | PLC | Fire precursor |
| Stenter | Stenter | RUN, SPD | Fans, fabric speed | Existing | Machine controller | on/off, m/min | PLC | Process |
| Stenter | Stenter | FLT | Burner status (gas-fired) | Existing | Burner controller | code | PLC | Fire |
| Stenter | Exhaust duct | DTMP | Exhaust duct temperature | **New** | Thermocouple | °C | I/O | **Lint and oil fires** |
| Stenter | Stenter | FLAME | Flame inside chambers / duct | **New** | UV/IR | alarm | I/O | Fire |
| Stenter | Operator side | WBGT | Heat stress | **New** | WBGT | °C | LoRa | Heat stress |

## 5. Chemical

| Area | Machine | Point | Data | Status | Sensor / source | Unit | Read via | HSE use |
|---|---|---|---|---|---|---|---|---|
| Reactor hall | Reactor | TMP | Reactor and jacket temperature | Existing | PT100 | °C | DCS | Runaway reaction |
| Reactor hall | Reactor | PRS | Reactor pressure | Existing | Pressure transmitter | bar | DCS | Over-pressure |
| Reactor hall | Reactor | LVL | Level or weight | Existing | Radar / load cells | %, kg | DCS | Overfill |
| Reactor hall | Reactor | RUN, AMP | Agitator running, current | Existing | VFD | A | DCS | Agitator failure causes runaway |
| Reactor hall | Reactor | FLOW | Feed and cooling water flow | Existing | Flow meters | m³/h | DCS | Cooling loss |
| Reactor hall | Reactor | SIS | Safety system trip | Existing | SIS | event | DCS | Every trip reviewed |
| Reactor hall | Reactor | FLT | Rupture disc burst | Sometimes | Burst indicator | event | DCS | Release |
| Reactor hall | Operator level | LEL | Flammable vapour | **New** (or GASP) | Catalytic / IR, certified | %LEL | I/O | Explosion |
| Reactor hall | Operator level | TOX | Toxic gas specific to the process (NH₃, Cl₂, H₂S…) | **New** (or GASP) | Electrochemical | ppm | I/O | Exposure |
| Reactor hall | Charging point | EYE | Eyewash and shower used | **New** | Flow switch | on/off | LoRa | Splash |
| Distillation | Column | TMP, PRS, FLOW | Temperatures, pressure, reflux | Existing | Transmitters | °C, bar | DCS | Process upset |
| Pumps / pipe racks | Pump | RUN, PRS | Running, discharge pressure | Existing | MCC / transmitter | bar | DCS | Process |
| Pumps / pipe racks | Pump | LVL | Seal pot level | Sometimes | Level switch | ok/low | DCS | Seal leak |
| Pumps / pipe racks | Pump | VIBN | Vibration | **New** | Wireless accelerometer | mm/s | LoRa | Seal failure and release |
| Pumps / pipe racks | Near seals | LEL, TOX | Gas at pump seals | **New** | As above, certified | %LEL, ppm | I/O | Leak |
| Tank farm | Tank | LVL | Level | Existing | Radar | % | DCS | Overfill |
| Tank farm | Tank | TMP | Temperature | Existing | PT100 | °C | DCS | Heating, fire |
| Tank farm | Tank | LVL | Independent high-level switch | Sometimes | Level switch | ok/high | DCS | Overfill protection |
| Tank farm | Bund | LEAK | Liquid in bund | **New** | Bund level switch | wet/dry | I/O | Leak |
| Tank farm | Bund | LEL, TOX | Vapour at bund | **New** | Certified gas sensor | %LEL, ppm | I/O | Release |
| Solvent store | Room | — | Nothing measured today | — | — | — | — | — |
| Solvent store | Room | LEL | Flammable vapour | **New** | Certified gas sensor | %LEL | I/O | Explosion |
| Solvent store | Room | VOC | Solvent vapour | **New** | PID | ppm | I/O | Exposure |
| Solvent store | Room | RUN | Ventilation fan | Existing | MCC | on/off | MCC | Vapour build-up |
| Solvent store | Floor | LEAK | Spill | **New** | Leak cable | wet/dry | I/O | Spill |
| Filling / drumming | Filler | LVL | Fill weight | Existing | Load cell | kg | PLC | Overfill |
| Filling / drumming | Filler | EARTH | Drum / tanker earthed | **New** | Static earthing monitor | ok/not ok | I/O | Static ignition |
| Filling / drumming | Station | VOC | Vapour at operator | **New** | PID | ppm | I/O | Exposure |
| Filling / drumming | Station | EYE | Eyewash used | **New** | Flow switch | on/off | LoRa | Splash |
| Scrubber | Scrubber | RUN | Fan and recirculation pump | Existing | MCC | on/off | MCC | Emissions |
| Scrubber | Scrubber | PH | Scrubbing liquid pH | Sometimes | pH probe | pH | DCS or I/O | Scrubber failing |
| Scrubber | Stack | SO2, NO2 | Stack gas (if the permit requires it) | **New** | Stack analyzer (CEMS) | ppm, mg/m³ | I/O | Emission limits |
| Nitrogen area | Supply | PRS | Nitrogen supply pressure | Existing | Pressure transmitter | bar | DCS | Process |
| Nitrogen area | Low level | O2 | Oxygen | **New** | Electrochemical | % vol | LoRa | **Asphyxiation** |
| Laboratory | Fume hood | AIRF | Face velocity | **New** | Air velocity sensor | m/s | LoRa | Exposure |
| Drum warehouse | Aisles | PROX | Forklift near person | **New** | UWB tags | m | Gateway | Collisions |

## 6. Fertilizer

| Area | Machine | Point | Data | Status | Sensor / source | Unit | Read via | HSE use |
|---|---|---|---|---|---|---|---|---|
| Ammonia synthesis | Loop and converter | TMP, PRS, FLOW | Process values (high pressure) | Existing | Transmitters | °C, bar | DCS | Release, process upset |
| Ammonia synthesis | Synthesis gas compressor | VIB | Shaft vibration | Existing | Machine protection system | µm | DCS | Failure and release |
| Ammonia synthesis | Plant | SIS | Safety system trips | Existing | SIS | event | DCS | Every trip reviewed |
| Ammonia synthesis | Plant | GASP | Fixed NH₃ detectors | Existing (usually) | Gas panel | ppm | Panel | **Connect first: no new hardware** |
| Ammonia synthesis | Work positions | NH3 | Ammonia where people work | **New** | Electrochemical | ppm | I/O | Exposure |
| Ammonia storage | Tank / sphere | LVL, PRS, TMP | Level, pressure, temperature | Existing | Transmitters | %, bar, °C | DCS | Release |
| Ammonia storage | Refrigeration | RUN | Refrigeration compressors | Existing | MCC | on/off | DCS | Pressure rises if they stop |
| Ammonia storage | Perimeter | NH3 | Ammonia, high range | **New** (or GASP) | Electrochemical | ppm (0–1000) | I/O | Large release |
| Ammonia storage | Loading bay | EYE | Safety shower used | **New** | Flow switch | on/off | LoRa | Ammonia burns |
| Ammonia storage | Site | WIND | Wind speed and direction | **New** | Weather station | m/s, ° | LoRa | Safe muster point |
| Urea synthesis | Plant | TMP, PRS, FLOW | Process values | Existing | Transmitters | °C, bar | DCS | Process upset |
| Prilling tower | Tower | TMP | Air and prill temperature | Existing | Thermocouple | °C | DCS | Process |
| Prilling tower | Platforms | NH3 | Ammonia | **New** | Electrochemical | ppm | LoRa | Exposure |
| Prilling tower | Tower top | PM10 | Urea dust | **New** | Laser particle | mg/m³ | LoRa | Exposure |
| Prilling tower | Tower top | WBGT | Heat stress | **New** | WBGT | °C | LoRa | Heat stress |
| Granulation (NPK) | Granulator drum | RUN, AMP | Running, motor current | Existing | VFD | A | DCS | Jams |
| Granulation (NPK) | Dryer | TMP | Inlet and outlet temperature | Existing | Thermocouple | °C | DCS | Dryer fire |
| Granulation (NPK) | Dryer burner | FLT | Burner status | Existing | Burner controller | code | DCS | Fire |
| Granulation (NPK) | Dryer exhaust | CO | CO in exhaust | **New** | Electrochemical | ppm | I/O | Smouldering, fire |
| Granulation (NPK) | Hall | PM10 | Dust | **New** | Laser particle | mg/m³ | LoRa | Exposure |
| Nitric acid (if present) | Plant | TMP, PRS | Process values | Existing | Transmitters | °C, bar | DCS | Process |
| Nitric acid (if present) | Work positions | NO2 | Nitrogen dioxide | **New** | Electrochemical | ppm | I/O | Exposure |
| Sulfuric / phosphoric acid | Plant | TMP, PRS, FLOW | Process values | Existing | Transmitters | °C, bar | DCS | Process |
| Sulfuric / phosphoric acid | Work positions | SO2 | Sulfur dioxide | **New** | Electrochemical | ppm | I/O | Exposure |
| Sulfuric / phosphoric acid | Stations | EYE | Eyewash and shower used | **New** | Flow switch | on/off | LoRa | Acid burns |
| Conveyors / elevators | Conveyor | RUN, SPD | Running, belt speed | Existing | MCC / speed switch | on/off, m/s | PLC | Guard rules |
| Conveyors / elevators | Conveyor | PULL | Pull-cord pulled | Sometimes | Pull-cord switch (often only wired to the MCC) | pulled | PLC or I/O | Entanglement |
| Conveyors / elevators | Conveyor | FLT | Belt misalignment | Sometimes | Belt sway switch | ok/fault | PLC or I/O | Fire, spillage |
| Conveyors / elevators | Head pulley | BTMP | Bearing temperature | **New** | Wireless sensor | °C | LoRa | Fire |
| Conveyors / elevators | Transfer points | PM10 | Dust | **New** | Laser particle | mg/m³ | LoRa | Exposure |
| Bagging | Bagging machine | RUN, LVL | Running, bag weight, count | Existing | Machine controller | kg, count | PLC | Process |
| Bagging | Bagging machine | GUARD | Guard interlocks | Existing | Safety switch | open/closed | PLC | Guard open while running |
| Bagging | Hall | PM10 | Dust | **New** | Laser particle | mg/m³ | LoRa | Exposure |
| Bulk warehouse | Piles | PTMP | Pile temperature | **New** | Probe thermometers | °C | LoRa | **Self-heating, decomposition** |
| Bulk warehouse | Air | NO2 | Brown fumes from decomposition | **New** | Electrochemical | ppm | LoRa | Decomposition early warning |
| Bulk warehouse | Aisles | PROX | Forklift / loader near person | **New** | UWB tags | m | Gateway | Collisions |
| Cooling water | Dosing | CL2 | Chlorine | **New** | Electrochemical | ppm | LoRa | Chlorine leak |

---

## 7. Rules that combine existing and new data

This is where the existing and new data points work together. Each rule names the exact point codes it uses.

| Rule | Existing points | New points | Camera | Event |
|---|---|---|---|---|
| Guard open while running | RUN + GUARD | — | Person at the machine | High |
| Lid opened under pressure (dyeing) | PRS | DOOR (if not in PLC) | — | High |
| Maintenance without lockout | RUN | LOTO | Person inside the guard | High, unless a valid permit exists |
| Gas over limit with people present | GASP | NH3, H2S, CL2, CO, LEL, NO2, SO2 | People in the zone | High, with the safe muster point chosen from WIND |
| Fire precursor (stenter, carding, dryer) | TMP, RUN | DTMP, SPARK, FLAME, BTMP, CO | — | High |
| Confined space entry | — | O2, H2S | Person entering the pit | High |
| Chemical splash | — | EYE | Person at the station | Incident draft |
| Static ignition risk | LVL (filling) | EARTH | — | High |
| Noise exposure | RUN (machines running in the hall) | DBA | Hearing protection (when the PPE model supports it) | Watch |
| Dust exposure | RUN | PM10 | Mask detection | Watch |
| Process upset near people | SIS, TMP, PRS alarms | LEL, toxic gas | People in the area | High |
| Conveyor emergency | RUN | PULL | Person at the conveyor | Incident draft |
| Sensor not trusted | Any | Any | — | Watch, sent to maintenance (calibration overdue or no data for 3 readings) |

## 8. How a row becomes data in the app

Each row above becomes one **Sensor** record (see the data model in `README.md`):

```json
{
  "tag": "TX-STN-S02-DTMP",
  "plant": "TX", "area": "Stenter", "machine": "Stenter 2", "point": "DTMP",
  "status": "new",
  "sensor": "Thermocouple, exhaust duct",
  "unit": "°C",
  "source": "io",
  "address": "io-1/ai/3",
  "warn": null, "alarm": null, "rateOfRise": 8,
  "zone": "Finishing hall",
  "calibrationDue": "2027-05-30"
}
```

For an existing point, `source` is `plc`, `dcs`, `vfd`, `mcc` or `panel`, and `address` is where it is read from
(a Modbus register or an OPC UA node id). The plant's instrumentation team provides those addresses during the survey.
