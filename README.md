# Portal Villagio Di Lux

Aplicação web minimalista para cadastro de moradores e envio de convites de acesso ao aplicativo de abertura do portão.

## Tecnologias

- React
- TypeScript
- Vite
- Tailwind CSS
- React Hook Form
- Zod
- Lucide React
- Supabase Auth
- Supabase Postgres
- ESLint
- Prettier

## Instalação

```bash
npm install
```

## Desenvolvimento

```bash
npm run dev
```

Para rodar a API local junto com a aplicação:

```bash
npm run serve:api
npm run dev
```

ou

```bash
npm run dev:all
```

Para testar o build de produção com a API local:

```bash
npm run build
npm run preview:all
```

## Build

```bash
npm run build
```

## Deploy

1. Criar repositório no GitHub.
2. Conectar o repositório ao Vercel.
3. Definir `npm run build` como comando de build e `dist` como diretório de saída.
4. Configurar as variáveis de ambiente do projeto no painel do Vercel.

### Variáveis de ambiente

Use somente as credenciais do Supabase e mantenha segredos fora do código-fonte.

```bash
VITE_SUPABASE_URL=https://SEU_PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SEU_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=SEU_SERVICE_ROLE_KEY
```

A variável `SUPABASE_SERVICE_ROLE_KEY` deve ficar apenas no ambiente do servidor e nunca no frontend.

### Contas dos moradores

Na tela **Administração > Usuários**, o síndico e o admin podem criar várias contas individuais para cada casa de 1 a 48. No cadastro, o e-mail de acesso é formado pelo nome informado e pelo domínio `@villagiodilux.com.br` (por exemplo, `Maria da Silva` vira `maria.da.silva@villagiodilux.com.br`); o perfil é sempre `morador` e o e-mail não pode ser alterado pelo morador. A senha temporária é `villagiodilux`; no primeiro acesso, o morador confirma o nome e precisa criar uma senha pessoal com pelo menos 8 caracteres. O nome pode ser alterado depois na área **Meu perfil**.

Uma alteração futura de senha deve ser solicitada ao síndico ou ao admin, que pode redefinir individualmente a senha pela mesma tela. O próximo login volta a exigir uma senha pessoal. O frontend nunca recebe a chave de serviço: as operações administrativas são executadas pela API do servidor e exigem `SUPABASE_SERVICE_ROLE_KEY`.

O login aceita o e-mail completo ou somente o nome de usuário antes do `@` (por exemplo, `luiz@email.com.br` ou `luiz`). O usuário curto precisa corresponder a um único e-mail cadastrado; se mais de uma conta usar o mesmo nome antes do `@`, entre com o e-mail completo.

O acesso autenticado é mantido no armazenamento local do dispositivo pelo Supabase e continua disponível ao reabrir o portal, até que o morador saia da conta ou a sessão expire/revogação ocorra.

Na tela **Administração > Horários**, é possível cadastrar e renomear categorias livres (por exemplo, **Encomendas** e **Feirinha noturna**) e adicionar os dias, períodos, faixas de horário, permissões e observações de cada uma. Renomear uma categoria atualiza todos os períodos associados. A área do morador agrupa os períodos ativos por categoria.

As permissões de gestão são lidas de `app_metadata.role`, que não pode ser alterado pelo próprio usuário. Para sincronizar os perfis de gestão existentes com esse campo protegido, execute uma vez `npm run sync:supabase-roles` com as variáveis do Supabase disponíveis no ambiente local. O script atualiza somente os perfis conhecidos que já existem, não cria usuários e não altera senhas.

### Preferências e funcionalidades do portal

O tema claro ou escuro acompanha automaticamente a preferência de aparência configurada no sistema do dispositivo, inclusive quando ela muda com o portal aberto.

Em **Administração > Configurações do Portal**, os responsáveis podem ativar ou desativar os módulos **Início**, **Horários**, **Cronograma**, **Contatos**, **Sugestões** e **Apps**. Módulos desativados deixam de aparecer na navegação dos moradores e suas rotas não ficam acessíveis para eles. Configurações existentes sem essas opções mantêm todos os módulos ativos.

O **Cronograma** abre no mês, dia e ano locais do dispositivo. O calendário continua permitindo navegar para outros meses e consultar os eventos cadastrados.

### Notificações push

Moradores podem ativar notificações pelo controle **Configurar push** no perfil. O sino flutuante aparece somente quando há notificações ainda não abertas neste dispositivo. No painel administrativo, ao alterar horários, cronograma, contatos, apps, documentos ou configurações, marque **Notificar moradores por push** para enviar o aviso somente depois de salvar. Apenas dispositivos que aceitaram as notificações recebem os avisos.

Para habilitar o serviço:

1. Execute a migração `supabase/migrations/20261128000000_push_notifications.sql` no SQL Editor do projeto Supabase.
2. Gere um par de chaves VAPID com `npx web-push generate-vapid-keys`.
3. Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` no ambiente do servidor/Vercel. Mantenha a chave privada apenas no servidor; as mesmas variáveis podem ser definidas no `.env.local` para desenvolvimento. A API publica somente a chave pública.
4. Faça novo deploy do portal após configurar as variáveis.

O push requer HTTPS e autorização explícita no navegador. Em iPhone/iPad com iOS/iPadOS 16.4 ou posterior, o morador deve adicionar o portal à Tela de Início e abrir a versão instalada antes de ativar as notificações. A entrega depende também das permissões e configurações de economia de bateria do dispositivo.

### Segurança

- Nunca commitar arquivos `.env`, `.env.local` ou chaves de produção.
- Não armazenar credenciais em repositórios públicos.
- O login usa autenticação do Supabase e a app não depende de Google Sheets, CSV ou service accounts.
- O frontend envia usuário e senha; a validação e o controle de sessão ficam no backend do Supabase.

## Estrutura do projeto

```text
api/
public/
src/
  components/
    ui/
  hooks/
  lib/
  pages/
  repositories/
  services/
  types/
  styles/
  utils/
server.ts
vite.config.ts
```

## Observações

- A base de dados oficial do portal é o Supabase.
- O fluxo mobile-first prioriza clareza e simplicidade.
- O painel administrativo é acessado por roles do Supabase e não depende de arquivos locais.
