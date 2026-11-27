# GTG na brasa

Aplicação de convite e confirmação de presença, inspirada no
[role-pizza](https://github.com/pixel-debug/role-pizza).

## Tecnologias

- React, TypeScript e Vite.
- Node.js, Express e Zod.
- PostgreSQL (Neon), com CPF criptografado usando AES-256-GCM.
- Vercel para publicação; testes com `node:test` e formatação com Prettier.

## Executar localmente

Requisitos: Node.js >= 22.18.0 e PostgreSQL.

```powershell
npm install
Copy-Item .env.example .env -NoClobber
```

Configure no `.env` a `DATABASE_URL` e a `CPF_ENCRYPTION_KEY` (32 bytes em
base64). Para gerar uma chave para um banco novo:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
npm run dev
```

O frontend roda em `http://127.0.0.1:5173` e a API em
`http://127.0.0.1:3001`. A tabela é criada na inicialização; o usuário do banco
precisa de permissão de criação e alteração.

```powershell
npm test              # testes automatizados
npm run build         # verificação de tipos e build
npm run format:check  # verificação de formatação
```

## Exportar respostas

Com acesso ao banco e à mesma chave usada para gravar os CPFs:

```powershell
npm run export:rsvps -- --output "C:\pasta-protegida\presencas.csv"
```

A pasta deve existir e o arquivo não pode existir. O CSV inclui nomes, respostas
e CPFs; não é criptografado e deve ser salvo em uma pasta privada, fora de
pastas sincronizadas.

## Publicação

Na Vercel, use o preset Vite e configure `DATABASE_URL` e
`CPF_ENCRYPTION_KEY` no servidor, sem prefixo `VITE_`. Mantenha a chave estável:
mudá-la sem migração impede a leitura dos CPFs existentes.
