import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ selector: 'jg-product-references', imports: [RouterLink], template: `<a routerLink="/admin/produtos">← Produtos</a><h1>Categorias, marcas e locais</h1><p>Referências usadas pelo catálogo.</p>` })
export class ProductReferences {}
