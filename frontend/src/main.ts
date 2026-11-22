import { bootstrapApplication } from '@angular/platform-browser';
import { Component } from '@angular/core';

@Component({
  selector: 'jg-root',
  standalone: true,
  template: `<main><h1>Jeito Gostoso</h1><p>Sistema de gestão em desenvolvimento.</p></main>`,
})
export class AppComponent {}

bootstrapApplication(AppComponent).catch((error: unknown) => console.error(error));
