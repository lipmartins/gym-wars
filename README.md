# ⚔️ Gym Wars — Fitness Gamificado & Clãs

> **Gym Wars** é uma aplicação web e PWA gamificada criada para transformar a rotina diária de treinos, nutrição e consistência física em um jogo RPG competitivo em grupo.

---

## 📌 Visão Geral

O **Gym Wars** substitui o acompanhamento tradicional de rotinas fitness por um ecossistema interativo. Usuários registram treinos com fotos de check-in, sobem de nível, evoluem atributos de personagem e disputam rankings de consistência tanto individualmente quanto em **Clãs (Grupos)**.

---

## ✨ Funcionalidades Principais

### ⚔️ Gamificação & Sistema RPG
* **Atributos de Personagem**: Evolução em **Força**, **Resistência** e **Disciplina**.
* **XP & Níveis**: Ganho de experiência com base em check-ins diários e metas de treino.
* **Sistema de Streaks**: Contagem automatizada de dias consecutivos treinados com proteção contra registros duplicados no mesmo dia.
* **Fotos de Evolução**: Registro visual e histórico de progresso do usuário.

### 🛡️ Clãs & Comunidade
* **Gestão Completa de Clãs**: Criação, convites e controle de membros.
* **Chat de Grupo com Check-in**: Chat em tempo real com envio de fotos de treino que acionam recompensas automáticas no banco.
* **Mensagens Privadas**: Chat direto entre amigos conectados.
* **Controle de Acesso Seguro (RLS & RPC)**: Operações sensíveis de clã geridas via funções nativas PostgreSQL (`SECURITY DEFINER`).

---

## 🛠️ Tecnologias Utilizadas

* **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons.
* **Backend & Autenticação**: Firebase / Supabase.
* **Banco de Dados**: PostgreSQL (Supabase) com Row Level Security (RLS).
* **Processamento SQL**: Triggers PL/pgSQL para atualização em tempo real e RPCs atômicas.

---

## 🗄️ Estrutura das Migrations (Supabase)
