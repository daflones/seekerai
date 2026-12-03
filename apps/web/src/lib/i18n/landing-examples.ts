import type { Lang } from "./shared";

type ExampleLabels = {
  example: string; siteTitle: string; siteSubtitle: string; book: string;
  contact: string; outgoing: string; incoming: string; draft: string;
  pipeline: string; proposal: string; won: string; service: string; agreement: string;
  posts: string; enlarge: string; close: string; sampleNote: string;
  niches: [string, string, string];
  copilot: string; closingMessage: string; clientReply: string; proposalClosed: string; simulation: string;
};

export const landingExamples: Record<Lang, ExampleLabels> = {
  pt: {
    copilot: "Copiloto · sugestão de fechamento",
    closingMessage: "Podemos confirmar o site e o pacote de posts por R$ 1.490? Envio o resumo do projeto para começarmos.",
    clientReply: "Cliente · resposta",
    proposalClosed: "Proposta fechada no CRM",
    simulation: "Conversa e valor simulados · sem vínculo comercial",

    example: "Exemplo ilustrativo", siteTitle: "Seu estilo. Sua marca.", siteSubtitle: "Corte, barba e cuidado nos detalhes.", book: "Agendar horário",
    contact: "Contato comercial", outgoing: "Olá! Preparei um site completo para Horizonte apresentar os serviços, a equipe e facilitar o contato. Posso te mostrar?", incoming: "Pode sim! Quero ver como ficou.", draft: "Exemplo de abordagem",
    pipeline: "Suas oportunidades", proposal: "Proposta enviada", won: "Fechado", service: "Site + pacote de posts", agreement: "Fechado! Pode enviar o contrato de R$ 1.490.",
    posts: "Publicações de exemplo", enlarge: "Ampliar publicação", close: "Fechar", sampleNote: "Sites publicados na plataforma. Conversas e valores simulados, sem vínculo comercial com os estabelecimentos. Posts de marcas fictícias criados com IA e adaptados ao idioma selecionado.",
    niches: ["Restaurante", "Barbearia", "Clínica"],
  },
  en: {
    copilot: "Copilot · closing suggestion",
    closingMessage: "Can we confirm the website and social posts for R$ 1,490? I can send the project summary so we can get started.",
    clientReply: "Client · reply",
    proposalClosed: "Proposal won in CRM",
    simulation: "Simulated conversation and amount · no commercial relationship",

    example: "Illustrative example", siteTitle: "Your style. Your signature.", siteSubtitle: "Haircuts, beards and attention to detail.", book: "Book an appointment",
    contact: "Business contact", outgoing: "Hi! I prepared a complete website for Horizonte to present the services and team and make enquiries easier. Can I show you?", incoming: "Sure! I'd love to see it.", draft: "Sample outreach",
    pipeline: "Your opportunities", proposal: "Proposal sent", won: "Won", service: "Website + social posts", agreement: "Agreed! Let's go ahead with the project for R$ 1,490.",
    posts: "Sample social posts", enlarge: "Enlarge post", close: "Close", sampleNote: "Websites published on the platform. Simulated conversations and amounts, with no commercial relationship to the businesses. AI-created posts for fictional brands, adapted to the selected language.", niches: ["Restaurant", "Barbershop", "Clinic"],
  },
  es: {
    copilot: "Copiloto · sugerencia de cierre",
    closingMessage: "¿Confirmamos el sitio y las publicaciones por R$ 1.490? Enviaré el resumen del proyecto para comenzar.",
    clientReply: "Cliente · respuesta",
    proposalClosed: "Propuesta cerrada en el CRM",
    simulation: "Conversación e importe simulados · sin relación comercial",

    example: "Ejemplo ilustrativo", siteTitle: "Tu estilo. Tu sello.", siteSubtitle: "Corte, barba y atención al detalle.", book: "Reservar una cita",
    contact: "Contacto comercial", outgoing: "¡Hola! Preparé un sitio completo de Horizonte para presentar los servicios y el equipo y facilitar el contacto. ¿Te la muestro?", incoming: "¡Claro! Quiero ver cómo quedó.", draft: "Ejemplo de contacto",
    pipeline: "Tus oportunidades", proposal: "Propuesta enviada", won: "Cerrado", service: "Sitio + publicaciones", agreement: "¡De acuerdo! Cerremos el proyecto por R$ 1.490.",
    posts: "Publicaciones de ejemplo", enlarge: "Ampliar publicación", close: "Cerrar", sampleNote: "Sitios publicados en la plataforma. Conversaciones e importes simulados, sin relación comercial con los negocios. Publicaciones para marcas ficticias creadas con IA y adaptadas al idioma seleccionado.", niches: ["Restaurante", "Barbería", "Clínica"],
  },
  fr: {
    copilot: "Copilote · proposition de conclusion",
    closingMessage: "Pouvons-nous confirmer le site et les publications pour R$ 1 490 ? Je vous envoie le résumé du projet pour commencer.",
    clientReply: "Client · réponse",
    proposalClosed: "Proposition conclue dans le CRM",
    simulation: "Conversation et montant simulés · sans relation commerciale",

    example: "Exemple illustratif", siteTitle: "Votre style. Votre signature.", siteSubtitle: "Coupe, barbe et souci du détail.", book: "Prendre rendez-vous",
    contact: "Contact professionnel", outgoing: "Bonjour ! J’ai préparé un site complet pour Horizonte afin de présenter les services et l’équipe et faciliter le contact. Puis-je vous le montrer ?", incoming: "Oui ! J’aimerais voir le résultat.", draft: "Exemple de prise de contact",
    pipeline: "Vos opportunités", proposal: "Proposition envoyée", won: "Conclu", service: "Site + publications", agreement: "D’accord ! Validons le projet pour R$ 1 490.",
    posts: "Exemples de publications", enlarge: "Agrandir la publication", close: "Fermer", sampleNote: "Sites publiés sur la plateforme. Conversations et montants simulés, sans relation commerciale avec les établissements. Publications de marques fictives créées par IA et adaptées à la langue sélectionnée.", niches: ["Restaurant", "Salon de barbier", "Clinique"],
  },
  de: {
    copilot: "Copilot · Abschlussvorschlag",
    closingMessage: "Können wir Website und Beiträge für R$ 1.490 bestätigen? Ich sende die Projektübersicht, damit wir starten können.",
    clientReply: "Kunde · Antwort",
    proposalClosed: "Angebot im CRM abgeschlossen",
    simulation: "Simuliertes Gespräch und Betrag · keine Geschäftsbeziehung",

    example: "Illustratives Beispiel", siteTitle: "Dein Stil. Deine Handschrift.", siteSubtitle: "Haarschnitt, Bart und Liebe zum Detail.", book: "Termin buchen",
    contact: "Geschäftskontakt", outgoing: "Hallo! Ich habe eine vollständige Website für Horizonte vorbereitet, um Leistungen und Team vorzustellen und den Kontakt zu erleichtern. Darf ich sie zeigen?", incoming: "Ja, gerne! Ich möchte sie sehen.", draft: "Beispiel einer Ansprache",
    pipeline: "Deine Chancen", proposal: "Angebot gesendet", won: "Abgeschlossen", service: "Website + Social-Media-Posts", agreement: "Einverstanden! Wir schließen das Projekt für R$ 1.490 ab.",
    posts: "Beispielbeiträge", enlarge: "Beitrag vergrößern", close: "Schließen", sampleNote: "Auf der Plattform veröffentlichte Websites. Simulierte Gespräche und Beträge ohne Geschäftsbeziehung zu den Betrieben. KI-Beiträge für fiktive Marken, an die gewählte Sprache angepasst.", niches: ["Restaurant", "Barbershop", "Klinik"],
  },
  it: {
    copilot: "Copilota · proposta di chiusura",
    closingMessage: "Confermiamo sito e pubblicazioni per R$ 1.490? Invio il riepilogo del progetto per iniziare.",
    clientReply: "Cliente · risposta",
    proposalClosed: "Proposta conclusa nel CRM",
    simulation: "Conversazione e importo simulati · nessun rapporto commerciale",

    example: "Esempio illustrativo", siteTitle: "Il tuo stile. La tua firma.", siteSubtitle: "Taglio, barba e cura dei dettagli.", book: "Prenota un appuntamento",
    contact: "Contatto commerciale", outgoing: "Ciao! Ho preparato un sito completo di Horizonte per presentare servizi e team e facilitare i contatti. Posso mostrartela?", incoming: "Certo! Voglio vedere il risultato.", draft: "Esempio di approccio",
    pipeline: "Le tue opportunità", proposal: "Proposta inviata", won: "Concluso", service: "Sito + post social", agreement: "D’accordo! Chiudiamo il progetto per R$ 1.490.",
    posts: "Pubblicazioni di esempio", enlarge: "Ingrandisci il post", close: "Chiudi", sampleNote: "Siti pubblicati sulla piattaforma. Conversazioni e importi simulati, senza rapporti commerciali con le attività. Post di marchi fittizi creati con IA e adattati alla lingua selezionata.", niches: ["Ristorante", "Barbiere", "Clinica"],
  },
};
