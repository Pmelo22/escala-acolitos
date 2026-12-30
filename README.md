# Escala de Acólitos

Sistema aberto para pastorais de acólitos organizarem missas, escalas, disponibilidade, convites e substituições.
Feito para o Angele Dei, acolitato da Paróquia Santo Antônio de Pádua, e livre para qualquer paróquia usar e adaptar.

## Stack

- Next.js 15 com App Router
- NextAuth com login por credenciais
- Neon/Postgres via `@neondatabase/serverless`
- Tailwind CSS
- Jest para testes

## Requisitos

- Node.js 22+
- Um banco Postgres (o projeto usa Neon)

Todas as variáveis estão em [`.env.example`](.env.example). As obrigatórias são `DATABASE_URL`,
`AUTH_SECRET`, `NEXTAUTH_URL` e `CRON_SECRET`. E-mail (SMTP ou Gmail) e WhatsApp (Z-API) são opcionais.

## Rodando localmente

1. Instale as dependências com `npm install`
2. Copie `.env.example` para `.env.local` e preencha
3. Crie o banco com `scripts/schema-inicial.sql` e depois os scripts datados de `scripts/` (o esquema inicial está desatualizado; veja o aviso no arquivo)
4. Rode `npm run dev`

## Scripts

- `npm run dev`: ambiente local
- `npm run build`: build de produção
- `npm run start`: sobe a aplicação compilada
- `npm test -- --runInBand`: roda a suíte de testes
- `npm run lint`: valida o código com as regras do Next.js

## Fluxos principais

- `ACOLITO`: dashboard, escalas, disponibilidade, vagas e perfil
- `FREI`: agenda própria e instruções por missa
- `COORDENADOR` e `ADMIN`: gestão de missas, usuários, escalas e substituições

## Convites

- Convites criam um token com expiração de 48 horas
- O cadastro consome o token uma única vez para definir a senha
- O link de convite usa `NEXT_PUBLIC_APP_URL` como base

## Contribuindo

Issues e pull requests são bem-vindos. Antes de abrir um PR, rode o lint e os testes.
Nunca inclua dados reais de acólitos (nomes, e-mails, telefones) em código, testes, issues ou prints.

Falhas de segurança: veja [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE)
