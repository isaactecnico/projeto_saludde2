
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get(
    "SUPABASE_SERVICE_ROLE_KEY"
)!;
const ATUALIZAR_FONTES_SECRET = Deno.env.get(
    "ATUALIZAR_FONTES_SECRET"
)!;

const MAX_NEWS_AGE_DAYS = 365;
const MAX_PAGES_PER_SOURCE = 3;
const REQUEST_TIMEOUT_MS = 6000;
const MAX_HTML_LENGTH = 1_000_000;
const MAX_CONTENT_LENGTH = 16000;
const MIN_CONTENT_LENGTH = 600;
const MAX_ERRORS_RETURNED = 20;

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

const SOURCE_CONFIG: Record<number, {
    domains: string[];
    seeds: string[];
}> = {
    1: {
        domains: ["who.int"],
        seeds: [
            "https://www.who.int/pt/health-topics"
        ]
    },

    2: {
        domains: ["gov.br"],
        seeds: [
            "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/",
            "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a",
            "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/d",
            "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s"
        ]
    },

    3: {
        domains: ["paho.org"],
        seeds: [
            "https://www.paho.org/pt/topicos"
        ]
    },

    4: {
        domains: ["fiocruz.br"],
        seeds: [
            "https://iff.fiocruz.br/index.php/pt/assuntos/informativos",
            "https://www.educare.fiocruz.br/"
        ]
    },

    5: {
        domains: ["cdc.gov"],
        seeds: []
    }
};

const HEALTH_TERMS = [
    "saude",
    "doenca",
    "doencas",
    "sintoma",
    "sintomas",
    "prevencao",
    "tratamento",
    "diagnostico",
    "medico",
    "medicina",
    "paciente",
    "hospital",
    "vacina",
    "vacinacao",
    "imunizacao",
    "infeccao",
    "virus",
    "bacteria",
    "febre",
    "dor",
    "inflamacao",
    "pressao arterial",
    "diabetes",
    "hipertensao",
    "cancer",
    "dengue",
    "zika",
    "chikungunya",
    "gripe",
    "influenza",
    "covid",
    "tuberculose",
    "hepatite",
    "hiv",
    "aids",
    "malaria",
    "obesidade",
    "alimentacao",
    "nutricao",
    "saude mental",
    "depressao",
    "ansiedade",
    "saude bucal",
    "saude da mulher",
    "saude da crianca",
    "saude do adolescente",
    "saude do idoso",
    "gravidez",
    "gestacao",
    "amamentacao",
    "saneamento",
    "agua potavel",
    "atividade fisica",
    "exercicio fisico",
    "doenca cardiovascular",
    "doenca respiratoria",
    "sistema imunologico",
    "sistema respiratorio",
    "sistema digestivo",
    "atencao primaria",
    "atencao basica",
    "unidade basica de saude",
    "sus",
    "vigilancia epidemiologica"
];

const EDUCATIONAL_TERMS = [
    "o que e",
    "saiba mais",
    "sinais e sintomas",
    "causas",
    "como prevenir",
    "como evitar",
    "formas de prevencao",
    "orientacoes",
    "cuidados",
    "recomendacoes",
    "perguntas frequentes",
    "informacoes sobre",
    "tratamento e prevencao",
    "quando procurar atendimento"
];

const BRAZILIAN_PORTUGUESE_CUES = [
    "voce",
    "ministerio da saude",
    "sistema unico de saude",
    "sus",
    "unidade basica de saude",
    "atencao basica",
    "atencao primaria",
    "municipio",
    "fiocruz",
    "anvisa",
    "equipe de saude",
    "agente comunitario de saude",
    "pronto atendimento",
    "secretaria de saude",
    "vacinacao"
];

const PORTUGAL_CUES = [
    "utilizador",
    "utilizadores",
    "ficheiro",
    "ecrã",
    "telemovel",
    "telemóvel",
    "utente",
    "utentes",
    "equipa de saude",
    "rastreio",
    "autarquia",
    "contacte-nos"
];

function normalize(value: string): string {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function decodeEntities(value: string): string {
    const entities: Record<string, string> = {
        amp: "&",
        quot: '"',
        apos: "'",
        nbsp: " ",
        lt: "<",
        gt: ">",
        ndash: "–",
        mdash: "—",
        rsquo: "’",
        lsquo: "‘",
        rdquo: "”",
        ldquo: "“",
        hellip: "…",
        copy: "©"
    };

    return value.replace(
        /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
        (match, entity) => {
            if (entity.startsWith("#x")) {
                return String.fromCodePoint(
                    parseInt(entity.substring(2), 16)
                );
            }

            if (entity.startsWith("#")) {
                return String.fromCodePoint(
                    parseInt(entity.substring(1), 10)
                );
            }

            return entities[entity.toLowerCase()] ?? match;
        }
    );
}

function getAttribute(
    tag: string,
    attribute: string
): string | null {
    const regex = new RegExp(
        `${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
        "i"
    );

    const match = tag.match(regex);

    return match
        ? decodeEntities(match[1] ?? match[2] ?? match[3] ?? "")
        : null;
}

function stripHtml(html: string): string {
    return decodeEntities(
        html
            .replace(/<!--[\s\S]*?-->/g, " ")
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
            .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
            .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
            .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, " ")
            .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, " ")
            .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, " ")
            .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, " ")
            .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, " ")
            .replace(/<[^>]+>/g, " ")
    )
        .replace(/Opens in a new window/gi, " ")
        .replace(/Copied to clipboard/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function extractTitle(html: string): string {
    const ogTitle = html.match(
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    );

    if (ogTitle?.[1]) {
        return decodeEntities(ogTitle[1]).trim();
    }

    const h1 = html.match(
        /<h1\b[^>]*>([\s\S]*?)<\/h1>/i
    );

    if (h1?.[1]) {
        return stripHtml(h1[1]).slice(0, 300);
    }

    const title = html.match(
        /<title\b[^>]*>([\s\S]*?)<\/title>/i
    );

    return title?.[1]
        ? stripHtml(title[1]).slice(0, 300)
        : "Conteúdo de saúde";
}

function extractMainText(html: string): string {
    let content = html;

    const main = html.match(
        /<main\b[^>]*>([\s\S]*?)<\/main>/i
    );

    const article = html.match(
        /<article\b[^>]*>([\s\S]*?)<\/article>/i
    );

    if (main?.[1]) {
        content = main[1];
    } else if (article?.[1]) {
        content = article[1];
    } else {
        const body = html.match(
            /<body\b[^>]*>([\s\S]*?)<\/body>/i
        );

        if (body?.[1]) {
            content = body[1];
        }
    }

    return stripHtml(content)
        .slice(0, MAX_CONTENT_LENGTH);
}

function getMetaContent(
    html: string,
    acceptedNames: string[]
): string | null {
    const tags = html.match(/<meta\b[^>]*>/gi) ?? [];

    for (const tag of tags) {
        const name = (
            getAttribute(tag, "property") ??
            getAttribute(tag, "name") ??
            ""
        ).toLowerCase();

        if (acceptedNames.includes(name)) {
            return getAttribute(tag, "content");
        }
    }

    return null;
}

function extractLocale(html: string): string {
    const htmlTag = html.match(/<html\b[^>]*>/i);

    const language = htmlTag?.[0]
        ? getAttribute(htmlTag[0], "lang")
        : null;

    const ogLocale = getMetaContent(html, ["og:locale"]);

    return (language ?? ogLocale ?? "").toLowerCase().replace("_", "-");
}

function countTerms(
    text: string,
    terms: string[]
): number {
    const normalized = normalize(text);

    return terms.filter(term =>
        normalized.includes(normalize(term))
    ).length;
}

function isBrazilianPortuguese(
    html: string,
    text: string,
    url: string
): boolean {
    const locale = extractLocale(html);
    const host = new URL(url).hostname.toLowerCase();

    const brazilianDomain =
        host === "gov.br" ||
        host.endsWith(".gov.br") ||
        host === "fiocruz.br" ||
        host.endsWith(".fiocruz.br");

    const portugalTerms = countTerms(text, PORTUGAL_CUES);
    const brazilTerms = countTerms(
        text,
        BRAZILIAN_PORTUGUESE_CUES
    );

    if (
        locale.startsWith("en") ||
        locale.startsWith("es") ||
        locale.startsWith("pt-pt")
    ) {
        return false;
    }

    if (portugalTerms >= 2) {
        return false;
    }

    if (
        locale === "pt-br" ||
        locale === "pt-br-x"
    ) {
        return true;
    }

    if (locale === "pt" && brazilianDomain) {
        return true;
    }

    if (locale === "pt" && brazilTerms >= 2) {
        return true;
    }

    if (!locale && brazilTerms >= 3 && brazilianDomain) {
        return true;
    }

    if (!locale && brazilTerms >= 4) {
        return true;
    }

    return false;
}

function isAllowedUrl(
    sourceId: number,
    value: string
): boolean {
    try {
        const url = new URL(value);

        if (url.protocol !== "https:") {
            return false;
        }

        if (url.username || url.password) {
            return false;
        }

        const config = SOURCE_CONFIG[sourceId];

        if (!config) {
            return false;
        }

        const host = url.hostname.toLowerCase();

        return config.domains.some(domain =>
            host === domain || host.endsWith(`.${domain}`)
        );
    } catch {
        return false;
    }
}

function normalizeUrl(value: string): string | null {
    try {
        const url = new URL(value);

        url.hash = "";

        for (const key of [...url.searchParams.keys()]) {
            if (
                key.toLowerCase().startsWith("utm_") ||
                ["fbclid", "gclid", "ref", "source"].includes(
                    key.toLowerCase()
                )
            ) {
                url.searchParams.delete(key);
            }
        }

        return url.toString();
    } catch {
        return null;
    }
}

function isUsablePageUrl(value: string): boolean {
    const url = new URL(value);
    const path = url.pathname.toLowerCase();

    if (
        /\.(pdf|jpg|jpeg|png|gif|svg|webp|zip|xml|css|js|mp4|mp3)$/i.test(path)
    ) {
        return false;
    }

    const blocked = [
        "/login",
        "/logout",
        "/entrar",
        "/cadastro",
        "/contato",
        "/contact",
        "/privacy",
        "/privacidade",
        "/cookies",
        "/termos",
        "/search",
        "/busca",
        "/tag/",
        "/category/",
        "/categoria/"
    ];

    return !blocked.some(term => path.includes(term));
}

function isNewsUrl(value: string): boolean {
    const path = normalize(value);

    return [
        "/noticias/",
        "/noticia/",
        "/news/",
        "/press/",
        "/comunicados/",
        "/imprensa/"
    ].some(term => path.includes(term));
}

function isEducationalUrl(value: string): boolean {
    const path = normalize(value);

    return [
        "/saude-de-a-a-z/",
        "/health-topics/",
        "/topicos/",
        "/informativos",
        "/resource/show",
        "/doencas/",
        "/condicoes/",
        "/assuntos/"
    ].some(term => path.includes(term));
}

function extractPublicationDate(html: string): string | null {
    const metaDate = getMetaContent(html, [
        "article:published_time",
        "datepublished",
        "date_published",
        "publishdate"
    ]);

    let value = metaDate;

    if (!value) {
        const jsonDate = html.match(
            /["']datePublished["']\s*:\s*["']([^"']+)["']/i
        );

        value = jsonDate?.[1] ?? null;
    }

    if (!value) {
        return null;
    }

    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return parsed.toISOString().slice(0, 10);
}

function isRecentPublication(date: string): boolean {
    const published = new Date(`${date}T00:00:00Z`);
    const now = new Date();

    const age =
        (now.getTime() - published.getTime()) /
        (1000 * 60 * 60 * 24);

    return age >= 0 && age <= MAX_NEWS_AGE_DAYS;
}

function isHealthRelevant(text: string): boolean {
    return countTerms(text, HEALTH_TERMS) >= 2;
}

function isEducationalContent(
    url: string,
    text: string
): boolean {
    return (
        isEducationalUrl(url) ||
        countTerms(text, EDUCATIONAL_TERMS) >= 2
    );
}

function classifyContent(
    url: string,
    text: string
): "noticia" | "educativo" | null {
    if (!isHealthRelevant(text)) {
        return null;
    }

    if (isNewsUrl(url)) {
        return "noticia";
    }

    if (isEducationalContent(url, text)) {
        return "educativo";
    }

    return null;
}

async function fetchHtml(
    sourceId: number,
    initialUrl: string
): Promise<{ url: string; html: string }> {
    let currentUrl = initialUrl;

    for (let redirectCount = 0; redirectCount <= 3; redirectCount++) {
        if (!isAllowedUrl(sourceId, currentUrl)) {
            throw new Error("Domínio não autorizado.");
        }

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            REQUEST_TIMEOUT_MS
        );

        let response: Response;

        try {
            response = await fetch(currentUrl, {
                method: "GET",
                redirect: "manual",
                signal: controller.signal,
                headers: {
                    "User-Agent": "SaudeTiradentesBot/1.0",
                    "Accept": "text/html,application/xhtml+xml"
                }
            });
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
                throw new Error("Tempo limite da requisição excedido.");
            }

            throw new Error("Falha ao acessar a página.");
        } finally {
            clearTimeout(timeout);
        }

        if (
            [301, 302, 303, 307, 308].includes(response.status)
        ) {
            const location = response.headers.get("location");

            await response.body?.cancel();

            if (!location || redirectCount === 3) {
                throw new Error("Redirecionamento inválido ou excessivo.");
            }

            currentUrl = new URL(location, currentUrl).toString();

            if (!isAllowedUrl(sourceId, currentUrl)) {
                throw new Error("Redirecionamento para domínio não autorizado.");
            }

            continue;
        }

        if (!response.ok) {
            throw new Error(`Página respondeu HTTP ${response.status}.`);
        }

        const contentType = (
            response.headers.get("content-type") ?? ""
        ).toLowerCase();

        if (
            contentType &&
            !contentType.includes("text/html") &&
            !contentType.includes("application/xhtml+xml")
        ) {
            throw new Error("O endereço não retornou uma página HTML.");
        }

        const contentLength = Number(
            response.headers.get("content-length") ?? 0
        );

        if (contentLength > MAX_HTML_LENGTH) {
            throw new Error("Página excede o tamanho permitido.");
        }

        const html = await response.text();

        if (html.length > MAX_HTML_LENGTH) {
            throw new Error("Página excede o tamanho permitido.");
        }

        return {
            url: currentUrl,
            html
        };
    }

    throw new Error("Não foi possível acessar a página.");
}

function extractLinks(
    sourceId: number,
    html: string,
    baseUrl: string
): Array<{ url: string; label: string; score: number }> {
    const links: Array<{
        url: string;
        label: string;
        score: number;
    }> = [];

    const regex = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

    let match: RegExpExecArray | null;

    while ((match = regex.exec(html)) !== null) {
        const href = decodeEntities(
            match[1] ?? match[2] ?? match[3] ?? ""
        ).trim();

        const label = stripHtml(match[4] ?? "");

        if (!href || !label) {
            continue;
        }

        if (
            href.startsWith("#") ||
            href.startsWith("mailto:") ||
            href.startsWith("tel:") ||
            href.startsWith("javascript:")
        ) {
            continue;
        }

        let absoluteUrl: string;

        try {
            absoluteUrl = new URL(href, baseUrl).toString();
        } catch {
            continue;
        }

        const normalizedUrl = normalizeUrl(absoluteUrl);

        if (
            !normalizedUrl ||
            !isAllowedUrl(sourceId, normalizedUrl) ||
            !isUsablePageUrl(normalizedUrl)
        ) {
            continue;
        }

        const combined = normalize(
            `${label} ${new URL(normalizedUrl).pathname}`
        );

        const healthScore = countTerms(
            combined,
            HEALTH_TERMS
        );

        const educationalScore = countTerms(
            combined,
            EDUCATIONAL_TERMS
        );

        const score =
            healthScore * 5 +
            educationalScore * 3 +
            (isEducationalUrl(normalizedUrl) ? 8 : 0) +
            (label.length > 15 ? 2 : 0);

        if (score <= 0) {
            continue;
        }

        links.push({
            url: normalizedUrl,
            label,
            score
        });
    }

    const unique = new Map<string, {
        url: string;
        label: string;
        score: number;
    }>();

    for (const link of links) {
        const previous = unique.get(link.url);

        if (!previous || link.score > previous.score) {
            unique.set(link.url, link);
        }
    }

    return [...unique.values()].sort(
        (a, b) => b.score - a.score
    );
}

async function saveContent(
    sourceId: number,
    title: string,
    url: string,
    content: string,
    type: "noticia" | "educativo",
    publicationDate: string | null
): Promise<"inserido" | "atualizado" | "sem_alteracao"> {
    const { data: existing, error: searchError } = await supabase
        .from("conteudos_fontes")
        .select(
            "id,titulo,conteudo,ativo,tipo_conteudo,data_publicacao,idioma"
        )
        .eq("fonte_id", sourceId)
        .eq("url_referencia", url)
        .limit(1)
        .maybeSingle();

    if (searchError) {
        throw new Error(
            `Erro ao consultar conteúdo: ${searchError.message}`
        );
    }

    if (existing && existing.ativo === false) {
        return "sem_alteracao";
    }

    const values = {
        titulo: title.slice(0, 300),
        conteudo: content.slice(0, MAX_CONTENT_LENGTH),
        url_referencia: url,
        tipo_conteudo: type,
        data_publicacao: publicationDate,
        idioma: "pt-BR",
        atualizado_em: new Date().toISOString()
    };

    if (existing) {
        const sameContent =
            existing.titulo === values.titulo &&
            existing.conteudo === values.conteudo &&
            existing.tipo_conteudo === values.tipo_conteudo &&
            existing.data_publicacao === values.data_publicacao &&
            existing.idioma === values.idioma;

        if (sameContent) {
            return "sem_alteracao";
        }

        const { error } = await supabase
            .from("conteudos_fontes")
            .update(values)
            .eq("id", existing.id);

        if (error) {
            throw new Error(
                `Erro ao atualizar conteúdo: ${error.message}`
            );
        }

        return "atualizado";
    }

    const { error } = await supabase
        .from("conteudos_fontes")
        .insert({
            fonte_id: sourceId,
            ...values,
            ativo: true
        });

    if (error) {
        throw new Error(
            `Erro ao inserir conteúdo: ${error.message}`
        );
    }

    return "inserido";
}

async function processPage(
    sourceId: number,
    url: string
): Promise<{
    status: "inserido" | "atualizado" | "sem_alteracao" |
        "idioma_rejeitado" | "conteudo_rejeitado" |
        "noticia_antiga";
    title?: string;
}> {
    const page = await fetchHtml(sourceId, url);

    const title = extractTitle(page.html);
    const content = extractMainText(page.html);

    if (content.length < MIN_CONTENT_LENGTH) {
        return { status: "conteudo_rejeitado" };
    }

    if (
        !isBrazilianPortuguese(
            page.html,
            `${title} ${content}`,
            page.url
        )
    ) {
        return { status: "idioma_rejeitado" };
    }

    const type = classifyContent(page.url, content);

    if (!type) {
        return { status: "conteudo_rejeitado" };
    }

    let publicationDate: string | null = null;

    if (type === "noticia") {
        publicationDate = extractPublicationDate(page.html);

        if (
            !publicationDate ||
            !isRecentPublication(publicationDate)
        ) {
            return { status: "noticia_antiga" };
        }
    }

    const result = await saveContent(
        sourceId,
        title,
        page.url,
        content,
        type,
        publicationDate
    );

    return {
        status: result,
        title
    };
}

async function processSource(source: {
    id: number;
    nome: string;
}): Promise<Record<string, unknown>> {
    const config = SOURCE_CONFIG[source.id];

    const report = {
        fonte: source.nome,
        sementes_consultadas: 0,
        links_encontrados: 0,
        conteudos_inseridos: 0,
        conteudos_atualizados: 0,
        sem_alteracao: 0,
        rejeitados_idioma: 0,
        rejeitados_conteudo: 0,
        noticias_antigas_ignoradas: 0,
        erros: 0,
        motivo: ""
    };

    if (!config || config.seeds.length === 0) {
        report.motivo =
            "Fonte mantida no banco, mas sem coleta automática em português brasileiro.";
        return report;
    }

    const candidates = new Map<string, {
        url: string;
        score: number;
    }>();

    for (const seed of config.seeds) {
        try {
            const page = await fetchHtml(source.id, seed);

            report.sementes_consultadas++;

            const links = extractLinks(
                source.id,
                page.html,
                page.url
            );

            for (const link of links) {
                const existing = candidates.get(link.url);

                if (!existing || link.score > existing.score) {
                    candidates.set(link.url, {
                        url: link.url,
                        score: link.score
                    });
                }
            }
        } catch (error) {
            report.erros++;

            if (errors.length < MAX_ERRORS_RETURNED) {
                errors.push({
                    fonte: source.nome,
                    url: seed,
                    mensagem: error instanceof Error
                        ? error.message
                        : "Erro desconhecido."
                });
            }
        }
    }

    report.links_encontrados = candidates.size;

    const selected = [...candidates.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_PAGES_PER_SOURCE);

    for (const candidate of selected) {
        try {
            const result = await processPage(
                source.id,
                candidate.url
            );

            switch (result.status) {
                case "inserido":
                    report.conteudos_inseridos++;
                    break;

                case "atualizado":
                    report.conteudos_atualizados++;
                    break;

                case "sem_alteracao":
                    report.sem_alteracao++;
                    break;

                case "idioma_rejeitado":
                    report.rejeitados_idioma++;
                    break;

                case "conteudo_rejeitado":
                    report.rejeitados_conteudo++;
                    break;

                case "noticia_antiga":
                    report.noticias_antigas_ignoradas++;
                    break;
            }
        } catch (error) {
            report.erros++;

            if (errors.length < MAX_ERRORS_RETURNED) {
                errors.push({
                    fonte: source.nome,
                    url: candidate.url,
                    mensagem: error instanceof Error
                        ? error.message
                        : "Erro desconhecido."
                });
            }
        }
    }

    return report;
}

const errors: Array<{
    fonte: string;
    url: string;
    mensagem: string;
}> = [];

Deno.serve(async (req: Request) => {
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers":
            "authorization, x-client-info, apikey, content-type, x-job-secret",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Content-Type": "application/json"
    };

    if (req.method === "OPTIONS") {
        return new Response("ok", {
            headers: corsHeaders
        });
    }

    if (req.method !== "POST") {
        return new Response(
            JSON.stringify({
                success: false,
                erro: "Método não permitido."
            }),
            {
                status: 405,
                headers: corsHeaders
            }
        );
    }

    if (
        !SUPABASE_URL ||
        !SUPABASE_SERVICE_ROLE_KEY ||
        !ATUALIZAR_FONTES_SECRET
    ) {
        return new Response(
            JSON.stringify({
                success: false,
                erro: "Configuração interna incompleta."
            }),
            {
                status: 500,
                headers: corsHeaders
            }
        );
    }

    const receivedSecret = req.headers.get("x-job-secret");

    if (receivedSecret !== ATUALIZAR_FONTES_SECRET) {
        return new Response(
            JSON.stringify({
                success: false,
                erro: "Acesso não autorizado."
            }),
            {
                status: 401,
                headers: corsHeaders
            }
        );
    }

    try {
        const { data: sources, error } = await supabase
            .from("fontes_informacao")
            .select("id,nome,url,ativo")
            .eq("ativo", true)
            .order("id");

        if (error) {
            throw new Error(
                `Erro ao consultar fontes: ${error.message}`
            );
        }

        if (!sources || sources.length === 0) {
            return new Response(
                JSON.stringify({
                    success: true,
                    mensagem: "Nenhuma fonte ativa encontrada."
                }),
                {
                    status: 200,
                    headers: corsHeaders
                }
            );
        }

        const reports = [];

        for (const source of sources) {
            const report = await processSource({
                id: Number(source.id),
                nome: source.nome
            });

            reports.push(report);
        }

        const total = {
            fontes_consultadas: sources.length,
            conteudos_inseridos: 0,
            conteudos_atualizados: 0,
            sem_alteracao: 0,
            rejeitados_idioma: 0,
            rejeitados_conteudo: 0,
            noticias_antigas_ignoradas: 0,
            erros: 0
        };

        for (const report of reports) {
            total.conteudos_inseridos +=
                Number(report.conteudos_inseridos ?? 0);

            total.conteudos_atualizados +=
                Number(report.conteudos_atualizados ?? 0);

            total.sem_alteracao +=
                Number(report.sem_alteracao ?? 0);

            total.rejeitados_idioma +=
                Number(report.rejeitados_idioma ?? 0);

            total.rejeitados_conteudo +=
                Number(report.rejeitados_conteudo ?? 0);

            total.noticias_antigas_ignoradas +=
                Number(report.noticias_antigas_ignoradas ?? 0);

            total.erros += Number(report.erros ?? 0);
        }

        return new Response(
            JSON.stringify({
                success: true,
                configuracao: {
                    idioma: "pt-BR",
                    idade_maxima_noticias_dias: MAX_NEWS_AGE_DAYS,
                    limite_por_fonte: MAX_PAGES_PER_SOURCE,
                    fontes_com_coleta_automatica:
                        Object.values(SOURCE_CONFIG)
                            .filter(item => item.seeds.length > 0)
                            .length
                },
                resumo: total,
                fontes: reports,
                falhas: errors
            }, null, 2),
            {
                status: 200,
                headers: corsHeaders
            }
        );
    } catch (error) {
        return new Response(
            JSON.stringify({
                success: false,
                erro: error instanceof Error
                    ? error.message
                    : "Erro interno desconhecido."
            }),
            {
                status: 500,
                headers: corsHeaders
            }
        );
    }
});
