import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, OnDestroy, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Icon } from './ui';

export type BarcodeScannerMode = 'camera' | 'manual' | 'unavailable' | 'denied';
export type BarcodeScannerCameraState = 'requesting' | 'scanning';

const CAMERA_FORMATS = ['qr_code', 'ean_8', 'ean_13', 'upc_a', 'itf', 'code_128'] as const;

@Component({
  selector: 'jg-barcode-scanner',
  imports: [Icon],
  templateUrl: './barcode-scanner.html',
  styleUrl: './barcode-scanner.css',
})
export class BarcodeScanner implements OnDestroy {
  readonly mode = input.required<BarcodeScannerMode>();
  readonly submitLabel = input('Enviar código');
  readonly codeRead = output<string>();
  readonly modeChange = output<BarcodeScannerMode>();
  readonly cameraStateChange = output<BarcodeScannerCameraState>();
  readonly cameraState = signal<BarcodeScannerCameraState>('requesting');
  readonly code = signal('');
  readonly input = viewChild<ElementRef<HTMLTextAreaElement>>('codeInput');

  private readonly document = inject(DOCUMENT);
  private stream?: MediaStream;
  private scanTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      if (this.mode() === 'camera') void this.startCamera();
      else this.stopCamera();
      if (this.mode() === 'manual') requestAnimationFrame(() => this.input()?.nativeElement.focus());
    });
  }

  ngOnDestroy(): void { this.stopCamera(); }

  onCode(value: string): void { this.code.set(value); }
  submit(): void {
    const value = this.code();
    if (value.trim()) this.codeRead.emit(value);
  }
  requestManual(): void { this.stopCamera(); this.modeChange.emit('manual'); }
  requestCamera(): void { this.modeChange.emit('camera'); }
  goBack(): void { this.stopCamera(); this.modeChange.emit('manual'); }

  private async startCamera(): Promise<void> {
    this.stopCamera();
    this.cameraState.set('requesting');
    this.cameraStateChange.emit('requesting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('camera unavailable', 'NotFoundError');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (this.mode() !== 'camera') return;
      this.cameraState.set('scanning');
      this.cameraStateChange.emit('scanning');
      void this.scan();
    } catch (error) {
      this.stopCamera();
      const name = error instanceof DOMException ? error.name : '';
      this.modeChange.emit(name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'unavailable');
    }
  }

  private async scan(): Promise<void> {
    const Detector = (globalThis as typeof globalThis & {
      BarcodeDetector?: new (options?: { formats?: readonly string[] }) => { detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>> };
    }).BarcodeDetector;
    if (!Detector || this.mode() !== 'camera') return;
    const video = this.document.createElement('video');
    try { if (this.stream) video.srcObject = this.stream; } catch { /* Test doubles may not be MediaStreams. */ }
    try { await video.play(); } catch { return; }
    const detector = new Detector({ formats: CAMERA_FORMATS });
    try {
      const result = await detector.detect(video);
      const value = result[0]?.rawValue;
      if (value && this.mode() === 'camera') {
        this.stopCamera();
        this.codeRead.emit(value);
        return;
      }
    } catch { /* Keep scanning while the camera remains open. */ }
    if (this.mode() === 'camera') this.scanTimer = setTimeout(() => void this.scan(), 120);
  }

  private stopCamera(): void {
    if (this.scanTimer) clearTimeout(this.scanTimer);
    this.scanTimer = undefined;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
  }
}
