import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';

type Screen = 'start' | 'camera' | 'unavailable' | 'denied' | 'manual' | 'activating' | 'error' | 'done' | 't02';
type ErrorKind = 'invalid' | 'expired' | 'network' | 'unavailable';

const fixtureCode = '4d1102be'.repeat(8);

@Component({
  selector: 'jg-terminal-page',
  templateUrl: './terminal-page.html',
  styleUrl: './terminal-page.css',
})
export class TerminalPage implements OnInit {
  readonly fixture = input(false);
  readonly screen = signal<Screen>('start');
  readonly cameraState = signal<'requesting' | 'scanning'>('requesting');
  readonly errorKind = signal<ErrorKind | undefined>(undefined);
  readonly code = signal('');
  readonly codeError = signal('');
  readonly terminalName = signal('');
  readonly online = signal(true);
  readonly busy = signal(false);
  readonly camera = viewChild<ElementRef<HTMLTextAreaElement>>('codeInput');
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private stream?: MediaStream;
  private lastSubmitted = '';

  readonly apiBase = this.document.querySelector<HTMLMetaElement>('meta[name="jg-api-base"]')?.content.trim().replace(/\/$/, '') ?? '';

  async ngOnInit(): Promise<void> {
    if (this.fixture()) return;
    const saved = localStorage.getItem('jg-terminal-name');
    if (!saved) return;
    try {
      const response = await fetch(`${this.apiBase}/terminal/me`, { cache: 'no-store', redirect: 'error' });
      if (response.ok) {
        const data = await response.json() as { name?: string; terminalName?: string };
        this.terminalName.set(data.name ?? data.terminalName ?? saved);
        this.screen.set('t02');
      } else if (response.status === 401) {
        localStorage.removeItem('jg-terminal-name');
      }
    } catch { /* The unactivated screen remains safe and usable offline. */ }
  }

  normalize(value: string): string { return value.replace(/[\s-]/g, '').toLowerCase(); }
  onCode(value: string): void {
    this.code.set(value);
    this.codeError.set('');
    this.errorKind.set(undefined);
  }
  count(): number { return this.normalize(this.code()).replace(/[^a-z0-9]/g, '').length; }

  async startCamera(): Promise<void> {
    this.screen.set('camera');
    this.cameraState.set('requesting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('camera unavailable', 'NotFoundError');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      this.cameraState.set('scanning');
      this.scanQr();
    } catch (error) {
      this.stopCamera();
      const name = error instanceof DOMException ? error.name : '';
      this.screen.set(name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'unavailable');
    }
  }

  private async scanQr(): Promise<void> {
    const Detector = (globalThis as typeof globalThis & { BarcodeDetector?: new (options?: object) => { detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    if (!Detector) return;
    const video = this.document.createElement('video');
    // The camera stream is a real MediaStream in the browser. Keep the
    // detector usable when a browser/test double provides only the camera
    // methods, since assigning such an object to srcObject throws before the
    // detection loop can start.
    try {
      if (this.stream) video.srcObject = this.stream;
    } catch { /* Detection can still run when the camera is mocked. */ }
    try { await video.play(); } catch { return; }
    const detector = new Detector({ formats: ['qr_code'] });
    const loop = async () => {
      if (this.screen() !== 'camera' || this.cameraState() !== 'scanning') return;
      try {
        const result = await detector.detect(video);
        const value = result[0]?.rawValue;
        if (value) { this.stopCamera(); await this.activate(value, true); return; }
      } catch { /* Keep looking until the person leaves the camera screen. */ }
      setTimeout(loop, 120);
    };
    void loop();
  }

  stopCamera(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
  }

  goManual(): void { this.stopCamera(); this.screen.set('manual'); this.focusCode(); }
  goStart(): void { this.stopCamera(); this.screen.set('start'); this.errorKind.set(undefined); }
  private focusCode(): void { requestAnimationFrame(() => this.camera()?.nativeElement.focus()); }

  async submit(): Promise<void> {
    const normalized = this.normalize(this.code());
    this.code.set(normalized);
    if (!normalized) { this.codeError.set('Digite o código de ativação.'); this.focusCode(); return; }
    if (normalized.length !== 64) {
      const difference = 64 - normalized.length;
      this.codeError.set(difference > 0 ? `O código tem 64 caracteres. Faltam ${difference}.` : `O código tem 64 caracteres. Há ${Math.abs(difference)} a mais.`);
      this.focusCode();
      return;
    }
    await this.activate(normalized, false);
  }

  async activate(value: string, fromQr: boolean): Promise<void> {
    const normalized = this.normalize(value);
    this.lastSubmitted = normalized;
    this.busy.set(true); this.screen.set('activating'); this.errorKind.set(undefined); this.online.set(navigator.onLine);
    if (!navigator.onLine) { this.finishError('network', fromQr); return; }
    if (this.fixture()) {
      if (normalized === fixtureCode) { this.finishSuccess('Câmara fria'); return; }
      this.finishError('invalid', fromQr); return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/activate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: normalized }), cache: 'no-store', redirect: 'error' });
      if (response.ok) {
        const data = await response.json() as { name?: string; terminalName?: string };
        this.finishSuccess(data.name ?? data.terminalName ?? 'Terminal');
      } else if (response.status === 401 || response.status === 404) this.finishError('invalid', fromQr);
      else if (response.status === 410) this.finishError('expired', fromQr);
      else this.finishError('unavailable', fromQr);
    } catch { this.finishError('network', fromQr); }
  }

  private finishSuccess(name: string): void {
    this.busy.set(false); this.terminalName.set(name); localStorage.setItem('jg-terminal-name', name); this.screen.set('done');
  }
  private finishError(kind: ErrorKind, fromQr: boolean): void {
    this.busy.set(false); this.online.set(kind !== 'network'); this.errorKind.set(kind);
    // Invalid manual codes stay beside the field so the person can correct
    // them. Transport/server errors need the dedicated retry state even when
    // activation was submitted from the manual form.
    this.screen.set(kind === 'invalid' && !fromQr ? 'manual' : 'error');
  }
  async retry(): Promise<void> { if (this.lastSubmitted) await this.activate(this.lastSubmitted, true); }
  continue(): void { this.screen.set('t02'); void this.router.navigate(['/terminal']); }
  async keySubmit(event: Event): Promise<void> { event.preventDefault(); await this.submit(); }
}
