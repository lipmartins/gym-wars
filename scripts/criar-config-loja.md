# Criar o documento `config/loja` (promoção mensal de moedas)

A loja e a função de pagamento leem a promoção do documento Firestore
`config/loja`. Sem ele, a loja funciona normalmente — só não mostra promoção
e os pacotes entregam as moedas base.

## Valores iniciais

| Campo | Valor |
|---|---|
| `promoAtiva` | `true` |
| `promoBonusPercentual` | `25` |
| `promoDiasDoMes` | `[1, 2, 3, 4, 5, 6, 7]` |

Com esses valores, nos 7 primeiros dias de cada mês todos os pacotes dão
+25% de moedas (500 → 625, 1.200 → 1.500, 5.000 → 6.250). O preço não muda.

## Opção 1 — Console do Firebase (mais rápido)

1. Abra https://console.firebase.google.com/project/gym-wars-71b27/firestore
2. Clique em **Iniciar coleção** (ou **Adicionar documento** numa coleção existente).
3. ID da coleção: `config`
4. ID do documento: `loja`
5. Adicione os campos:
   - `promoAtiva` — tipo **boolean** — `true`
   - `promoBonusPercentual` — tipo **number** — `25`
   - `promoDiasDoMes` — tipo **array** — `[1, 2, 3, 4, 5, 6, 7]` (numbers)
6. Salve.

## Opção 2 — Firebase CLI (precisa reautenticar)

O login do Firebase CLI neste ambiente expira com frequência. Se pedir
autenticação, gere um novo código com `firebase login --no-localhost`
(veja o histórico do projeto) e depois:

```bash
cd /tmp/fb-deploy  # ou qualquer pasta com firebase.json apontando para firestore.rules
XDG_CONFIG_HOME=/tmp/fb-config npx -y firebase-tools@15.38.1 firestore:set \
  config/loja \
  '{"promoAtiva": true, "promoBonusPercentual": 25, "promoDiasDoMes": [1,2,3,4,5,6,7]}' \
  --project gym-wars-71b27
```

## Mudar a promoção depois

- Para desligar a promoção: `promoAtiva: false` (o documento pode ficar).
- Para mudar o bônus ou os dias: edite `promoBonusPercentual` ou
  `promoDiasDoMes` no mesmo documento — a loja e o servidor passam a usar
  os novos valores na hora (sem deploy).
- Só o admin (Filipe) pode escrever nesse documento — ver `firestore.rules`
  (bloco `config/{docId}`).
