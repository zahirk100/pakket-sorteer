import type { Parcel, Route } from './sort';

export type ScanRow = {
  id: number; code: string; postcode: string; route: string | null; vak: string;
  status: 'ok' | 'unknown' | 'noroute'; manual: boolean; scanned_by: string; device: string; created_at: string;
};
export type Me = { name: string; role: 'helper' | 'admin'; device: string };
export type StateResp = {
  settings: { routes: Route[]; rules: string; current_day: string; version: number };
  manifest: Parcel[]; scans: ScanRow[]; me: Me;
};
