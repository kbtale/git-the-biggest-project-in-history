<script lang="ts">
  import type { BackdropId, MoodId } from "../../vn/types";

  interface Props {
    backdrop: BackdropId;
    mood: MoodId;
    dimmed?: boolean;
  }

  let { backdrop, mood, dimmed = false }: Props = $props();

  const moodTint = $derived.by(() => {
    switch (mood) {
      case "amber-alert":
        return "radial-gradient(circle at 50% 24%, rgba(245, 185, 66, 0.24), rgba(10, 13, 18, 0.72) 74%)";
      case "red-alert":
        return "radial-gradient(circle at 50% 20%, rgba(251, 113, 133, 0.3), rgba(12, 8, 14, 0.8) 72%)";
      case "keynote-glare":
        return "radial-gradient(circle at 50% 12%, rgba(56, 189, 248, 0.34), rgba(8, 14, 24, 0.7) 72%)";
      case "noir":
        return "radial-gradient(circle at 50% 35%, rgba(167, 139, 250, 0.2), rgba(7, 9, 14, 0.86) 76%)";
      default:
        return "radial-gradient(circle at 50% 26%, rgba(52, 211, 153, 0.16), rgba(9, 12, 18, 0.74) 76%)";
    }
  });

  const sceneLabel = $derived.by(() => {
    switch (backdrop) {
      case "lobby":
        return "ONE HEAVIG WAY // ATRIUM LOBBY";
      case "sub-basement":
        return "SUB-BASEMENT B // TERMINAL BAY 04";
      case "boardroom":
        return "FLOOR 42 // SYNERGY BOARDROOM";
      case "server-vault":
        return "COLD VAULT 07 // PROVIDENCE CORE";
      case "keynote-stage":
        return "AUDITORIUM ALPHA // Q4 KEYNOTE";
      case "airport-feed":
        return "REMOTE UPLINK // AIRPORT GATE B14";
      case "rooftop-rain":
        return "OBSERVATION DECK // 23:19 STORM";
      case "senate-chamber":
        return "CAPITOL HEARING // OVERSIGHT ROOM 216";
    }
  });
</script>

<div class="absolute inset-0 overflow-hidden select-none pointer-events-none" aria-hidden="true">
  <svg
    viewBox="0 0 1440 900"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
    class="w-full h-full block transition-opacity duration-300"
    style="opacity: {dimmed ? 0.48 : 1};"
  >
    <defs>
      <linearGradient id="bg-wall-dark" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b111b" />
        <stop offset="55%" stop-color="#111a28" />
        <stop offset="100%" stop-color="#080c12" />
      </linearGradient>
      <linearGradient id="bg-lobby-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#13253a" />
        <stop offset="60%" stop-color="#1c354f" />
        <stop offset="100%" stop-color="#0b1420" />
      </linearGradient>
      <linearGradient id="bg-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0f1722" />
        <stop offset="100%" stop-color="#06090e" />
      </linearGradient>
      <linearGradient id="beam-cyan" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34" />
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="beam-amber" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f5b942" stop-opacity="0.28" />
        <stop offset="100%" stop-color="#f5b942" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="beam-red" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fb7185" stop-opacity="0.32" />
        <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
      </linearGradient>
      <pattern id="grid-fine" width="48" height="48" patternUnits="userSpaceOnUse">
        <path
          d="M 48 0 L 0 0 0 48"
          fill="none"
          stroke="rgba(148, 163, 184, 0.08)"
          stroke-width="1"
        />
      </pattern>
    </defs>

    <rect width="1440" height="900" fill="url(#bg-wall-dark)" />
    <rect width="1440" height="900" fill="url(#grid-fine)" />

    {#if backdrop === "lobby"}
      <rect x="80" y="60" width="1280" height="520" fill="url(#bg-lobby-sky)" opacity="0.9" />
      <g stroke="#29435f" stroke-width="6" fill="none">
        <line x1="280" y1="60" x2="280" y2="580" />
        <line x1="560" y1="60" x2="560" y2="580" />
        <line x1="880" y1="60" x2="880" y2="580" />
        <line x1="1160" y1="60" x2="1160" y2="580" />
        <line x1="80" y1="240" x2="1360" y2="240" />
        <line x1="80" y1="420" x2="1360" y2="420" />
      </g>
      <g fill="#0c1828" opacity="0.72">
        <rect x="130" y="210" width="110" height="370" />
        <rect x="310" y="150" width="150" height="430" />
        <rect x="970" y="180" width="140" height="400" />
        <rect x="1180" y="230" width="120" height="350" />
      </g>
      <polygon points="0,600 1440,600 1440,900 0,900" fill="url(#bg-floor)" />
      <rect x="470" y="120" width="500" height="118" rx="6" fill="#0d1624" stroke="#38bdf8" stroke-width="2" opacity="0.92" />
      <text
        x="720"
        y="170"
        text-anchor="middle"
        fill="#f1f5f9"
        font-family="monospace"
        font-size="30"
        font-weight="700"
        letter-spacing="6"
      >
        HEAVIG CORP
      </text>
      <text
        x="720"
        y="206"
        text-anchor="middle"
        fill="#f5b942"
        font-family="monospace"
        font-size="14"
        letter-spacing="3"
      >
        PROJECT PROVIDENCE // DEFINING MANKIND BY Q4
      </text>
      <rect x="380" y="572" width="680" height="86" rx="4" fill="#142030" stroke="#334863" stroke-width="2" />
      <line x1="380" y1="598" x2="1060" y2="598" stroke="#38bdf8" stroke-width="2" opacity="0.55" />
    {:else if backdrop === "sub-basement"}
      <rect x="0" y="0" width="1440" height="110" fill="#090e16" />
      <rect x="260" y="42" width="380" height="14" rx="4" fill="#a7f3d0" opacity="0.78" class="vn-flicker" />
      <rect x="800" y="42" width="380" height="14" rx="4" fill="#a7f3d0" opacity="0.56" />
      <polygon points="260,56 640,56 760,520 140,520" fill="url(#beam-amber)" opacity="0.28" />
      <g stroke="#223044" stroke-width="8" fill="none">
        <line x1="0" y1="125" x2="1440" y2="125" />
        <line x1="0" y1="152" x2="1440" y2="152" stroke="#182232" stroke-width="5" />
      </g>
      <g fill="#0e1622" stroke="#28374d" stroke-width="2">
        <rect x="76" y="185" width="230" height="390" rx="4" />
        <rect x="1134" y="185" width="230" height="390" rx="4" />
      </g>
      <g>
        {#each [215, 255, 295, 335, 375, 415, 455, 495] as y, idx}
          <rect x="102" y={y} width="178" height="22" rx="2" fill="#152031" />
          <circle
            cx="120"
            cy={y + 11}
            r="4"
            fill={idx % 3 === 0 ? "#34d399" : idx % 3 === 1 ? "#f5b942" : "#38bdf8"}
            class="vn-pulse"
          />
          <rect x="1160" y={y} width="178" height="22" rx="2" fill="#152031" />
          <circle
            cx="1178"
            cy={y + 11}
            r="4"
            fill={idx % 2 === 0 ? "#34d399" : "#fb7185"}
            class="vn-pulse"
          />
        {/each}
      </g>
      <rect x="370" y="210" width="700" height="265" rx="6" fill="#0d1521" stroke="#2f4159" stroke-width="2" />
      <text x="720" y="256" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="14" letter-spacing="3">
        HEAVIG INTERNAL NOTICE // SUB-BASEMENT B
      </text>
      <text x="720" y="294" text-anchor="middle" fill="#34d399" font-family="monospace" font-size="22" font-weight="700">
        DAYS WITHOUT A FORCE PUSH TO MAIN: 00
      </text>
      <rect x="440" y="330" width="560" height="106" rx="4" fill="#09101a" stroke="#1f2e42" stroke-width="1.5" />
      <text x="462" y="364" fill="#38bdf8" font-family="monospace" font-size="14">
        $ git status --short --branch
      </text>
      <text x="462" y="392" fill="#f5b942" font-family="monospace" font-size="14">
        ## main...origin/main [ahead 1, behind 0]
      </text>
      <text x="462" y="418" fill="#94a3b8" font-family="monospace" font-size="13">
        PROVIDENCE-GATE: ALL COMMITS MONITORED FOR SYNERGY
      </text>
      <polygon points="0,595 1440,595 1440,900 0,900" fill="url(#bg-floor)" />
    {:else if backdrop === "boardroom"}
      <rect x="90" y="70" width="1260" height="440" fill="#111d2e" stroke="#2a3d56" stroke-width="4" />
      <g fill="#0a121f">
        <rect x="140" y="230" width="90" height="280" />
        <rect x="260" y="180" width="110" height="330" />
        <rect x="1060" y="170" width="120" height="340" />
        <rect x="1210" y="240" width="90" height="270" />
      </g>
      <rect x="420" y="130" width="600" height="295" rx="6" fill="#0b1320" stroke="#f5b942" stroke-width="2" />
      <text x="720" y="180" text-anchor="middle" fill="#f5b942" font-family="monospace" font-size="18" font-weight="700" letter-spacing="4">
        Q4 SYNERGY PROJECTION
      </text>
      <polyline
        points="470,375 565,360 650,310 740,320 830,245 965,195"
        fill="none"
        stroke="#34d399"
        stroke-width="4"
      />
      <polyline
        points="470,390 580,382 690,376 800,372 965,368"
        fill="none"
        stroke="#fb7185"
        stroke-width="2"
        stroke-dasharray="6 6"
      />
      <text x="955" y="184" text-anchor="end" fill="#34d399" font-family="monospace" font-size="13">
        HYPE VELOCITY +4200%
      </text>
      <text x="955" y="356" text-anchor="end" fill="#fb7185" font-family="monospace" font-size="12">
        ACTUAL TEST COVERAGE
      </text>
      <polygon points="180,620 1260,620 1400,900 40,900" fill="#131c2a" stroke="#2f4058" stroke-width="2" />
    {:else if backdrop === "server-vault"}
      <g fill="#0b131f" stroke="#1f324a" stroke-width="2">
        {#each [70, 270, 470, 770, 970, 1170] as x}
          <rect {x} y="90" width="160" height="530" rx="4" />
        {/each}
      </g>
      <g>
        {#each [70, 270, 470, 770, 970, 1170] as x, col}
          {#each [125, 175, 225, 275, 325, 375, 425, 475, 525] as y, row}
            <rect x={x + 18} y={y} width="124" height="24" rx="2" fill="#132033" />
            <circle
              cx={x + 34}
              cy={y + 12}
              r="3.5"
              fill={(col + row) % 4 === 0 ? "#fb7185" : (col + row) % 2 === 0 ? "#38bdf8" : "#34d399"}
              class="vn-pulse"
            />
            <rect x={x + 50} y={y + 10} width="76" height="4" rx="2" fill="#243a54" />
          {/each}
        {/each}
      </g>
      <polygon points="645,0 795,0 920,900 520,900" fill="url(#beam-cyan)" opacity="0.45" />
      <polygon points="0,635 1440,635 1440,900 0,900" fill="url(#bg-floor)" />
    {:else if backdrop === "keynote-stage"}
      <polygon points="180,0 420,0 720,660 280,660" fill="url(#beam-cyan)" />
      <polygon points="1020,0 1260,0 1160,660 720,660" fill="url(#beam-cyan)" />
      <polygon points="620,0 820,0 960,660 480,660" fill="url(#beam-amber)" opacity="0.65" />
      <rect x="260" y="100" width="920" height="390" rx="10" fill="#091322" stroke="#38bdf8" stroke-width="3" />
      <text x="720" y="245" text-anchor="middle" fill="#f1f5f9" font-family="sans-serif" font-size="62" font-weight="800" letter-spacing="8">
        PROVIDENCE 365
      </text>
      <text x="720" y="305" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="22" letter-spacing="5">
        "ONE REPO TO RULE THE HUMAN CONDITION"
      </text>
      <text x="720" y="365" text-anchor="middle" fill="#f5b942" font-family="monospace" font-size="16" letter-spacing="3">
        LIVE INVESTOR DEMO // DO NOT BREAK MAIN
      </text>
      <polygon points="0,580 1440,580 1440,900 0,900" fill="#0d1624" />
      <line x1="0" y1="582" x2="1440" y2="582" stroke="#38bdf8" stroke-width="3" opacity="0.6" />
    {:else if backdrop === "airport-feed"}
      <rect x="0" y="0" width="1440" height="900" fill="#0b0c18" />
      <rect x="110" y="75" width="1220" height="580" rx="8" fill="#121226" stroke="#a78bfa" stroke-width="3" stroke-dasharray="10 6" />
      <rect x="150" y="115" width="440" height="86" rx="4" fill="#1b1838" stroke="#a78bfa" stroke-width="1.5" />
      <text x="174" y="150" fill="#a78bfa" font-family="monospace" font-size="16" font-weight="700">
        DEPARTURE GATE B14 // BOARDING
      </text>
      <text x="174" y="180" fill="#f5b942" font-family="monospace" font-size="14">
        FLIGHT NV-404 -> BLACK ROCK DESERT [ON TIME]
      </text>
      <text x="1280" y="148" text-anchor="end" fill="#fb7185" font-family="monospace" font-size="16" font-weight="700" class="vn-flicker">
        REC ● 144p // PACKET LOSS 68%
      </text>
      <g stroke="#a78bfa" opacity="0.16" stroke-width="2">
        {#each [220, 290, 360, 430, 500, 570] as y}
          <line x1="120" y1={y} x2="1320" y2={y} />
        {/each}
      </g>
    {:else if backdrop === "rooftop-rain"}
      <rect x="0" y="0" width="1440" height="620" fill="#09101c" />
      <g fill="#0e1929">
        <rect x="70" y="280" width="130" height="340" />
        <rect x="230" y="210" width="160" height="410" />
        <rect x="430" y="310" width="120" height="310" />
        <rect x="920" y="230" width="150" height="390" />
        <rect x="1110" y="170" width="180" height="450" />
      </g>
      <g stroke="#38bdf8" stroke-width="1.5" opacity="0.34" class="vn-rain">
        {#each [90, 190, 290, 410, 530, 650, 770, 890, 1010, 1130, 1250, 1360] as x, idx}
          <line x1={x} y1={(idx * 55) % 240} x2={x - 35} y2={((idx * 55) % 240) + 140} />
          <line x1={x + 40} y1={((idx * 85) % 360) + 180} x2={x + 5} y2={((idx * 85) % 360) + 320} />
        {/each}
      </g>
      <polygon points="0,610 1440,610 1440,900 0,900" fill="#070b12" />
      <line x1="0" y1="610" x2="1440" y2="610" stroke="#334155" stroke-width="4" />
    {:else if backdrop === "senate-chamber"}
      <rect x="0" y="0" width="1440" height="900" fill="#120c14" />
      <g fill="#1c1420" stroke="#3b293e" stroke-width="2">
        <rect x="120" y="80" width="120" height="510" />
        <rect x="340" y="80" width="120" height="510" />
        <rect x="980" y="80" width="120" height="510" />
        <rect x="1200" y="80" width="120" height="510" />
      </g>
      <polygon points="560,0 880,0 1060,640 380,640" fill="url(#beam-red)" opacity="0.55" />
      <rect x="460" y="110" width="520" height="120" rx="6" fill="#1a111d" stroke="#fb7185" stroke-width="2" />
      <text x="720" y="162" text-anchor="middle" fill="#f1f5f9" font-family="monospace" font-size="22" font-weight="700" letter-spacing="4">
        SENATE AI OVERSIGHT HEARING
      </text>
      <text x="720" y="198" text-anchor="middle" fill="#fb7185" font-family="monospace" font-size="14" letter-spacing="3">
        PUBLIC REPOSITORY TRANSPARENCY DECREE // 23:54
      </text>
      <polygon points="100,590 1340,590 1420,900 20,900" fill="#160f19" stroke="#472d44" stroke-width="3" />
    {/if}
  </svg>

  <div class="absolute inset-0 transition-all duration-500" style="background: {moodTint};"></div>

  <div
    class="absolute top-3 left-4 font-mono text-[11px] uppercase tracking-[0.2em] px-2.5 py-1 rounded border backdrop-blur-sm"
    style="background: rgba(10, 14, 22, 0.72); border-color: rgba(148, 163, 184, 0.28); color: #cbd5e1;"
  >
    {sceneLabel}
  </div>
</div>
