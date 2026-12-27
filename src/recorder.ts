export class FilmExporter {
  private recorder: MediaRecorder | null = null;
  private videoStream: MediaStream | null = null;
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
    this.videoStream = videoStream;
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => tracks.push(t));
    }
    const stream = new MediaStream(tracks);

    // Prefer high-efficiency VP9 on Chromium/Firefox, and native H.264 MP4 on Safari
    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    try {
      this.chunks = [];
      this.recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 14_000_000 } : { videoBitsPerSecond: 14_000_000 }
      );
      this.recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };
      this.recorder.onstop = () => {
        this.videoStream?.getTracks().forEach((t) => t.stop());
        this.videoStream = null;
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NOEL-Christmas-Cinema-1080p.${ext}`;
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
      this.videoStream?.getTracks().forEach((t) => t.stop());
      this.videoStream = null;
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
      this.videoStream?.getTracks().forEach((t) => t.stop());
      this.videoStream = null;
      this.active = false;
    }
    this.recorder = null;
  }
}
