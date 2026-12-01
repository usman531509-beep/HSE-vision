/* Sensor data map: every data point per machine, split into what plants already measure and the sensors we add.
   Source of truth for the Spatial view's sensor layer and map explorer. Mirrors HSE_IoT_Module_Docs/02_SENSOR_DATA_MAP.md;
   change both together. Alarm levels are starting points; the site HSE officer sets the real ones. */

export type PointStatus = 'existing' | 'sometimes' | 'new';
export type IndustryKey = 'shared' | 'textile' | 'chemical' | 'fertilizer';

export const STATUS_LABEL: Record<PointStatus, string> = { existing: 'Existing', sometimes: 'Sometimes', new: 'New' };
export const STATUS_NOTE: Record<PointStatus, string> = {
  existing: 'The machine or control system already measures it. We only read it.',
  sometimes: 'Present on some brands or newer machines. Check on site; if missing it becomes New.',
  new: 'Not measured today. We install a sensor.',
};

/** How a point reaches the edge gateway. All reading is read-only. */
export const READ_VIA: Record<string, string> = {
  PLC: 'Machine controller, read with Modbus TCP/RTU, OPC UA or S7',
  DCS: 'Plant control system, read with OPC UA or from the historian',
  VFD: 'Motor drive, read with Modbus',
  MCC: 'Motor control centre, read with Modbus',
  Modbus: 'Equipment controller, read with Modbus',
  Panel: 'Existing gas or fire alarm panel, read with Modbus or relay outputs',
  LoRa: 'New battery sensor over LoRaWAN',
  'I/O': 'New wired sensor (4–20 mA or dry contact) into an I/O module next to the gateway',
  Gateway: 'Tags talk to the edge gateway directly',
};

/* ---------- catalogue: data machines already have ---------- */
export interface ExistingPoint { code: string; name: string; unit: string; from: string; use: string }
export const EXISTING_POINTS: ExistingPoint[] = [
  { code: 'RUN', name: 'Running or stopped', unit: 'on/off', from: 'PLC, MCC', use: 'A running machine makes guard, lockout and person-near-machine rules apply' },
  { code: 'SPD', name: 'Speed', unit: 'rpm, m/min', from: 'PLC, VFD', use: 'Jam clearing, abnormal stops' },
  { code: 'AMP', name: 'Motor current', unit: 'A', from: 'VFD, MCC', use: 'Overload and jams, which people clear by hand' },
  { code: 'FLT', name: 'Fault or stop code', unit: 'code', from: 'PLC', use: 'Reason for a stop, links to incidents' },
  { code: 'ESTOP', name: 'Emergency stop pressed', unit: 'on/off', from: 'PLC', use: 'Every press is a possible near-miss' },
  { code: 'GUARD', name: 'Guard or door interlock', unit: 'open/closed', from: 'PLC', use: 'Guard open while running' },
  { code: 'TMP', name: 'Process temperature', unit: '°C', from: 'PLC, DCS', use: 'Fire and runaway precursors, hot surfaces' },
  { code: 'PRS', name: 'Process pressure', unit: 'bar', from: 'PLC, DCS', use: 'Pressure vessel safety' },
  { code: 'LVL', name: 'Tank or vessel level', unit: '%, m, kg', from: 'PLC, DCS', use: 'Overfill, spills' },
  { code: 'FLOW', name: 'Process flow', unit: 'm³/h', from: 'DCS', use: 'Process upset, effluent volume' },
  { code: 'VIB', name: 'Vibration (large machines)', unit: 'mm/s, µm', from: 'Machine protection system', use: 'Failure that can cause release or fire' },
  { code: 'SIS', name: 'Safety system trip', unit: 'event', from: 'DCS / SIS', use: 'Every trip opens an event for review' },
  { code: 'GASP', name: 'Existing fixed gas detector', unit: 'ppm, %LEL', from: 'Gas panel', use: 'Same use as new gas sensors; often installed but not connected' },
  { code: 'FIREP', name: 'Fire alarm zone', unit: 'alarm', from: 'Fire panel', use: 'Fire events per zone' },
  { code: 'KW', name: 'Power and energy', unit: 'kW, kWh', from: 'Energy meter', use: 'Electrical load, energy reports' },
];

/* ---------- catalogue: new sensors we add ---------- */
export interface NewSensor {
  code: string; name: string; tech: string; unit: string; range: string; levels: string; calibrate: string; connect: string; certified: string;
}
const N = (code: string, name: string, tech: string, unit: string, range: string, levels: string, calibrate: string, connect: string, certified: string): NewSensor =>
  ({ code, name, tech, unit, range, levels, calibrate, connect, certified });
export const NEW_SENSORS: NewSensor[] = [
  N('NH3', 'Ammonia', 'Electrochemical', 'ppm', '0–100 (0–1000 at storage)', 'Warn 25 · alarm 35', 'Bump monthly, calibrate 6-monthly', 'I/O or LoRa', 'Yes near process'),
  N('H2S', 'Hydrogen sulfide', 'Electrochemical', 'ppm', '0–50', 'Warn 1 · alarm 5', '6-monthly', 'LoRa', 'If flammable zone'),
  N('CL2', 'Chlorine', 'Electrochemical', 'ppm', '0–10', 'Warn 0.5 · alarm 1', '6-monthly', 'LoRa', 'No'),
  N('CO', 'Carbon monoxide', 'Electrochemical', 'ppm', '0–500', 'Warn 25 · alarm 100', '6-monthly', 'LoRa', 'If flammable zone'),
  N('NO2', 'Nitrogen dioxide', 'Electrochemical', 'ppm', '0–20', 'HSE to set', '6-monthly', 'I/O or LoRa', 'Yes near process'),
  N('SO2', 'Sulfur dioxide', 'Electrochemical', 'ppm', '0–20', 'HSE to set', '6-monthly', 'I/O or LoRa', 'Yes near process'),
  N('TOX', 'Toxic gas specific to the process', 'Electrochemical, one per gas', 'ppm', 'Per gas', 'Per gas (see its own row)', '6-monthly', 'I/O', 'Yes near process'),
  N('LEL', 'Flammable gas or vapour', 'Catalytic bead or infrared', '%LEL', '0–100', 'Warn 10 · alarm 20', '3–6-monthly (infrared 12)', 'I/O', 'Always'),
  N('O2', 'Oxygen', 'Electrochemical', '% vol', '0–25', 'Alarm below 19.5 or above 23.5', '6-monthly', 'LoRa', 'If flammable zone'),
  N('VOC', 'Solvent vapour', 'PID', 'ppm', '0–1000', 'HSE to set per chemical', '3-monthly', 'I/O', 'Yes'),
  N('PM10', 'Dust', 'Laser particle counter', 'mg/m³', '0–10', 'Cotton dust 0.2 (indicative)', 'Clean quarterly, check against gravimetric sampling', 'LoRa', 'Only in combustible dust zones'),
  N('DBA', 'Noise', 'Class 2 sound level meter', 'dBA (LAeq)', '30–130', 'Warn 80 · alarm 85 (8 h average)', 'Yearly', 'LoRa or I/O', 'No'),
  N('WBGT', 'Heat stress', 'Globe + humidity + air temperature', '°C WBGT', '10–50', 'By work rate (HeatShield module)', 'Yearly', 'LoRa', 'No'),
  N('RH', 'Temperature and humidity', 'Digital sensor', '°C, %RH', '—', 'For comfort and process', 'Yearly', 'LoRa', 'No'),
  N('DTMP', 'Duct or surface temperature', 'PT100 or thermocouple', '°C', '0–400', 'Rate of rise, set per duct', 'Yearly', 'I/O', 'Depends on area'),
  N('SPARK', 'Spark in duct', 'Infrared spark detector', 'count', '—', 'Any spark', 'Yearly test', 'I/O (relay)', 'Depends on area'),
  N('FLAME', 'Flame', 'UV/IR flame detector', 'alarm', '—', 'Any flame', '6-monthly test', 'I/O (relay)', 'Yes where flammable'),
  N('LEAK', 'Liquid leak', 'Leak cable or bund level switch', 'wet/dry', '—', 'Any wet', 'Test 6-monthly', 'I/O or LoRa', 'Depends on area'),
  N('EYE', 'Eyewash or safety shower used', 'Flow switch', 'on/off', '—', 'Any activation', 'Weekly flush test', 'LoRa', 'No'),
  N('DOOR', 'Door or lid lock', 'Safety switch', 'open/closed', '—', 'Open under pressure or while running', 'Yearly', 'I/O', 'Depends on area'),
  N('LOTO', 'Lockout applied', 'Isolator position switch or smart padlock', 'isolated yes/no', '—', 'Work without lockout', 'Yearly', 'I/O or LoRa', 'Depends on area'),
  N('EARTH', 'Earthing clamp on drum or tanker', 'Static earthing monitor', 'ok/not ok', '—', 'Filling without earth', 'Yearly', 'I/O', 'Always'),
  N('PULL', 'Conveyor pull-cord', 'Contact from the existing switch', 'pulled/normal', '—', 'Any pull', 'Yearly', 'I/O', 'Depends on area'),
  N('BTMP', 'Bearing temperature', 'PT100 or wireless sensor', '°C', '0–150', 'Rise above normal', 'Yearly', 'LoRa', 'Depends on area'),
  N('VIBN', 'Vibration (small machines)', 'Wireless accelerometer', 'mm/s RMS', '0–50', 'Per ISO 10816 class', 'Yearly', 'LoRa', 'Depends on area'),
  N('PTMP', 'Pile temperature (bulk fertilizer)', 'Probe thermometer', '°C', '0–200', 'Rise above normal', 'Yearly', 'LoRa', 'No'),
  N('PH', 'pH', 'pH probe', 'pH', '0–14', 'Permit limit (often 6–9)', 'Monthly', 'I/O', 'No'),
  N('COD', 'COD / TSS', 'Online analyzer', 'mg/L', '—', 'Permit limit', 'Per maker', 'I/O', 'No'),
  N('EFLOW', 'Effluent flow', 'Flow meter', 'm³/h', '—', 'Permit volume', 'Yearly', 'I/O', 'No'),
  N('WIND', 'Wind speed and direction', 'Weather station', 'm/s, °', '—', 'Used to choose the safe muster point', 'Yearly', 'LoRa', 'No'),
  N('PROX', 'Forklift near person', 'UWB tag pair', 'm', '—', 'Warn under 3 m', '—', 'Gateway', 'No'),
  N('AIRF', 'Fume hood airflow', 'Air velocity sensor', 'm/s', '0–2', 'Below 0.4', 'Yearly', 'LoRa', 'No'),
];

export const existingPoint = (code: string) => EXISTING_POINTS.find((p) => p.code === code);
export const newSensor = (code: string) => NEW_SENSORS.find((s) => s.code === code);

/* ---------- the map ---------- */
export interface MapPoint {
  id: string; industry: IndustryKey; area: string; machine: string;
  codes: string[]; data: string; status: PointStatus; source: string; unit: string; via: string; use: string;
}
export interface MapArea { name: string; points: MapPoint[] }
export interface Industry { key: IndustryKey; name: string; plant: string; areas: MapArea[] }

/** [machine, codes (space-separated), data, E|S|N, sensor / source, unit, read via, HSE use] */
type Row = [string, string, string, 'E' | 'S' | 'N', string, string, string, string];
const ST = { E: 'existing', S: 'sometimes', N: 'new' } as const;

function industry(key: IndustryKey, name: string, plant: string, areas: [string, Row[]][]): Industry {
  return {
    key, name, plant,
    areas: areas.map(([area, rows]) => ({
      name: area,
      points: rows.map(([machine, codes, data, s, source, unit, via, use], i) => ({
        id: `${key}:${area}:${i}`, industry: key, area, machine, codes: codes.split(' '), data, status: ST[s], source, unit, via, use,
      })),
    })),
  };
}

export const INDUSTRIES: Industry[] = [
  industry('shared', 'Shared areas', 'Any', [
    ['Boiler house', [
      ['Steam boiler', 'PRS', 'Steam pressure', 'E', 'Pressure transmitter', 'bar', 'PLC', 'Over-pressure'],
      ['Steam boiler', 'LVL', 'Drum water level', 'E', 'Level transmitter', '%', 'PLC', 'Low water causes explosion risk'],
      ['Steam boiler', 'TMP', 'Flue gas temperature', 'E', 'Thermocouple', '°C', 'PLC', 'Combustion fault'],
      ['Steam boiler', 'FLT', 'Burner trip, flame failure', 'E', 'Burner controller', 'code', 'PLC', 'Trip events'],
      ['Steam boiler', 'CO', 'CO in boiler house', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Poisoning'],
      ['Steam boiler', 'LEL', 'Gas near burner train (gas-fired only)', 'N', 'Catalytic / IR, certified', '%LEL', 'I/O', 'Gas leak, explosion'],
      ['Steam boiler', 'WBGT', 'Heat at operator position', 'N', 'WBGT', '°C', 'LoRa', 'Heat stress'],
      ['Thermic fluid heater', 'TMP', 'Oil inlet and outlet temperature', 'E', 'PT100', '°C', 'PLC', 'Overheating, fire'],
      ['Thermic fluid heater', 'FLOW', 'Oil flow', 'E', 'Flow switch or meter', 'm³/h', 'PLC', 'Low flow causes oil cracking and fire'],
      ['Thermic fluid heater', 'FLAME', 'Fire near the heater', 'N', 'UV/IR', 'alarm', 'I/O', 'Hot-oil fire'],
    ]],
    ['Compressor room', [
      ['Air compressor', 'PRS TMP RUN', 'Pressure, temperature, run hours', 'E', 'Compressor controller', 'bar, °C', 'Modbus', 'Maintenance, faults'],
      ['Air compressor', 'DBA', 'Room noise', 'N', 'Sound level meter', 'dBA', 'LoRa', 'Hearing'],
    ]],
    ['Generator room', [
      ['Diesel generator', 'RUN KW', 'Running, load', 'E', 'Generator controller', 'kW', 'Modbus', 'Power events'],
      ['Diesel generator', 'CO', 'CO in generator room', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Poisoning'],
    ]],
    ['Substation / MCC room', [
      ['Feeders', 'KW', 'Load per feeder', 'E', 'Energy meters', 'kW, A', 'Modbus', 'Overload'],
      ['Panels', 'TMP', 'Panel hot spots', 'N', 'Panel temperature sensors', '°C', 'LoRa', 'Electrical fire'],
      ['Isolators', 'LOTO', 'Isolator state per motor', 'N', 'Isolator position switch', 'isolated', 'I/O', 'Lockout before maintenance'],
    ]],
    ['Effluent plant (ETP)', [
      ['Pumps and blowers', 'RUN', 'Running', 'E', 'MCC', 'on/off', 'MCC', 'Process'],
      ['Inlet / outlet', 'PH', 'pH', 'S', 'pH probe', 'pH', 'PLC', 'Discharge limit'],
      ['Outlet', 'EFLOW', 'Outlet flow', 'S', 'Flow meter', 'm³/h', 'PLC', 'Discharge volume'],
      ['Outlet', 'COD', 'Outlet COD / TSS', 'N', 'Online analyzer', 'mg/L', 'I/O', 'Discharge limit, buyer audits'],
      ['Pits and sumps', 'H2S', 'Hydrogen sulfide', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Confined space, fatal'],
      ['Pits and sumps', 'O2', 'Oxygen', 'N', 'Electrochemical', '% vol', 'LoRa', 'Confined space'],
    ]],
    ['Cooling tower', [
      ['Dosing point', 'CL2', 'Chlorine', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Chlorine leak'],
    ]],
    ['Site-wide', [
      ['Fire panel', 'FIREP', 'Fire alarm zones', 'E', 'Fire panel', 'alarm', 'Panel', 'Fire events'],
      ['Gas panel', 'GASP', 'Fixed gas detectors', 'S', 'Gas panel', 'ppm, %LEL', 'Panel', 'Gas events'],
      ['Weather station', 'WIND', 'Wind speed and direction (chemical, fertilizer)', 'N', 'Weather station', 'm/s, °', 'LoRa', 'Gas cloud direction, safe muster point'],
    ]],
  ]),

  industry('textile', 'Textile', 'TX', [
    ['Blowroom', [
      ['Bale opener, cleaners', 'RUN SPD', 'Running, speed', 'E', 'Machine controller', 'on/off, rpm', 'PLC', 'Guard rules'],
      ['Bale opener, cleaners', 'AMP', 'Motor current', 'E', 'VFD', 'A', 'VFD', 'Jams cleared by hand'],
      ['Line', 'FLT', 'Fire and metal detector trip', 'S', 'Built-in spark / metal detector', 'event', 'PLC', 'Fire event'],
      ['Line', 'GUARD', 'Door interlocks', 'E', 'Safety switch', 'open/closed', 'PLC', 'Guard open while running'],
      ['Hall', 'PM10', 'Cotton dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Lung disease (byssinosis)'],
      ['Duct', 'SPARK', 'Spark in transport duct', 'N', 'IR spark detector', 'count', 'I/O', 'Fire early warning'],
    ]],
    ['Carding', [
      ['Card', 'RUN SPD', 'Running, delivery speed', 'E', 'Machine controller', 'm/min', 'PLC', 'Guard rules'],
      ['Card', 'AMP', 'Motor current', 'E', 'VFD', 'A', 'VFD', 'Chokes, overload'],
      ['Card', 'FLT', 'Stop codes (choke, sliver break)', 'E', 'Machine controller', 'code', 'PLC', 'Jam clearing'],
      ['Card', 'GUARD', 'Cover interlocks', 'E', 'Safety switch', 'open/closed', 'PLC', 'Guard open while running'],
      ['Card', 'BTMP', 'Cylinder bearing temperature', 'N', 'PT100 / wireless', '°C', 'LoRa', 'Friction fire'],
      ['Hall', 'PM10', 'Cotton dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Lung disease'],
      ['Hall', 'RH', 'Temperature and humidity', 'S', 'Humidification plant', '°C, %RH', 'PLC', 'Comfort, static'],
    ]],
    ['Ring spinning', [
      ['Ring frame', 'RUN SPD', 'Running, spindle speed', 'E', 'Machine controller', 'rpm', 'PLC', 'Guard rules'],
      ['Ring frame', 'FLT', 'End breaks, stops', 'S', 'Mill monitoring system', 'count', 'PLC', 'Process'],
      ['Hall', 'DBA', 'Noise', 'N', 'Sound level meter', 'dBA', 'LoRa', 'Hearing'],
      ['Hall', 'WBGT', 'Heat stress', 'N', 'WBGT', '°C', 'LoRa', 'Heat stress'],
    ]],
    ['Winding', [
      ['Winder', 'RUN FLT', 'Running, faults', 'E', 'Machine controller', 'on/off', 'PLC', 'Process'],
      ['Hall', 'DBA', 'Noise', 'N', 'Sound level meter', 'dBA', 'LoRa', 'Hearing'],
    ]],
    ['Weaving', [
      ['Loom', 'RUN SPD', 'Running, picks per minute', 'E', 'Loom controller / loom monitoring', 'ppm', 'PLC', 'Process'],
      ['Loom', 'FLT', 'Stop reason (warp, weft)', 'E', 'Loom controller', 'code', 'PLC', 'Process'],
      ['Hall', 'DBA', 'Noise (grid of points)', 'N', 'Sound level meter', 'dBA', 'LoRa', 'Hearing, often 95–105 dBA'],
      ['Hall', 'RH', 'Temperature and humidity', 'S', 'Humidification plant', '°C, %RH', 'PLC', 'Comfort'],
    ]],
    ['Knitting', [
      ['Machine', 'RUN SPD FLT', 'Running, speed, needle faults', 'E', 'Machine controller', 'rpm', 'PLC', 'Process'],
      ['Hall', 'DBA', 'Noise', 'N', 'Sound level meter', 'dBA', 'LoRa', 'Hearing'],
    ]],
    ['Dyeing', [
      ['Jet / beam / package machine', 'TMP', 'Liquor temperature', 'E', 'PT100', '°C', 'PLC', 'Burns'],
      ['Jet / beam / package machine', 'PRS', 'Vessel pressure', 'E', 'Pressure transmitter', 'bar', 'PLC', 'Pressure vessel'],
      ['Jet / beam / package machine', 'LVL', 'Liquor level', 'E', 'Level sensor', '%', 'PLC', 'Overflow'],
      ['Jet / beam / package machine', 'FLT', 'Program step, alarms', 'E', 'Machine controller', 'code', 'PLC', 'Process'],
      ['Jet / beam / package machine', 'DOOR', 'Lid / door lock', 'S', 'Safety switch', 'open/closed', 'PLC', 'Lid opened under pressure'],
      ['Hall', 'WBGT', 'Heat stress at operators', 'N', 'WBGT', '°C', 'LoRa', 'Heat stress'],
      ['Hall', 'EYE', 'Eyewash and shower used', 'N', 'Flow switch', 'on/off', 'LoRa', 'Chemical splash'],
    ]],
    ['Chemical kitchen', [
      ['Dosing system', 'LVL', 'Chemical tank levels', 'S', 'Dosing controller', '%', 'PLC', 'Spills'],
      ['Room', 'RUN', 'Ventilation fan', 'E', 'MCC', 'on/off', 'MCC', 'Fumes'],
      ['Room', 'CL2 VOC', 'Chlorine or solvent vapour', 'N', 'Electrochemical / PID', 'ppm', 'LoRa', 'Exposure'],
      ['Bund', 'LEAK', 'Spill in bund', 'N', 'Leak cable', 'wet/dry', 'LoRa', 'Spill'],
    ]],
    ['Mercerizing', [
      ['Range', 'TMP SPD', 'Bath temperature, speed', 'E', 'Machine controller', '°C, m/min', 'PLC', 'Process'],
      ['Range', 'EYE', 'Eyewash used (caustic)', 'N', 'Flow switch', 'on/off', 'LoRa', 'Caustic splash'],
    ]],
    ['Singeing', [
      ['Machine', 'RUN FLT', 'Burner on, flame failure', 'E', 'Burner controller', 'on/off', 'PLC', 'Fire'],
      ['Gas train', 'LEL', 'Gas near burner', 'N', 'Catalytic / IR, certified', '%LEL', 'I/O', 'Gas leak'],
    ]],
    ['Stenter', [
      ['Stenter', 'TMP', 'Chamber temperature (per chamber)', 'E', 'Thermocouple', '°C', 'PLC', 'Fire precursor'],
      ['Stenter', 'RUN SPD', 'Fans, fabric speed', 'E', 'Machine controller', 'on/off, m/min', 'PLC', 'Process'],
      ['Stenter', 'FLT', 'Burner status (gas-fired)', 'E', 'Burner controller', 'code', 'PLC', 'Fire'],
      ['Exhaust duct', 'DTMP', 'Exhaust duct temperature', 'N', 'Thermocouple', '°C', 'I/O', 'Lint and oil fires'],
      ['Stenter', 'FLAME', 'Flame inside chambers / duct', 'N', 'UV/IR', 'alarm', 'I/O', 'Fire'],
      ['Operator side', 'WBGT', 'Heat stress', 'N', 'WBGT', '°C', 'LoRa', 'Heat stress'],
    ]],
  ]),

  industry('chemical', 'Chemical', 'CH', [
    ['Reactor hall', [
      ['Reactor', 'TMP', 'Reactor and jacket temperature', 'E', 'PT100', '°C', 'DCS', 'Runaway reaction'],
      ['Reactor', 'PRS', 'Reactor pressure', 'E', 'Pressure transmitter', 'bar', 'DCS', 'Over-pressure'],
      ['Reactor', 'LVL', 'Level or weight', 'E', 'Radar / load cells', '%, kg', 'DCS', 'Overfill'],
      ['Reactor', 'RUN AMP', 'Agitator running, current', 'E', 'VFD', 'A', 'DCS', 'Agitator failure causes runaway'],
      ['Reactor', 'FLOW', 'Feed and cooling water flow', 'E', 'Flow meters', 'm³/h', 'DCS', 'Cooling loss'],
      ['Reactor', 'SIS', 'Safety system trip', 'E', 'SIS', 'event', 'DCS', 'Every trip reviewed'],
      ['Reactor', 'FLT', 'Rupture disc burst', 'S', 'Burst indicator', 'event', 'DCS', 'Release'],
      ['Operator level', 'LEL', 'Flammable vapour', 'N', 'Catalytic / IR, certified', '%LEL', 'I/O', 'Explosion'],
      ['Operator level', 'TOX', 'Toxic gas specific to the process (NH₃, Cl₂, H₂S…)', 'N', 'Electrochemical', 'ppm', 'I/O', 'Exposure'],
      ['Charging point', 'EYE', 'Eyewash and shower used', 'N', 'Flow switch', 'on/off', 'LoRa', 'Splash'],
    ]],
    ['Distillation', [
      ['Column', 'TMP PRS FLOW', 'Temperatures, pressure, reflux', 'E', 'Transmitters', '°C, bar', 'DCS', 'Process upset'],
    ]],
    ['Pumps / pipe racks', [
      ['Pump', 'RUN PRS', 'Running, discharge pressure', 'E', 'MCC / transmitter', 'bar', 'DCS', 'Process'],
      ['Pump', 'LVL', 'Seal pot level', 'S', 'Level switch', 'ok/low', 'DCS', 'Seal leak'],
      ['Pump', 'VIBN', 'Vibration', 'N', 'Wireless accelerometer', 'mm/s', 'LoRa', 'Seal failure and release'],
      ['Near seals', 'LEL TOX', 'Gas at pump seals', 'N', 'Certified gas sensor', '%LEL, ppm', 'I/O', 'Leak'],
    ]],
    ['Tank farm', [
      ['Tank', 'LVL', 'Level', 'E', 'Radar', '%', 'DCS', 'Overfill'],
      ['Tank', 'TMP', 'Temperature', 'E', 'PT100', '°C', 'DCS', 'Heating, fire'],
      ['Tank', 'LVL', 'Independent high-level switch', 'S', 'Level switch', 'ok/high', 'DCS', 'Overfill protection'],
      ['Bund', 'LEAK', 'Liquid in bund', 'N', 'Bund level switch', 'wet/dry', 'I/O', 'Leak'],
      ['Bund', 'LEL TOX', 'Vapour at bund', 'N', 'Certified gas sensor', '%LEL, ppm', 'I/O', 'Release'],
    ]],
    ['Solvent store', [
      ['Room', 'LEL', 'Flammable vapour', 'N', 'Certified gas sensor', '%LEL', 'I/O', 'Explosion'],
      ['Room', 'VOC', 'Solvent vapour', 'N', 'PID', 'ppm', 'I/O', 'Exposure'],
      ['Room', 'RUN', 'Ventilation fan', 'E', 'MCC', 'on/off', 'MCC', 'Vapour build-up'],
      ['Floor', 'LEAK', 'Spill', 'N', 'Leak cable', 'wet/dry', 'I/O', 'Spill'],
    ]],
    ['Filling / drumming', [
      ['Filler', 'LVL', 'Fill weight', 'E', 'Load cell', 'kg', 'PLC', 'Overfill'],
      ['Filler', 'EARTH', 'Drum / tanker earthed', 'N', 'Static earthing monitor', 'ok/not ok', 'I/O', 'Static ignition'],
      ['Station', 'VOC', 'Vapour at operator', 'N', 'PID', 'ppm', 'I/O', 'Exposure'],
      ['Station', 'EYE', 'Eyewash used', 'N', 'Flow switch', 'on/off', 'LoRa', 'Splash'],
    ]],
    ['Scrubber', [
      ['Scrubber', 'RUN', 'Fan and recirculation pump', 'E', 'MCC', 'on/off', 'MCC', 'Emissions'],
      ['Scrubber', 'PH', 'Scrubbing liquid pH', 'S', 'pH probe', 'pH', 'DCS', 'Scrubber failing'],
      ['Stack', 'SO2 NO2', 'Stack gas (if the permit requires it)', 'N', 'Stack analyzer (CEMS)', 'ppm, mg/m³', 'I/O', 'Emission limits'],
    ]],
    ['Nitrogen area', [
      ['Supply', 'PRS', 'Nitrogen supply pressure', 'E', 'Pressure transmitter', 'bar', 'DCS', 'Process'],
      ['Low level', 'O2', 'Oxygen', 'N', 'Electrochemical', '% vol', 'LoRa', 'Asphyxiation'],
    ]],
    ['Laboratory', [
      ['Fume hood', 'AIRF', 'Face velocity', 'N', 'Air velocity sensor', 'm/s', 'LoRa', 'Exposure'],
    ]],
    ['Drum warehouse', [
      ['Aisles', 'PROX', 'Forklift near person', 'N', 'UWB tags', 'm', 'Gateway', 'Collisions'],
    ]],
  ]),

  industry('fertilizer', 'Fertilizer', 'FZ', [
    ['Ammonia synthesis', [
      ['Loop and converter', 'TMP PRS FLOW', 'Process values (high pressure)', 'E', 'Transmitters', '°C, bar', 'DCS', 'Release, process upset'],
      ['Synthesis gas compressor', 'VIB', 'Shaft vibration', 'E', 'Machine protection system', 'µm', 'DCS', 'Failure and release'],
      ['Plant', 'SIS', 'Safety system trips', 'E', 'SIS', 'event', 'DCS', 'Every trip reviewed'],
      ['Plant', 'GASP', 'Fixed NH₃ detectors', 'E', 'Gas panel', 'ppm', 'Panel', 'Connect first: no new hardware'],
      ['Work positions', 'NH3', 'Ammonia where people work', 'N', 'Electrochemical', 'ppm', 'I/O', 'Exposure'],
    ]],
    ['Ammonia storage', [
      ['Tank / sphere', 'LVL PRS TMP', 'Level, pressure, temperature', 'E', 'Transmitters', '%, bar, °C', 'DCS', 'Release'],
      ['Refrigeration', 'RUN', 'Refrigeration compressors', 'E', 'MCC', 'on/off', 'DCS', 'Pressure rises if they stop'],
      ['Perimeter', 'NH3', 'Ammonia, high range', 'N', 'Electrochemical', 'ppm (0–1000)', 'I/O', 'Large release'],
      ['Loading bay', 'EYE', 'Safety shower used', 'N', 'Flow switch', 'on/off', 'LoRa', 'Ammonia burns'],
      ['Site', 'WIND', 'Wind speed and direction', 'N', 'Weather station', 'm/s, °', 'LoRa', 'Safe muster point'],
    ]],
    ['Urea and prilling', [
      ['Urea synthesis', 'TMP PRS FLOW', 'Process values', 'E', 'Transmitters', '°C, bar', 'DCS', 'Process upset'],
      ['Prilling tower', 'TMP', 'Air and prill temperature', 'E', 'Thermocouple', '°C', 'DCS', 'Process'],
      ['Platforms', 'NH3', 'Ammonia', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Exposure'],
      ['Tower top', 'PM10', 'Urea dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Exposure'],
      ['Tower top', 'WBGT', 'Heat stress', 'N', 'WBGT', '°C', 'LoRa', 'Heat stress'],
    ]],
    ['Granulation (NPK)', [
      ['Granulator drum', 'RUN AMP', 'Running, motor current', 'E', 'VFD', 'A', 'DCS', 'Jams'],
      ['Dryer', 'TMP', 'Inlet and outlet temperature', 'E', 'Thermocouple', '°C', 'DCS', 'Dryer fire'],
      ['Dryer burner', 'FLT', 'Burner status', 'E', 'Burner controller', 'code', 'DCS', 'Fire'],
      ['Dryer exhaust', 'CO', 'CO in exhaust', 'N', 'Electrochemical', 'ppm', 'I/O', 'Smouldering, fire'],
      ['Hall', 'PM10', 'Dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Exposure'],
    ]],
    ['Acid plants', [
      ['Nitric acid (if present)', 'TMP PRS', 'Process values', 'E', 'Transmitters', '°C, bar', 'DCS', 'Process'],
      ['Nitric acid work positions', 'NO2', 'Nitrogen dioxide', 'N', 'Electrochemical', 'ppm', 'I/O', 'Exposure'],
      ['Sulfuric / phosphoric acid', 'TMP PRS FLOW', 'Process values', 'E', 'Transmitters', '°C, bar', 'DCS', 'Process'],
      ['Sulfuric acid work positions', 'SO2', 'Sulfur dioxide', 'N', 'Electrochemical', 'ppm', 'I/O', 'Exposure'],
      ['Acid stations', 'EYE', 'Eyewash and shower used', 'N', 'Flow switch', 'on/off', 'LoRa', 'Acid burns'],
    ]],
    ['Conveyors / elevators', [
      ['Conveyor', 'RUN SPD', 'Running, belt speed', 'E', 'MCC / speed switch', 'on/off, m/s', 'PLC', 'Guard rules'],
      ['Conveyor', 'PULL', 'Pull-cord pulled (often only wired to the MCC)', 'S', 'Pull-cord switch', 'pulled', 'PLC', 'Entanglement'],
      ['Conveyor', 'FLT', 'Belt misalignment', 'S', 'Belt sway switch', 'ok/fault', 'PLC', 'Fire, spillage'],
      ['Head pulley', 'BTMP', 'Bearing temperature', 'N', 'Wireless sensor', '°C', 'LoRa', 'Fire'],
      ['Transfer points', 'PM10', 'Dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Exposure'],
    ]],
    ['Bagging', [
      ['Bagging machine', 'RUN LVL', 'Running, bag weight, count', 'E', 'Machine controller', 'kg, count', 'PLC', 'Process'],
      ['Bagging machine', 'GUARD', 'Guard interlocks', 'E', 'Safety switch', 'open/closed', 'PLC', 'Guard open while running'],
      ['Hall', 'PM10', 'Dust', 'N', 'Laser particle', 'mg/m³', 'LoRa', 'Exposure'],
    ]],
    ['Bulk warehouse', [
      ['Piles', 'PTMP', 'Pile temperature', 'N', 'Probe thermometers', '°C', 'LoRa', 'Self-heating, decomposition'],
      ['Air', 'NO2', 'Brown fumes from decomposition', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Decomposition early warning'],
      ['Aisles', 'PROX', 'Forklift / loader near person', 'N', 'UWB tags', 'm', 'Gateway', 'Collisions'],
    ]],
    ['Cooling water', [
      ['Dosing', 'CL2', 'Chlorine', 'N', 'Electrochemical', 'ppm', 'LoRa', 'Chlorine leak'],
    ]],
  ]),
];

export const allPoints = (ind: Industry) => ind.areas.flatMap((a) => a.points);

/* ---------- rules that combine existing and new data ---------- */
export interface CombinedRule { name: string; existing: string[]; added: string[]; camera: string; event: string }
const R = (name: string, existing: string, added: string, camera: string, event: string): CombinedRule =>
  ({ name, existing: existing ? existing.split(' ') : [], added: added ? added.split(' ') : [], camera, event });
export const RULES: CombinedRule[] = [
  R('Guard open while running', 'RUN GUARD', '', 'Person at the machine', 'High'),
  R('Lid opened under pressure (dyeing)', 'PRS', 'DOOR', '—', 'High'),
  R('Maintenance without lockout', 'RUN', 'LOTO', 'Person inside the guard', 'High, unless a valid permit exists'),
  R('Gas over limit with people present', 'GASP', 'NH3 H2S CL2 CO LEL NO2 SO2 TOX WIND', 'People in the zone', 'High, safe muster point chosen from wind'),
  R('Fire precursor (stenter, carding, dryer)', 'TMP RUN', 'DTMP SPARK FLAME BTMP CO', '—', 'High'),
  R('Confined space entry', '', 'O2 H2S', 'Person entering the pit', 'High'),
  R('Chemical splash', '', 'EYE', 'Person at the station', 'Incident draft'),
  R('Static ignition risk', 'LVL', 'EARTH', '—', 'High'),
  R('Noise exposure', 'RUN', 'DBA', 'Hearing protection (when the PPE model supports it)', 'Watch'),
  R('Dust exposure', 'RUN', 'PM10', 'Mask detection', 'Watch'),
  R('Process upset near people', 'SIS TMP PRS', 'LEL TOX', 'People in the area', 'High'),
  R('Conveyor emergency', 'RUN', 'PULL', 'Person at the conveyor', 'Incident draft'),
];
export const rulesFor = (codes: string[]) => RULES.filter((r) => codes.some((c) => r.existing.includes(c) || r.added.includes(c)));

