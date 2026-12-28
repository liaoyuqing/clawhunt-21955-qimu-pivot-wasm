/* tslint:disable */
/* eslint-disable */
/**
* @returns {string}
*/
export function contract_version(): string;
/**
* @param {string} dims_json
*/
export function load_dims(dims_json: string): void;
/**
* @param {Uint8Array} bytes
* @returns {number}
*/
export function load_csv(bytes: Uint8Array): number;
/**
* @param {string} query_json
* @returns {string}
*/
export function query(query_json: string): string;
/**
* @param {Uint8Array} bytes
* @param {Function} on_row
*/
export function scan_rows_csv(bytes: Uint8Array, on_row: Function): void;
/**
*/
export function reset(): void;
