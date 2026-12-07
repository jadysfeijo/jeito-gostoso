import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from './ui';

@Component({
  selector: 'jg-base-page',
  imports: [Card, RouterLink],
  template: `
    <section [class.standalone]="standalone()" [class.term]="terminal()">
      <h1>{{ title() }}</h1>
      @if (standalone() && !terminal()) {
        <jg-card>
          @if (fixture() && entry()) {
            <a routerLink="/admin">Acessar painel</a>
          } @else {
            <p>Autenticação indisponível nesta versão.</p>
            @if (!entry()) { <a routerLink="/login">Voltar para entrar</a> }
          }
        </jg-card>
      }
    </section>
  `,
  styles: `
    .standalone { padding: var(--space-6); min-height: 100dvh; }
    jg-card { max-width: var(--modal-max); }
    .term { background: var(--t-bg); color: var(--t-text); }
  `,
})
export class BasePage {
  readonly title = input.required<string>();
  readonly standalone = input(false);
  readonly terminal = input(false);
  readonly fixture = input(false);
  readonly entry = input(false);
}
