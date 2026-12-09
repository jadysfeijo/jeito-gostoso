import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TerminalSession {
  private static readonly acknowledgementPrefix = 'jg-terminal-code-acknowledged:';
  private readonly codes = new Map<string, string>();
  private readonly tails = new Map<string, string>();
  private readonly acknowledged = new Set<string>();

  setCode(id: string, code: string): void {
    this.codes.set(id, code);
    this.tails.set(id, code.slice(-6));
    this.acknowledged.delete(id);
    sessionStorage.removeItem(this.acknowledgementKey(id));
  }
  code(id: string): string | undefined { return this.hasAcknowledged(id) ? undefined : this.codes.get(id); }
  acknowledge(id: string): void {
    this.acknowledged.add(id);
    this.codes.delete(id);
    // Preserve only the dismissal marker for this browser tab. The activation
    // code itself must never survive a document navigation.
    sessionStorage.setItem(this.acknowledgementKey(id), '1');
  }
  has(id: string): boolean { return this.codes.has(id) || this.hasAcknowledged(id); }
  tail(id: string): string { return this.tails.get(id) ?? ''; }
  hasAcknowledged(id: string): boolean {
    return this.acknowledged.has(id) || sessionStorage.getItem(this.acknowledgementKey(id)) === '1';
  }

  private acknowledgementKey(id: string): string { return `${TerminalSession.acknowledgementPrefix}${id}`; }
}
