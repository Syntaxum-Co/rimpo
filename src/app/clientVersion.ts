import { version } from '../../package.json';

export const clientVersion = version.replace(/^(\d+\.\d+)\.0$/, '$1');
