import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, HostListener, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { fixtures } from './fixtures';

type Screen = 'start' | 'camera' | 'unavailable' | 'denied' | 'manual' | 'activating' | 'error' | 'done' | 't02' | 't03';
type ErrorKind = 'invalid' | 'expired' | 'network' | 'unavailable';
type T02State = 'loading' | 'ready' | 'error' | 'empty';
type Employee = { id: string | number; displayName?: string; name?: string; active?: boolean; roles?: readonly string[]; hasPin: boolean };
type T03Message = 'denied' | 'unavailable' | 'network';

const terminalOperation = {
  id: '7b1e2c90-4a6d-4f3b-9c1e-2d5a8f0b3c47',
  name: 'Conferência de acesso',
  description: 'Verificação de teste do terminal (Módulo 1).',
};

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
  readonly t02State = signal<T02State>('loading');
  readonly employees = signal<readonly Employee[]>([]);
  readonly employeeQuery = signal('');
  readonly selectedEmployee = signal<Employee | undefined>(undefined);
  readonly pinNotice = signal<Employee | undefined>(undefined);
  readonly t03Employee = signal<Employee | undefined>(undefined);
  readonly t03Operation = terminalOperation;
  readonly pin = signal('');
  readonly t03Message = signal<T03Message | undefined>(undefined);
  readonly t03Success = signal(false);
  readonly t03Confirming = signal(false);
  readonly camera = viewChild<ElementRef<HTMLTextAreaElement>>('codeInput');
  private readonly document = inject(DOCUMENT);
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
        await this.openT02();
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
  async continue(): Promise<void> { await this.openT02(); }
  async openT02(): Promise<void> {
    this.screen.set('t02'); this.t02State.set('loading'); this.employeeQuery.set('');
    this.selectedEmployee.set(undefined); this.pinNotice.set(undefined);
    if (this.fixture()) {
      this.employees.set(fixtures.employees);
      this.t02State.set(this.eligibleEmployees().length ? 'ready' : 'empty');
      return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/employees`, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) { this.online.set(true); this.t02State.set('error'); return; }
      const data = await response.json() as { items?: readonly Employee[] };
      if (!Array.isArray(data.items)) throw new Error('Invalid employee data');
      this.employees.set(data.items); this.t02State.set(this.eligibleEmployees().length ? 'ready' : 'empty');
    } catch { this.online.set(false); this.t02State.set('error'); }
  }
  eligibleEmployees(): readonly Employee[] {
    return this.employees().filter(employee => employee.active !== false && (employee.roles?.includes('operator') ?? true))
      .sort((a, b) => this.employeeName(a).localeCompare(this.employeeName(b), 'pt-BR'));
  }
  employeeName(employee: Employee): string { return employee.displayName ?? employee.name ?? ''; }
  visibleEmployees(): readonly Employee[] {
    const query = this.employeeQuery().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
    if (!query) return this.eligibleEmployees();
    return this.eligibleEmployees().filter(employee => this.employeeName(employee).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').includes(query));
  }
  selectEmployee(employee: Employee): void {
    this.pinNotice.set(undefined);
    if (!employee.hasPin) { this.selectedEmployee.set(undefined); this.pinNotice.set(employee); return; }
    this.selectedEmployee.set(this.selectedEmployee()?.id === employee.id ? undefined : employee);
  }
  continueEmployee(): void { const employee = this.selectedEmployee(); if (employee) { this.t03Employee.set(employee); this.screen.set('t03'); } }
  leaveT03(): void { this.clearPin(); this.t03Employee.set(undefined); this.selectedEmployee.set(undefined); this.t03Message.set(undefined); this.t03Success.set(false); this.t03Confirming.set(false); this.screen.set('t02'); }
  addPinDigit(digit: string): void {
    if (this.t03Confirming() || this.t03Success() || this.pin().length >= 4 || !/^[0-9]$/.test(digit)) return;
    this.pin.update(value => value + digit);
    this.t03Message.set(undefined);
  }
  removePinDigit(): void { if (!this.t03Confirming() && !this.t03Success()) this.pin.update(value => value.slice(0, -1)); }
  private clearPin(): void { this.pin.set(''); }
  pinFilled(): number { return this.t03Confirming() ? 4 : this.pin().length; }
  async confirmPin(): Promise<void> {
    if (this.t03Confirming() || this.t03Success() || this.pin().length !== 4) return;
    const employee = this.t03Employee();
    if (!employee) return;
    const pin = this.pin();
    this.clearPin();
    this.t03Message.set(undefined);
    this.t03Confirming.set(true);
    try {
      let response: Response;
      if (this.fixture()) {
        response = new Response(JSON.stringify(pin === '1234' ? { ok: true, operationId: this.t03Operation.id } : { ok: false, reason: 'denied' }), { status: 200 });
      } else {
        response = await fetch(`${this.apiBase}/terminal/operations/confirm`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operationId: this.t03Operation.id, employeeId: String(employee.id), pin }), cache: 'no-store', redirect: 'error',
        });
      }
      const data = await response.json() as { ok?: boolean; reason?: string };
      if (response.ok && data.ok) { this.t03Success.set(true); return; }
      this.t03Message.set(data.reason === 'unavailable' ? 'unavailable' : 'denied');
    } catch { this.online.set(false); this.t03Message.set('network'); }
    finally { this.t03Confirming.set(false); }
  }
  @HostListener('document:keydown', ['$event'])
  onTerminalKey(event: KeyboardEvent): void {
    if (this.screen() !== 't03' || this.t03Success() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^[0-9]$/.test(event.key)) { event.preventDefault(); this.addPinDigit(event.key); }
    else if (event.key === 'Backspace') { event.preventDefault(); this.removePinDigit(); }
    else if (event.key === 'Enter' && this.pin().length === 4) { event.preventDefault(); void this.confirmPin(); }
  }
  async keySubmit(event: Event): Promise<void> { event.preventDefault(); await this.submit(); }
}
