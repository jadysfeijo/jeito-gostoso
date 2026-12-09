import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TerminalSession {
  private readonly codes = new Map<string, string>();
  private readonly tails = new Map<string, string>();
  private readonly acknowledged = new Set<string>();

  setCode(id: string, code: string): void { this.codes.set(id, code); this.tails.set(id, code.slice(-6)); this.acknowledged.delete(id); }
  code(id: string): string | undefined { return this.acknowledged.has(id) ? undefined : this.codes.get(id); }
  acknowledge(id: string): void { this.acknowledged.add(id); this.codes.delete(id); }
  has(id: string): boolean { return this.codes.has(id) || this.acknowledged.has(id); }
  tail(id: string): string { return this.tails.get(id) ?? ''; }
  hasAcknowledged(id: string): boolean { return this.acknowledged.has(id); }
}
