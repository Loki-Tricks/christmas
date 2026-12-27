export class FilmExporter {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private active = false;

  public isExporting(): boolean {
    return this.active;
  }

  public start(canvas: HTMLCanvasElement, audioStream: MediaStream | null, onDone?: () => void): boolean {
    if (this.active) return false;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      return false;
    }

    const videoStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => tracks.push(t));
    }
    const stream = new MediaStream(tracks);

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4'
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    try {
      this.chunks = [];
      this.recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 12_000_000 } : { videoBitsPerSecond: 12_000_000 }
      );
      this.recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };
      this.recorder.onstop = () => {
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NOEL-Christmas-Cinema-16x9.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        this.chunks = [];
        this.active = false;
        onDone?.();
      };

      this.recorder.start(250);
      this.active = true;
      return true;
    } catch {
      this.active = false;
      this.recorder = null;
      return false;
    }
  }

  public stop(): void {
    if (!this.active || !this.recorder) return;
    try {
      this.recorder.stop();
    } catch {
      this.active = false;
    }
    this.recorder = null;
  }
}
