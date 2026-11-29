# projeto_saludde2
projeto de saúde multidisciplinar

## Banco de dados

A estrutura completa do Supabase está em `supabase/migrations/20261128_saude_tiradentes_schema.sql`.

Execute o conteúdo desse arquivo no SQL Editor do Supabase antes de usar cadastro, autenticação e chat
com persistência de dados.

## Chat com Gemini

A Edge Function `chat-ia` fica em `supabase/functions/chat-ia/index.ts` e exige uma sessão autenticada.
Ela usa o segredo `GEMINI_API_KEY` configurado no Supabase; a chave não deve ser colocada nos arquivos do site.

Com o Supabase CLI instalado e o projeto vinculado, publique a função com:

```sh
supabase functions deploy chat-ia
```

O chat chama a função pelo cliente Supabase. As mensagens e respostas são salvas no banco de dados.
A função não repete automaticamente solicitações recusadas com HTTP 429: ela distingue cota
diária ou de uso esgotada de um limite temporário e informa o motivo ao usuário. Reenvios
sequenciais da mesma mensagem pendente reutilizam o registro existente.

O chat não usa Google Search grounding. A tabela `fontes_informacao` armazena referências,
mas não baixa nem fornece o conteúdo desses sites à IA; para isso será necessário implementar
uma etapa de recuperação de conteúdo (RAG).
