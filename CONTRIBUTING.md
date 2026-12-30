# Como contribuir

Obrigado por querer ajudar! Este sistema organiza o serviço de acólitos de verdade, com dados de pessoas reais,
inclusive menores de idade. Por isso as regras abaixo existem: para que qualquer pessoa possa contribuir sem
colocar o sistema ou os dados em risco.

## Como funciona

1. **Abra uma issue antes de programar.** Descreva o problema ou a ideia e espere um "ok" do mantenedor.
   Correções pequenas (texto, erro de digitação) podem ir direto para PR.
2. **Faça um fork** do repositório e crie uma branch a partir da `main`, com nome curto:
   `fix/descricao-curta`, `feat/descricao-curta` ou `docs/descricao-curta`.
3. **Faça a mudança**, com testes. Rode localmente:
   - `npm run lint`
   - `npx tsc --noEmit`
   - `npm test`
4. **Abra o pull request** para a `main` e preencha o modelo. Um PR resolve uma coisa só.
5. O CI roda lint, tipos, testes e build. No primeiro PR de cada pessoa, o mantenedor precisa liberar o CI.
6. **Só o mantenedor aprova e faz o merge.** Mudanças pedidas na revisão vão como novos commits no mesmo PR.

O merge **não publica nada automaticamente**. O mantenedor decide quando uma versão vai para o servidor.

## Mensagens de commit

Em português, no formato `tipo(área): o que mudou`, por exemplo:

- `fix(missas): inclui o último dia do período nas buscas`
- `feat(escalas): permite exportar a escala em PDF`
- `docs: explica como criar o banco local`

Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.

## O que não é aceito

PRs que façam alguma destas coisas são fechados, a menos que tenham sido combinados antes na issue:

- **Dados reais**: nomes, e-mails, telefones ou fotos de acólitos em código, testes, issues ou prints. Use dados fictícios.
- **Segredos**: senhas, tokens, chaves ou endereços de banco. Configuração vai em variáveis de ambiente (veja `.env.example`).
- **Banco de dados**: apagar tabelas ou colunas, apagar dados em massa ou alterar migrações já existentes.
  Mudança de banco é sempre um script novo e datado em `scripts/`, que só acrescenta.
- **Segurança e acesso**: mudar login, perfis (ACOLITO, COORDENADOR, FREI, ADMIN) ou quem pode ver e alterar o quê.
- **Infraestrutura**: arquivos em `.github/`, rotinas automáticas (`/api/cron`), `vercel.json` e configuração de deploy.
- **Dependências novas**: cada pacote novo é código de terceiros rodando no servidor. Explique na issue por que ele é necessário.
- **Notificações**: código que envia e-mail ou WhatsApp para muitas pessoas de uma vez, ou fora dos fluxos existentes.
- **Rotas sem login**: toda rota de `src/app/api/` deve checar a sessão e o perfil, como as existentes fazem.
- **Código ofuscado, minificado ou gerado** sem o código-fonte, e chamadas para serviços externos não combinados.

## Falhas de segurança

Não abra issue pública. Veja [SECURITY.md](SECURITY.md).

## Convivência

Este é um projeto de uma pastoral. Trate todos com respeito; veja [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
