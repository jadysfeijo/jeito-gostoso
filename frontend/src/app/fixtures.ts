// Campos de leitura de design/specifications/fixtures.json (v1.4.0).
export const fixtures = {
  "employees": [
    {
      "id": 1,
      "name": "Ana Ribeiro",
      "active": true,
      "hasPin": true,
      "roles": [
        "administrator"
      ]
    },
    {
      "id": 2,
      "name": "Carlos Menezes",
      "active": true,
      "hasPin": true,
      "roles": [
        "stock_manager",
        "operator"
      ]
    },
    {
      "id": 3,
      "name": "Juliana Prado",
      "active": true,
      "hasPin": false,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 4,
      "name": "Rafael Souza",
      "active": true,
      "hasPin": false,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 5,
      "name": "Bruno Alves",
      "active": true,
      "hasPin": false,
      "roles": []
    },
    {
      "id": 6,
      "name": "Marta Lima",
      "active": true,
      "hasPin": true,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 7,
      "name": "Diego Ferreira",
      "active": true,
      "hasPin": true,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 8,
      "name": "Patrícia Gomes",
      "active": true,
      "hasPin": true,
      "roles": [
        "stock_manager"
      ]
    },
    {
      "id": 9,
      "name": "Lucas Barbosa",
      "active": true,
      "hasPin": true,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 10,
      "name": "Fernanda Rocha",
      "active": true,
      "hasPin": true,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 11,
      "name": "Thiago Nunes",
      "active": false,
      "hasPin": true,
      "roles": [
        "operator"
      ]
    },
    {
      "id": 12,
      "name": "Sônia Matos",
      "active": false,
      "hasPin": false,
      "roles": [
        "operator"
      ]
    }
  ],
  "terminals": [
    {
      "key": 1,
      "name": "Balcão de produção",
      "status": "active"
    },
    {
      "key": 2,
      "name": "Cozinha quente",
      "status": "active"
    },
    {
      "key": 3,
      "name": "Estoque seco",
      "status": "active"
    },
    {
      "key": 4,
      "name": "Câmara fria",
      "status": "pending"
    },
    {
      "key": 5,
      "name": "Tablet antigo",
      "status": "revoked"
    }
  ]
} as const;
