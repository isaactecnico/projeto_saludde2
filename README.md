# Saúde Tiradentes

Projeto web informativo de saúde para a região de Cidade Tiradentes, em São Paulo.

## O que o projeto contém

- **Página inicial:** apresentação da plataforma, recursos e próximos passos.
- **Chat:** conversa com assistente virtual e histórico de mensagens.
- **Mapa:** filtro de UBS, postos de saúde e hospitais e busca da unidade mais próxima.
- **Login:** entrada com e-mail e senha.
- **Cadastro:** criação da conta e registro dos consentimentos.
- **Termos e Privacidade:** informações sobre uso da plataforma e tratamento de dados.

Os arquivos HTML correspondem às telas; os arquivos CSS cuidam da aparência e das adaptações para celular, tablet e computador; os arquivos JS fazem a interação de cada página.

## Como as partes se conectam

```text
HTML das páginas
        |
        v
CSS + JavaScript
        |
        +----> Supabase Auth ----> login, cadastro e sessão
        |
        +----> Supabase Database -> usuários, conversas, mensagens e consentimentos
        |
        +----> Edge Function chat-ia --------> Google Gemini -> resposta da IA
        |
        +----> Edge Function buscar-unidade -> OpenStreetMap + Overpass -> Gemini
```

Fluxo principal:

1. O usuário abre a página inicial.
2. O cadastro cria a conta no Supabase Auth e salva os dados no perfil.
3. O login inicia uma sessão; o menu superior passa a mostrar o perfil.
4. No chat, o usuário envia uma mensagem. O JavaScript chama a função `chat-ia`, que usa o Gemini e salva a conversa no banco.
5. No mapa, o usuário confirma o endereço. A função `buscar-unidade` faz a geocodificação no Nominatim/OpenStreetMap, procura unidades no Overpass API e pode usar o Gemini para redigir o resultado.

## Principais arquivos

### Front-end

- `index.html`, `home.css`: página inicial.
- `chat.html`, `chat.css`, `chats.js`: tela e funcionamento do chat.
- `mapa.html`, `mapa.css`, `mapa.js`: mapa e busca de unidades.
- `cadastro.html`, `cadastro.css`, `cadastro.js`: login.
- `cadastro2.html`, `cadastro2.css`, `cadastro2.js`: cadastro.
- `termos-privacidade.html`, `legal.css`: termos e privacidade.
- `header-auth.css`, `header-auth.js`: cabeçalho e estado da sessão.
- `supabase.js`: conexão com o Supabase e funções compartilhadas de autenticação.

### Supabase

- `supabase/migrations/`: criação das tabelas, permissões e funções do banco.
- `supabase/functions/chat-ia/`: atendimento do assistente virtual.
- `supabase/functions/buscar-unidade/`: localização e pesquisa de unidades de saúde.
- `supabase/functions/atualizar-fontes/`: atualização das fontes usadas pelo projeto.

O banco organiza usuários, papéis, consentimentos, conversas, mensagens, avaliações, sintomas e fontes de informação.

## Serviços externos

- **Supabase:** autenticação, banco de dados e funções de servidor.
- **Google Gemini:** geração das respostas do chat e resumo da unidade encontrada.
- **OpenStreetMap/Nominatim:** conversão do endereço em coordenadas.
- **Overpass API:** consulta das unidades de saúde cadastradas.
- **Google Maps:** exibição do mapa e abertura de buscas externas.

## Responsividade

O projeto possui regras específicas para desktop, tablet e celular. Os cabeçalhos, formulários, cartões, tabelas e áreas do chat são reorganizados conforme a largura da tela. O chat também ajusta o histórico em telas menores.

## Como abrir localmente

Como é possível carregar a maioria dos recursos diretamente no navegador, uma opção simples é iniciar um servidor estático na pasta do projeto:

```powers
python -m http.server 4173 --bind 127.0.0.1
```

Depois acesse `http://127.0.0.1:4173/index.html`.

O `server.js` é um servidor Express separado para um endpoint Gemini antigo, em `/chat`. O fluxo atual das páginas usa principalmente as Edge Functions do Supabase.
