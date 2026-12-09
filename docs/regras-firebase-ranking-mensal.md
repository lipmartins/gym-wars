# Regras do Firebase — Ranking do mês anterior

O ranking do mês anterior vive em snapshots na coleção `rankings_mensais`
(um documento por mês: `rankings_mensais/{AAAA-MM}`). Sem a regra abaixo,
o arquivamento automático feito pela tela de Ranking é negado pelo
Firestore e a seção do mês anterior fica sempre no estado vazio — **a
tela continua funcionando**, só não há mês arquivado para exibir.

## Onde colar

Console do Firebase → projeto `gym-wars-71b27` → **Firestore Database →
Regras** (aba "Regras"). Cole o bloco dentro de
`service cloud.firestore { ... }`, mantendo `rules_version = '2';` no topo,
junto das demais regras do projeto.

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    // --- Ranking do mês anterior (snapshots mensais) ---
    // Qualquer usuário autenticado pode LER os snapshots (o ranking do
    // mês passado é público dentro do app, como o ranking atual).
    // A escrita é só CREATE: qualquer usuário autenticado pode criar o
    // snapshot do mês anterior quando ele ainda não existe (o app faz
    // isso sozinho na abertura da tela de Ranking, via transação que só
    // escreve se o documento não existir). Depois de criado, o snapshot
    // é imutável: update e delete são negados, então ninguém consegue
    // alterar o resultado de um mês já encerrado.
    match /rankings_mensais/{mes} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
    }

    // ... demais regras existentes do projeto continuam abaixo.
  }
}
```

## O que fica onde

| Dado | Caminho | Protegido por |
| --- | --- | --- |
| Snapshot do ranking de um mês | `rankings_mensais/{AAAA-MM}` | Regra acima |
| Top do mês (nickname, nome, foto, XP da temporada) | campo `top` do snapshot | Regra acima |
| Mês e data do arquivamento | campos `mes`, `mesLabel`, `arquivadoEm` | Regra acima |

## Como testar

1. No console, use o **simulador de regras** com um usuário autenticado:
   ler `rankings_mensais/2026-11` deve ser **permitido**; criar o mesmo
   documento deve ser **permitido**; atualizar ou apagar um documento
   existente deve ser **negado**.
2. No app, abra a tela de Ranking no início de um mês novo (ou com o
   relógio do emulador virado): no Firestore deve aparecer o documento
   `rankings_mensais/{AAAA-MM do mês anterior}` com o `top` e o campo
   `arquivadoEm` preenchido.
3. Sem a regra aplicada, a tela de Ranking continua abrindo normalmente e
   a seção "Ranking do mês anterior" mostra o estado vazio explicando que
   ainda não há mês registrado — o erro do arquivamento aparece só no
   console do navegador.
