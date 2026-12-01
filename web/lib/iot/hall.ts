/* Data points placed in the Spatial view's hall model (a plastics plant: intake silos, blow-molders, presses, Tank B,
   compressors, packing, conveyor, dock). Positions are in the model's metres, x east and z south, y up.
   Each point uses a code from the catalogues in ./sensor-map, which supply the sensor details. */
import type { PointStatus } from './sensor-map';

export interface HallSensor {
  tag: string; zone: string; machine: string; code: string; data: string; status: PointStatus; via: string; use: string;
  pos: [number, number, number];
}

const H = (tag: string, zone: string, machine: string, code: string, data: string, status: PointStatus, via: string, use: string, pos: [number, number, number]): HallSensor =>
  ({ tag, zone, machine, code, data, status, via, use, pos });

export const HALL_SENSORS: HallSensor[] = [
  H('PL-INT-S02-LVL', 'Zone 1 · Intake', 'Silo 2', 'LVL', 'Resin silo level', 'existing', 'PLC', 'Overfill, people on the silo roof', [-24, 7.4, -15.5]),
  H('PL-INT-HALL-PM10', 'Zone 1 · Intake', 'Intake hall', 'PM10', 'Resin dust', 'new', 'LoRa', 'Dust exposure, dust explosion risk', [-21.4, 2.4, -11.6]),
  H('PL-MLD-M02-TMP', 'Line 2 · Molders', 'Molder 2', 'TMP', 'Barrel and mould temperature', 'existing', 'PLC', 'Hot surfaces during maintenance', [-3, 3.6, -15.2]),
  H('PL-MLD-M02-GUARD', 'Line 2 · Molders', 'Molder 2', 'GUARD', 'Guard door interlock', 'existing', 'PLC', 'Guard open while running', [-4.2, 2.6, -13]),
  H('PL-MLD-M02-LOTO', 'Line 2 · Molders', 'Molder 2', 'LOTO', 'Lockout applied', 'new', 'I/O', 'Person inside the guard without lockout', [-1.4, 2.0, -13.4]),
  H('PL-MLD-HALL-DBA', 'Line 2 · Molders', 'Molding hall', 'DBA', 'Noise', 'new', 'LoRa', 'Hearing', [1, 3.2, -10.8]),
  H('PL-MLD-HALL-WBGT', 'Line 2 · Molders', 'Molding hall', 'WBGT', 'Heat stress (HeatShield pilot)', 'new', 'LoRa', 'Heat stress', [9, 2.2, -10.8]),
  H('PL-TKB-T01-LVL', 'Tank B', 'Tank B', 'LVL', 'Tank level', 'existing', 'PLC', 'Overfill', [24, 7.6, -14]),
  H('PL-TKB-T01-TMP', 'Tank B', 'Tank B', 'TMP', 'Tank temperature', 'existing', 'PLC', 'Heating, fire', [20.6, 3.6, -14]),
  H('PL-TKB-BUND-LEAK', 'Tank B', 'Bund', 'LEAK', 'Liquid in bund', 'new', 'I/O', 'Leak', [24, 1.2, -9.4]),
  H('PL-TKB-BUND-VOC', 'Tank B', 'Bund', 'VOC', 'Vapour at the bund', 'new', 'I/O', 'Exposure, release', [28.6, 1.8, -10.2]),
  H('PL-PRS-P03-RUN', 'Press 3', 'Press 3', 'RUN', 'Press running', 'existing', 'PLC', 'Turns on the danger zone rules', [-8, 6.0, -1]),
  H('PL-PRS-P03-GUARD', 'Press 3', 'Press 3', 'GUARD', 'Light curtain state', 'existing', 'PLC', 'Hand in the press while it runs', [-6.6, 2.4, 0.5]),
  H('PL-PRS-P03-ESTOP', 'Press 3', 'Press 3', 'ESTOP', 'Emergency stop pressed', 'existing', 'PLC', 'Every press is a possible near-miss', [-9.8, 1.6, 0.6]),
  H('PL-PRS-P03-LOTO', 'Press 3', 'Press 3', 'LOTO', 'Lockout applied', 'new', 'I/O', 'Maintenance without lockout', [-6.2, 1.4, -2]),
  H('PL-PCK-HALL-WBGT', 'Zone 4 · Packing', 'Station 4B', 'WBGT', 'Heat stress (HeatShield pilot)', 'new', 'LoRa', 'Heat stress', [8, 2.4, 1.8]),
  H('PL-CMP-C01-PRS', 'Compressor', 'Compressor 1', 'PRS', 'Discharge pressure, temperature', 'existing', 'Modbus', 'Faults, over-pressure', [20.5, 3.0, -1.2]),
  H('PL-CMP-C02-VIBN', 'Compressor', 'Compressor 2', 'VIBN', 'Vibration', 'new', 'LoRa', 'Failure before it happens', [27, 3.0, -1.2]),
  H('PL-CMP-ROOM-DBA', 'Compressor', 'Compressor room', 'DBA', 'Room noise', 'new', 'LoRa', 'Hearing', [23.6, 3.2, -4.4]),
  H('PL-CNV-B01-RUN', 'Zone 7 · Conveyor', 'Conveyor 1', 'RUN', 'Running, belt speed', 'existing', 'PLC', 'Guard rules', [-4, 2.0, 12.3]),
  H('PL-CNV-B01-PULL', 'Zone 7 · Conveyor', 'Conveyor 1', 'PULL', 'Pull-cord pulled', 'sometimes', 'I/O', 'Entanglement', [-20, 1.7, 12.2]),
  H('PL-CNV-B01-BTMP', 'Zone 7 · Conveyor', 'Head pulley', 'BTMP', 'Bearing temperature', 'new', 'LoRa', 'Friction fire', [-29.6, 1.7, 13]),
  H('PL-DCK-UWB-PROX', 'Dock 1', 'Dock', 'PROX', 'Forklift near person', 'new', 'Gateway', 'Collisions', [16, 4.8, 19.2]),
  H('PL-DCK-HALL-CO', 'Dock 1', 'Dock', 'CO', 'CO from forklift exhaust', 'new', 'LoRa', 'Poisoning', [26, 2.6, 18.8]),
  H('PL-SITE-FIRE-Z3', 'Hall', 'Fire panel zone 3', 'FIREP', 'Fire alarm zone', 'existing', 'Panel', 'Fire events', [0, 6.6, -6.8]),
];
