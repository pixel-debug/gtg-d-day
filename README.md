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
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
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

Novas respostas e alterações não podem repetir um nome completo ou telefone.
Nomes são comparados sem maiúsculas, acentos ou espaços extras; telefones são
comparados pelos dígitos. CPF não é usado para verificar duplicidade. Alterações
só podem ser feitas no navegador original; nomes duplicados antigos são mantidos.

Não sócios informam telefone brasileiro com DDD e CPF. Ambos são criptografados;
um identificador de telefone protegido por chave permite verificar duplicidade.
Respostas antigas sem telefone continuam disponíveis e devem ser completadas ao
serem editadas. A inicialização da API adiciona as colunas necessárias; execute
a API atualizada antes de exportar. Todas as instâncias que gravam no banco
devem usar esta versão para garantir a validação.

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

Antes de executar, configure `CPF_EXPORT_PASSWORD` no `.env` com uma senha
aleatória de pelo menos 32 caracteres. Gere-a com
`node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
O comando solicitará a senha no terminal sem exibi-la; ela não deve ser passada
como argumento nem compartilhada. O IP não é usado como senha.

A pasta deve existir e o arquivo não pode existir. O CSV inclui nomes, respostas,
telefones e CPFs; não é criptografado e deve ser salvo em uma pasta privada,
fora de pastas sincronizadas.

## Publicação

Na Vercel, use o preset Vite e configure `DATABASE_URL` e
`CPF_ENCRYPTION_KEY` no servidor, sem prefixo `VITE_`. Mantenha a chave estável:
mudá-la sem migração impede a leitura dos CPFs existentes.

As rotas-isca `/api/cpf` e `/api/cpfs` retornam 404 e registram data, rota e IP
nos logs, sem conteúdo da requisição. Proteja o acesso aos logs e defina sua
retenção. Esses registros podem incluir acessos legítimos, não identificam
pessoas e não detectam acesso direto ao banco. O limite de requisições é por
instância.
