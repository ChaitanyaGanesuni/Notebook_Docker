/** The parts of a phone the app talks to. Storage behaves like the real thing; the microphone and speaker only pretend to make sound. */
export const files = new Map<string, string>();

export const device = {
  permission: { granted: true, canAskAgain: true },
  /** What the microphone meter reads, in dB. */
  metering: -20,
  /** Whether sounds can be played at all. */
  canPlay: true,
  recognizer: { available: false, records: false },
  log: [] as string[],
  reset() {
    files.clear();
    Object.assign(this, { permission: { granted: true, canAskAgain: true }, metering: -20, canPlay: true, recognizer: { available: false, records: false } });
    this.log.length = 0;
    listeners.clear();
    recordings = 0;
  },
};

let recordings = 0;
export const recorder = {
  uri: null as string | null,
  prepareToRecordAsync: async () => void device.log.push('prepare'),
  record: () => void device.log.push('record'),
  pause: () => void device.log.push('pause'),
  stop: async () => {
    device.log.push('stop');
    recorder.uri = `file:///cache/recording-${++recordings}.m4a`;
    files.set(recorder.uri, `sound ${recordings}`);
  },
  getStatus: () => ({ isRecording: true, metering: device.metering, durationMillis: 4200 }),
};

export const expoAudio = {
  AudioQuality: { HIGH: 1 },
  IOSOutputFormat: { MPEG4AAC: 'aac' },
  requestRecordingPermissionsAsync: async () => {
    device.log.push('ask');
    return device.permission;
  },
  setAudioModeAsync: async (m: { allowsRecording: boolean }) => void device.log.push(m.allowsRecording ? 'mic on' : 'mic off'),
  useAudioRecorder: () => recorder,
  createAudioPlayer: () => {
    let tell: (s: object) => void = () => undefined;
    return {
      addListener: (_: string, fn: (s: object) => void) => {
        tell = fn;
        return { remove: () => undefined };
      },
      play: () => {
        if (!device.canPlay) return void setTimeout(() => tell({ error: 'cannot play' }), 1);
        setTimeout(() => tell({ playing: true, duration: 1, currentTime: 0 }), 1);
        setTimeout(() => tell({ playing: false, didJustFinish: true, duration: 1, currentTime: 1 }), 5);
      },
      remove: () => undefined,
    };
  },
};

export const expoSpeech = {
  speak: (_: string, o: { onStart(): void; onDone(): void; onError(): void }) => void setTimeout(() => (device.canPlay ? (o.onStart(), o.onDone()) : o.onError()), 1),
  stop: async () => undefined,
};

const listeners = new Map<string, (e: unknown) => void>();
export const recognise = (event: string, e: unknown = {}) => listeners.get(event)?.(e);
export const speechRecognition = {
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: () => device.recognizer.available,
    supportsRecording: () => device.recognizer.records,
    requestPermissionsAsync: async () => ({ granted: true }),
    addListener: (name: string, fn: (e: unknown) => void) => {
      listeners.set(name, fn);
      return { remove: () => void listeners.delete(name) };
    },
    start: () => void device.log.push('recognise'),
    stop: () => {
      device.log.push('recognised');
      files.set('file:///cache/heard.wav', 'heard');
      recognise('audioend', { uri: 'file:///cache/heard.wav' });
      recognise('end');
    },
    abort: () => void device.log.push('recogniser aborted'),
  },
};

class FakeFile extends Blob {
  readonly uri: string;
  constructor(...parts: ({ uri: string } | string)[]) {
    const uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    super([files.get(uri) ?? '']);
    this.uri = uri;
  }
  get exists() {
    return files.has(this.uri);
  }
  get extension() {
    return /\.\w+$/.exec(this.uri)?.[0] ?? '';
  }
  async copy(to: FakeFile) {
    if (!this.exists) throw new Error('No such file');
    files.set(to.uri, files.get(this.uri)!);
  }
  async write(data: Uint8Array) {
    files.set(this.uri, new TextDecoder().decode(data));
  }
  delete() {
    if (!files.delete(this.uri)) throw new Error('No such file');
  }
}
export const fileSystem = {
  File: FakeFile,
  Directory: class {
    uri: string;
    exists = true;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create() {}
  },
  Paths: { document: 'file:///documents', cache: 'file:///cache' },
};

interface Statement {
  get(...v: unknown[]): unknown;
  all(...v: unknown[]): unknown[];
  run(...v: unknown[]): unknown;
}
/** A real SQLite database in memory, so the app's SQL is what runs. */
export const sqlite = {
  openDatabaseAsync: async () => {
    const { DatabaseSync } = (process as unknown as { getBuiltinModule(n: string): { DatabaseSync: new (path: string) => { exec(s: string): void; prepare(s: string): Statement } } }).getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(':memory:');
    return {
      execAsync: async (sql: string) => db.exec(sql),
      getFirstAsync: async (sql: string, ...v: unknown[]) => db.prepare(sql).get(...v) ?? null,
      getAllAsync: async (sql: string, ...v: unknown[]) => db.prepare(sql).all(...v),
      runAsync: async (sql: string, ...v: unknown[]) => db.prepare(sql).run(...v),
    };
  },
};

const secrets = new Map<string, string>();
export const secureStore = {
  getItemAsync: async (k: string) => secrets.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void secrets.set(k, v),
  deleteItemAsync: async (k: string) => void secrets.delete(k),
};
