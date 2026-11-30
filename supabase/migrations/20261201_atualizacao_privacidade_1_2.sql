
BEGIN;

-- ==========================================
-- 1. CADASTRAR POLITICA DE PRIVACIDADE 1.2
-- ==========================================

INSERT INTO public.documentos_versoes (
    tipo,
    versao,
    conteudo,
    ativo
)
VALUES (
    'politica_privacidade',
    '1.2',
    $privacy$
Política de Privacidade
Versão 1.2 · 30 de novembro de 2026 · Documento informativo

1. Dados tratados

Conforme os recursos utilizados, a plataforma pode tratar:

- Dados de cadastro: nome, e-mail, telefone e data de nascimento.
- Endereço informado temporariamente na busca de unidades de saúde próximas.
- Dados de autenticação e informações técnicas necessárias para manter a sessão e proteger a conta.
- Mensagens enviadas ao chat, histórico de conversas e informações extraídas para apresentar respostas e orientações.
- Informações que você decida incluir nas mensagens, que podem revelar dados relacionados à saúde.

2. Finalidades e funcionamento do chat

Os dados são usados para criar e manter a conta, oferecer os recursos solicitados, apresentar o histórico de conversas e proteger o funcionamento da plataforma.

Quando você envia uma mensagem ao assistente, o texto e o contexto necessário da conversa são processados pela função do chat e encaminhados ao serviço de inteligência artificial Google Gemini para gerar uma resposta. As conversas também podem ser armazenadas no banco de dados da plataforma para exibição do histórico. Evite inserir informações de saúde ou dados identificáveis de terceiros que não sejam necessários.

3. Fornecedores e compartilhamento

A plataforma utiliza Supabase para autenticação e armazenamento de dados e Google Gemini para processamento de mensagens do assistente virtual.

Na busca de unidades de saúde próximas, quando você aceita o envio do endereço, ele é encaminhado ao OpenStreetMap Nominatim para geocodificação. As coordenadas resultantes são utilizadas em uma consulta ao Overpass API para procurar estabelecimentos de saúde cadastrados na região.

O endereço digitado não é enviado ao Gemini nem armazenado pelo Saúde Tiradentes nessa busca. O sistema utiliza as coordenadas para calcular a proximidade das unidades encontradas e apresentar os resultados.

Os serviços externos podem tratar registros técnicos de suas solicitações conforme suas próprias políticas de privacidade e condições de uso.

4. Dados relacionados à saúde

O cadastro atual solicita a aceitação dos Termos de Uso e a ciência da Política de Privacidade; não apresenta uma opção separada de consentimento para dados sensíveis de saúde. Ainda assim, mensagens enviadas ao chat podem conter esse tipo de dado e ser encaminhadas ao Gemini e armazenadas no histórico. A base legal e o fluxo de consentimento aplicáveis a esse tratamento precisam ser avaliados e validados antes do uso público do recurso.

5. Armazenamento e segurança

Dados de conta e conversas são armazenados nos serviços configurados para a plataforma. São aplicadas regras de acesso no banco de dados, mas nenhum serviço conectado à internet pode garantir segurança absoluta.

O endereço digitado na busca de unidades não é salvo pelo Saúde Tiradentes. Entretanto, os serviços externos utilizados podem registrar informações técnicas das solicitações, conforme suas próprias políticas.

O prazo de retenção e o procedimento de exclusão de contas e conversas ainda precisam ser definidos e divulgados pelo responsável pela plataforma.

6. Localização das unidades de saúde

A localização das unidades depende das informações cadastradas no OpenStreetMap. Portanto, a busca pode não apresentar todas as unidades existentes na região.

A distância apresentada é aproximada e calculada em linha reta entre o endereço informado e as coordenadas da unidade. Ela não corresponde necessariamente à distância percorrida pelas ruas ou ao tempo de deslocamento.

Confirme diretamente com a unidade os horários de funcionamento, os serviços disponíveis e a necessidade de agendamento.

7. Seus direitos

Nos termos da legislação de proteção de dados, você pode ter direitos de confirmação de tratamento, acesso, correção, anonimização, bloqueio, eliminação e informação sobre o uso e o compartilhamento dos seus dados, conforme aplicável.

Antes da publicação definitiva desta política, o responsável pela plataforma deve informar sua identificação e disponibilizar um canal de contato para receber e responder a essas solicitações.
$privacy$,
    TRUE
)
ON CONFLICT (tipo, versao)
DO UPDATE SET
    conteudo = EXCLUDED.conteudo,
    ativo = TRUE;


-- ==========================================
-- 2. DESATIVAR POLITICAS ANTERIORES
-- ==========================================

UPDATE public.documentos_versoes
SET ativo = FALSE
WHERE tipo = 'politica_privacidade'
  AND versao IN ('1.0', '1.1');


-- ==========================================
-- 3. ATUALIZAR FUNCAO DE CONSENTIMENTOS
-- ==========================================

CREATE OR REPLACE FUNCTION public.registrar_consentimentos(
    p_termos_aceitos BOOLEAN,
    p_privacidade_aceita BOOLEAN,
    p_sensitive_health BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_usuario_id UUID := auth.uid();
    v_termos_id BIGINT;
    v_privacidade_id BIGINT;
    v_saude_id BIGINT;
BEGIN

    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Usuario nao autenticado';
    END IF;

    IF p_termos_aceitos IS DISTINCT FROM TRUE
       OR p_privacidade_aceita IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Os aceites obrigatorios devem ser verdadeiros';
    END IF;

    IF p_sensitive_health IS NULL THEN
        RAISE EXCEPTION 'Consentimento de saude invalido';
    END IF;

    SELECT id INTO v_termos_id
    FROM public.documentos_versoes
    WHERE tipo = 'termos_uso'
      AND versao = '1.0'
      AND ativo = TRUE;

    SELECT id INTO v_privacidade_id
    FROM public.documentos_versoes
    WHERE tipo = 'politica_privacidade'
      AND versao = '1.2'
      AND ativo = TRUE;

    SELECT id INTO v_saude_id
    FROM public.documentos_versoes
    WHERE tipo = 'dados_saude'
      AND versao = '1.0'
      AND ativo = TRUE;

    IF v_termos_id IS NULL
       OR v_privacidade_id IS NULL
       OR v_saude_id IS NULL THEN
        RAISE EXCEPTION 'Versoes de consentimento nao configuradas';
    END IF;

    INSERT INTO public.consentimentos (
        usuario_id,
        documento_versao_id,
        aceito
    )
    VALUES
        (v_usuario_id, v_termos_id, TRUE),
        (v_usuario_id, v_privacidade_id, TRUE),
        (v_usuario_id, v_saude_id, p_sensitive_health)

    ON CONFLICT (usuario_id, documento_versao_id)
    DO UPDATE SET
        aceito = EXCLUDED.aceito,
        aceito_em = CASE
            WHEN public.consentimentos.aceito
                 IS DISTINCT FROM EXCLUDED.aceito
            THEN NOW()
            ELSE public.consentimentos.aceito_em
        END;

    INSERT INTO public.consentimento_manifestacoes (
        usuario_id,
        documento_versao_id,
        aceito,
        finalidade
    )
    VALUES
        (
            v_usuario_id,
            v_termos_id,
            TRUE,
            'Aceite dos Termos de Uso'
        ),
        (
            v_usuario_id,
            v_privacidade_id,
            TRUE,
            'Aceite da Politica de Privacidade'
        ),
        (
            v_usuario_id,
            v_saude_id,
            p_sensitive_health,
            'Processamento de dados sensiveis de saude'
        );

END;
$$;


-- ==========================================
-- 4. PERMISSOES DA FUNCAO
-- ==========================================

REVOKE ALL ON FUNCTION public.registrar_consentimentos(
    BOOLEAN,
    BOOLEAN,
    BOOLEAN
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_consentimentos(
    BOOLEAN,
    BOOLEAN,
    BOOLEAN
)
TO authenticated;


COMMIT;
