# ZANATTEX — Apontamento de produção

App web (HTML + JavaScript puro, sem build) para o GitHub Pages em **https://zanattex.gutgestao.com.br**, com banco no Supabase (projeto **PROJETOS**, schema **`zanattex`**). Mesmo padrão dos apps BERNARD, MALI e YAZFIT.

Substitui o AppSheet "Apontador Zanattex 2.0" (planilha "BD Zanattex").

## Empresas e acesso
Estrutura: **empresa → unidade → célula → operador**. Hoje: GIATTEX (Iacanga), GGTTEX (Arealva), MEGA PREVEN (Bariri, Itaju) e Bordados e Estilos (Arealva).

- Cada usuário pertence a **uma empresa** e só vê e grava dados dela.
- O **administrador** (perfil `admin`) não tem empresa e vê todas; no menu lateral ele escolhe a empresa em foco ou "Todas".
- A separação é feita **no banco** (RLS + funções `zanattex.pode_empresa`, `zanattex.exigir_empresa`), não só na tela. Mesmo chamando a API direto, um usuário não lê nem grava outra empresa.
- `empresa_id` dos lançamentos e intercorrências é sempre preenchido pelo banco a partir do operador (gatilho), e célula/função de outra empresa é recusada.

| Perfil | Pode |
|---|---|
| admin | tudo, em todas as empresas, inclusive usuários |
| gestao | níveis do mês; corrige e exclui lançamentos e intercorrências do app |
| cadastros | operadores (célula, status), células, funções e metas, régua de níveis, catálogos |
| producao | lança produção e intercorrências |

## Regras
- **Lançamento** (`zanattex.lancar_producao`): data → operador → função (produto | tamanho | processo) → realizado. Produto, processo, tamanho e **meta são copiados da função no servidor**; mudar a meta depois não altera lançamentos antigos.
- **Falta não é produção**: vai em **Intercorrências** (Falta integral, Falta 1/2 período, Saída antecipada, Atraso) com motivo (Atestado, Banco de horas, Sem justificativa).
- **Níveis do mês** (`zanattex.nivel_mensal`, antigo ACUMULADO META): competência do dia 26 do mês anterior ao dia 25; média diária = total ÷ dias distintos lançados (por operador × produto × processo); nível I–V pela **régua da empresa** vigente no fim do período; sem régua = "Sem Régua", abaixo do I = "Abaixo de I".
- **Régua de níveis por empresa, com vigência**: nova versão encerra a anterior no dia anterior; meses fechados não mudam. Premiação por nível vale para todas as empresas.
- **Nada é excluído**: operador desligado vira INATIVO (com data); a célula do operador tem histórico (`operador_alocacoes`). Exclusão de operador com histórico é bloqueada no banco.
- Lançamentos com `origem = 'LEGADO'` (histórico migrado do AppSheet) não podem ser alterados nem excluídos pelo app.

## Login
- **E-mail e senha**: donos e equipe (o e-mail precisa estar em `zanattex.usuarios`; o vínculo com a conta é feito no primeiro login).
- **Usuário e senha**: celulares/tablets da produção. O admin cria em **Usuários**; o login `giattex.manta` vira `giattex.manta@zanattex.app` no Auth.

## Estrutura
```
index.html              página única
css/app.css             estilos (mesmo visual do Bernard)
js/config.js            URL e chave pública do Supabase
js/estado.js            cliente Supabase, usuário logado e empresa em foco
js/app.js               login, menu, seletor de empresa e rotas
js/util.js              utilidades, modal, cadastros em cache, CSV
js/telas/lancamento.js  lançar produção
js/telas/intercorrencias.js
js/telas/lancamentos.js consulta, correção e CSV
js/telas/niveis.js      níveis do mês
js/telas/cadastros.js   operadores, células, funções, régua, catálogos
js/telas/usuarios.js    usuários (admin)
```

Migrations aplicadas no Supabase (schema `zanattex`): `zanattex_estrutura`, `zanattex_processar_cadastros(_v2)`, `zanattex_intercorrencias`, `zanattex_acesso_por_empresa`, `zanattex_funcoes_app`.
Importação: schema `zanattex_import` (`raw`, `alias`, `processar_cadastros()`), alimentado pelo Apps Script do BD Zanattex (abas Função e META_NIVEL) e pela planilha do padrão novo (operadores).

## Publicação
Branch `main` publicada pelo GitHub Pages a partir da raiz. Domínio: registro **CNAME** `zanattex` → `facsimprojetos-cloud.github.io` no DNS de `gutgestao.com.br` (arquivo `CNAME` na raiz).

No Supabase, o schema `zanattex` precisa estar em **Settings → Data API → Exposed schemas**.

## Telas
- [x] Login (e-mail ou usuário + senha)
- [x] Lançar produção
- [x] Intercorrências
- [x] Lançamentos (consulta, correção, CSV)
- [x] Níveis do mês
- [x] Cadastros (operadores, células, funções, régua, catálogos)
- [x] Usuários
- [ ] Migração do histórico do AppSheet (BD) — `origem = 'LEGADO'`
