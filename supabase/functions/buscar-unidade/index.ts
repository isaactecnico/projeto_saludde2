
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const radiusMeters = 10000;
const maxAddressLength = 250;
const consentVersion = "1.2";
const geminiUrl = "https://generativelanguage.googleapis.com/v1beta/interactions";
const geminiModel = "gemini-3.5-flash-lite";

type OsmElement = {
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
};

type HealthUnit = {
    name: string;
    category: "UBS" | "Posto de saúde" | "Hospital";
    address: string;
    latitude: number;
    longitude: number;
    distanceKm: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
}

function classifyUnit(tags: Record<string, string>): HealthUnit["category"] | null {
    const name = (tags.name ?? "").toLocaleLowerCase("pt-BR");
    const healthcare = (tags.healthcare ?? "").toLocaleLowerCase("pt-BR");
    const amenity = (tags.amenity ?? "").toLocaleLowerCase("pt-BR");

    if (
        healthcare === "hospital" ||
        amenity === "hospital" ||
        /\bhospital\b/.test(name)
    ) {
        return "Hospital";
    }

    if (
        /\bubs\b/.test(name) ||
        name.includes("unidade básica") ||
        name.includes("unidade basica") ||
        name.includes("unidade de saúde da família") ||
        name.includes("unidade de saude da familia") ||
        /\busf\b/.test(name) ||
        /\besf\b/.test(name)
    ) {
        return "UBS";
    }

    if (
        name.includes("posto de saúde") ||
        name.includes("posto de saude") ||
        name.includes("centro de saúde") ||
        name.includes("centro de saude") ||
        ["clinic", "doctors", "doctor", "health_post", "centre", "center"].includes(healthcare) ||
        ["clinic", "doctors"].includes(amenity)
    ) {
        return "Posto de saúde";
    }

    return null;
}

function distanceInKm(
    fromLat: number,
    fromLon: number,
    toLat: number,
    toLon: number
) {
    const radians = (degrees: number) => degrees * Math.PI / 180;
    const earthRadiusKm = 6371;
    const latitudeDelta = radians(toLat - fromLat);
    const longitudeDelta = radians(toLon - fromLon);

    const haversine =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(fromLat)) *
        Math.cos(radians(toLat)) *
        Math.sin(longitudeDelta / 2) ** 2;

    return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
}

function addressFromTags(tags: Record<string, string>) {
    const street = tags["addr:street"];
    const number = tags["addr:housenumber"];
    const district =
        tags["addr:suburb"] ??
        tags["addr:neighbourhood"] ??
        tags["addr:district"];

    const city = tags["addr:city"];

    const parts = [
        street ? `${street}${number ? `, ${number}` : ""}` : null,
        district,
        city
    ].filter((part): part is string => Boolean(part));

    return parts.join(", ") || "Endereço não informado no OpenStreetMap";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(20000)
    });

    if (!response.ok) {
        throw new Error(`Serviço externo respondeu com HTTP ${response.status}.`);
    }

    return await response.json() as T;
}

async function generateUnitAnswer(unit: HealthUnit): Promise<string | null> {
    const apiKey = Deno.env.get("GEMINI_API_KEY");

    if (!apiKey) {
        console.error("GEMINI_API_KEY não está configurada para a busca de unidades.");
        return null;
    }

    try {
        const response = await fetch(geminiUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                model: geminiModel,
                system_instruction:
                    "Responda em português brasileiro, em uma frase curta. " +
                    "Informe somente os fatos recebidos, sem inventar horários, serviços ou rotas. " +
                    "Explique que a distância é em linha reta e recomende confirmar o atendimento com a unidade.",
                input: JSON.stringify({
                    unidade: unit.name,
                    categoria: unit.category,
                    endereco: unit.address,
                    distanciaKmEmLinhaReta: unit.distanceKm
                }),
                store: false
            }),
            signal: AbortSignal.timeout(20000)
        });

        if (!response.ok) {
            console.error(
                `Gemini respondeu com HTTP ${response.status} ao redigir o resultado da busca.`
            );
            return null;
        }

        const result: unknown = await response.json();

        if (!isRecord(result)) {
            console.error("Gemini retornou uma resposta inválida para a busca de unidades.");
            return null;
        }

        const steps = Array.isArray(result.steps) ? result.steps : [];
        const answerParts: string[] = [];

        for (const step of steps) {
            if (
                !isRecord(step) ||
                step.type !== "model_output" ||
                !Array.isArray(step.content)
            ) {
                continue;
            }

            for (const item of step.content) {
                if (
                    isRecord(item) &&
                    item.type === "text" &&
                    typeof item.text === "string"
                ) {
                    answerParts.push(item.text.trim());
                }
            }
        }

        const answer = answerParts.filter(Boolean).join("\n");

        return answer && answer.length <= 1000 ? answer : null;
    } catch (error) {
        console.error(
            "Falha ao gerar a explicação da unidade com Gemini:",
            error instanceof Error ? error.message : "Falha inesperada."
        );
        return null;
    }
}

Deno.serve(async (request) => {
    if (request.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    if (request.method !== "POST") {
        return jsonResponse({ error: "Método não permitido." }, 405);
    }

    const authorization = request.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
        return jsonResponse({ error: "Entre na sua conta para usar a busca." }, 401);
    }

    let payload: unknown;

    try {
        payload = await request.json();
    } catch {
        return jsonResponse({ error: "Corpo da requisição inválido." }, 400);
    }

    if (
        typeof payload !== "object" ||
        payload === null ||
        Array.isArray(payload)
    ) {
        return jsonResponse({ error: "Dados de busca inválidos." }, 400);
    }

    const body = payload as Record<string, unknown>;
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const category = body.category;

    if (address.length < 5 || address.length > maxAddressLength) {
        return jsonResponse({
            error: "Informe um endereço entre 5 e 250 caracteres."
        }, 400);
    }

    if (!["ubs", "postos", "hospitais", "all"].includes(String(category))) {
        return jsonResponse({
            error: "Selecione uma categoria de atendimento válida."
        }, 400);
    }

    if (
        body.consent !== true ||
        body.consentVersion !== consentVersion
    ) {
        return jsonResponse({
            error: "É necessário aceitar a política de privacidade atualizada."
        }, 400);
    }

    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL");

        let publicKey =
            Deno.env.get("SUPABASE_ANON_KEY") ??
            Deno.env.get("SUPABASE_PUBLISHABLE_KEY");

        if (!publicKey) {
            const configuredKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");

            if (configuredKeys) {
                const parsed: unknown = JSON.parse(configuredKeys);

                if (
                    typeof parsed === "object" &&
                    parsed !== null &&
                    !Array.isArray(parsed) &&
                    "default" in parsed &&
                    typeof parsed.default === "string"
                ) {
                    publicKey = parsed.default;
                }
            }
        }

        if (!supabaseUrl || !publicKey) {
            throw new Error("Configuração de autenticação indisponível.");
        }

        const authClient = createClient(supabaseUrl, publicKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });

        const {
            data: { user },
            error: authError
        } = await authClient.auth.getUser(authorization.slice(7));

        if (authError || !user) {
            return jsonResponse({
                error: "Sua sessão expirou. Entre novamente."
            }, 401);
        }

        const geocodeUrl = new URL(
            "https://nominatim.openstreetmap.org/search"
        );

        geocodeUrl.searchParams.set("q", address);
        geocodeUrl.searchParams.set("format", "jsonv2");
        geocodeUrl.searchParams.set("limit", "1");
        geocodeUrl.searchParams.set("countrycodes", "br");
        geocodeUrl.searchParams.set("accept-language", "pt-BR");

        const geocoded = await fetchJson<Array<{
            lat: string;
            lon: string;
        }>>(
            geocodeUrl.toString(),
            {
                headers: {
                    "User-Agent": "SaudeTiradentes/1.2 (health unit locator)"
                }
            }
        );

        if (!geocoded.length) {
            return jsonResponse({
                error: "Não encontrei esse endereço. Confira os dados e tente novamente."
            }, 404);
        }

        const latitude = Number(geocoded[0].lat);
        const longitude = Number(geocoded[0].lon);

        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            throw new Error("Não foi possível interpretar a localização encontrada.");
        }

        const query = `
[out:json][timeout:20];
(
  nwr(around:${radiusMeters},${latitude},${longitude})["amenity"~"^(hospital|clinic|doctors)$"];
  nwr(around:${radiusMeters},${latitude},${longitude})["healthcare"~"^(hospital|clinic|doctor|health_post|centre|center)$"];
  nwr(around:${radiusMeters},${latitude},${longitude})["name"~"UBS|Unidade Básica|Unidade Basica|Unidade de Saúde da Família|Unidade de Saude da Familia|Posto de Saúde|Posto de Saude|Hospital",i];
);
out center tags;
`;

        const overpass = await fetchJson<{
            elements?: OsmElement[];
        }>(
            "https://overpass-api.de/api/interpreter",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
                },
                body: new URLSearchParams({ data: query })
            }
        );

        const units: HealthUnit[] = (overpass.elements ?? [])
            .flatMap((element): HealthUnit[] => {
                const tags = element.tags ?? {};
                const unitCategory = classifyUnit(tags);
                const unitLatitude = element.lat ?? element.center?.lat;
                const unitLongitude = element.lon ?? element.center?.lon;
                const name = tags.name?.trim();

                if (
                    !unitCategory ||
                    !name ||
                    typeof unitLatitude !== "number" ||
                    typeof unitLongitude !== "number" ||
                    !Number.isFinite(unitLatitude) ||
                    !Number.isFinite(unitLongitude) ||
                    unitLatitude < -90 ||
                    unitLatitude > 90 ||
                    unitLongitude < -180 ||
                    unitLongitude > 180
                ) {
                    return [];
                }

                if (category !== "all") {
                    const categoryMatch =
                        (category === "ubs" && unitCategory === "UBS") ||
                        (category === "postos" && unitCategory === "Posto de saúde") ||
                        (category === "hospitais" && unitCategory === "Hospital");

                    if (!categoryMatch) return [];
                }

                const km = distanceInKm(
                    latitude,
                    longitude,
                    unitLatitude,
                    unitLongitude
                );

                return [{
                    name,
                    category: unitCategory,
                    address: addressFromTags(tags),
                    latitude: unitLatitude,
                    longitude: unitLongitude,
                    distanceKm: Math.round(km * 100) / 100
                }];
            })
            .sort((left, right) => left.distanceKm - right.distanceKm);

        if (!units.length) {
            return jsonResponse({
                error: "Não encontrei unidades dessa categoria em até 10 km. Tente outra categoria ou endereço."
            }, 404);
        }

        const nearest = units[0];

        const aiAnswer = await generateUnitAnswer(nearest);
        const answer = aiAnswer ??
            `A unidade mais próxima encontrada é ${nearest.name}, classificada como ${nearest.category}. ` +
            `Ela está localizada em ${nearest.address} e fica a aproximadamente ${nearest.distanceKm} km do endereço informado, ` +
            `considerando a distância em linha reta. ` +
            `Confirme diretamente com a unidade se ela oferece o atendimento que você procura.`;

        return jsonResponse({
            answer,
            aiGenerated: Boolean(aiAnswer),
            unit: nearest,
            mapUrl: `https://www.openstreetmap.org/?mlat=${nearest.latitude}&mlon=${nearest.longitude}#map=18/${nearest.latitude}/${nearest.longitude}`,
            resultsCount: units.length,
            distanceType: "linha reta"
        });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Falha inesperada.";

        console.error("Falha na busca de unidade próxima:", message);

        return jsonResponse({
            error: "Não foi possível concluir a busca agora. Tente novamente mais tarde."
        }, 502);
    }
});
