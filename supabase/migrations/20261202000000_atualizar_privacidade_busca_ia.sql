UPDATE public.documentos_versoes
SET conteudo = regexp_replace(
    conteudo,
    'O endereço digitado não é enviado ao Gemini nem armazenado pelo[[:space:]]+Saúde Tiradentes nessa busca\. O sistema utiliza as coordenadas[[:space:]]+para calcular a proximidade das unidades encontradas e apresentar[[:space:]]+os resultados\.',
    'O endereço digitado é enviado ao OpenStreetMap Nominatim para obter coordenadas e não é enviado ao Google Gemini nem armazenado pelo Saúde Tiradentes. Depois de calcular a unidade mais próxima, o nome, a categoria, o endereço público e a distância aproximada são enviados ao Gemini para redigir a resposta. O endereço e as coordenadas não são enviados à IA.',
    'g'
)
WHERE tipo = 'politica_privacidade'
  AND versao = '1.2'
  AND ativo = TRUE;
