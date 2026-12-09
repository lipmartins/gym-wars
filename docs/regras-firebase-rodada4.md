# Regras do Firebase — 4ª rodada (Recordes e Duelos)

Novas coleções criadas nesta rodada. Cole os blocos abaixo no console do
Firebase (projeto `gym-wars-71b27`), dentro dos `match` existentes, sem
apagar as regras que já existem.

> Atenção: hoje existe no console a regra genérica antiga
> `match /{document=**} { allow read, write: if isAuth(); }`, que libera
> leitura e escrita de qualquer documento para qualquer usuário
> autenticado. Enquanto ela existir, a privacidade abaixo NÃO vale de
> fato. Estes blocos só passam a valer quando o catch-all for removido
> (tarefa futura, com auditoria de todas as coleções do app — ver
> docs/regras-firebase-evolucao.md).

## 1. Firestore — Recordes pessoais (só o dono)

Console → **Firestore Database → Regras**, dentro de
`service cloud.firestore { ... }`:

```javascript
match /users/{userId}/recordes/{recordeId} {
  allow read, write: if request.auth != null && request.auth.uid == userId;
}
```

Leitura e escrita só pelo dono. Nenhum outro usuário precisa ler
recordes alheios (não entram no ranking — sem XP). A gravação usa
transação (`runTransaction`), que exige `read` + `write` no mesmo
documento — cobertos pela regra acima.

## 2. Firestore — Duelos 1x1 (participantes)

Console → **Firestore Database → Regras**, dentro de
`service cloud.firestore { ... }`:

```javascript
match /duelos/{dueloId} {
  // Qualquer usuário autenticado pode ler duelos (o placar precisa
  // ser visível aos dois participantes) e criar um duelo em que ele
  // é o desafiador.
  allow read: if request.auth != null;
  allow create: if request.auth != null
    && request.resource.data.desafiadorUid == request.auth.uid
    && request.resource.data.status == 'pendente'
    && request.resource.data.vencedorUid == null;
  // Só um participante pode atualizar (responder ou encerrar);
  // nunca apagar.
  allow update: if request.auth != null
    && (resource.data.desafiadorUid == request.auth.uid
        || resource.data.desafiadoUid == request.auth.uid);
  allow delete: if false;
}
```

Observação: as consultas de duelos do usuário usam 3 igualdades
(`desafiadorUid` + `desafiadoUid` + `semanaId` em duas queries) — pode
ser necessário criar um índice composto; o console do Firebase indica
o link de criação caso falte.

## 3. O que NÃO precisa de regra nova

- **Passos, missões, ligas e moedas**: campos no documento `users/{uid}`
  (`passosHoje`, `missaoConcluidaEm`, `xpMensal`, `mesXp`, `moedas`,
  `itensComprados`, `itemEquipado`, `ligaMesAnterior`, `academia`,
  `ultimoCheckinLocalizacao`) — cobertos pela regra de `users/{uid}`
  (leitura para autenticados, escrita só para o dono; ver
  docs/regras-firebase-evolucao.md).
- **Loja**: sem coleção nova; compra/equipamento são escritas no
  próprio documento do usuário.
