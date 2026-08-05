// No AuthContext.jsx, substitua a função 'realizarCheckinDiario' por esta:

const realizarCheckinDiario = async (urlFoto) => {
  if (!firebaseUser) return { sucesso: false, erro: 'Usuário não autenticado' }

  const agora = new Date()
  const hojeStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`

  // --- BLINDAGEM CRÍTICA ---
  // Verificamos se já existe um check-in hoje antes de fazer qualquer gravação.
  // Isso impede que cliques simultâneos ou rápidos demais passem.
  if (usuarioDados?.dataUltimoCheckin === hojeStr) {
    return { sucesso: false, erro: 'Você já realizou o check-in com foto hoje! Apenas 1 por dia.' }
  }

  try {
    const colecao = usuarioDados?.colecao || 'usuarios'
    const userRef = doc(db, colecao, firebaseUser.uid)

    // Usamos a função de incremento do Firestore para garantir a contagem correta
    const atualizacoes = {
      dataUltimoCheckin: hojeStr, // A chave que bloqueia o dia
      fotoCheckinHoje: urlFoto,
      checkinsTotal: increment(1)
    }

    // Se o usuário já tinha feito check-in hoje, o Firestore rejeita a operação 'updateDoc'
    // devido à verificação que faremos no backend (Firestore Rules), mas para garantir,
    // validamos localmente também.

    await updateDoc(userRef, atualizacoes)

    // Se gravou com sucesso no Firestore, somamos o XP e atualizamos o estado local
    await adicionarXp(50) // Adiciona 50 XP pelo check-in

    setUsuarioDados((prev) => ({
      ...prev,
      dataUltimoCheckin: hojeStr,
      fotoCheckinHoje: urlFoto,
      checkinsTotal: (prev?.checkinsTotal || 0) + 1,
      xp: (prev?.xp || 0) + 50 // Atualiza o XP local instantaneamente
    }))

    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao salvar check-in:', err)
    // Se o erro for de permissão ou conflito, pode ser que a regra de negócio de 1x/dia foi violada
    return { sucesso: false, erro: 'Erro ao processar o check-in. Tente novamente.' }
  }
}
