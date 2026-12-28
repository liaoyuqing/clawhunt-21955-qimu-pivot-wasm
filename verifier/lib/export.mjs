// Reference CSV exporter: reads a report JSON from stdin, writes CSV to stdout.
import fs from 'node:fs';
import { reportToCsv } from '../../workspace/web/src/engine/rules.js';

const report = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(reportToCsv(report));
