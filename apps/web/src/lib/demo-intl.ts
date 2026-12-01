// Leads ilustrativos da demo para visitantes fora do Brasil — o banco
// real só tem estabelecimentos BR, então regiões internacionais recebem
// um conjunto sintético localizado (nomes, bairros e cidades do país),
// com os mesmos contatos mascarados da busca BR. Nenhum dado aqui vem
// de scraping — são exemplos fictícios, coerentes com o rótulo
// "exemplo ilustrativo" que a demo já exibe.
import type { Lang } from "./i18n/shared";

export interface IntlDemoLead {
  /** Nicho canônico PT (chave de NICHE_I18N) — o cliente sempre envia o canônico. */
  niche: string;
  nome: string;
  cidade: string;
  bairro: string;
  uf: string;
  categoria: string;
  avaliacao: number;
  totalAvaliacoes: number;
  /** null = sem site; senão o estado exibido no sinal. */
  siteEstado: "fora" | "desatualizado" | "ok" | null;
  whatsapp: boolean;
  instagram: string | null;
}

const en: IntlDemoLead[] = [
  { niche: "Barbearias", nome: "Hudson Blade Barbershop", cidade: "New York", bairro: "Chelsea", uf: "NY", categoria: "Barbershop", avaliacao: 4.8, totalAvaliacoes: 214, siteEstado: null, whatsapp: true, instagram: "hudsonblade.nyc" },
  { niche: "Barbearias", nome: "Silver Lake Cuts", cidade: "Los Angeles", bairro: "Silver Lake", uf: "CA", categoria: "Barbershop", avaliacao: 4.6, totalAvaliacoes: 98, siteEstado: "desatualizado", whatsapp: true, instagram: "silverlakecuts" },
  { niche: "Barbearias", nome: "Wicker Park Barber Co.", cidade: "Chicago", bairro: "Wicker Park", uf: "IL", categoria: "Barbershop", avaliacao: 4.9, totalAvaliacoes: 167, siteEstado: "fora", whatsapp: false, instagram: "wickerparkbarber" },
  { niche: "Clínicas de estética", nome: "Glow Aesthetics Clinic", cidade: "Miami", bairro: "Wynwood", uf: "FL", categoria: "Beauty clinic", avaliacao: 4.7, totalAvaliacoes: 132, siteEstado: null, whatsapp: true, instagram: "glowaesthetics.mia" },
  { niche: "Clínicas de estética", nome: "Ritual Skin Studio", cidade: "New York", bairro: "SoHo", uf: "NY", categoria: "Beauty clinic", avaliacao: 4.9, totalAvaliacoes: 245, siteEstado: "ok", whatsapp: true, instagram: "ritualskin.so" },
  { niche: "Salões de beleza", nome: "Velvet & Vine Salon", cidade: "Los Angeles", bairro: "Los Feliz", uf: "CA", categoria: "Hair salon", avaliacao: 4.5, totalAvaliacoes: 76, siteEstado: "desatualizado", whatsapp: false, instagram: "velvetandvine" },
  { niche: "Estúdios de tatuagem", nome: "Inkline Tattoo Studio", cidade: "Austin", bairro: "East Austin", uf: "TX", categoria: "Tattoo studio", avaliacao: 4.9, totalAvaliacoes: 156, siteEstado: null, whatsapp: true, instagram: "inkline.atx" },
  { niche: "Restaurantes", nome: "Marin & Ember Grill", cidade: "Miami", bairro: "Coral Way", uf: "FL", categoria: "Restaurant", avaliacao: 4.7, totalAvaliacoes: 214, siteEstado: "ok", whatsapp: true, instagram: "marinember.miami" },
  { niche: "Restaurantes", nome: "The Copper Fork", cidade: "Seattle", bairro: "Ballard", uf: "WA", categoria: "Restaurant", avaliacao: 4.6, totalAvaliacoes: 189, siteEstado: null, whatsapp: false, instagram: "copperfork.sea" },
  { niche: "Cafeterias", nome: "Daybreak Coffee", cidade: "Denver", bairro: "RiNo", uf: "CO", categoria: "Coffee shop", avaliacao: 4.8, totalAvaliacoes: 141, siteEstado: "desatualizado", whatsapp: false, instagram: "daybreakcoffee" },
  { niche: "Pizzarias", nome: "Forno Nero Pizza", cidade: "New York", bairro: "Brooklyn", uf: "NY", categoria: "Pizzeria", avaliacao: 4.7, totalAvaliacoes: 268, siteEstado: null, whatsapp: true, instagram: "fornonero.bk" },
  { niche: "Academias", nome: "Forge Strength Club", cidade: "Chicago", bairro: "Logan Square", uf: "IL", categoria: "Gym", avaliacao: 4.6, totalAvaliacoes: 203, siteEstado: "fora", whatsapp: true, instagram: "forgestrength" },
  { niche: "Pet shops", nome: "Paws & Co. Pet Store", cidade: "Phoenix", bairro: "Arcadia", uf: "AZ", categoria: "Pet shop", avaliacao: 4.8, totalAvaliacoes: 92, siteEstado: null, whatsapp: true, instagram: "pawsandco.phx" },
  { niche: "Farmácias", nome: "Neighborhood Rx Pharmacy", cidade: "Houston", bairro: "Montrose", uf: "TX", categoria: "Pharmacy", avaliacao: 4.4, totalAvaliacoes: 58, siteEstado: "desatualizado", whatsapp: false, instagram: null },
  { niche: "Imobiliárias", nome: "Keystone Realty Group", cidade: "Atlanta", bairro: "Midtown", uf: "GA", categoria: "Real estate agency", avaliacao: 4.5, totalAvaliacoes: 67, siteEstado: "ok", whatsapp: true, instagram: "kestonerealty" },
  { niche: "Oficinas mecânicas", nome: "Torque Auto Repair", cidade: "Dallas", bairro: "Deep Ellum", uf: "TX", categoria: "Auto repair shop", avaliacao: 4.7, totalAvaliacoes: 174, siteEstado: null, whatsapp: true, instagram: "torqueauto.dal" },
];

const es: IntlDemoLead[] = [
  { niche: "Barbearias", nome: "Barbería El Corte Madrileño", cidade: "Madrid", bairro: "Malasaña", uf: "MD", categoria: "Barbería", avaliacao: 4.8, totalAvaliacoes: 187, siteEstado: null, whatsapp: true, instagram: "elcorte.mad" },
  { niche: "Barbearias", nome: "Barbería Gràcia", cidade: "Barcelona", bairro: "Gràcia", uf: "B", categoria: "Barbería", avaliacao: 4.6, totalAvaliacoes: 94, siteEstado: "desatualizado", whatsapp: true, instagram: "barberia.gracia" },
  { niche: "Clínicas de estética", nome: "Clínica Lumière Estética", cidade: "Valencia", bairro: "Ruzafa", uf: "V", categoria: "Clínica de estética", avaliacao: 4.7, totalAvaliacoes: 121, siteEstado: null, whatsapp: true, instagram: "lumiere.estetica" },
  { niche: "Salões de beleza", nome: "Salón Aire Nuevo", cidade: "Sevilla", bairro: "Triana", uf: "SE", categoria: "Peluquería", avaliacao: 4.5, totalAvaliacoes: 83, siteEstado: "fora", whatsapp: true, instagram: "airenuevo.salon" },
  { niche: "Estúdios de tatuagem", nome: "Estudio Tinta Mala", cidade: "Madrid", bairro: "Chueca", uf: "MD", categoria: "Estudio de tatuaje", avaliacao: 4.9, totalAvaliacoes: 143, siteEstado: null, whatsapp: true, instagram: "tintamala.tattoo" },
  { niche: "Restaurantes", nome: "Taberna El Fogón", cidade: "Madrid", bairro: "La Latina", uf: "MD", categoria: "Restaurante", avaliacao: 4.7, totalAvaliacoes: 236, siteEstado: "ok", whatsapp: true, instagram: "elfogon.taberna" },
  { niche: "Restaurantes", nome: "Casa del Puerto", cidade: "Bilbao", bairro: "Casco Viejo", uf: "BI", categoria: "Restaurante", avaliacao: 4.6, totalAvaliacoes: 154, siteEstado: null, whatsapp: false, instagram: "casadelpuerto" },
  { niche: "Cafeterias", nome: "Café del Barrio", cidade: "Ciudad de México", bairro: "Roma Norte", uf: "CDMX", categoria: "Cafetería", avaliacao: 4.8, totalAvaliacoes: 168, siteEstado: "desatualizado", whatsapp: true, instagram: "cafedelbarrio.mx" },
  { niche: "Pizzarias", nome: "Pizzería La Esquina", cidade: "Buenos Aires", bairro: "Palermo", uf: "CABA", categoria: "Pizzería", avaliacao: 4.6, totalAvaliacoes: 197, siteEstado: null, whatsapp: true, instagram: "laesquina.pizza" },
  { niche: "Academias", nome: "Gimnasio Fuerza Norte", cidade: "Monterrey", bairro: "San Pedro", uf: "NL", categoria: "Gimnasio", avaliacao: 4.5, totalAvaliacoes: 112, siteEstado: "fora", whatsapp: true, instagram: "fuerzanorte.gym" },
  { niche: "Pet shops", nome: "Mundo Mascota", cidade: "Bogotá", bairro: "Chapinero", uf: "DC", categoria: "Tienda de mascotas", avaliacao: 4.7, totalAvaliacoes: 88, siteEstado: null, whatsapp: true, instagram: "mundomascota.co" },
  { niche: "Farmácias", nome: "Farmacia Central", cidade: "Lima", bairro: "Miraflores", uf: "LIM", categoria: "Farmacia", avaliacao: 4.3, totalAvaliacoes: 61, siteEstado: "desatualizado", whatsapp: true, instagram: null },
  { niche: "Imobiliárias", nome: "Inmobiliaria Horizonte", cidade: "Santiago", bairro: "Providencia", uf: "RM", categoria: "Inmobiliaria", avaliacao: 4.5, totalAvaliacoes: 73, siteEstado: "ok", whatsapp: true, instagram: "horizonte.inmo" },
  { niche: "Oficinas mecânicas", nome: "Taller Motor Sur", cidade: "Guadalajara", bairro: "Lafayette", uf: "JAL", categoria: "Taller mecánico", avaliacao: 4.6, totalAvaliacoes: 129, siteEstado: null, whatsapp: true, instagram: "motorsur.taller" },
];

const fr: IntlDemoLead[] = [
  { niche: "Barbearias", nome: "Barbier du Marais", cidade: "Paris", bairro: "Le Marais", uf: "75", categoria: "Salon de coiffure homme", avaliacao: 4.8, totalAvaliacoes: 176, siteEstado: null, whatsapp: false, instagram: "barbierdumarais" },
  { niche: "Barbearias", nome: "L'Atelier du Barbier", cidade: "Lyon", bairro: "Croix-Rousse", uf: "69", categoria: "Salon de coiffure homme", avaliacao: 4.7, totalAvaliacoes: 102, siteEstado: "desatualizado", whatsapp: false, instagram: "atelierdubarbier" },
  { niche: "Clínicas de estética", nome: "Institut Éclat", cidade: "Paris", bairro: "Saint-Germain", uf: "75", categoria: "Institut de beauté", avaliacao: 4.8, totalAvaliacoes: 158, siteEstado: "ok", whatsapp: false, instagram: "instituteclat" },
  { niche: "Salões de beleza", nome: "Salon Rivoli", cidade: "Marseille", bairro: "Le Panier", uf: "13", categoria: "Salon de coiffure", avaliacao: 4.5, totalAvaliacoes: 89, siteEstado: null, whatsapp: false, instagram: "salonrivoli" },
  { niche: "Estúdios de tatuagem", nome: "Studio Encre Noire", cidade: "Bordeaux", bairro: "Chartrons", uf: "33", categoria: "Studio de tatouage", avaliacao: 4.9, totalAvaliacoes: 131, siteEstado: null, whatsapp: false, instagram: "encrenoire.bdx" },
  { niche: "Restaurantes", nome: "Bistrot Lumière", cidade: "Paris", bairro: "Batignolles", uf: "75", categoria: "Restaurant", avaliacao: 4.7, totalAvaliacoes: 243, siteEstado: "ok", whatsapp: false, instagram: "bistrotlumiere" },
  { niche: "Restaurantes", nome: "La Table d'Antan", cidade: "Nantes", bairro: "Bouffay", uf: "44", categoria: "Restaurant", avaliacao: 4.6, totalAvaliacoes: 118, siteEstado: null, whatsapp: false, instagram: "tabledantan" },
  { niche: "Cafeterias", nome: "Café Belleville", cidade: "Paris", bairro: "Belleville", uf: "75", categoria: "Coffee shop", avaliacao: 4.7, totalAvaliacoes: 136, siteEstado: "desatualizado", whatsapp: false, instagram: "cafebelleville" },
  { niche: "Pizzarias", nome: "Pizzeria Da Nino", cidade: "Nice", bairro: "Vieux-Nice", uf: "06", categoria: "Pizzeria", avaliacao: 4.6, totalAvaliacoes: 167, siteEstado: null, whatsapp: false, instagram: "danino.nice" },
  { niche: "Academias", nome: "Club Forme+", cidade: "Toulouse", bairro: "Carmes", uf: "31", categoria: "Salle de sport", avaliacao: 4.4, totalAvaliacoes: 95, siteEstado: "fora", whatsapp: false, instagram: "clubforme.tls" },
  { niche: "Pet shops", nome: "Animalerie Jardin", cidade: "Lille", bairro: "Vieux-Lille", uf: "59", categoria: "Animalerie", avaliacao: 4.6, totalAvaliacoes: 74, siteEstado: null, whatsapp: false, instagram: "animaleriejardin" },
  { niche: "Farmácias", nome: "Pharmacie du Centre", cidade: "Lyon", bairro: "Presqu'île", uf: "69", categoria: "Pharmacie", avaliacao: 4.3, totalAvaliacoes: 52, siteEstado: "desatualizado", whatsapp: false, instagram: null },
  { niche: "Imobiliárias", nome: "Agence Horizon Immobilier", cidade: "Bordeaux", bairro: "Saint-Pierre", uf: "33", categoria: "Agence immobilière", avaliacao: 4.5, totalAvaliacoes: 68, siteEstado: "ok", whatsapp: false, instagram: "horizon.immo" },
  { niche: "Oficinas mecânicas", nome: "Garage Moderne", cidade: "Marseille", bairro: "Prado", uf: "13", categoria: "Garage mécanique", avaliacao: 4.5, totalAvaliacoes: 111, siteEstado: null, whatsapp: false, instagram: "garagemoderne" },
];

const de: IntlDemoLead[] = [
  { niche: "Barbearias", nome: "Barbershop Kreuzberg", cidade: "Berlin", bairro: "Kreuzberg", uf: "BE", categoria: "Barbershop", avaliacao: 4.8, totalAvaliacoes: 193, siteEstado: null, whatsapp: true, instagram: "kreuzberg.barber" },
  { niche: "Barbearias", nome: "Herrenschnitt Schanze", cidade: "Hamburg", bairro: "Sternschanze", uf: "HH", categoria: "Barbershop", avaliacao: 4.6, totalAvaliacoes: 87, siteEstado: "desatualizado", whatsapp: false, instagram: "herrenschnitt.hh" },
  { niche: "Clínicas de estética", nome: "Ästhetik Studio Mitte", cidade: "Berlin", bairro: "Mitte", uf: "BE", categoria: "Kosmetikklinik", avaliacao: 4.7, totalAvaliacoes: 126, siteEstado: "ok", whatsapp: true, instagram: "aesthetik.mitte" },
  { niche: "Salões de beleza", nome: "Salon Kunsthalle", cidade: "München", bairro: "Glockenbach", uf: "BY", categoria: "Friseursalon", avaliacao: 4.5, totalAvaliacoes: 78, siteEstado: null, whatsapp: false, instagram: "salonkunsthalle" },
  { niche: "Estúdios de tatuagem", nome: "Nadelwerk Tattoo", cidade: "Köln", bairro: "Ehrenfeld", uf: "NW", categoria: "Tattoo-Studio", avaliacao: 4.9, totalAvaliacoes: 147, siteEstado: null, whatsapp: true, instagram: "nadelwerk.koeln" },
  { niche: "Restaurantes", nome: "Gasthaus Goldene Gans", cidade: "München", bairro: "Haidhausen", uf: "BY", categoria: "Restaurant", avaliacao: 4.7, totalAvaliacoes: 224, siteEstado: "ok", whatsapp: false, instagram: "goldenegans" },
  { niche: "Restaurantes", nome: "Küche & Kante", cidade: "Berlin", bairro: "Prenzlauer Berg", uf: "BE", categoria: "Restaurant", avaliacao: 4.6, totalAvaliacoes: 139, siteEstado: null, whatsapp: true, instagram: "kuechekante" },
  { niche: "Cafeterias", nome: "Kaffee Kapitän", cidade: "Hamburg", bairro: "Altona", uf: "HH", categoria: "Café", avaliacao: 4.8, totalAvaliacoes: 152, siteEstado: "desatualizado", whatsapp: false, instagram: "kaffeekapitan" },
  { niche: "Pizzarias", nome: "Pizzeria Due Fratelli", cidade: "Frankfurt am Main", bairro: "Sachsenhausen", uf: "HE", categoria: "Pizzeria", avaliacao: 4.6, totalAvaliacoes: 161, siteEstado: null, whatsapp: true, instagram: "duefratelli.ffm" },
  { niche: "Academias", nome: "Kraftwerk Fitness", cidade: "Stuttgart", bairro: "West", uf: "BW", categoria: "Fitnessstudio", avaliacao: 4.5, totalAvaliacoes: 118, siteEstado: "fora", whatsapp: true, instagram: "kraftwerk.fitness" },
  { niche: "Pet shops", nome: "Tierbedarf Max", cidade: "Düsseldorf", bairro: "Flingern", uf: "NW", categoria: "Zoofachgeschäft", avaliacao: 4.6, totalAvaliacoes: 69, siteEstado: null, whatsapp: false, instagram: "tierbedarfmax" },
  { niche: "Farmácias", nome: "Apotheke am Markt", cidade: "Leipzig", bairro: "Zentrum", uf: "SN", categoria: "Apotheke", avaliacao: 4.4, totalAvaliacoes: 57, siteEstado: "desatualizado", whatsapp: false, instagram: null },
  { niche: "Imobiliárias", nome: "Immobilien Atrium", cidade: "Wien", bairro: "Neubau", uf: "AT", categoria: "Immobilienbüro", avaliacao: 4.5, totalAvaliacoes: 71, siteEstado: "ok", whatsapp: true, instagram: "atrium.immo" },
  { niche: "Oficinas mecânicas", nome: "Werkstatt 9", cidade: "Köln", bairro: "Deutz", uf: "NW", categoria: "Autowerkstatt", avaliacao: 4.6, totalAvaliacoes: 134, siteEstado: null, whatsapp: true, instagram: "werkstatt9" },
];

const it: IntlDemoLead[] = [
  { niche: "Barbearias", nome: "Barbiere Trastevere", cidade: "Roma", bairro: "Trastevere", uf: "RM", categoria: "Barbiere", avaliacao: 4.8, totalAvaliacoes: 168, siteEstado: null, whatsapp: true, instagram: "barbiere.trastevere" },
  { niche: "Barbearias", nome: "Taglio & Stile", cidade: "Milano", bairro: "Isola", uf: "MI", categoria: "Barbiere", avaliacao: 4.6, totalAvaliacoes: 91, siteEstado: "desatualizado", whatsapp: true, instagram: "taglioestile" },
  { niche: "Clínicas de estética", nome: "Centro Estetico Aurora", cidade: "Torino", bairro: "San Salvario", uf: "TO", categoria: "Centro estetico", avaliacao: 4.7, totalAvaliacoes: 114, siteEstado: "ok", whatsapp: true, instagram: "aurora.estetica" },
  { niche: "Salões de beleza", nome: "Salone Bellissima", cidade: "Firenze", bairro: "Oltrarno", uf: "FI", categoria: "Parrucchiere", avaliacao: 4.5, totalAvaliacoes: 82, siteEstado: null, whatsapp: true, instagram: "salonbellissima" },
  { niche: "Estúdios de tatuagem", nome: "Inchiostro Studio", cidade: "Bologna", bairro: "Saragozza", uf: "BO", categoria: "Studio di tatuaggi", avaliacao: 4.9, totalAvaliacoes: 138, siteEstado: null, whatsapp: true, instagram: "inchiostro.tattoo" },
  { niche: "Restaurantes", nome: "Osteria del Vicolo", cidade: "Bologna", bairro: "Centro", uf: "BO", categoria: "Ristorante", avaliacao: 4.7, totalAvaliacoes: 227, siteEstado: "ok", whatsapp: true, instagram: "osteriadelvicolo" },
  { niche: "Restaurantes", nome: "Trattoria Marechiaro", cidade: "Napoli", bairro: "Vomero", uf: "NA", categoria: "Ristorante", avaliacao: 4.6, totalAvaliacoes: 176, siteEstado: null, whatsapp: true, instagram: "marechiaro.na" },
  { niche: "Cafeterias", nome: "Caffè Letterario", cidade: "Roma", bairro: "Monti", uf: "RM", categoria: "Caffetteria", avaliacao: 4.7, totalAvaliacoes: 145, siteEstado: "desatualizado", whatsapp: false, instagram: "caffeletterario" },
  { niche: "Pizzarias", nome: "Pizzeria Da Enzo", cidade: "Palermo", bairro: "Politeama", uf: "PA", categoria: "Pizzeria", avaliacao: 4.6, totalAvaliacoes: 158, siteEstado: null, whatsapp: true, instagram: "daenzo.palermo" },
  { niche: "Academias", nome: "Palestra Forza", cidade: "Milano", bairro: "Navigli", uf: "MI", categoria: "Palestra", avaliacao: 4.5, totalAvaliacoes: 124, siteEstado: "fora", whatsapp: true, instagram: "forza.palestra" },
  { niche: "Pet shops", nome: "Zoo Amici", cidade: "Venezia", bairro: "Cannaregio", uf: "VE", categoria: "Pet shop", avaliacao: 4.6, totalAvaliacoes: 66, siteEstado: null, whatsapp: true, instagram: "zooamici.ve" },
  { niche: "Farmácias", nome: "Farmacia San Marco", cidade: "Roma", bairro: "Prati", uf: "RM", categoria: "Farmacia", avaliacao: 4.3, totalAvaliacoes: 49, siteEstado: "desatualizado", whatsapp: false, instagram: null },
  { niche: "Imobiliárias", nome: "Immobiliare Duomo", cidade: "Milano", bairro: "Brera", uf: "MI", categoria: "Agenzia immobiliare", avaliacao: 4.5, totalAvaliacoes: 64, siteEstado: "ok", whatsapp: true, instagram: "duomo.immo" },
  { niche: "Oficinas mecânicas", nome: "Officina Centrale", cidade: "Torino", bairro: "Aurora", uf: "TO", categoria: "Officina meccanica", avaliacao: 4.6, totalAvaliacoes: 118, siteEstado: null, whatsapp: true, instagram: "officinacentrale" },
];

const POOLS: Record<Exclude<Lang, "pt">, IntlDemoLead[]> = { en, es, fr, de, it };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Pool localizado do idioma; idiomas sem pool caem no inglês. */
export function intlDemoPool(lang: Lang): IntlDemoLead[] {
  return (lang === "pt" ? [] : POOLS[lang as Exclude<Lang, "pt">]) ?? en;
}

/** Filtra o pool pelo nicho canônico da busca; sem cobertura, devolve o
 * pool inteiro (mesmo comportamento de fallback da busca BR). */
export function intlLeadsForQuery(lang: Lang, query: string): IntlDemoLead[] {
  const pool = intlDemoPool(lang);
  const [nicheRaw] = query.split(/\s+em\s+/i);
  const words = norm(nicheRaw ?? "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((w) => w.length >= 3 && !/^(de|da|do|em|com|para|the|and|for|los|las|les|des|der|die|und|con|per|della|di)$/i.test(w));
  const scored = pool.map((l) => {
    const hay = norm(`${l.niche} ${l.categoria} ${l.nome}`);
    return { l, score: words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0) };
  });
  const hits = scored.filter((s) => s.score > 0);
  // Mesmo comportamento do BR: nicho sem cobertura completa com o restante
  // do pool por avaliação, mantendo os acertos na frente.
  const ranked = scored.sort((a, b) => b.score - a.score || b.l.avaliacao - a.l.avaliacao);
  const base = (hits.length ? hits : ranked.slice(0, 9)).concat(
    ranked.filter((s) => !hits.includes(s)));
  return base.slice(0, 9).map((s) => s.l);
}
