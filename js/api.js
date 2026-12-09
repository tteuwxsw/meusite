/**
 * Camada Centralizada de Integração Discord (Lanyard WebSocket + Fallback REST)
 * - Atualização em tempo real via wss://api.lanyard.rest/socket (HELLO / INITIALIZE / HEARTBEAT / INIT_STATE / PRESENCE_UPDATE)
 * - Reconexão inteligente com backoff exponencial + jitter, respeitando conectividade e visibilidade da aba
 * - Fallback REST automático sem requisições redundantes
 * - Suporte a Spotify ao vivo, decoração oficial de avatar, sistema híbrido de badges (API + Snowflake + manuais) e redes sociais configuráveis
 */
(function () {
  "use strict";

  const PROFILE_CONFIG = {
    discordUserId: "527890616739430415",
    lanyardRestBase: "https://api.lanyard.rest/v1/users",
    lanyardSocketUrl: "wss://api.lanyard.rest/socket",
    restFallbackIntervalMs: 30000,
    maxReconnectAttempts: 12,

    // Bio do perfil, exibida abaixo dos links sociais.
    // Edite livremente ou deixe "" (vazio) para ocultar.
    tagline: "Ciúmes é para os incapazes de conquistar o que querem.",

    // =========================================================================
    // Ordem oficial de exibição dos badges (única linha centralizada no card)
    // "discord_public_flags" insere automaticamente os badges verificados pela
    // API da Lanyard (ex.: HypeSquad Brilliance) sem duplicação manual.
    // =========================================================================
    badgeOrder: [
      "game_variety",
      "streaming",
      "game_time",
      "account_age",
      "discord_public_flags",
      "quest",
      "nitro",
      "server_booster",
      "legacy_username"
    ],

    // =========================================================================
    // =========================================================================
    // Account Age (automático via Snowflake ID da conta do Discord)
    // Calcula data de criação, idade real, nível verificável e progresso anual.
    // =========================================================================
    accountAge: {
      enabled: true,
      // null = automático pela data de criação do Snowflake ID (1 a 10).
      // Se quiser fixar manualmente um nível, informe um inteiro de 1 a 10.
      overrideTier: null,
      customTooltipTitle: "",
      customTooltipDesc: "",
      customImage: ""
    },

    // =========================================================================
    // Estatísticas manuais dos badges (Diretório de Insígnias do Discord)
    // - Lanyard, API oficial do Discord e OAuth2 NÃO fornecem o histórico
    //   acumulado de jogos, horas transmitidas, horas jogadas ou missões.
    // - Preencha abaixo com os números reais do seu Diretório de Insígnias no
    //   Discord, ou mantenha null quando o dado não estiver informado.
    // - Ao preencher "currentLevel" (1 a 10), o ícone oficial do badge também
    //   é atualizado automaticamente para o nível correspondente.
    // - Se "nextLevelGoal" ficar null e "currentLevel" for 1..9, a meta oficial
    //   do próximo nível do Discord é usada automaticamente para a barra.
    // =========================================================================
    badgeStats: {
      game_variety: {
        totalGames: null, // Ex.: 12 (jogos diferentes reconhecidos pelo Discord)
        currentLevel: null, // Ex.: 3 (nível 1 a 10)
        nextLevelGoal: null // Ex.: 15 (meta do próximo nível, opcional)
      },
      streaming: {
        totalHours: null, // Ex.: 42 (total de horas transmitindo tela)
        currentLevel: null, // Ex.: 3 (nível 1 a 10)
        nextLevelGoal: null // Ex.: 75 (meta do próximo nível, opcional)
      },
      game_time: {
        totalHours: null, // Ex.: 310 (total de horas jogadas)
        currentLevel: null, // Ex.: 6 (nível 1 a 10)
        nextLevelGoal: null // Ex.: 500 (meta do próximo nível, opcional)
      },
      quest: {
        completedQuests: null, // Ex.: 3 (total de missões concluídas, ou null)
        nextGoal: null // Ex.: null (meta opcional, se aplicável)
      }
    },

    // =========================================================================
    // Badges manuais configuráveis (insígnias que o Discord não expõe via API)
    // - Para informar números reais/progresso, use PROFILE_CONFIG.badgeStats acima.
    // - Para ocultar qualquer badge manual, altere "enabled" para false.
    // - Os arquivos locais (images/opala.png, images/booster.png, images/dev.png)
    //   foram preservados e podem ser usados em "customImage".
    // =========================================================================
    manualBadges: [
      {
        id: "game_variety",
        group: "game_variety",
        enabled: false,
        // Tiers oficiais 1..10 (assets locais em images/badges/game_variety_1..10.svg):
        // 1: Sampler (2 jogos) | 2: Dabbler (5) | 3: Enthusiast (10) | 4: Ranger (15) | 5: Explorer (20)
        // 6: Adventurer (30) | 7: Voyager (40) | 8: Maverick (60) | 9: Polymath (80) | 10: Universalist (100+)
        tier: 1,
        showTierInTooltip: false,
        title: "Game Variety",
        description: "Variedade de jogos reconhecidos pelo Discord",
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: ""
      },
      {
        id: "streaming",
        group: "streaming",
        enabled: false,
        // Tiers oficiais 1..10 (assets locais em images/badges/streaming_1..10.svg):
        // 1: Newcomer (1 h) | 2: Fledgling (5 h) | 3: Breakout (20 h) | 4: Standout (75 h) | 5: Trendsetter (150 h)
        // 6: Headliner (300 h) | 7: Star (500 h) | 8: Sensation (1.000 h) | 9: Visionary (2.000 h) | 10: Phenomenon (5.000+ h)
        tier: 1,
        showTierInTooltip: false,
        title: "Streaming",
        description: "Tempo transmitindo tela no Discord",
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: ""
      },
      {
        id: "game_time",
        group: "game_time",
        enabled: false,
        // Tiers oficiais 1..10 (assets locais em images/badges/game_time_1..10.svg):
        // 1: Casual (1 h) | 2: Recreational (5 h) | 3: Dedicated (20 h) | 4: Committed (75 h) | 5: Serious (150 h)
        // 6: Devoted (300 h) | 7: Seasoned (500 h) | 8: Ironclad (1.000 h) | 9: Unshakeable (2.000 h) | 10: Eternal (5.000+ h)
        tier: 1,
        showTierInTooltip: false,
        title: "Game Time",
        description: "Tempo jogando contabilizado pelo Discord",
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: ""
      },
      {
        id: "quest",
        group: "quest",
        enabled: true,
        title: "Discord Quests",
        description: "Conquistas de missões no Discord",
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: ""
      },
      {
        id: "nitro",
        group: "nitro",
        enabled: false,
        // Tiers oficiais verificados na CDN do Discord:
        // "base" | "bronze" (1m) | "gold" (6m) | "platinum" (1a) | "diamond" (2a) | "emerald" (3a) | "ruby" (5a) | "opal" (6a)
        tier: "base",
        title: "Assinante Nitro",
        description: "Assinatura ativa do Discord Nitro",
        since: "", // Ex.: "10 de mai. de 2024"
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: "" // Opcional: ex. "images/opala.png"
      },
      {
        id: "server_booster",
        group: "booster",
        enabled: false,
        // Tiers oficiais verificados na CDN do Discord:
        // "1m" | "2m" | "3m" | "6m" | "9m" | "12m" | "15m" | "18m" | "24m"
        tier: "1m",
        title: "Impulsionador de Servidor",
        description: "Impulsionando servidor no Discord",
        since: "", // Ex.: "20 de ago. de 2024"
        customTooltipTitle: "",
        customTooltipDesc: "",
        customImage: "" // Opcional: ex. "images/booster.png"
      },
      {
        id: "legacy_username",
        group: "legacy_username",
        enabled: false,
        title: "Nome de usuário legado",
        description: "Conta com identificador clássico do Discord",
        since: "",
        customTooltipTitle: "",
        customTooltipDesc: "", // Ex.: "Originalmente conhecido como seunome#0000"
        customImage: ""
      }
    ],

    // Configuração centralizada das redes sociais:
    // Deixe "url" vazio ("") para ocultar o ícone até configurar um link válido (https://...).
    socialLinks: [
      {
        id: "instagram",
        label: "Instagram",
        url: "https://www.instagram.com/henry2xb/",
        iconType: "fa-brand",
        iconClass: "fab fa-instagram"
      },
      {
        id: "tiktok",
        label: "TikTok",
        url: "https://www.tiktok.com/@ttheuszzk_",
        iconType: "fa-brand",
        iconClass: "fab fa-tiktok"
      },
      {
        id: "github",
        label: "GitHub",
        url: "",
        iconType: "fa-brand",
        iconClass: "fab fa-github"
      },
      {
        id: "discord",
        label: "Discord",
        url: "",
        iconType: "fa-brand",
        iconClass: "fab fa-discord"
      },
      {
        id: "website",
        label: "Website",
        url: "",
        iconType: "svg-globe"
      }
    ]
  };

  // Flags públicas oficialmente documentadas pela API do Discord (bitmask de public_flags)
  const DISCORD_OFFICIAL_BADGES = [
    {
      id: "STAFF",
      bit: 1 << 0,
      label: "Funcionário do Discord",
      description: "Equipe oficial do Discord",
      icon: "https://cdn.discordapp.com/badge-icons/5e74e9b61934fc1f67c65515d1f7e60d.png"
    },
    {
      id: "PARTNER",
      bit: 1 << 1,
      label: "Servidor Parceiro",
      description: "Dono de servidor parceiro",
      icon: "https://cdn.discordapp.com/badge-icons/3f9748e53446a137a052f3454e2de41e.png"
    },
    {
      id: "HYPESQUAD_EVENTS",
      bit: 1 << 2,
      label: "Eventos do HypeSquad",
      description: "Representante de eventos",
      icon: "https://cdn.discordapp.com/badge-icons/bf01d1073931f921909045f3a39fd264.png"
    },
    {
      id: "BUG_HUNTER_LEVEL_1",
      bit: 1 << 3,
      label: "Caçador de Bugs Nível 1",
      description: "Programa de caça a bugs",
      icon: "https://cdn.discordapp.com/badge-icons/2717692c7dca7289b35297368a940dd0.png"
    },
    {
      id: "HYPESQUAD_BRAVERY",
      bit: 1 << 6,
      label: "HypeSquad Bravery",
      description: "Integrante da casa Bravery",
      icon: "https://cdn.discordapp.com/badge-icons/8a88d63823d8a71cd5e390baa45efa02.png"
    },
    {
      id: "HYPESQUAD_BRILLIANCE",
      bit: 1 << 7,
      label: "HypeSquad Brilliance",
      description: "Integrante da casa Brilliance",
      icon: "https://cdn.discordapp.com/badge-icons/011940fd013da3f7fb926e4a1cd2e618.png"
    },
    {
      id: "HYPESQUAD_BALANCE",
      bit: 1 << 8,
      label: "HypeSquad Balance",
      description: "Integrante da casa Balance",
      icon: "https://cdn.discordapp.com/badge-icons/3aa41de486fa12454c3761e8e223442e.png"
    },
    {
      id: "EARLY_SUPPORTER",
      bit: 1 << 9,
      label: "Apoiador Inicial",
      description: "Apoiador desde o início",
      icon: "https://cdn.discordapp.com/badge-icons/7060786766c9c840eb3019e725d2b358.png"
    },
    {
      id: "BUG_HUNTER_LEVEL_2",
      bit: 1 << 14,
      label: "Caçador de Bugs Nível 2",
      description: "Caçador de bugs avançado",
      icon: "https://cdn.discordapp.com/badge-icons/848f79194d4be5ff5f81505cbd0ce1e6.png"
    },
    {
      id: "VERIFIED_DEVELOPER",
      bit: 1 << 17,
      label: "Dev Verificado Pioneiro",
      description: "Desenvolvedor pioneiro de bots",
      icon: "https://cdn.discordapp.com/badge-icons/6df5892e0f35b051f8b61eace34f4967.png"
    },
    {
      id: "CERTIFIED_MODERATOR",
      bit: 1 << 18,
      label: "Ex-Aluno de Moderação",
      description: "Programa oficial de moderadores",
      icon: "https://cdn.discordapp.com/badge-icons/fee1624003e2fee35cb398e125dc479b.png"
    },
    {
      id: "ACTIVE_DEVELOPER",
      bit: 1 << 22,
      label: "Desenvolvedor Ativo",
      description: "Desenvolvedor ativo no Discord",
      icon: "https://cdn.discordapp.com/badge-icons/6bdc42827a38498929a4920da12695d9.png"
    }
  ];

  const OFFICIAL_BADGE_IDS = new Set(DISCORD_OFFICIAL_BADGES.map((b) => b.id));

  // Metadados oficiais dos 10 níveis dos badges de progressão do Discord (Profile Badges 101)
  // Assets SVG oficiais armazenados localmente em images/badges/{series}_{1..10}.svg
  const ACTIVITY_BADGE_TIERS = {
    game_variety: {
      1: { name: "Sampler", milestone: "2+ jogos", minValue: 2 },
      2: { name: "Dabbler", milestone: "5+ jogos", minValue: 5 },
      3: { name: "Enthusiast", milestone: "10+ jogos", minValue: 10 },
      4: { name: "Ranger", milestone: "15+ jogos", minValue: 15 },
      5: { name: "Explorer", milestone: "20+ jogos", minValue: 20 },
      6: { name: "Adventurer", milestone: "30+ jogos", minValue: 30 },
      7: { name: "Voyager", milestone: "40+ jogos", minValue: 40 },
      8: { name: "Maverick", milestone: "60+ jogos", minValue: 60 },
      9: { name: "Polymath", milestone: "80+ jogos", minValue: 80 },
      10: { name: "Universalist", milestone: "100+ jogos", minValue: 100 }
    },
    streaming: {
      1: { name: "Newcomer", milestone: "1+ hora", minValue: 1 },
      2: { name: "Fledgling", milestone: "5+ horas", minValue: 5 },
      3: { name: "Breakout", milestone: "20+ horas", minValue: 20 },
      4: { name: "Standout", milestone: "75+ horas", minValue: 75 },
      5: { name: "Trendsetter", milestone: "150+ horas", minValue: 150 },
      6: { name: "Headliner", milestone: "300+ horas", minValue: 300 },
      7: { name: "Star", milestone: "500+ horas", minValue: 500 },
      8: { name: "Sensation", milestone: "1.000+ horas", minValue: 1000 },
      9: { name: "Visionary", milestone: "2.000+ horas", minValue: 2000 },
      10: { name: "Phenomenon", milestone: "5.000+ horas", minValue: 5000 }
    },
    game_time: {
      1: { name: "Casual", milestone: "1+ hora", minValue: 1 },
      2: { name: "Recreational", milestone: "5+ horas", minValue: 5 },
      3: { name: "Dedicated", milestone: "20+ horas", minValue: 20 },
      4: { name: "Committed", milestone: "75+ horas", minValue: 75 },
      5: { name: "Serious", milestone: "150+ horas", minValue: 150 },
      6: { name: "Devoted", milestone: "300+ horas", minValue: 300 },
      7: { name: "Seasoned", milestone: "500+ horas", minValue: 500 },
      8: { name: "Ironclad", milestone: "1.000+ horas", minValue: 1000 },
      9: { name: "Unshakeable", milestone: "2.000+ horas", minValue: 2000 },
      10: { name: "Eternal", milestone: "5.000+ horas", minValue: 5000 }
    },
    account_age: {
      1: { name: "Seed", milestone: "1 ano", minValue: 1 },
      2: { name: "Sprout", milestone: "2 anos", minValue: 2 },
      3: { name: "Bud", milestone: "3 anos", minValue: 3 },
      4: { name: "Sapling", milestone: "4 anos", minValue: 4 },
      5: { name: "Blossom", milestone: "5 anos", minValue: 5 },
      6: { name: "Redwood", milestone: "6 anos", minValue: 6 },
      7: { name: "Sequoia", milestone: "7 anos", minValue: 7 },
      8: { name: "Bristlecone", milestone: "8 anos", minValue: 8 },
      9: { name: "Stromatolite", milestone: "9 anos", minValue: 9 },
      10: { name: "Primordial", milestone: "10+ anos", minValue: 10 }
    }
  };

  // Ícones oficiais da CDN do Discord (HTTP 200 verificados) para badges manuais
  const ACTIVITY_BADGE_CDN_BASE = "https://cdn-discordbadges.pages.dev/assets/activity";

  // Fallback vetorial oficial embutido (garante exibição mesmo sem acesso a arquivos locais ou CDN)
  const ACTIVITY_BADGE_INLINE_FALLBACKS = {
    game_variety: "data:image/svg+xml;charset=utf-8,%3Csvg%20viewBox%3D%220%200%2024%2024%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20fill%3D%22%239ABBCA%22%20d%3D%22m8.77%204.56-.5-.76c-.15-.23-.38-.34-.6-.29L5.8%204c-.4.1-.73.49-.88%201.03l-.24.79s-.15.5%200%20.52M15.23%204.56l.5-.76c.15-.23.38-.34.6-.29L18.2%204c.4.1.73.49.88%201.03l.24.79s.15.5%200%20.52%22%2F%3E%3Cpath%20fill%3D%22%237F9BA8%22%20d%3D%22M20.44%208.21c-1-4.07-4.79-3.68-4.79-3.68h-7.3s-3.8-.39-4.79%203.68c-1%204.07-3.2%2010.92.54%2011.73%200%200%201.62.58%202.87-1.91%201.25-2.5%201.46-2.88%203.8-2.88h2.47c2.33%200%202.54.39%203.79%202.88%201.25%202.49%202.87%201.91%202.87%201.91%203.75-.81%201.54-7.66.54-11.73Z%22%2F%3E%3Cpath%20fill%3D%22%23C3D8E9%22%20d%3D%22m6.1%203.92-.3.07c-.4.1-.73.49-.88%201.03l-.24.79s-.15.5%200%20.52l.19-.08c-.03-.14.2-.42.2-.42l.23-.82c.16-.54.4-1%20.8-1.1Z%22%2F%3E%3Cpath%20fill%3D%22%23fff%22%20d%3D%22m20.54%209.16-.03-.1.03.1Z%22%2F%3E%3Cpath%20fill%3D%22%23C3D8E9%22%20d%3D%22M4.12%208.64c1-4.07%204.55-3.83%204.55-3.83h7.3s1.7-.17%203.12.93c-1.47-1.41-3.44-1.21-3.44-1.21h-7.3s-3.8-.39-4.79%203.68c-.9%203.68-2.8%209.64-.38%2011.34-1.9-2%20.08-7.41.94-10.91Z%22%2F%3E%3Cpath%20fill%3D%22%233D4349%22%20d%3D%22M16.75%2010.16c.58%200%201.06-.5%201.06-1.1%200-.6-.48-1.1-1.06-1.1-.6%200-1.07.5-1.07%201.1%200%20.6.48%201.1%201.07%201.1ZM16.75%2014.14c.58%200%201.06-.49%201.06-1.1%200-.6-.48-1.1-1.06-1.1-.6%200-1.07.5-1.07%201.1%200%20.61.48%201.1%201.07%201.1ZM14.81%2012.15c.6%200%201.07-.49%201.07-1.1%200-.6-.48-1.1-1.07-1.1-.59%200-1.06.5-1.06%201.1%200%20.61.47%201.1%201.06%201.1ZM18.68%2012.15c.59%200%201.06-.49%201.06-1.1%200-.6-.47-1.1-1.06-1.1-.6%200-1.07.5-1.07%201.1%200%20.61.48%201.1%201.07%201.1Z%22%2F%3E%3Cpath%20fill%3D%22%23C3D8E9%22%20d%3D%22M12.98%205.83h-2.04a.76.76%200%200%200-.76.77c0%20.42.34.76.76.76h2.04c.42%200%20.75-.34.75-.76a.76.76%200%200%200-.75-.77Z%22%2F%3E%3Cpath%20fill%3D%22%233D4349%22%20d%3D%22M9.43%2010.07H8.19V8.83c0-.4-.32-.71-.7-.71h-.46c-.4%200-.7.32-.7.71v1.24H5.07a.7.7%200%200%200-.69.69v.5c0%20.38.31.69.69.69h1.24v1.23c0%20.4.32.71.7.71h.46c.4%200%20.7-.32.7-.71v-1.23h1.25a.7.7%200%200%200%20.69-.7v-.49a.7.7%200%200%200-.7-.7Z%22%2F%3E%3C%2Fsvg%3E",
    streaming: "data:image/svg+xml;charset=utf-8,%3Csvg%20viewBox%3D%220%200%2024%2024%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20fill%3D%22%23515D68%22%20d%3D%22M17%2019.97c.38.4.1%201.03-.45%201.03h-9.1c-.54%200-.83-.64-.46-1.03h10.02Z%22%2F%3E%3Cpath%20fill%3D%22%236C8590%22%20d%3D%22M8.24%2018.94a.63.63%200%200%200-.46.2l-.79.83a.6.6%200%200%200-.16.36h10.34a.59.59%200%200%200-.16-.36l-.79-.83a.64.64%200%200%200-.46-.2H8.24Z%22%2F%3E%3Cpath%20fill%3D%22%23515D68%22%20d%3D%22M9.13%2013.76h5.74v5.59c0%20.24-.2.44-.44.44H9.58a.45.45%200%200%201-.45-.44v-5.6Z%22%2F%3E%3Cpath%20fill%3D%22%233D4349%22%20d%3D%22M14.87%2016.3H9.13v1.78h5.74V16.3Z%22%2F%3E%3Cpath%20fill%3D%22%23515D68%22%20d%3D%22m20.85%2015.92-1.08%201.37a.9.9%200%200%201-.7.3H4.93a.9.9%200%200%201-.7-.3l-1.08-1.37h17.7Z%22%2F%3E%3Cpath%20fill%3D%22%237F9BA8%22%20d%3D%22m20.12%203.88.88%2011.5c.04.6-.58%201.1-1.4%201.1H4.4c-.82%200-1.44-.5-1.4-1.1l.88-11.5C3.92%203.4%204.53%203%205.26%203h13.48c.73%200%201.34.4%201.38.88Z%22%2F%3E%3Cpath%20fill%3D%22%233D4349%22%20d%3D%22m18.19%204.84.6%209.47c.01.23-.22.41-.52.41H5.73c-.3%200-.53-.18-.52-.4l.6-9.48c.02-.18.24-.33.52-.33h11.34c.27%200%20.5.15.52.33Z%22%2F%3E%3Cpath%20fill%3D%22%23C8EDFF%22%20d%3D%22m18.03%2014.72-.45-9.16c-.01-.18-.22-.33-.47-.33H6.9c-.25%200-.46.15-.47.33l-.45%209.16h12.06Z%22%2F%3E%3C%2Fsvg%3E",
    game_time: "data:image/svg+xml;charset=utf-8,%3Csvg%20viewBox%3D%220%200%2024%2024%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20fill%3D%22%239ABBCA%22%20d%3D%22m10.86%2017.75-4.46-4.5%209.1-9.2c.17-.17.39-.28.62-.32l4.35-.72c.3-.06.57.22.52.53l-.71%204.39c-.04.24-.15.46-.32.63l-9.1%209.2Z%22%2F%3E%3Cpath%20fill%3D%22%23C8EDFF%22%20d%3D%22m7.46%2014.6%209.11-9.2%202.47-.42-.4%202.5-9.12%209.2-2.06-2.08Z%22%2F%3E%3Cpath%20fill%3D%22%23515D68%22%20d%3D%22m10.09%2016.15-2.3-2.31-3.82%203.87%202.28%202.31%203.84-3.87Z%22%2F%3E%3Cpath%20fill%3D%22%236C8590%22%20d%3D%22m6.25%2020.02-2.28-2.3-.42-.1c-.09-.02-.16%200-.21.05l-.29.29a.2.2%200%200%200-.05.15l.07%201.61c.03.57.64%201.18%201.2%201.2l1.59.08a.2.2%200%200%200%20.15-.05l.29-.3c.04-.04.06-.11.04-.2l-.09-.43Z%22%2F%3E%3Cpath%20fill%3D%22%233D4349%22%20d%3D%22M10.09%2016.15%208.9%2017.34c-.36-.34-.73-.7-1.07-1.05-.4-.4-.83-.84-1.2-1.27l1.16-1.18%202.29%202.31Z%22%2F%3E%3Cpath%20fill%3D%22%236C8590%22%20d%3D%22M6.14%2013.52a.83.83%200%200%200-.94-.22.68.68%200%200%201-.9-.42l-.3-.9a.9.9%200%200%201%20.2-.92l.9-.91c.35-.35%201.1-1.07%201.68.6.2.57.6%201.19%201.06%201.76%200%200%20.34.6%201.84%202.13%201.5%201.52%202.49%202.1%202.49%202.1.39.27.79.5%201.16.63%201.65.58.94%201.34.6%201.69l-.9.91a.87.87%200%200%201-.91.21l-.9-.3a.7.7%200%200%201-.41-.93.84.84%200%200%200-.22-.94s-1.02-.82-2.32-2.14a33.45%2033.45%200%200%201-2.13-2.35Z%22%2F%3E%3C%2Fsvg%3E",
    account_age: "data:image/svg+xml;charset=utf-8,%3Csvg%20viewBox%3D%220%200%2024%2024%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22none%22%3E%3Cpath%20fill%3D%22%23865CFF%22%20d%3D%22M9.75%2020.36c12.11%201.81%2013.13-6.9%209.19-7.46-4.51-.65-4.91%206.61-10.03%206.72l.84.74Z%22%2F%3E%3Cpath%20fill%3D%22%235121DB%22%20d%3D%22m12.72%2020.86-.23-1.36c3.63-.64%205.63-6.08%206.22-7.95a.68.68%200%200%201%20.83-.46c.38.1.6.5.48.88-.65%202.1-2.88%208.11-7.3%208.89Z%22%2F%3E%3Cpath%20fill%3D%22%23A98BFF%22%20d%3D%22M13.08%207.2H8.35V3h10.49v4.2l-3.97%208.02H8.82l4.26-8.02Z%22%2F%3E%3Cpath%20fill%3D%22%23A98BFF%22%20d%3D%22M20.12%2013.41c.16.16%202.47%202.47-1.97%204.93-.77.37-1.76.61-3.04.59-5.12-.11-5.52-6.68-10.03-6.03-3.95.57-3%208.83%209.2%207.71a8.75%208.75%200%200%200%204.34-1.4h.01c2.73-1.74%202.92-4.6%201.49-5.8Z%22%2F%3E%3Cpath%20fill%3D%22%235121DB%22%20d%3D%22M14.38%2020.58c-5.3%201.7-8.12-2.2-9.04-3.83a.72.72%200%200%201%20.3-1%20.7.7%200%200%201%20.9.25c.86%201.31%203.44%204.58%207.84%204.58Z%22%2F%3E%3Cpath%20fill%3D%22%23E1CDFF%22%20d%3D%22M5.08%2012.9c3.46.96%203.83%206.72%2011.09%206-6.08%200-6.6-6.64-11.09-6Z%22%2F%3E%3C%2Fsvg%3E"
  };

  const MANUAL_BADGE_CDN_ICONS = {
    nitro: {
      base: "https://cdn.discordapp.com/badge-icons/2ba85e8026a8614b640c2837bcdfe21b.png",
      bronze: "https://cdn.discordapp.com/badge-icons/4f33c4a9c64ce221936bd256c356f91f.png",
      gold: "https://cdn.discordapp.com/badge-icons/2895086c18d5531d499862e41d1155a6.png",
      platinum: "https://cdn.discordapp.com/badge-icons/0334688279c8359120922938dcb1d6f8.png",
      diamond: "https://cdn.discordapp.com/badge-icons/0d61871f72bb9a33a7ae568c1fb4f20a.png",
      emerald: "https://cdn.discordapp.com/badge-icons/11e2d339068b55d3a506cff34d3780f3.png",
      ruby: "https://cdn.discordapp.com/badge-icons/cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4.png",
      opal: "https://cdn.discordapp.com/badge-icons/5b154df19c53dce2af92c9b61e6be5e2.png"
    },
    server_booster: {
      "1m": "https://cdn.discordapp.com/badge-icons/51040c70d4f20a921ad6674ff86fc95c.png",
      "2m": "https://cdn.discordapp.com/badge-icons/0e4080d1d333bc7ad29ef6528b6f2fb7.png",
      "3m": "https://cdn.discordapp.com/badge-icons/72bed924410c304dbe3d00a6e593ff59.png",
      "6m": "https://cdn.discordapp.com/badge-icons/df199d2050d3ed4ebf84d64ae83989f8.png",
      "9m": "https://cdn.discordapp.com/badge-icons/996b3e870e8a22ce519b3a50e6bdd52f.png",
      "12m": "https://cdn.discordapp.com/badge-icons/991c9f39ee33d7537d9f408c3e53141e.png",
      "15m": "https://cdn.discordapp.com/badge-icons/cb3ae83c15e970e8f3d410bc62cb8b99.png",
      "18m": "https://cdn.discordapp.com/badge-icons/7142225d31238f6387d9f09efaa02759.png",
      "24m": "https://cdn.discordapp.com/badge-icons/ec92202290b48d0879b7413d2dde3bab.png"
    },
    quest: "https://cdn.discordapp.com/badge-icons/7d9ae358c8c5e118768335dbe68b4fb8.png",
    legacy_username: "https://cdn.discordapp.com/badge-icons/6de6d34650760ba5551a79732e98ed60.png"
  };

  const DISCORD_EPOCH_MS = 1420070400000;
  const MONTHS_PT_SHORT = [
    "jan.",
    "fev.",
    "mar.",
    "abr.",
    "mai.",
    "jun.",
    "jul.",
    "ago.",
    "set.",
    "out.",
    "nov.",
    "dez."
  ];

  const DEFAULT_AVATAR_URL = "https://cdn.discordapp.com/embed/avatars/0.png";
  const SAFE_ASSET_RE = /^[a-zA-Z0-9_-]+$/;
  const SAFE_TRACK_RE = /^[a-zA-Z0-9]+$/;
  const SAFE_SNOWFLAKE_RE = /^\d{17,20}$/;
  const SAFE_LOCAL_IMG_RE = /^images\/(?:badges\/)?[a-zA-Z0-9._-]+\.(png|webp|gif|svg|jpg|jpeg)$/i;

  function isSafeHttpUrl(rawUrl) {
    if (typeof rawUrl !== "string") return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed === "#") return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function isSafeBadgeImageSource(rawSrc) {
    if (typeof rawSrc !== "string") return false;
    const trimmed = rawSrc.trim();
    if (!trimmed) return false;
    return SAFE_LOCAL_IMG_RE.test(trimmed) || isSafeHttpUrl(trimmed);
  }

  function clampActivityTier(rawTier) {
    const num = Number(rawTier);
    if (!Number.isFinite(num)) return 1;
    return Math.max(1, Math.min(10, Math.trunc(num)));
  }

  function decodeSnowflakeDate(rawId) {
    const idStr = typeof rawId === "string" ? rawId.trim() : "";
    if (!SAFE_SNOWFLAKE_RE.test(idStr) || typeof BigInt !== "function") {
      return null;
    }
    try {
      const ms = Number((BigInt(idStr) >> 22n) + BigInt(DISCORD_EPOCH_MS));
      const dt = new Date(ms);
      return Number.isFinite(dt.getTime()) ? dt : null;
    } catch (_) {
      return null;
    }
  }

  function parseNonNegativeNumber(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === "") return null;
    const num = Number(rawValue);
    if (!Number.isFinite(num) || num < 0) return null;
    return num;
  }

  function parsePositiveNumber(rawValue) {
    const num = parseNonNegativeNumber(rawValue);
    return num !== null && num > 0 ? num : null;
  }

  function parseOptionalTier(rawTier) {
    if (rawTier === null || rawTier === undefined || rawTier === "") return null;
    const num = Number(rawTier);
    if (!Number.isFinite(num)) return null;
    const intVal = Math.trunc(num);
    if (intVal < 1 || intVal > 10) return null;
    return intVal;
  }

  function formatNumberPtBr(value) {
    if (!Number.isFinite(value)) return "";
    try {
      return new Intl.NumberFormat("pt-BR", {
        maximumFractionDigits: Number.isInteger(value) ? 0 : 1
      }).format(value);
    } catch (_) {
      return String(value);
    }
  }

  function formatCountLabel(value, singular, plural) {
    const unit = value === 1 ? singular : plural;
    return `${formatNumberPtBr(value)} ${unit}`;
  }

  function formatDateDdMmYyyyUtc(date) {
    const day = String(date.getUTCDate()).padStart(2, "0");
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const year = String(date.getUTCFullYear());
    return `${day}/${month}/${year}`;
  }

  function getConfiguredBadgeStats(badgeId) {
    if (!PROFILE_CONFIG.badgeStats || typeof PROFILE_CONFIG.badgeStats !== "object") {
      return null;
    }
    const entry = PROFILE_CONFIG.badgeStats[badgeId];
    return entry && typeof entry === "object" ? entry : null;
  }

  function getEffectiveManualTier(entry) {
    if (!ACTIVITY_BADGE_TIERS[entry.id]) {
      return entry.tier || null;
    }
    const stats = getConfiguredBadgeStats(entry.id);
    const configuredLevel = parseOptionalTier(stats && stats.currentLevel);
    if (configuredLevel !== null) {
      return configuredLevel;
    }
    return clampActivityTier(entry.tier);
  }

  function computeCompletedYears(createdDate, referenceDate) {
    const now = referenceDate instanceof Date ? referenceDate : new Date();
    let years = now.getUTCFullYear() - createdDate.getUTCFullYear();
    const monthDiff = now.getUTCMonth() - createdDate.getUTCMonth();
    if (
      monthDiff < 0 ||
      (monthDiff === 0 && now.getUTCDate() < createdDate.getUTCDate())
    ) {
      years -= 1;
    }
    return Math.max(0, years);
  }

  function computeAccountAgeProgress(createdDate, years, referenceDate) {
    if (years >= 10) {
      return {
        label: "Nível máximo atingido",
        valueText: "100%",
        percent: 100
      };
    }
    const now = referenceDate instanceof Date ? referenceDate : new Date();
    const prevAnnivMs = Date.UTC(
      createdDate.getUTCFullYear() + years,
      createdDate.getUTCMonth(),
      createdDate.getUTCDate(),
      createdDate.getUTCHours(),
      createdDate.getUTCMinutes(),
      createdDate.getUTCSeconds()
    );
    const nextAnnivMs = Date.UTC(
      createdDate.getUTCFullYear() + years + 1,
      createdDate.getUTCMonth(),
      createdDate.getUTCDate(),
      createdDate.getUTCHours(),
      createdDate.getUTCMinutes(),
      createdDate.getUTCSeconds()
    );
    const span = nextAnnivMs - prevAnnivMs;
    if (!Number.isFinite(span) || span <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (now.getTime() - prevAnnivMs) / span));
    const percent = Math.round(ratio * 100);
    const nextTier = clampActivityTier(years + 1);
    return {
      label: `Progresso p/ Nível ${nextTier}`,
      valueText: `${percent}%`,
      percent
    };
  }

  function computeAccountAgeBadge(userId, referenceDate) {
    const cfg = PROFILE_CONFIG.accountAge || {};
    if (cfg.enabled === false) return null;

    const targetId =
      typeof userId === "string" && SAFE_SNOWFLAKE_RE.test(userId.trim())
        ? userId.trim()
        : PROFILE_CONFIG.discordUserId;

    const createdDate = decodeSnowflakeDate(targetId);
    const hasManualOverride =
      typeof cfg.overrideTier === "number" &&
      Number.isFinite(cfg.overrideTier) &&
      cfg.overrideTier >= 1 &&
      cfg.overrideTier <= 10;

    let tier = 1;
    let stat = "";
    let description = "Idade da conta no Discord";
    let levelText = "";
    let progress = null;
    let source = "snowflake-auto";
    let sourceLabel = "";

    if (hasManualOverride) {
      tier = clampActivityTier(cfg.overrideTier);
      const tierMeta = ACTIVITY_BADGE_TIERS.account_age[tier];
      stat = tierMeta ? `${tierMeta.milestone} de conta` : `Nível ${tier}`;
      description = createdDate ? `Criada em ${formatDateDdMmYyyyUtc(createdDate)}` : "";
      levelText = tierMeta ? `Nível atual: ${tier} • ${tierMeta.name}` : `Nível atual: ${tier}`;
      source = "manual";
      sourceLabel = "Nível informado manualmente";
    } else if (createdDate) {
      const years = computeCompletedYears(createdDate, referenceDate);
      tier = clampActivityTier(years >= 1 ? years : 1);
      const tierMeta = ACTIVITY_BADGE_TIERS.account_age[tier];
      const createdBr = formatDateDdMmYyyyUtc(createdDate);
      stat =
        years >= 1
          ? formatCountLabel(years, "ano de conta", "anos de conta")
          : "Menos de 1 ano de conta";
      description = `Criada em ${createdBr}`;
      levelText =
        years >= 1 && tierMeta
          ? `Nível atual: ${tier} • ${tierMeta.name}`
          : "";
      progress = computeAccountAgeProgress(createdDate, years, referenceDate);
      source = "snowflake-auto";
      sourceLabel = "Calculado via Snowflake ID";
    } else {
      return null;
    }

    const icon =
      cfg.customImage && isSafeBadgeImageSource(cfg.customImage)
        ? cfg.customImage.trim()
        : `images/badges/account_age_${tier}.svg`;

    const title =
      typeof cfg.customTooltipTitle === "string" && cfg.customTooltipTitle.trim()
        ? cfg.customTooltipTitle.trim()
        : "Account Age";

    const finalDesc =
      typeof cfg.customTooltipDesc === "string" && cfg.customTooltipDesc.trim()
        ? cfg.customTooltipDesc.trim()
        : description;

    return {
      id: "account_age",
      group: "account_age",
      source,
      tier,
      icon,
      fallbackIcons: buildActivityFallbackIcons("account_age", tier, icon),
      title,
      stat,
      description: finalDesc,
      levelText,
      progress,
      sourceLabel,
      isRich: Boolean(stat || levelText || progress),
      createdAt: createdDate ? createdDate.toISOString() : null
    };
  }

  function buildActivityFallbackIcons(seriesId, tier, primaryIcon) {
    const candidates = [];
    if (ACTIVITY_BADGE_TIERS[seriesId]) {
      const safeTier = clampActivityTier(tier);
      candidates.push(`images/badges/${seriesId}_${safeTier}.svg`);
      candidates.push(`${ACTIVITY_BADGE_CDN_BASE}/${seriesId}_${safeTier}.svg`);
    }
    if (ACTIVITY_BADGE_INLINE_FALLBACKS[seriesId]) {
      candidates.push(ACTIVITY_BADGE_INLINE_FALLBACKS[seriesId]);
    }
    return candidates.filter((src, idx) => src && src !== primaryIcon && candidates.indexOf(src) === idx);
  }

  function resolveManualBadgeFallbackIcons(entry, primaryIcon) {
    if (ACTIVITY_BADGE_TIERS[entry.id]) {
      const effectiveTier = getEffectiveManualTier(entry);
      return buildActivityFallbackIcons(entry.id, effectiveTier, primaryIcon);
    }
    const preset = MANUAL_BADGE_CDN_ICONS[entry.id];
    let defaultCdn = null;
    if (typeof preset === "string") {
      defaultCdn = preset;
    } else if (preset && typeof preset === "object") {
      const tierKey = typeof entry.tier === "string" ? entry.tier.trim().toLowerCase() : "";
      defaultCdn = (tierKey && preset[tierKey]) || preset[Object.keys(preset)[0]] || null;
    }
    return defaultCdn && defaultCdn !== primaryIcon ? [defaultCdn] : [];
  }

  function resolveManualBadgeIcon(entry) {
    if (entry.customImage && isSafeBadgeImageSource(entry.customImage)) {
      return entry.customImage.trim();
    }
    if (ACTIVITY_BADGE_TIERS[entry.id]) {
      const tier = getEffectiveManualTier(entry);
      return `images/badges/${entry.id}_${tier}.svg`;
    }
    const preset = MANUAL_BADGE_CDN_ICONS[entry.id];
    if (typeof preset === "string") {
      return preset;
    }
    if (preset && typeof preset === "object") {
      const tierKey = typeof entry.tier === "string" ? entry.tier.trim().toLowerCase() : "";
      if (tierKey && preset[tierKey]) {
        return preset[tierKey];
      }
      const fallbackKey = Object.keys(preset)[0];
      return fallbackKey ? preset[fallbackKey] : null;
    }
    return null;
  }

  function resolveManualBadgeText(entry) {
    const customTitle =
      typeof entry.customTooltipTitle === "string" ? entry.customTooltipTitle.trim() : "";
    const customDesc =
      typeof entry.customTooltipDesc === "string" ? entry.customTooltipDesc.trim() : "";
    const legacyCustom =
      typeof entry.customTooltip === "string" ? entry.customTooltip.trim() : "";

    const baseTitle =
      customTitle ||
      (typeof entry.title === "string" && entry.title.trim()) ||
      (typeof entry.label === "string" && entry.label.trim()) ||
      "";

    let description =
      customDesc ||
      legacyCustom ||
      (typeof entry.description === "string" ? entry.description.trim() : "");

    let stat = "";
    let levelText = "";
    let progress = null;
    let sourceLabel = "";

    const stats = getConfiguredBadgeStats(entry.id);
    const seriesTiers = ACTIVITY_BADGE_TIERS[entry.id];

    if (!customDesc && !legacyCustom && seriesTiers) {
      const configuredLevel = parseOptionalTier(stats && stats.currentLevel);
      const effectiveLevel =
        configuredLevel !== null
          ? configuredLevel
          : entry.showTierInTooltip === true
            ? clampActivityTier(entry.tier)
            : null;

      let totalValue = null;
      let singularUnit = "";
      let pluralUnit = "";
      let shortUnit = "";

      if (entry.id === "game_variety") {
        totalValue = parseNonNegativeNumber(stats && stats.totalGames);
        singularUnit = "jogo diferente";
        pluralUnit = "jogos diferentes";
        shortUnit = "jogos";
      } else if (entry.id === "streaming") {
        totalValue = parseNonNegativeNumber(stats && stats.totalHours);
        singularUnit = "hora transmitida";
        pluralUnit = "horas transmitidas";
        shortUnit = "h";
      } else if (entry.id === "game_time") {
        totalValue = parseNonNegativeNumber(stats && stats.totalHours);
        singularUnit = "hora jogada";
        pluralUnit = "horas jogadas";
        shortUnit = "h";
      }

      if (totalValue !== null) {
        stat = formatCountLabel(totalValue, singularUnit, pluralUnit);
      }

      if (effectiveLevel !== null) {
        const tierMeta = seriesTiers[effectiveLevel];
        levelText = tierMeta
          ? `Nível atual: ${effectiveLevel} • ${tierMeta.name}`
          : `Nível atual: ${effectiveLevel}`;
      }

      const explicitGoal = parsePositiveNumber(stats && stats.nextLevelGoal);
      const derivedGoal =
        explicitGoal !== null
          ? explicitGoal
          : effectiveLevel !== null && effectiveLevel < 10 && seriesTiers[effectiveLevel + 1]
            ? seriesTiers[effectiveLevel + 1].minValue
            : null;

      if (totalValue !== null && derivedGoal !== null) {
        const percent = Math.max(0, Math.min(100, Math.round((totalValue / derivedGoal) * 100)));
        progress = {
          label: `Progresso: ${formatNumberPtBr(totalValue)}/${formatNumberPtBr(derivedGoal)} ${shortUnit}`,
          valueText: `${percent}%`,
          percent
        };
      } else if (effectiveLevel === 10 && totalValue !== null) {
        progress = {
          label: "Nível máximo atingido",
          valueText: "100%",
          percent: 100
        };
      }

      if (stat || levelText || progress) {
        description = "";
        sourceLabel = "Informado manualmente";
      }
    } else if (!customDesc && !legacyCustom && entry.id === "quest") {
      const completed = parseNonNegativeNumber(stats && stats.completedQuests);
      const nextGoal = parsePositiveNumber(stats && stats.nextGoal);
      if (completed !== null) {
        stat = formatCountLabel(completed, "missão concluída", "missões concluídas");
        description = "";
        sourceLabel = "Informado manualmente";
        if (nextGoal !== null) {
          const percent = Math.max(0, Math.min(100, Math.round((completed / nextGoal) * 100)));
          progress = {
            label: `Progresso: ${formatNumberPtBr(completed)}/${formatNumberPtBr(nextGoal)} missões`,
            valueText: `${percent}%`,
            percent
          };
        }
      }
    } else if (!customDesc && !legacyCustom) {
      const since = typeof entry.since === "string" ? entry.since.trim() : "";
      if (since) {
        if (entry.id === "nitro") {
          description = `Assinante desde ${since}`;
        } else if (entry.id === "server_booster") {
          description = `Impulsionando desde ${since}`;
        } else {
          description = description ? `${description} • ${since}` : since;
        }
      }
    }

    return {
      title: baseTitle,
      stat,
      description,
      levelText,
      progress,
      sourceLabel,
      isRich: Boolean(stat || levelText || progress)
    };
  }

  function resolveEnabledManualBadges() {
    const list = Array.isArray(PROFILE_CONFIG.manualBadges)
      ? PROFILE_CONFIG.manualBadges
      : [];
    const seenIds = new Set();
    const seenGroups = new Set();
    const resolved = [];

    for (const entry of list) {
      if (!entry || entry.enabled !== true) continue;
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const group = typeof entry.group === "string" ? entry.group.trim() : "";
      if (!id || seenIds.has(id)) continue;
      if (OFFICIAL_BADGE_IDS.has(id)) continue;
      if (group && seenGroups.has(group)) continue;

      const icon = resolveManualBadgeIcon(entry);
      const textMeta = resolveManualBadgeText(entry);
      if (!icon || !textMeta.title) continue;

      seenIds.add(id);
      if (group) seenGroups.add(group);
      resolved.push({
        id,
        group: group || id,
        source: "manual",
        tier: getEffectiveManualTier(entry),
        icon,
        fallbackIcons: resolveManualBadgeFallbackIcons(entry, icon),
        title: textMeta.title,
        stat: textMeta.stat,
        description: textMeta.description,
        levelText: textMeta.levelText,
        progress: textMeta.progress,
        sourceLabel: textMeta.sourceLabel,
        isRich: textMeta.isRich
      });
    }
    return resolved;
  }

  function buildAvatarUrl(user) {
    if (!user || !user.id) return DEFAULT_AVATAR_URL;
    const hash = typeof user.avatar === "string" ? user.avatar.trim() : "";
    if (!hash || !SAFE_ASSET_RE.test(hash)) {
      return DEFAULT_AVATAR_URL;
    }
    const ext = hash.startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/avatars/${encodeURIComponent(user.id)}/${encodeURIComponent(hash)}.${ext}?size=1024`;
  }

  function buildDecorationUrl(user) {
    const deco = user && user.avatar_decoration_data;
    if (!deco || typeof deco !== "object") return null;
    const asset = typeof deco.asset === "string" ? deco.asset.trim() : "";
    if (!asset || !SAFE_ASSET_RE.test(asset)) return null;
    return `https://cdn.discordapp.com/avatar-decoration-presets/${encodeURIComponent(asset)}.png?size=240&passthrough=true`;
  }

  function decodeOfficialBadges(publicFlags) {
    if (typeof publicFlags !== "number" || !Number.isFinite(publicFlags) || publicFlags <= 0) {
      return [];
    }
    const flags = Math.trunc(publicFlags);
    const seen = new Set();
    const result = [];
    for (const entry of DISCORD_OFFICIAL_BADGES) {
      if (seen.has(entry.id)) continue;
      if ((flags & entry.bit) === entry.bit) {
        seen.add(entry.id);
        result.push({
          id: entry.id,
          group: entry.id,
          source: "discord-api",
          icon: entry.icon,
          title: entry.label,
          label: entry.label,
          description: entry.description || "Insígnia oficial do Discord"
        });
      }
    }
    return result;
  }

  function resolveAllBadges(user, referenceDate) {
    const rawFlags = user && typeof user.public_flags === "number" ? user.public_flags : 0;
    const officialBadges = decodeOfficialBadges(rawFlags);
    const accountAgeBadge = computeAccountAgeBadge(
      (user && user.id) || PROFILE_CONFIG.discordUserId,
      referenceDate
    );
    const manualBadges = resolveEnabledManualBadges();

    const manualByKey = new Map();
    for (const b of manualBadges) {
      if (accountAgeBadge && (b.id === "account_age" || b.group === "account_age")) {
        continue;
      }
      manualByKey.set(b.id, b);
      if (b.group && !manualByKey.has(b.group)) {
        manualByKey.set(b.group, b);
      }
    }

    const order = Array.isArray(PROFILE_CONFIG.badgeOrder)
      ? PROFILE_CONFIG.badgeOrder
      : [
          "game_variety",
          "streaming",
          "game_time",
          "account_age",
          "discord_public_flags",
          "quest"
        ];

    const finalBadges = [];
    const emittedIds = new Set();
    const emittedGroups = new Set();
    let officialEmitted = false;

    function pushUnique(badge) {
      if (!badge || !badge.id || !badge.icon || !badge.title) return;
      if (emittedIds.has(badge.id)) return;
      if (badge.group && emittedGroups.has(badge.group)) return;
      emittedIds.add(badge.id);
      if (badge.group) emittedGroups.add(badge.group);
      finalBadges.push(badge);
    }

    for (const slot of order) {
      if (slot === "discord_public_flags") {
        officialEmitted = true;
        for (const badge of officialBadges) {
          pushUnique(badge);
        }
        continue;
      }
      if (slot === "account_age") {
        if (accountAgeBadge) pushUnique(accountAgeBadge);
        continue;
      }
      const match = manualByKey.get(slot);
      if (match) {
        pushUnique(match);
      }
    }

    // Garante que badges oficiais ou manuais extras não configurados em badgeOrder continuem visíveis
    if (!officialEmitted) {
      for (const badge of officialBadges) {
        pushUnique(badge);
      }
    }
    for (const badge of manualBadges) {
      if (accountAgeBadge && (badge.id === "account_age" || badge.group === "account_age")) {
        continue;
      }
      pushUnique(badge);
    }

    return finalBadges;
  }

  function formatDurationMs(ms) {
    const safeSec = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(safeSec / 60);
    const seconds = safeSec % 60;
    return minutes + ":" + String(seconds).padStart(2, "0");
  }

  function createGlobeSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "social-svg-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "10");

    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", "2");
    line.setAttribute("y1", "12");
    line.setAttribute("x2", "22");
    line.setAttribute("y2", "12");

    const path = document.createElementNS(ns, "path");
    path.setAttribute(
      "d",
      "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
    );

    svg.appendChild(circle);
    svg.appendChild(line);
    svg.appendChild(path);
    return svg;
  }

  function createMusicFallbackSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "spotify-art-fallback");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M9 18V5l12-2v13");
    const c1 = document.createElementNS(ns, "circle");
    c1.setAttribute("cx", "6");
    c1.setAttribute("cy", "18");
    c1.setAttribute("r", "3");
    const c2 = document.createElementNS(ns, "circle");
    c2.setAttribute("cx", "18");
    c2.setAttribute("cy", "16");
    c2.setAttribute("r", "3");

    svg.appendChild(path);
    svg.appendChild(c1);
    svg.appendChild(c2);
    return svg;
  }

  // Estado interno centralizado (evita re-renderizações desnecessárias)
  const state = {
    mounted: false,
    destroyed: false,
    lastPresence: null,
    avatarUrl: null,
    decorationUrl: null,
    displayName: null,
    username: null,
    publicFlags: null,
    badgesSignature: null,
    badgeIds: [],
    openBadgeEl: null,
    spotifyKey: null,
    spotifyTimestamps: null,
    spotifySwitchTimer: null,
    spotifyProgressTimer: null,
    spotifyArt: null,
    spotifySizeObserver: null,

    ws: null,
    wsConnected: false,
    heartbeatTimer: null,
    reconnectTimer: null,
    reconnectAttempts: 0,
    restFallbackTimer: null
  };

  // Referências diretas aos nós do DOM (atualização cirúrgica)
  const dom = {
    root: null,
    card: null,
    pfpWrap: null,
    avatarImg: null,
    decorationImg: null,
    nickr: null,
    subnick: null,
    usernameButton: null,
    badgesWrap: null,
    spotifySlot: null
  };

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // A seleção temporária também atende a navegadores sem acesso à Clipboard API.
      const focused = document.activeElement;
      const field = document.createElement("textarea");
      field.value = text;
      field.readOnly = true;
      field.tabIndex = -1;
      field.className = "clipboard-selection";
      document.body.appendChild(field);
      try {
        field.select();
        field.setSelectionRange(0, field.value.length);
        return document.execCommand("copy");
      } catch (_) {
        return false;
      } finally {
        field.remove();
        focused?.focus({ preventScroll: true });
      }
    }
  }

  function createActionFeedback(container) {
    const feedback = document.createElement("span");
    feedback.className = "card-action-feedback";
    feedback.setAttribute("role", "status");
    container.appendChild(feedback);
    let timer;

    return function (message) {
      clearTimeout(timer);
      feedback.textContent = message;
      if (message) {
        timer = setTimeout(() => { feedback.textContent = ""; }, 2000);
      }
    };
  }

  function buildSocialButtonsNode() {
    const container = document.createElement("div");
    container.className = "social-buttons";

    const activeLinks = PROFILE_CONFIG.socialLinks.filter((item) =>
      isSafeHttpUrl(item.url)
    );

    for (const item of activeLinks) {
      const a = document.createElement("a");
      a.href = item.url.trim();
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "social-button";
      a.setAttribute("aria-label", item.label);
      a.setAttribute("data-tooltip", item.label);

      if (item.iconType === "svg-globe") {
        a.appendChild(createGlobeSvg());
      } else {
        const icon = document.createElement("i");
        icon.className = item.iconClass + " social-icon";
        icon.setAttribute("aria-hidden", "true");
        a.appendChild(icon);
      }

      container.appendChild(a);
    }

    return container;
  }

  function mountCardShell() {
    if (state.mounted) return true;
    const root = document.getElementById("discord-profile");
    if (!root) return false;

    dom.root = root;
    root.textContent = "";

    const floatWrapper = document.createElement("div");
    floatWrapper.className = "card-float-wrapper";
    floatWrapper.id = "card-float-wrapper";

    const card = document.createElement("div");
    card.className = "discord-profile";
    card.id = "interactive-card";

    const profile = document.createElement("div");
    profile.className = "profile animate__animated animate__fadeInUp animate__fast";

    // Avatar + container da decoração
    const pfpWrap = document.createElement("div");
    pfpWrap.className = "pfp";

    const avatarImg = document.createElement("img");
    avatarImg.className = "profile-img";
    avatarImg.alt = "Avatar Discord";
    avatarImg.src = DEFAULT_AVATAR_URL;
    avatarImg.style.borderRadius = "50%";
    avatarImg.style.boxShadow = "0 0 10px black";
    avatarImg.addEventListener("error", function () {
      if (avatarImg.src !== DEFAULT_AVATAR_URL) {
        avatarImg.src = DEFAULT_AVATAR_URL;
      }
    });
    pfpWrap.appendChild(avatarImg);

    // 1ª linha: Nome de exibição
    const nickr = document.createElement("div");
    nickr.className = "nickr";

    // 2ª linha: Username
    const subnick = document.createElement("div");
    subnick.className = "nick subnick";
    subnick.style.display = "none";
    const usernameButton = document.createElement("button");
    usernameButton.type = "button";
    usernameButton.className = "discord-username";
    subnick.appendChild(usernameButton);
    const showUsernameFeedback = createActionFeedback(subnick);
    usernameButton.addEventListener("click", async function () {
      if (!state.username) return;
      const copied = await copyText(state.username);
      showUsernameFeedback(copied ? "Copiado!" : "Não foi possível copiar.");
    });

    // 3ª linha: Badges (única linha centralizada: automáticos da API/Snowflake + manuais)
    const badgesWrap = document.createElement("div");
    badgesWrap.className = "badges is-empty";
    badgesWrap.setAttribute("role", "group");
    badgesWrap.setAttribute("aria-label", "Insígnias do perfil do Discord");

    // 4ª linha: Redes sociais
    const socialWrap = buildSocialButtonsNode();

    // Bio permanente e área independente para a atividade do Spotify.
    const footerSlot = document.createElement("div");
    footerSlot.className = "card-footer-slot";

    const taglineEl = document.createElement("p");
    taglineEl.className = "card-tagline";
    taglineEl.textContent =
      typeof PROFILE_CONFIG.tagline === "string" ? PROFILE_CONFIG.tagline.trim() : "";

    // Slot do mini player do Spotify (oculto até listening_to_spotify === true)
    const spotifySlot = document.createElement("div");
    spotifySlot.className = "spotify-slot";
    spotifySlot.id = "spotify-slot";
    spotifySlot.setAttribute("aria-hidden", "true");
    spotifySlot.inert = true;

    footerSlot.appendChild(taglineEl);
    footerSlot.appendChild(spotifySlot);

    profile.appendChild(pfpWrap);
    profile.appendChild(nickr);
    profile.appendChild(subnick);
    profile.appendChild(badgesWrap);
    profile.appendChild(socialWrap);
    profile.appendChild(footerSlot);

    card.appendChild(profile);
    floatWrapper.appendChild(card);
    root.appendChild(floatWrapper);

    dom.card = card;
    dom.pfpWrap = pfpWrap;
    dom.avatarImg = avatarImg;
    dom.nickr = nickr;
    dom.subnick = subnick;
    dom.usernameButton = usernameButton;
    dom.badgesWrap = badgesWrap;
    dom.spotifySlot = spotifySlot;

    if (typeof ResizeObserver === "function") {
      state.spotifySizeObserver = new ResizeObserver(syncSpotifyHeight);
    }

    state.mounted = true;

    if (
      window.InteractiveExperience &&
      typeof window.InteractiveExperience.bindCard === "function"
    ) {
      window.InteractiveExperience.bindCard();
    }

    return true;
  }

  function patchAvatarAndDecoration(user) {
    const nextAvatarUrl = buildAvatarUrl(user);
    if (nextAvatarUrl !== state.avatarUrl) {
      state.avatarUrl = nextAvatarUrl;
      dom.avatarImg.src = nextAvatarUrl;
    }

    const nextDecoUrl = buildDecorationUrl(user);
    if (nextDecoUrl !== state.decorationUrl) {
      state.decorationUrl = nextDecoUrl;
      if (nextDecoUrl) {
        if (!dom.decorationImg) {
          const decoImg = document.createElement("img");
          decoImg.className = "avatar-decoration";
          decoImg.alt = "";
          decoImg.setAttribute("aria-hidden", "true");
          decoImg.decoding = "async";
          decoImg.addEventListener("error", function () {
            if (decoImg.parentNode) {
              decoImg.parentNode.removeChild(decoImg);
            }
            if (dom.decorationImg === decoImg) {
              dom.decorationImg = null;
            }
          });
          dom.pfpWrap.appendChild(decoImg);
          dom.decorationImg = decoImg;
        }
        dom.decorationImg.src = nextDecoUrl;
      } else if (dom.decorationImg) {
        if (dom.decorationImg.parentNode) {
          dom.decorationImg.parentNode.removeChild(dom.decorationImg);
        }
        dom.decorationImg = null;
      }
    }
  }

  function patchIdentity(user) {
    const rawUsername =
      typeof user.username === "string" && user.username.trim()
        ? user.discriminator && user.discriminator !== "0"
          ? `${user.username.trim()}#${user.discriminator}`
          : user.username.trim()
        : "";

    const rawDisplayName = (
      (typeof user.global_name === "string" ? user.global_name : "") ||
      (typeof user.display_name === "string" ? user.display_name : "") ||
      rawUsername
    ).trim();

    if (rawDisplayName !== state.displayName) {
      state.displayName = rawDisplayName;
      dom.nickr.textContent = rawDisplayName;
    }

    if (rawUsername !== state.username) {
      state.username = rawUsername;
      dom.usernameButton.textContent = rawUsername;
      dom.usernameButton.setAttribute("aria-label", `Copiar username do Discord: ${rawUsername}`);
      dom.subnick.style.display = rawUsername ? "" : "none";
    }
  }

  function syncBadgesContainerVisibility() {
    if (!dom.badgesWrap) return;
    const totalVisible = dom.badgesWrap.children.length;
    dom.badgesWrap.classList.toggle("is-empty", totalVisible === 0);
  }

  function closeOpenBadgeTooltip() {
    if (state.openBadgeEl) {
      state.openBadgeEl.classList.remove("is-tooltip-open");
      state.openBadgeEl.setAttribute("aria-expanded", "false");
      state.openBadgeEl = null;
    }
    if (dom.badgesWrap) {
      dom.badgesWrap.classList.remove("has-open-tooltip");
    }
  }

  function handleOutsideBadgePointer(e) {
    if (!state.openBadgeEl || !dom.badgesWrap) return;
    if (!dom.badgesWrap.contains(e.target)) {
      closeOpenBadgeTooltip();
    }
  }

  function handleBadgeKeydown(e) {
    if (e.key !== "Escape") return;
    const activeBadge =
      state.openBadgeEl ||
      (dom.badgesWrap &&
        document.activeElement &&
        dom.badgesWrap.contains(document.activeElement)
        ? document.activeElement
        : null);
    if (state.openBadgeEl) {
      closeOpenBadgeTooltip();
    }
    if (activeBadge && typeof activeBadge.blur === "function") {
      activeBadge.blur();
    }
  }

  function createBadgeNode(badge, index) {
    const btn = document.createElement("button");
    btn.type = "button";
    const sourceClass =
      badge.source === "discord-api"
        ? "badge-official"
        : badge.source === "snowflake-auto"
          ? "badge-auto"
          : "badge-manual";
    btn.className = `badge ${sourceClass}`;
    btn.style.setProperty("--badge-index", String(index));
    btn.setAttribute("data-badge-id", badge.id);
    btn.setAttribute("data-badge-source", badge.source);
    if (badge.tier !== undefined && badge.tier !== null) {
      btn.setAttribute("data-badge-tier", String(badge.tier));
    }

    const tooltipId = `badge-tooltip-${String(badge.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const ariaParts = [badge.title];
    if (badge.stat) ariaParts.push(badge.stat);
    if (badge.description) ariaParts.push(badge.description);
    if (badge.levelText) ariaParts.push(badge.levelText);
    if (badge.progress && badge.progress.label) {
      ariaParts.push(
        badge.progress.valueText
          ? `${badge.progress.label} (${badge.progress.valueText})`
          : badge.progress.label
      );
    }
    btn.setAttribute("aria-label", ariaParts.join(" — "));
    btn.setAttribute("aria-describedby", tooltipId);
    btn.setAttribute("aria-expanded", "false");

    const img = document.createElement("img");
    img.className =
      badge.source === "discord-api" ? "badge-img badge-official-img" : "badge-img";
    img.width = 22;
    img.height = 22;
    img.src = badge.icon;
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.loading = "eager";
    img.decoding = "async";

    const fallbackQueue = Array.isArray(badge.fallbackIcons) ? badge.fallbackIcons.slice() : [];
    let fallbackIndex = 0;
    img.addEventListener("error", function () {
      if (fallbackIndex < fallbackQueue.length) {
        const nextSrc = fallbackQueue[fallbackIndex];
        fallbackIndex += 1;
        if (nextSrc && img.src !== nextSrc) {
          img.src = nextSrc;
          return;
        }
      }
      if (state.openBadgeEl === btn) {
        closeOpenBadgeTooltip();
      }
      if (btn.parentNode) {
        btn.parentNode.removeChild(btn);
      }
      syncBadgesContainerVisibility();
    });

    const tooltip = document.createElement("span");
    tooltip.className = badge.isRich ? "badge-tooltip is-rich" : "badge-tooltip";
    tooltip.id = tooltipId;
    tooltip.setAttribute("role", "tooltip");

    const titleEl = document.createElement("span");
    titleEl.className = "badge-tooltip-title";
    titleEl.textContent = badge.title;
    tooltip.appendChild(titleEl);

    if (badge.stat) {
      const statEl = document.createElement("span");
      statEl.className = "badge-tooltip-stat";
      statEl.textContent = badge.stat;
      tooltip.appendChild(statEl);
    }

    if (badge.description) {
      const descEl = document.createElement("span");
      descEl.className = "badge-tooltip-desc";
      descEl.textContent = badge.description;
      tooltip.appendChild(descEl);
    }

    if (badge.levelText) {
      const levelEl = document.createElement("span");
      levelEl.className = "badge-tooltip-meta";
      levelEl.textContent = badge.levelText;
      tooltip.appendChild(levelEl);
    }

    if (badge.progress && typeof badge.progress.percent === "number") {
      const progWrap = document.createElement("span");
      progWrap.className = "badge-tooltip-progress";

      const progRow = document.createElement("span");
      progRow.className = "badge-tooltip-progress-row";

      const progLabel = document.createElement("span");
      progLabel.className = "badge-tooltip-progress-label";
      progLabel.textContent = badge.progress.label || "Progresso";

      const progVal = document.createElement("span");
      progVal.className = "badge-tooltip-progress-value";
      progVal.textContent = badge.progress.valueText || `${badge.progress.percent}%`;

      progRow.appendChild(progLabel);
      progRow.appendChild(progVal);

      const bar = document.createElement("span");
      bar.className = "badge-tooltip-bar";
      bar.setAttribute("aria-hidden", "true");

      const fill = document.createElement("span");
      fill.className = "badge-tooltip-bar-fill";
      const safePct = Math.max(0, Math.min(100, badge.progress.percent));
      fill.style.width = `${safePct}%`;
      bar.appendChild(fill);

      progWrap.appendChild(progRow);
      progWrap.appendChild(bar);
      tooltip.appendChild(progWrap);
    }

    if (badge.sourceLabel) {
      const srcEl = document.createElement("span");
      srcEl.className = "badge-tooltip-source";
      srcEl.textContent = badge.sourceLabel;
      tooltip.appendChild(srcEl);
    }

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      const wasOpen = state.openBadgeEl === btn;
      closeOpenBadgeTooltip();
      if (!wasOpen) {
        btn.classList.add("is-tooltip-open");
        btn.setAttribute("aria-expanded", "true");
        if (dom.badgesWrap) {
          dom.badgesWrap.classList.add("has-open-tooltip");
        }
        state.openBadgeEl = btn;
      } else {
        btn.blur();
      }
    });

    btn.appendChild(img);
    btn.appendChild(tooltip);
    return btn;
  }

  function patchBadges(user, force) {
    if (!dom.badgesWrap) return;
    const rawFlags = user && typeof user.public_flags === "number" ? user.public_flags : 0;
    state.publicFlags = rawFlags;

    const resolved = resolveAllBadges(user);
    const signature = resolved
      .map(function (b) {
        const progSig = b.progress
          ? `${b.progress.label}|${b.progress.valueText}|${b.progress.percent}`
          : "";
        return `${b.id}|${b.source}|${b.icon}|${b.title}|${b.stat || ""}|${b.description || ""}|${b.levelText || ""}|${progSig}|${b.sourceLabel || ""}`;
      })
      .join("||");

    if (!force && signature === state.badgesSignature) {
      return;
    }

    state.badgesSignature = signature;
    state.badgeIds = resolved.map(function (b) {
      return b.id;
    });

    closeOpenBadgeTooltip();
    dom.badgesWrap.textContent = "";

    resolved.forEach(function (badge, index) {
      dom.badgesWrap.appendChild(createBadgeNode(badge, index));
    });

    syncBadgesContainerVisibility();
  }

  function refreshBadges() {
    const user =
      (state.lastPresence && state.lastPresence.discord_user) || {
        id: PROFILE_CONFIG.discordUserId,
        public_flags: typeof state.publicFlags === "number" ? state.publicFlags : 0
      };
    patchBadges(user, true);
  }

  function stopSpotifyProgressLoop() {
    if (state.spotifyProgressTimer !== null) {
      clearInterval(state.spotifyProgressTimer);
      state.spotifyProgressTimer = null;
    }
  }

  function updateSpotifyProgressVisual() {
    const ts = state.spotifyTimestamps;
    if (!ts || !dom.spotifySlot) return;

    const fillEl = dom.spotifySlot.querySelector(".spotify-progress-fill");
    const elapsedEl = dom.spotifySlot.querySelector(".spotify-time-elapsed");
    const totalEl = dom.spotifySlot.querySelector(".spotify-time-total");
    if (!fillEl) return;

    const duration = ts.end - ts.start;
    if (!Number.isFinite(duration) || duration <= 0) return;

    const elapsed = Math.max(0, Math.min(duration, Date.now() - ts.start));
    const progress = Math.max(0, Math.min(1, elapsed / duration));

    fillEl.style.transform = `scaleX(${progress.toFixed(4)})`;
    if (elapsedEl) elapsedEl.textContent = formatDurationMs(elapsed);
    if (totalEl) totalEl.textContent = formatDurationMs(duration);
  }

  function startSpotifyProgressLoop() {
    stopSpotifyProgressLoop();
    if (!state.spotifyTimestamps) return;
    updateSpotifyProgressVisual();
    state.spotifyProgressTimer = setInterval(function () {
      if (document.visibilityState === "visible") {
        updateSpotifyProgressVisual();
      }
    }, 500);
  }

  function buildSpotifyCardElement(spotify, artUrl) {
    const trackId =
      typeof spotify.track_id === "string" && SAFE_TRACK_RE.test(spotify.track_id.trim())
        ? spotify.track_id.trim()
        : null;

    const cardEl = document.createElement(trackId ? "a" : "div");
    cardEl.className = "spotify-card";
    if (trackId) {
      cardEl.href = `https://open.spotify.com/track/${encodeURIComponent(trackId)}`;
      cardEl.target = "_blank";
      cardEl.rel = "noopener noreferrer";
      cardEl.setAttribute(
        "aria-label",
        `Ouvindo ${spotify.song || "música"} de ${spotify.artist || "artista"} no Spotify`
      );
    }

    // Capa do álbum com fallback seguro
    const artWrap = document.createElement("div");
    artWrap.className = "spotify-art-wrap";

    const artImg = document.createElement("img");
    artImg.className = "spotify-art";
    artImg.alt = spotify.album ? `Capa de ${spotify.album}` : "Capa do álbum";
    artImg.decoding = "async";

    const fallbackSvg = createMusicFallbackSvg();

    if (artUrl) {
      artImg.addEventListener("error", function () {
        artWrap.classList.add("is-fallback");
      });
      artImg.src = artUrl;
    } else {
      artWrap.classList.add("is-fallback");
    }

    artWrap.appendChild(artImg);
    artWrap.appendChild(fallbackSvg);

    // Metadados (música, artista, ícone discreto do Spotify, progresso)
    const meta = document.createElement("div");
    meta.className = "spotify-meta";

    const header = document.createElement("div");
    header.className = "spotify-header";

    const songEl = document.createElement("span");
    songEl.className = "spotify-song";
    songEl.textContent =
      typeof spotify.song === "string" && spotify.song.trim()
        ? spotify.song.trim()
        : "Faixa desconhecida";

    const iconEl = document.createElement("i");
    iconEl.className = "fab fa-spotify spotify-brand-icon";
    iconEl.setAttribute("aria-hidden", "true");

    header.appendChild(songEl);
    header.appendChild(iconEl);

    const artistEl = document.createElement("span");
    artistEl.className = "spotify-artist";
    artistEl.textContent =
      typeof spotify.artist === "string" && spotify.artist.trim()
        ? spotify.artist.trim().replace(/;\s*/g, ", ")
        : "Artista desconhecido";

    const progressArea = document.createElement("div");
    progressArea.className = "spotify-progress-area";

    const start = spotify.timestamps && Number(spotify.timestamps.start);
    const end = spotify.timestamps && Number(spotify.timestamps.end);
    const hasValidTimestamps =
      Number.isFinite(start) && Number.isFinite(end) && end > start;

    if (hasValidTimestamps) {
      const track = document.createElement("div");
      track.className = "spotify-progress-track";

      const fill = document.createElement("div");
      fill.className = "spotify-progress-fill";
      track.appendChild(fill);

      const times = document.createElement("div");
      times.className = "spotify-times";

      const elapsedSpan = document.createElement("span");
      elapsedSpan.className = "spotify-time-elapsed";
      elapsedSpan.textContent = "0:00";

      const totalSpan = document.createElement("span");
      totalSpan.className = "spotify-time-total";
      totalSpan.textContent = formatDurationMs(end - start);

      times.appendChild(elapsedSpan);
      times.appendChild(totalSpan);

      progressArea.appendChild(track);
      progressArea.appendChild(times);
    } else {
      progressArea.classList.add("is-hidden");
    }

    meta.appendChild(header);
    meta.appendChild(artistEl);
    meta.appendChild(progressArea);

    cardEl.appendChild(artWrap);
    cardEl.appendChild(meta);

    return {
      cardEl,
      timestamps: hasValidTimestamps ? { start, end } : null
    };
  }

  function getDominantArtColor(image) {
    const size = 24;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;

    context.drawImage(image, 0, 0, size, size);
    const pixels = context.getImageData(0, 0, size, size).data;
    const buckets = new Map();
    let dominant;

    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      const red = pixels[i];
      const green = pixels[i + 1];
      const blue = pixels[i + 2];
      const key = ((red >> 5) << 6) | ((green >> 5) << 3) | (blue >> 5);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { count: 0, red: 0, green: 0, blue: 0 };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
      if (!dominant || bucket.count > dominant.count) dominant = bucket;
    }

    return dominant
      ? [dominant.red, dominant.green, dominant.blue].map((sum) => Math.round(sum / dominant.count))
      : null;
  }

  function updateSpotifyGlow(artUrl) {
    if (state.spotifyArt?.url === artUrl) return;
    clearTimeout(state.spotifyArt?.timer);
    state.spotifyArt = null;
    if (!artUrl) {
      dom.card.style.removeProperty("--spotify-glow");
      return;
    }

    // A leitura CORS é independente da imagem exibida no player.
    const image = new Image();
    const request = { url: artUrl, timer: null };
    state.spotifyArt = request;

    function finish(color) {
      if (state.spotifyArt !== request || state.destroyed) return;
      clearTimeout(request.timer);
      image.onload = image.onerror = null;
      if (color) {
        dom.card.style.setProperty("--spotify-glow", `rgba(${color.join(", ")}, 0.16)`);
      } else {
        dom.card.style.removeProperty("--spotify-glow");
      }
    }

    request.timer = setTimeout(() => finish(null), 4000);
    image.crossOrigin = "anonymous";
    image.onload = function () {
      if (state.spotifyArt !== request) return;
      let color;
      try {
        color = getDominantArtColor(image);
      } catch (_) {
        // Canvas bloqueado ou imagem ilegível mantém o brilho neutro.
      }
      finish(color);
    };
    image.onerror = () => finish(null);
    image.src = artUrl;
  }

  function setSpotifyVisibility(active) {
    if (!active && dom.spotifySlot.contains(document.activeElement)) {
      dom.usernameButton.focus({ preventScroll: true });
    }
    dom.spotifySlot.classList.toggle("is-visible", active);
    dom.spotifySlot.setAttribute("aria-hidden", String(!active));
    dom.spotifySlot.inert = !active;
  }

  function syncSpotifyHeight() {
    const player = dom.spotifySlot.firstElementChild;
    if (player) {
      const style = getComputedStyle(player);
      const height = parseFloat(style.height) + parseFloat(style.marginTop);
      dom.spotifySlot.style.setProperty("--spotify-height", `${height}px`);
    }
  }

  function replaceSpotifyCard(cardEl, timestamps) {
    const previousCard = dom.spotifySlot.firstElementChild;
    if (previousCard) state.spotifySizeObserver?.unobserve(previousCard);
    dom.spotifySlot.replaceChildren(cardEl);
    state.spotifySizeObserver?.observe(cardEl);
    syncSpotifyHeight();
    state.spotifyTimestamps = timestamps;
    startSpotifyProgressLoop();
  }

  function patchSpotify(presence) {
    const isListening = Boolean(
      presence &&
        presence.listening_to_spotify === true &&
        presence.spotify &&
        typeof presence.spotify === "object" &&
        (presence.spotify.song || presence.spotify.artist)
    );

    if (!isListening) {
      if (state.spotifyKey !== null) {
        state.spotifyKey = null;
        state.spotifyTimestamps = null;
        stopSpotifyProgressLoop();
        clearTimeout(state.spotifySwitchTimer);
        setSpotifyVisibility(false);
        updateSpotifyGlow(null);

        // Limpa o conteúdo após a transição suave de recolhimento
        state.spotifySwitchTimer = setTimeout(function () {
          if (state.spotifyKey === null && dom.spotifySlot) {
            const player = dom.spotifySlot.firstElementChild;
            if (player) state.spotifySizeObserver?.unobserve(player);
            dom.spotifySlot.textContent = "";
          }
        }, 420);
      }
      return;
    }

    const sp = presence.spotify;
    const artUrl = isSafeHttpUrl(sp.album_art_url) ? sp.album_art_url.trim() : null;
    const nextKey = [
      sp.track_id || "",
      sp.song || "",
      sp.artist || "",
      sp.album_art_url || "",
      sp.timestamps ? sp.timestamps.start : "",
      sp.timestamps ? sp.timestamps.end : ""
    ].join("|");

    if (nextKey === state.spotifyKey) {
      return;
    }

    const wasVisible = state.spotifyKey !== null;
    state.spotifyKey = nextKey;
    clearTimeout(state.spotifySwitchTimer);

    const { cardEl, timestamps } = buildSpotifyCardElement(sp, artUrl);
    updateSpotifyGlow(artUrl);

    if (wasVisible && dom.spotifySlot.firstElementChild && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Transição suave ao trocar de música
      const currentCard = dom.spotifySlot.firstElementChild;
      currentCard.classList.add("is-switching");
      state.spotifySwitchTimer = setTimeout(function () {
        if (!dom.spotifySlot || state.spotifyKey !== nextKey) return;
        cardEl.classList.add("is-switching");
        replaceSpotifyCard(cardEl, timestamps);
        requestAnimationFrame(function () {
          cardEl.classList.remove("is-switching");
        });
      }, 160);
    } else {
      replaceSpotifyCard(cardEl, timestamps);
      setSpotifyVisibility(true);
    }
  }

  function applyPresence(presence) {
    if (state.destroyed || !presence || typeof presence !== "object") return false;
    const user = presence.discord_user;
    if (!user || typeof user !== "object") return false;

    if (!mountCardShell()) return false;

    state.lastPresence = presence;
    patchAvatarAndDecoration(user);
    patchIdentity(user);
    patchBadges(user, false);
    patchSpotify(presence);
    return true;
  }

  // =========================================================================
  // Camada REST (carga inicial rápida + fallback moderado quando WS cair)
  // =========================================================================
  async function fetchPresenceRest() {
    if (state.destroyed) return false;
    const url = `${PROFILE_CONFIG.lanyardRestBase}/${encodeURIComponent(
      PROFILE_CONFIG.discordUserId
    )}`;

    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(function () {
          controller.abort();
        }, 8000)
      : null;

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller ? controller.signal : undefined
      });
      if (timeoutId) clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      if (payload && payload.success && payload.data) {
        return applyPresence(payload.data);
      }
      return false;
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      console.error("Erro ao carregar dados do Discord via REST:", err);
      if (!state.mounted) {
        const root = document.getElementById("discord-profile");
        if (root) {
          root.textContent = "Não foi possível carregar o perfil.";
        }
      }
      return false;
    }
  }

  function startRestFallback() {
    if (state.destroyed || state.restFallbackTimer !== null || state.wsConnected) {
      return;
    }
    state.restFallbackTimer = setInterval(function () {
      if (
        !state.destroyed &&
        !state.wsConnected &&
        navigator.onLine !== false &&
        document.visibilityState === "visible"
      ) {
        fetchPresenceRest();
      }
    }, PROFILE_CONFIG.restFallbackIntervalMs);
  }

  function stopRestFallback() {
    if (state.restFallbackTimer !== null) {
      clearInterval(state.restFallbackTimer);
      state.restFallbackTimer = null;
    }
  }

  // =========================================================================
  // Camada WebSocket Lanyard (wss://api.lanyard.rest/socket)
  // =========================================================================
  function clearHeartbeat() {
    if (state.heartbeatTimer !== null) {
      clearInterval(state.heartbeatTimer);
      state.heartbeatTimer = null;
    }
  }

  function clearReconnectTimer() {
    if (state.reconnectTimer !== null) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
  }

  function closeSocketSilently() {
    clearHeartbeat();
    if (state.ws) {
      const oldWs = state.ws;
      state.ws = null;
      oldWs.onopen = null;
      oldWs.onmessage = null;
      oldWs.onerror = null;
      oldWs.onclose = null;
      try {
        if (
          oldWs.readyState === WebSocket.OPEN ||
          oldWs.readyState === WebSocket.CONNECTING
        ) {
          oldWs.close();
        }
      } catch (_) {}
    }
    state.wsConnected = false;
  }

  function scheduleReconnect() {
    if (state.destroyed) return;
    clearReconnectTimer();
    startRestFallback();

    if (navigator.onLine === false) {
      return; // Aguarda o evento "online" do navegador
    }

    if (state.reconnectAttempts >= PROFILE_CONFIG.maxReconnectAttempts) {
      return; // Mantém fallback REST até retorno de visibilidade/conexão
    }

    const expDelay = Math.min(30000, 1500 * Math.pow(2, state.reconnectAttempts));
    const jitter = Math.floor(Math.random() * 900);
    const delay = expDelay + jitter;
    state.reconnectAttempts += 1;

    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      if (!state.destroyed && navigator.onLine !== false) {
        connectWebSocket();
      }
    }, delay);
  }

  function connectWebSocket() {
    if (state.destroyed || typeof WebSocket === "undefined") {
      startRestFallback();
      return;
    }

    // Evita conexões WebSocket duplicadas
    if (
      state.ws &&
      (state.ws.readyState === WebSocket.OPEN ||
        state.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    closeSocketSilently();
    clearReconnectTimer();

    let ws;
    try {
      ws = new WebSocket(PROFILE_CONFIG.lanyardSocketUrl);
    } catch (_) {
      scheduleReconnect();
      return;
    }

    state.ws = ws;

    ws.onmessage = function (event) {
      if (state.destroyed || state.ws !== ws) return;

      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch (_) {
        return;
      }

      if (!msg || typeof msg !== "object") return;

      // op: 1 -> HELLO (recebe heartbeat_interval e envia op: 2 INITIALIZE)
      if (msg.op === 1) {
        const interval =
          msg.d &&
          typeof msg.d.heartbeat_interval === "number" &&
          msg.d.heartbeat_interval >= 5000
            ? msg.d.heartbeat_interval
            : 30000;

        clearHeartbeat();
        state.heartbeatTimer = setInterval(function () {
          if (state.ws === ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ op: 3 }));
            } catch (_) {}
          }
        }, interval);

        try {
          ws.send(
            JSON.stringify({
              op: 2,
              d: { subscribe_to_id: PROFILE_CONFIG.discordUserId }
            })
          );
        } catch (_) {}
        return;
      }

      // op: 0 -> EVENT (INIT_STATE / PRESENCE_UPDATE)
      if (msg.op === 0 && (msg.t === "INIT_STATE" || msg.t === "PRESENCE_UPDATE")) {
        state.wsConnected = true;
        state.reconnectAttempts = 0;
        stopRestFallback();

        const raw = msg.d;
        const presence =
          raw && raw.discord_user
            ? raw
            : raw && raw[PROFILE_CONFIG.discordUserId]
              ? raw[PROFILE_CONFIG.discordUserId]
              : null;

        if (presence) {
          applyPresence(presence);
        }
      }
    };

    ws.onerror = function () {
      // O evento onclose cuidará da reconexão com backoff e fallback REST
    };

    ws.onclose = function () {
      if (state.ws !== ws) return;
      closeSocketSilently();
      scheduleReconnect();
    };
  }

  function handleOnline() {
    if (state.destroyed) return;
    state.reconnectAttempts = 0;
    if (!state.wsConnected) {
      fetchPresenceRest();
      connectWebSocket();
    }
  }

  function handleVisibilityChange() {
    if (state.destroyed) return;
    if (document.visibilityState === "visible") {
      if (state.spotifyTimestamps) {
        updateSpotifyProgressVisual();
      }
      if (!state.wsConnected && navigator.onLine !== false) {
        state.reconnectAttempts = 0;
        connectWebSocket();
      }
    }
  }

  function destroy() {
    state.destroyed = true;
    closeOpenBadgeTooltip();
    closeSocketSilently();
    clearReconnectTimer();
    stopRestFallback();
    stopSpotifyProgressLoop();
    clearTimeout(state.spotifySwitchTimer);
    clearTimeout(state.spotifyArt?.timer);
    state.spotifyArt = null;
    state.spotifySizeObserver?.disconnect();
    window.removeEventListener("online", handleOnline);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    document.removeEventListener("pointerdown", handleOutsideBadgePointer);
    document.removeEventListener("keydown", handleBadgeKeydown);
    window.removeEventListener("pagehide", destroy);
  }

  function init() {
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("pointerdown", handleOutsideBadgePointer);
    document.addEventListener("keydown", handleBadgeKeydown);
    window.addEventListener("pagehide", destroy);

    // Carga inicial rápida via REST + abertura imediata do WebSocket em tempo real
    fetchPresenceRest();
    connectWebSocket();
  }

  // API pública controlada para inspeção/diagnóstico sem expor segredos
  window.LanyardManager = {
    config: PROFILE_CONFIG,
    getState: function () {
      return {
        mounted: state.mounted,
        wsConnected: state.wsConnected,
        reconnectAttempts: state.reconnectAttempts,
        hasSpotify: state.spotifyKey !== null,
        hasDecoration: state.decorationUrl !== null,
        publicFlags: state.publicFlags,
        badgeIds: state.badgeIds.slice(),
        lastPresence: state.lastPresence
      };
    },
    applyPresence: applyPresence,
    decodeOfficialBadges: decodeOfficialBadges,
    computeAccountAgeBadge: computeAccountAgeBadge,
    resolveEnabledManualBadges: resolveEnabledManualBadges,
    resolveAllBadges: resolveAllBadges,
    refreshBadges: refreshBadges,
    renderManualBadges: refreshBadges,
    refreshRest: fetchPresenceRest,
    reconnect: function () {
      state.reconnectAttempts = 0;
      connectWebSocket();
    },
    destroy: destroy
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
