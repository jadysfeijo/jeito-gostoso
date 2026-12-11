import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fixtureProducts } from './product-list-model';

@Component({ selector: 'jg-product-detail', imports: [RouterLink], template: `
  @if (product(); as item) { <a routerLink="/admin/produtos">← Produtos</a><h1 data-testid="prod-detail.name">{{ item.name }}</h1><p>Cadastro do produto e suas apresentações.</p> }
  @else { <h1>Novo produto</h1><p>Cadastro de produto.</p> }
` })
export class ProductDetail {
  readonly id = input<string>();
  readonly product = () => fixtureProducts.find(item => item.id === this.id());
}
