import { AfterViewInit, Component, Directive, ElementRef, OnDestroy, booleanAttribute, computed, inject, input, model, output } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS } from './icons';

@Component({
  selector: 'button[jg-button]',
  host: { '[class]': '"btn " + variant() + " " + size()', '[class.loading]': 'busy()',
    '[attr.disabled]': 'disabled() || busy() ? "" : null', '[attr.aria-busy]': 'busy() || null' },
  template: '<ng-content />',
})
export class Button {
  readonly variant = input<'pri' | 'sec' | 'ghost' | 'link' | 'dan' | 'dan-o'>('pri');
  readonly size = input<'' | 'sm' | 'lg'>('');
  readonly busy = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
}

@Component({
  selector: 'jg-card',
  host: { class: 'card', '[class.int]': 'interactive()' },
  styles: ':host { display: block; } .slot:empty { display: none; }',
  template: `
    <div class="card-h slot"><ng-content select="[card-header]" /></div>
    <div class="card-b slot"><ng-content /></div>
    <div class="card-f slot"><ng-content select="[card-footer]" /></div>
  `,
})
export class Card {
  readonly interactive = input(false, { transform: booleanAttribute });
}

@Component({
  selector: 'jg-badge',
  template: `<span [class]="'badge b-' + tone()"><span class="dot" aria-hidden="true"></span><ng-content /></span>`,
})
export class Badge {
  readonly tone = input<'ok' | 'off' | 'info' | 'warn' | 'err' | 'soon' | 'role'>('info');
}

@Component({
  selector: 'jg-field',
  template: `
    <div class="field">
      <label [attr.for]="controlId()">{{ label() }} @if (required()) { <span class="req" aria-hidden="true">*</span> }</label>
      @if (options(); as choices) {
        <select #select class="inp" [id]="controlId()" [attr.data-testid]="controlId()" [value]="value()" [required]="required()" [attr.aria-required]="required() || null"
          [disabled]="disabled()" [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="descriptionId" (change)="value.set(select.value)">
          @for (choice of choices; track choice.value) {
            <option [value]="choice.value" [selected]="choice.value === value()">{{ choice.label }}</option>
          }
        </select>
      } @else {
        <input #field class="inp" [id]="controlId()" [attr.data-testid]="controlId()" [type]="type()" [value]="value()"
          [required]="required()" [attr.aria-required]="required() || null" [disabled]="disabled()" [readOnly]="readOnly()"
          [attr.aria-invalid]="error() ? 'true' : null" [attr.aria-describedby]="descriptionId"
          (input)="value.set(field.value)" />
      }
      @if (error() || hint()) {
        <span [id]="descriptionId" [class]="error() ? 'errmsg' : 'hint'">
          @if (error()) { <span aria-hidden="true">⚠</span> } {{ error() || hint() }}
        </span>
      }
    </div>
  `,
})
export class Field {
  readonly controlId = input.required<string>();
  readonly label = input.required<string>();
  readonly type = input<'text' | 'email' | 'password' | 'search'>('text');
  readonly options = input<readonly { value: string; label: string }[]>();
  readonly value = model('');
  readonly hint = input('');
  readonly error = input('');
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });

  get descriptionId(): string | null {
    return this.error() || this.hint() ? this.controlId() + '-description' : null;
  }
}

@Component({
  selector: 'jg-checkbox',
  styles: `.selection { display: inline-flex; align-items: center; gap: var(--space-2); }`,
  template: `
    <label class="selection">
      <span [class]="kind() === 'switch' ? 'sw' : 'chk'" [class.busy]="busy()">
        <input #control type="checkbox" [attr.role]="kind() === 'switch' ? 'switch' : null"
          [checked]="checked()" [disabled]="disabled() || busy()" [attr.aria-busy]="busy() || null"
          (change)="checked.set(control.checked)" />
      </span>
      <ng-content />
    </label>
  `,
})
export class Selection {
  readonly kind = input<'checkbox' | 'switch'>('checkbox');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });
  readonly checked = model(false);
}

/** Opens a <dialog> as a real modal (centered, backdrop, focus kept inside) instead of the non-modal `open` attribute. */
@Directive({ selector: 'dialog[jgModal]' })
export class ModalDialog implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLDialogElement>>(ElementRef);
  readonly dismiss = output<void>();
  ngAfterViewInit(): void {
    const dialog = this.host.nativeElement;
    dialog.addEventListener('cancel', event => { event.preventDefault(); this.dismiss.emit(); });
    if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
    else dialog.setAttribute('open', '');
  }
  ngOnDestroy(): void { const dialog = this.host.nativeElement; if (dialog.open) dialog.close(); }
}

/** Design-system icon (DS-ICONS): inline SVG that inherits the text color. Always decorative; pair it with text or an aria-label. */
@Component({
  selector: 'jg-icon',
  host: { class: 'jg-icon', 'aria-hidden': 'true' },
  template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false" [innerHTML]="body()"></svg>`,
  styles: [':host { display: inline-flex; flex: none; vertical-align: -0.15em; line-height: 0; }'],
})
export class Icon {
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<string>();
  readonly size = input<number>(20);
  // Static, versioned markup from the design system; never user content.
  readonly body = computed(() => this.sanitizer.bypassSecurityTrustHtml(ICONS[this.name()] ?? ''));
}
