# Regras do Firebase — Minha Evolução (área privada)

Estas regras garantem que **só o dono** lê e escreve os registros de evolução
(fotos de frente, costas e lado, data e peso). Sem elas, a privacidade vale
apenas dentro do app: qualquer pessoa autenticada que conheça o caminho no
banco poderia ler as fotos de outro usuário. **Aplique as regras abaixo no
console do Firebase antes de liberar a tela para os usuários.**

## 1. Firestore — onde colar

Console do Firebase → projeto `gym-wars-71b27` → **Firestore Database → Regras**
(aba "Regras"). Cole o bloco dentro de `service cloud.firestore { ... }`,
mantendo `rules_version = '2';` no topo.

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    // --- Minha Evolução (privada) ---
    // Subcoleção users/{uid}/evolucao: só o dono (uid == usuário logado)
    // pode ler, criar, atualizar e apagar os próprios registros.
    match /users/{uid}/evolucao/{docId} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    // --- Documento do usuário ---
    // Cada usuário só lê/escreve o próprio documento users/{uid}.
    // Isso protege também o campo legado `evolucaoCorporal` (array) até a
    // migração terminar, e os demais dados do perfil.
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    // ... demais regras existentes do projeto (grupos, chat, ranking etc.)
    // continuam abaixo, sem alteração.
  }
}
```

> Atenção: a regra de `users/{uid}` acima é restritiva. Se hoje alguma tela
> lê o documento de **outro** usuário (ex.: perfil público de amigo, ranking
> que lê `users/{outroUid}`), essa leitura passará a ser negada. Nesse caso,
> em vez de `allow read, write` no documento inteiro, use:
>
> ```javascript
> match /users/{uid} {
>   allow read: if request.auth != null;
>   allow write: if request.auth != null && request.auth.uid == uid;
> }
> ```
>
> e mantenha a subcoleção `evolucao` restrita ao dono como acima — a regra
> mais específica da subcoleção continua valendo, porque no Firestore a
> avaliação é por caminho: a leitura de `users/{uid}/evolucao/{docId}` usa
> a regra da subcoleção, não a do documento pai.

## 2. Storage — onde colar

Console do Firebase → projeto `gym-wars-71b27` → **Storage → Regras**
(aba "Regras"). Cole o bloco dentro de `service firebase.storage { ... }`,
mantendo `rules_version = '2';` no topo.

```javascript
rules_version = '2';

service firebase.storage {
  match /b/{bucket}/o {

    // --- Fotos de evolução (privadas) ---
    // Arquivos em evolucao/{uid}/... : só o dono pode ler e escrever.
    match /evolucao/{uid}/{allPaths=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    // ... demais regras existentes do projeto (avatars, check-ins etc.)
    // continuam abaixo, sem alteração.
  }
}
```

## 3. O que fica onde

| Dado | Caminho | Protegido por |
| --- | --- | --- |
| Registro de evolução (data, peso, URLs) | `users/{uid}/evolucao/{registroId}` | Regra Firestore §1 |
| Foto de evolução | `evolucao/{uid}/{registroId}/{frente\|lado\|costas}/{ts}.jpg` | Regra Storage §2 |
| Registro legado (antes da migração) | `users/{uid}` campo `evolucaoCorporal` | Regra Firestore §1 (documento do usuário) |

## 4. Fotos antigas

As fotos antigas de evolução continuam onde sempre estiveram, em
`usuarios/{uid}/...` no Storage (enviadas por `FotosScreen` e pela antiga
sub-aba de `MetasScreen`), e **continuam sob as regras antigas do Storage**.
Estas regras novas não mudam nada para elas. Se um dia quiserem o mesmo nível
de restrição para as fotos antigas, será preciso criar uma regra para
`match /usuarios/{uid}/{allPaths=**}` com a mesma condição de dono — mas
isso só deve ser feito depois de confirmar que nenhuma tela pública precisa
ler fotos de `usuarios/` de outro usuário (ex.: foto de perfil exibida no
ranking ou no chat).

## 5. Como testar as regras

1. No console, use o **simulador de regras** (Firestore e Storage) com um
   usuário autenticado e tente ler `users/{outroUid}/evolucao/...` — deve ser
   **negado**.
2. No app, logado como usuário A, crie um registro em Minha Evolução; depois
   faça login como usuário B e abra Minha Evolução — o histórico deve estar
   **vazio** e nenhum registro de A pode aparecer.
3. Com as regras aplicadas, a migração do legado continua funcionando, porque
   ela só lê/escreve dados do próprio usuário logado.
