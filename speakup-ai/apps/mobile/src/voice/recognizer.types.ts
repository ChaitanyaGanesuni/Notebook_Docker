export interface RecognizerCallbacks {
  onCaption(text: string): void;
  onLevel(db: number): void;
  /** The service stopped by itself and will deliver nothing more. */
  onFailure(): void;
}
export interface Recognizer {
  /** True when it also captured the audio, so no other recorder may run beside it. */
  records: boolean;
  stop(): Promise<{ uri: string | null; transcript: string }>;
  abort(): void;
}
