import type { AudioStore } from './audio/store';
import type { Config } from './config';
import type { Db } from './db';
import type { Providers } from './providers/registry';

export interface Deps {
  config: Config;
  db: Db;
  providers: Providers;
  audio: AudioStore;
}
