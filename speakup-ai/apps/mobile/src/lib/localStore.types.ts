/** A solo recording made while the server could not be reached. */
export interface PendingRecording {
  id: string;
  /** Learner it belongs to; another learner on this device must not send it. */
  owner: string;
  createdAt: string;
  mode: 'THINK' | 'SPEECH';
  subjectKey: string;
  prompt: string;
  targetSeconds: number;
  lessonDay?: number;
  activity?: string;
  gapMs: number;
  mime: string;
  clientTranscript?: string;
}

/** What the voice modules hand over: a file on a phone, a blob in a browser. */
export interface AudioClip {
  uri: string;
  mime: string;
  durationMs: number;
}

export interface LocalStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
  addPending(item: PendingRecording, clip: AudioClip): Promise<void>;
  pending(owner: string): Promise<PendingRecording[]>;
  /** The stored recording in the form the uploader takes. */
  pendingClip(item: PendingRecording): Promise<AudioClip | null>;
  removePending(id: string): Promise<void>;
}
