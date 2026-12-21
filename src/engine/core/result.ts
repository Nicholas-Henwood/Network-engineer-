/**
 * Every engine operation returns a Result. Failures carry a reason code, never an
 * English sentence: the UI, hints and debriefs turn codes into words through i18n.
 */
export type ReasonCode =
  | 'unknown-device'
  | 'unknown-port'
  | 'unknown-cable'
  | 'unknown-rack'
  | 'unknown-model'
  | 'unknown-label'
  | 'u-out-of-range'
  | 'u-occupied'
  | 'rails-missing'
  | 'rails-wrong-size'
  | 'rails-not-needed'
  | 'device-not-stored'
  | 'device-not-mounted'
  | 'device-not-powered'
  | 'cables-attached'
  | 'port-occupied'
  | 'port-empty'
  | 'connector-mismatch'
  | 'cable-too-short'
  | 'cable-end-busy'
  | 'cable-not-loose'
  | 'not-a-panel-port'
  | 'no-permanent-link'
  | 'not-a-host'
  | 'no-ip-address'
  | 'same-port'
  | 'no-facility'
  | 'unknown-optic'
  | 'no-optic'
  | 'not-a-cage'
  | 'cage-occupied'
  | 'not-fibre'
  | 'fibre-in-use'
  | 'psu-works'
  | 'cord-attached'
  | 'not-a-switch'
  | 'bad-vlan'
  | 'unknown-vlan'
  | 'default-vlan'
  | 'bad-group'
  | 'bad-priority'
  | 'bad-address'
  | 'address-in-use'
  | 'weak-secret'
  | 'no-keys'
  | 'no-user';

export type Ok<T> = { ok: true; value: T };
export type Err = {
  ok: false;
  reason: ReasonCode;
  detail?: Readonly<Record<string, string | number>>;
};
export type Result<T = undefined> = Ok<T> | Err;

export function ok(): Ok<undefined>;
export function ok<T>(value: T): Ok<T>;
export function ok<T>(value?: T): Ok<T | undefined> {
  return { ok: true, value };
}

export function err(reason: ReasonCode, detail?: Record<string, string | number>): Err {
  return detail === undefined ? { ok: false, reason } : { ok: false, reason, detail };
}
