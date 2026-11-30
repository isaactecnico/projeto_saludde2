-- Versoes publicadas dos documentos apresentados no cadastro.
ALTER TABLE public.documentos_versoes
    DROP CONSTRAINT IF EXISTS documentos_versoes_tipo_check;

ALTER TABLE public.documentos_versoes
    ADD CONSTRAINT documentos_versoes_tipo_check
    CHECK (tipo IN (
        'termos_uso',
        'politica_privacidade',
        'dados_saude'
    ));

INSERT INTO public.documentos_versoes (tipo, versao, conteudo, ativo)
VALUES
    (
        'termos_uso',
        '1.0',
        $terms$Termos de Uso
Versão 1.0 · 29 de novembro de 2026 · Documento informativo

1. Sobre a plataforma
O Saúde Tiradentes é uma plataforma digital de caráter informativo que reúne recursos de acesso a informações e serviços relacionados à saúde, incluindo uma área de conversa com assistente virtual e conteúdo de localização.

2. Cadastro e segurança da conta
Para criar uma conta, forneça informações corretas e mantenha suas credenciais em sigilo. As atividades realizadas com sua conta poderão ser associadas a ela. Avise o responsável pela plataforma se suspeitar de acesso não autorizado.

3. Informações de saúde e assistente virtual
As respostas do assistente são geradas por inteligência artificial e têm finalidade geral e informativa. Elas podem estar incompletas ou incorretas, não constituem diagnóstico, prescrição ou atendimento profissional e não substituem a avaliação de um profissional de saúde.

Em uma emergência médica, procure atendimento imediato. No Brasil, o SAMU pode ser acionado pelo número 192. Não use o chat para obter ajuda emergencial.

4. Uso adequado
Use a plataforma de forma lícita e respeitosa. Não tente acessar contas, dados ou sistemas sem autorização, interferir no funcionamento do serviço ou enviar conteúdo ilegal. Evite compartilhar no chat dados que identifiquem você ou outras pessoas quando isso não for necessário.

5. Disponibilidade e serviços externos
Recursos, informações e disponibilidade podem mudar. Mapas e outros conteúdos externos podem depender de serviços de terceiros, sujeitos às próprias condições e políticas de privacidade.

6. Alterações dos termos
Estes termos podem ser atualizados para refletir mudanças no serviço. Alterações relevantes devem ser apresentadas aos usuários antes de sua aplicação, conforme a legislação aplicável.$terms$,
        TRUE
    ),
    (
        'politica_privacidade',
        '1.0',
        $privacy$Política de Privacidade
Versão 1.0 · 29 de novembro de 2026 · Documento informativo

1. Dados tratados
Conforme os recursos utilizados, a plataforma pode tratar:
- Dados de cadastro: nome, e-mail, telefone, endereço e data de nascimento.
- Dados de autenticação e informações técnicas necessárias para manter a sessão e proteger a conta.
- Mensagens enviadas ao chat, histórico de conversas e informações extraídas para apresentar respostas e orientações.
- Informações que você decida incluir nas mensagens, que podem revelar dados relacionados à saúde.

2. Finalidades e funcionamento do chat
Os dados são usados para criar e manter a conta, oferecer os recursos solicitados, apresentar o histórico de conversas e proteger o funcionamento da plataforma.

Quando você envia uma mensagem ao assistente, o texto e o contexto necessário da conversa são processados pela função do chat e encaminhados ao serviço de inteligência artificial Google Gemini para gerar uma resposta. As conversas também podem ser armazenadas no banco de dados da plataforma para exibição do histórico. Evite inserir informações de saúde ou dados identificáveis de terceiros que não sejam necessários.

3. Fornecedores e compartilhamento
A plataforma utiliza Supabase para autenticação e armazenamento de dados e Google Gemini para processamento de mensagens do assistente. A página de mapa pode carregar conteúdo do Google Maps. Esses fornecedores podem receber os dados necessários ao funcionamento dos respectivos recursos e estão sujeitos às suas próprias políticas e condições.

Não declare informações de terceiros no chat sem autorização. Dados também poderão ser tratados quando necessário para cumprir obrigações legais ou proteger direitos, conforme a legislação.

4. Dados relacionados à saúde
O cadastro atual solicita a aceitação dos Termos de Uso e a ciência da Política de Privacidade; não apresenta uma opção separada de consentimento para dados sensíveis de saúde. Ainda assim, mensagens enviadas ao chat podem conter esse tipo de dado e ser encaminhadas ao Gemini e armazenadas no histórico. A base legal e o fluxo de consentimento aplicáveis a esse tratamento precisam ser avaliados e validados antes do uso público do recurso.

5. Armazenamento e segurança
Dados de conta e conversas são armazenados nos serviços configurados para a plataforma. São aplicadas regras de acesso no banco de dados, mas nenhum serviço conectado à internet pode garantir segurança absoluta.

O prazo de retenção e o procedimento de exclusão de contas e conversas ainda precisam ser definidos e divulgados pelo responsável pela plataforma.

6. Seus direitos
Nos termos da legislação de proteção de dados, você pode ter direitos de confirmação de tratamento, acesso, correção, anonimização, bloqueio, eliminação e informação sobre o uso e o compartilhamento dos seus dados, conforme aplicável.

Antes da publicação definitiva desta política, o responsável pela plataforma deve informar sua identificação e disponibilizar um canal de contato para receber e responder a essas solicitações.$privacy$,
        TRUE
    ),
    (
        'dados_saude',
        '1.0',
        'Autorizacao para tratamento de dados pessoais sensiveis de saude nas finalidades informadas na Politica de Privacidade.',
        TRUE
    )
ON CONFLICT (tipo, versao) DO UPDATE
SET ativo = TRUE;

CREATE TABLE IF NOT EXISTS public.consentimento_manifestacoes (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
    documento_versao_id BIGINT NOT NULL REFERENCES public.documentos_versoes(id),
    aceito BOOLEAN NOT NULL,
    finalidade TEXT,
    manifestado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consentimento_manifestacoes_usuario
    ON public.consentimento_manifestacoes(usuario_id);

ALTER TABLE public.consentimento_manifestacoes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.consentimento_manifestacoes
    FROM anon, authenticated;
GRANT SELECT ON public.consentimento_manifestacoes
    TO authenticated;

DROP POLICY IF EXISTS "Consultar proprias manifestacoes"
    ON public.consentimento_manifestacoes;
CREATE POLICY "Consultar proprias manifestacoes"
ON public.consentimento_manifestacoes
FOR SELECT TO authenticated
USING (
    usuario_id = (SELECT auth.uid())
    OR (SELECT public.e_administrador())
);

DROP POLICY IF EXISTS "Registrar propria manifestacao"
    ON public.consentimento_manifestacoes;

REVOKE ALL ON public.consentimentos
    FROM anon, authenticated;
GRANT SELECT ON public.consentimentos TO authenticated;

DROP POLICY IF EXISTS "Registrar proprio consentimento"
    ON public.consentimentos;

DROP FUNCTION IF EXISTS public.registrar_consentimentos(BOOLEAN);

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
        RAISE EXCEPTION 'O consentimento de saude deve ser verdadeiro ou falso';
    END IF;

    SELECT id INTO v_termos_id
    FROM public.documentos_versoes
    WHERE tipo = 'termos_uso'
      AND versao = '1.0'
      AND ativo = TRUE;

    SELECT id INTO v_privacidade_id
    FROM public.documentos_versoes
    WHERE tipo = 'politica_privacidade'
      AND versao = '1.0'
      AND ativo = TRUE;

    SELECT id INTO v_saude_id
    FROM public.documentos_versoes
    WHERE tipo = 'dados_saude'
      AND versao = '1.0'
      AND ativo = TRUE;

    IF v_termos_id IS NULL OR v_privacidade_id IS NULL OR v_saude_id IS NULL THEN
        RAISE EXCEPTION 'Versoes de consentimento nao configuradas';
    END IF;

    INSERT INTO public.consentimentos (
        usuario_id, documento_versao_id, aceito
    )
    VALUES
        (v_usuario_id, v_termos_id, TRUE),
        (v_usuario_id, v_privacidade_id, TRUE),
        (v_usuario_id, v_saude_id, p_sensitive_health)
    ON CONFLICT (usuario_id, documento_versao_id)
    DO UPDATE SET aceito = EXCLUDED.aceito,
                  aceito_em = CASE
                      WHEN public.consentimentos.aceito IS DISTINCT FROM EXCLUDED.aceito
                      THEN NOW()
                      ELSE public.consentimentos.aceito_em
                  END;

    INSERT INTO public.consentimento_manifestacoes (
        usuario_id, documento_versao_id, aceito, finalidade
    )
    VALUES
        (v_usuario_id, v_termos_id, TRUE, 'Criacao da conta'),
        (v_usuario_id, v_privacidade_id, TRUE, 'Criacao da conta'),
        (
            v_usuario_id,
            v_saude_id,
            p_sensitive_health,
            'Processamento de dados sensiveis de saude'
        );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_consentimentos(BOOLEAN, BOOLEAN, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_consentimentos(BOOLEAN, BOOLEAN, BOOLEAN)
    TO authenticated;
