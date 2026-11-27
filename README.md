# GTG na brasa

Convite e confirmação de presença para o churrasco da GTG em **10/12/2026,
quinta-feira, das 13h às 17h, na ADCEmbraer**. Visual, formato e humor inspirados
no [role-pizza](https://github.com/pixel-debug/role-pizza).

React + TypeScript + Vite, API Express no mesmo domínio e Postgres (Neon).
Mantém o modelo de publicação Vercel do projeto-base. Não inclui os adaptadores
SQLite/Oracle nem as funcionalidades de votação de pizzas.

## Executar

Requer Node.js >= 22.18.0.

```sh
npm install
```

Copie `.env.example` para `.env` e configure:

- `DATABASE_URL`: URL **pooled** do Neon, preservando `sslmode=require`.
- `CPF_ENCRYPTION_KEY`: chave aleatória de 32 bytes em base64, somente no servidor.
- `DB_POOL_MAX`: opcional, padrão 2 conexões por instância.

Gere a chave em um terminal privado e guarde-a no gerenciador de segredos:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
npm run dev
```

Frontend em http://127.0.0.1:5173 e API em http://127.0.0.1:3001.
Sem banco/chave válidos, a API falha explicitamente: não há gravação fictícia,
fallback em memória nem salvamento de CPF no navegador.

```sh
npm test
npm run build
npm start
```

`npm test` verifica regras, criptografia e HTTP com armazenamento isolado em
memória. Não conecta ao Neon. O build verifica tipos e gera o frontend, sem
conectar ao banco. A conexão real deve ser validada no ambiente de publicação.

## Publicar na Vercel

1. Importe este repositório, raiz do projeto, preset Vite.
2. Configure `DATABASE_URL` e `CPF_ENCRYPTION_KEY` nas variáveis de ambiente
   do servidor. Opcional: `DB_POOL_MAX=2`. **Nunca use prefixo `VITE_`.**
3. Selecione Node.js 22.x ou superior compatível.
4. Publique. `vercel.json` configura build, arquivos estáticos e função `/api`.
5. Confira `GET /api/health`, envie uma resposta de teste sem CPF (sócio),
   recarregue e confira sua persistência antes de distribuir o convite.

O primeiro acesso prepara a tabela `gtg_rsvps` com lock transacional. O usuário
do banco precisa de permissão de criação; isso não cria conta nem banco Neon.
O pool é reutilizado por instância serverless. Os limites de conexão e de
requisições são por instância, não globais. Tabelas do role-pizza não são alteradas.
A inicialização também adiciona a coluna `dietary_preference` quando ausente,
sob o mesmo lock; exige permissão de alteração da tabela. Respostas antigas
permanecem com preferência não informada (`null`). Evoluções futuras do esquema
exigem migrações. Inicie a API atualizada antes de exportar um banco antigo.

## Respostas e proteção dos dados

- Nome obrigatório para qualquer resposta.
- Quem vai informa se é sócio; CPF é exigido **apenas de não sócios que vão**.
- Quem vai pode informar, opcionalmente, se come carne, é vegetariana ou vegana.
  A escolha pode ser editada ou removida e é apagada ao desistir do evento.
- CPF tem validação de dígitos verificadores (não verifica titularidade).
- CPF normalizado é criptografado com **AES-256-GCM**, IV aleatório por gravação,
  tag de autenticação e vínculo criptográfico com o identificador do participante.
- A API nunca devolve CPF, nem mesmo mascarado ou criptografado. Retorna apenas
  `cpfStored`. Edições podem preservar ou substituir o CPF sem exibi-lo.
- Ao mudar para sócio ou desistir, o CPF é removido do registro ativo.
- Nome, presença, vínculo com a ADC e preferência alimentar não são criptografados pela aplicação.
  Acesso ao banco e backups deve ser restrito aos responsáveis.
- Cookie aleatório HttpOnly/SameSite, Secure em produção, validade de 30 dias.
  O banco guarda somente o hash do token, não o cookie.
- O cookie permite consultar/alterar a resposta **neste navegador**. Não há
  autenticação: limpar cookies ou usar outro navegador permite duplicidade.
  Não use computadores compartilhados para guardar respostas pessoais.
- Não existe lista pública, exportação pública, painel administrativo ou endpoint
  de descriptografia. A exportação administrativa é um comando local, descrito abaixo.
- Não há analytics, CPF em URLs, logs de payloads ou localStorage.
  Fontes e ilustração são servidas localmente.

**Operação:** mantenha a chave separada do banco, estável entre deploys e com
backup seguro. Perder/trocar a chave sem migração torna os CPFs existentes
ilegíveis. A rotação exige descriptografar/recriptografar os registros de forma
controlada; não há rotação automática. Use bancos/chaves separados para
desenvolvimento, preview e produção, sem copiar dados reais para testes.

Antes de coletar dados reais, a organização deve definir acesso autorizado,
base legal, contato para solicitações e prazo de retenção, incluindo backups.
Após a finalidade do evento, exclua os registros conforme essa política.
A aplicação não presume consentimento nem inventa um prazo de retenção.

## Consultar os CPFs como administradora

No seu computador autorizado, configure `.env` com a conexão do Neon e a
**mesma `CPF_ENCRYPTION_KEY` usada na Vercel**. Não envie essas credenciais por
chat nem as coloque no frontend. Ter acesso ao repositório não basta: a leitura
exige acesso ao banco **e** à chave.

Crie uma pasta privada, fora do repositório e de pastas sincronizadas
(OneDrive, por exemplo), e execute:

```powershell
npm run export:rsvps -- --output "C:\pasta-protegida\presencas.csv"
```

O comando consulta o Neon em transação somente leitura e gera um CSV UTF-8 com
BOM, separado por ponto e vírgula: **Nome, Vai ao churrasco, Sócio da ADC, CPF,
Preferência alimentar**. A última coluna fica vazia quando não informada.
Exporta todas as respostas; CPF fica vazio para sócios e para quem não vai.
Não imprime nomes/CPFs no terminal, não cria tabelas nem altera respostas.
A pasta de destino precisa existir e um arquivo existente nunca é sobrescrito.
Chave incorreta ou falha de autenticação do CPF aborta a exportação antes de
criar o arquivo. Esse comando não é executado no build ou no deploy.

No Excel, use **Dados > De Texto/CSV**, selecione delimitador `;` e defina a coluna
**CPF como Texto** para preservar zeros à esquerda. Nomes que poderiam ser
interpretados como fórmulas recebem apóstrofo de proteção.

**O CSV não é criptografado.** Restrinja o acesso à pasta (inclusive permissões
do Windows), compartilhe apenas pelo canal autorizado da organização e exclua
após o uso conforme a política de retenção. Arquivos `.csv` são ignorados pelo
Git, mas isso não protege contra sincronização, backups ou acesso de outros
usuários. Não publique o CSV na Vercel.

## Contrato HTTP

- `GET /api/me`: estabelece cookie e retorna `{ rsvp: null | { name, attending,
adcMember, dietaryPreference, cpfStored } }`.
- `PUT /api/rsvp`: recebe `{ name, attending, adcMember, dietaryPreference?, cpf? }`; exige cookie
  estabelecido por `GET /api/me`. Retorna a resposta salva sem CPF.
- `GET /api/health`: indica processo/configuração Postgres; não é teste contínuo
  de conectividade.

`attending` é booleano. `adcMember` é booleano para quem vai e `null` para quem
não vai. Para não sócios, `cpf` pode ser omitido apenas se já estiver cadastrado.
`dietaryPreference` aceita `omnivore`, `vegetarian`, `vegan` ou `null` (não informado).
Omitir o campo preserva a escolha anterior de quem vai; enviar `null` a remove.
Quem não vai não pode enviar uma preferência preenchida.
Erros são `{ error: string }` com status HTTP apropriado.

## Mapa e conteúdo

O mapa é um iframe do Google Maps, sem biblioteca ou chave de API. Só é carregado
após clique para evitar conexão automática com terceiros. Há link externo como
alternativa. Nenhum dado do formulário é enviado ao Google Maps.

Como ainda não foi informado endereço/link exato, a busca usa **ADC Embraer**,
não coordenadas verificadas. Confirme a unidade antes de divulgar; ajuste
`mapsQuery`/`mapsUrl` em `src/App.tsx` para o endereço correto ou substitua o iframe
por uma imagem autorizada. O resultado da busca e a disponibilidade do iframe
dependem do Google.

- `src/App.tsx`: convite, informações e mapa.
- `src/components/RsvpForm.tsx`: formulário e edição.
- `shared/rsvp.ts`: contrato e validação compartilhados.
- `server/rsvp.ts`: regras de gravação e minimização do CPF.
- `server/store.ts`: Postgres e transações.
- `server/crypto.ts`: criptografia autenticada.
- `server/export.ts`: exportação administrativa local para CSV.
- `api/index.ts`: entrada serverless.
