REVOKE SELECT ON public.usuarios
    FROM anon, authenticated;
GRANT SELECT (
    id,
    papel_id,
    nome,
    email,
    telefone,
    nascimento,
    ativo,
    criado_em,
    atualizado_em
)
ON public.usuarios TO authenticated;

DROP POLICY IF EXISTS "Consultar proprio perfil ou admin"
    ON public.usuarios;
CREATE POLICY "Consultar proprio perfil"
ON public.usuarios
FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar proprios consentimentos"
    ON public.consentimentos;
CREATE POLICY "Consultar proprios consentimentos"
ON public.consentimentos
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar conversas proprias ou admin"
    ON public.conversas;
CREATE POLICY "Consultar conversas proprias"
ON public.conversas
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar mensagens proprias ou admin"
    ON public.mensagens;
CREATE POLICY "Consultar mensagens proprias"
ON public.mensagens
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar avaliacoes proprias ou admin"
    ON public.avaliacoes;
CREATE POLICY "Consultar proprias avaliacoes"
ON public.avaliacoes
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar sintomas das proprias avaliacoes"
    ON public.avaliacao_sintomas;
CREATE POLICY "Consultar sintomas das proprias avaliacoes"
ON public.avaliacao_sintomas
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar fontes das proprias avaliacoes"
    ON public.avaliacao_fontes;
CREATE POLICY "Consultar fontes das proprias avaliacoes"
ON public.avaliacao_fontes
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Consultar proprias manifestacoes"
    ON public.consentimento_manifestacoes;
CREATE POLICY "Consultar proprias manifestacoes"
ON public.consentimento_manifestacoes
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.administrador_listar_usuarios()
RETURNS TABLE (
    id UUID,
    nome TEXT,
    email TEXT,
    ativo BOOLEAN,
    criado_em TIMESTAMPTZ,
    papel TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT public.e_administrador() THEN
        RAISE EXCEPTION 'Acesso restrito a administradores'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        u.id,
        u.nome,
        u.email,
        u.ativo,
        u.criado_em,
        p.nome
    FROM public.usuarios AS u
    JOIN public.papeis AS p ON p.id = u.papel_id
    ORDER BY u.criado_em DESC, u.id;
END;
$$;

REVOKE ALL ON FUNCTION public.administrador_listar_usuarios()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.administrador_listar_usuarios()
    TO authenticated;

CREATE OR REPLACE FUNCTION public.administrador_definir_papel(
    p_usuario_id UUID,
    p_administrador BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_papel_administrador BIGINT;
    v_papel_usuario BIGINT;
    v_papel_atual BIGINT;
    v_usuario_ativo BOOLEAN;
    v_administradores_ativos BIGINT;
BEGIN
    IF NOT public.e_administrador() THEN
        RAISE EXCEPTION 'Acesso restrito a administradores'
            USING ERRCODE = '42501';
    END IF;

    IF p_usuario_id IS NULL OR p_administrador IS NULL THEN
        RAISE EXCEPTION 'Informe o usuário e o papel desejado'
            USING ERRCODE = '22004';
    END IF;

    SELECT id INTO v_papel_administrador
    FROM public.papeis
    WHERE nome = 'administrador'
    FOR UPDATE;

    SELECT id INTO v_papel_usuario
    FROM public.papeis
    WHERE nome = 'usuario';

    IF v_papel_administrador IS NULL OR v_papel_usuario IS NULL THEN
        RAISE EXCEPTION 'Papéis de usuário não configurados';
    END IF;

    IF NOT public.e_administrador() THEN
        RAISE EXCEPTION 'Acesso restrito a administradores'
            USING ERRCODE = '42501';
    END IF;

    SELECT papel_id, ativo
    INTO v_papel_atual, v_usuario_ativo
    FROM public.usuarios
    WHERE id = p_usuario_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Usuário não encontrado'
            USING ERRCODE = 'P0002';
    END IF;

    IF p_administrador AND NOT v_usuario_ativo THEN
        RAISE EXCEPTION 'Não é possível conceder acesso administrativo a uma conta inativa'
            USING ERRCODE = '22023';
    END IF;

    IF v_papel_atual = v_papel_administrador
       AND NOT p_administrador
       AND v_usuario_ativo THEN
        SELECT COUNT(*) INTO v_administradores_ativos
        FROM public.usuarios
        WHERE papel_id = v_papel_administrador
          AND ativo = TRUE;

        IF v_administradores_ativos <= 1 THEN
            RAISE EXCEPTION 'A plataforma precisa manter ao menos um administrador ativo'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    UPDATE public.usuarios
    SET papel_id = CASE
        WHEN p_administrador THEN v_papel_administrador
        ELSE v_papel_usuario
    END
    WHERE id = p_usuario_id;

    INSERT INTO public.logs_auditoria (
        usuario_id,
        acao,
        tabela,
        registro_id,
        detalhes
    )
    VALUES (
        auth.uid(),
        'alterar_papel_usuario',
        'usuarios',
        p_usuario_id::TEXT,
        jsonb_build_object('administrador', p_administrador)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.administrador_definir_papel(UUID, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.administrador_definir_papel(UUID, BOOLEAN)
    TO authenticated;

CREATE OR REPLACE FUNCTION public.sincronizar_email_usuario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.usuarios
    SET email = COALESCE(NEW.email, '')
    WHERE id = NEW.id;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sincronizar_email_usuario()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sincronizar_email_usuario
    ON auth.users;
CREATE TRIGGER sincronizar_email_usuario
AFTER UPDATE OF email ON auth.users
FOR EACH ROW
WHEN (OLD.email IS DISTINCT FROM NEW.email)
EXECUTE FUNCTION public.sincronizar_email_usuario();
