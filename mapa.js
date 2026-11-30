import { supabase } from "./supabase.js";

const serviceFilter = document.getElementById("health-service-filter");
const healthMap = document.getElementById("health-map");
const mapSearchLinks = document.querySelectorAll("[data-map-search]");
const nearestSearchForm = document.getElementById("nearest-search-form");
const nearestAddress = document.getElementById("nearest-address");
const locationConsent = document.getElementById("location-consent");
const nearestSearchButton = document.getElementById("nearest-search-button");
const nearestSearchStatus = document.getElementById("nearest-search-status");
const nearestSearchResult = document.getElementById("nearest-search-result");

const serviceSearchTerms = {
    ubs: "UBS",
    postos: "postos de saúde e clínicas",
    hospitais: "hospitais",
    all: "UBS, postos de saúde, unidades de saúde e hospitais"
};

function updateMapSearch() {
    const location = "Cidade Tiradentes, São Paulo, SP";
    const searchTerm = `${serviceSearchTerms[serviceFilter.value]} em ${location}`;
    const embedUrl = new URL("https://maps.google.com/maps");
    const searchUrl = new URL("https://www.google.com/maps/search/");

    embedUrl.searchParams.set("q", searchTerm);
    embedUrl.searchParams.set("ll", "-23.5846,-46.4074");
    embedUrl.searchParams.set("z", "14");
    embedUrl.searchParams.set("output", "embed");
    searchUrl.searchParams.set("api", "1");
    searchUrl.searchParams.set("query", searchTerm);

    healthMap.src = embedUrl.toString();
    mapSearchLinks.forEach(link => {
        link.href = searchUrl.toString();
    });
}

serviceFilter.addEventListener("change", updateMapSearch);
updateMapSearch();

function showNearestResult(data) {
    nearestSearchResult.replaceChildren();

    const summary = document.createElement("p");
    summary.textContent = data.answer;

    const unit = document.createElement("p");
    unit.textContent =
        `${data.unit.name} · ${data.unit.category} · aproximadamente ${data.unit.distanceKm} km em linha reta`;

    const address = document.createElement("p");
    address.textContent = data.unit.address;

    const aiNote = document.createElement("p");
    aiNote.textContent = data.aiGenerated
        ? "Resposta gerada com IA usando dados do OpenStreetMap."
        : "A IA está indisponível no momento; a unidade e a distância foram calculadas a partir dos dados do OpenStreetMap.";

    const mapLink = document.createElement("a");
    mapLink.href = data.mapUrl;
    mapLink.target = "_blank";
    mapLink.rel = "noopener noreferrer";
    mapLink.textContent = "Ver unidade no OpenStreetMap";

    nearestSearchResult.append(summary, unit, address, aiNote, mapLink);
}

nearestSearchForm.addEventListener("submit", async event => {
    event.preventDefault();

    nearestSearchStatus.textContent = "";
    nearestSearchResult.replaceChildren();

    const address = nearestAddress.value.trim();

    if (address.length < 5 || address.length > 250) {
        nearestSearchStatus.textContent =
            "Informe um endereço entre 5 e 250 caracteres.";
        return;
    }

    if (!locationConsent.checked) {
        nearestSearchStatus.textContent =
            "Confirme o envio do endereço ao OpenStreetMap para continuar.";
        return;
    }

    nearestSearchButton.disabled = true;
    nearestSearchButton.textContent = "Procurando UBS...";
    nearestSearchStatus.textContent =
        "Localizando UBS próximas com dados do OpenStreetMap...";

    try {
        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData.session) {
            nearestSearchStatus.textContent =
                "Entre na sua conta para usar a busca de unidade mais próxima.";
            return;
        }

        const { data, error } = await supabase.functions.invoke(
            "buscar-unidade",
            {
                body: {
                    address,
                    category: "ubs",
                    consent: true,
                    consentVersion: "1.2"
                },
                headers: {
                    Authorization: `Bearer ${sessionData.session.access_token}`
                }
            }
        );

        if (error) {
            const response = error.context;

            if (response instanceof Response) {
                let responseBody;

                try {
                    responseBody = await response.json();
                } catch {
                    responseBody = null;
                }

                throw new Error(
                    responseBody?.error ||
                    "A busca não pôde ser concluída."
                );
            }

            throw error;
        }

        if (!data?.answer || !data?.unit || !data?.mapUrl) {
            throw new Error("A busca retornou uma resposta incompleta.");
        }

        nearestSearchStatus.textContent = "";
        showNearestResult(data);
    } catch (error) {
        nearestSearchStatus.textContent =
            error instanceof Error
                ? error.message
                : "Não foi possível concluir a busca. Tente novamente.";
    } finally {
        nearestSearchButton.disabled = false;
        nearestSearchButton.textContent =
            "Encontrar a UBS mais próxima com a IA";
    }
});
