
BEGIN;

-- ==========================================
-- 1. DESATIVAR POLITICAS ANTIGAS
-- ==========================================

UPDATE public.documentos_versoes
SET ativo = FALSE
WHERE tipo = 'politica_privacidade'
  AND versao IN ('1.0', '1.1');


-- ==========================================
-- 2. CADASTRAR POLITICA 1.2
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
    $privacy$Política de Privacidade
Versão 1.2 · 30 de novembro de 2026 · Documento informativo

1. Dados tratados

Conforme os recursos utilizados, a plataforma pode tratar nome, e-mail, telefone, data de nascimento, dados técnicos de autenticação, mensagens, histórico do chat e informações de saúde que você decida incluir nas mensagens.

Para a busca de unidades próximas, o endereço digitado é enviado temporariamente ao OpenStreetMap Nominatim para geocodificação. As coordenadas resultantes são utilizadas para consultar unidades de saúde no Overpass API. O endereço digitado não é armazenado pelo Saúde Tiradentes.

2. Finalidades e funcionamento do chat

Os dados são utilizados para criar e manter a conta, oferecer os recursos solicitados, apresentar o histórico de conversas e proteger o funcionamento da plataforma.

As mensagens e o contexto necessário da conversa são processados pela função do chat e encaminhados ao Google Gemini para gerar respostas. As conversas também podem ser armazenadas para exibição do histórico.

3. Fornecedores e compartilhamento

A plataforma utiliza Supabase para autenticação e armazenamento e Google Gemini para processamento do chat.

Na busca de unidades próximas, quando o usuário confirma o compartilhamento, o endereço é enviado ao OpenStreetMap Nominatim para localizar as coordenadas. Essas coordenadas e a categoria selecionada são utilizadas em consultas ao Overpass API.

O resultado da busca é apresentado pelo próprio Saúde Tiradentes, sem necessidade de encaminhar o endereço ou os dados da unidade ao Gemini.

Os fornecedores externos podem tratar os dados técnicos necessários ao funcionamento dos respectivos serviços, conforme suas próprias políticas.

4. Dados relacionados à saúde

As mensagens enviadas ao chat podem conter dados relacionados à saúde e ser encaminhadas ao Gemini e armazenadas no histórico.

O tratamento desses dados exige atenção especial, e sua base legal, finalidade, transparência e fluxo de consentimento devem ser avaliados e validados antes do uso público do recurso.

5. Armazenamento e segurança

Dados de conta e conversas são armazenados nos serviços configurados para a plataforma.

São aplicadas regras de acesso no banco de dados, mas nenhum serviço conectado à internet pode garantir segurança absoluta.

O prazo de retenção e o procedimento de exclusão de contas e conversas devem ser definidos e divulgados pelo responsável pela plataforma.

6. Busca de unidades de saúde

A busca utiliza dados disponibilizados pelo OpenStreetMap. A disponibilidade e a precisão das informações dependem dos dados cadastrados pela comunidade.

A distância apresentada é aproximada e calculada em linha reta, não representando necessariamente o percurso real pelas ruas.

O resultado não garante que todas as unidades existentes na região estejam cadastradas ou atualizadas.

7. Seus direitos

Nos termos da legislação de proteção de dados, você pode ter direitos de confirmação de tratamento, acesso, correção, anonimização, bloqueio, eliminação e informação sobre o uso e o compartilhamento dos seus dados, conforme aplicável.

O responsável pela plataforma deve informar sua identificação e disponibilizar um canal de contato para solicitações.$privacy$,
    TRUE
)
ON CONFLICT (tipo, versao)
DO UPDATE SET
    conteudo = EXCLUDED.conteudo,
    ativo = TRUE;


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

    -- Buscar Termos de Uso 1.0
    SELECT id INTO v_termos_id
    FROM public.documentos_versoes
    WHERE tipo = 'termos_uso'
      AND versao = '1.0'
      AND ativo = TRUE;

    -- Buscar Politica de Privacidade 1.2
    SELECT id INTO v_privacidade_id
    FROM public.documentos_versoes
    WHERE tipo = 'politica_privacidade'
      AND versao = '1.2'
      AND ativo = TRUE;

    -- Buscar Dados de Saude 1.0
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

    -- Registrar ou atualizar os consentimentos atuais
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

    -- Registrar as manifestacoes realizadas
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
