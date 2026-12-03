<script lang="ts">
  import type { StageCharacter } from "../../vn/types";

  interface Props {
    character: StageCharacter;
    dimmed?: boolean;
    showTag?: boolean;
  }

  let { character, dimmed = false, showTag = false }: Props = $props();

  const accentColor = $derived.by(() => {
    switch (character.id) {
      case "maren":
        return "#34d399";
      case "trevor":
        return "#38bdf8";
      case "gavin":
        return "#a78bfa";
      case "gate":
        return character.pose === "glitched" ? "#fb7185" : "#f5b942";
      case "senator":
        return "#fb7185";
    }
  });

  const displayName = $derived.by(() => {
    switch (character.id) {
      case "maren":
        return "MAREN";
      case "trevor":
        return "TREVOR";
      case "gavin":
        return "GAVIN";
      case "gate":
        return "PROVIDENCE-GATE";
      case "senator":
        return "CHAIR";
    }
  });

  const positionClass = $derived.by(() => {
    switch (character.position) {
      case "left":
        return "left-[4%] sm:left-[10%] md:left-[13%]";
      case "right":
        return "right-[4%] sm:right-[10%] md:right-[13%]";
      default:
        return "left-1/2";
    }
  });

  const poseMotion = $derived.by(() => {
    if (character.pose === "panicked") return "vn-char-shake";
    if (character.pose === "glitched") return "vn-char-glitch";
    if (character.id === "gate") return "vn-char-float";
    return "";
  });

  const activeScale = $derived(character.speaking ? 1.04 : 0.96);
  const activeOpacity = $derived(dimmed ? 0.34 : character.speaking ? 1 : 0.72);
  const transformStyle = $derived(
    `${character.position === "center" ? "translateX(-50%) " : ""}scale(${activeScale}) translateY(${character.speaking ? "-8px" : "2px"})`,
  );
</script>

<div
  class="absolute bottom-[210px] sm:bottom-[224px] w-[220px] sm:w-[270px] md:w-[310px] pointer-events-none select-none transition-all duration-300 {positionClass} {poseMotion}"
  style="opacity: {activeOpacity}; transform: {transformStyle}; filter: drop-shadow(0 0 {character.speaking ? '26px' : '12px'} {accentColor}44);"
  aria-hidden="true"
>
  <svg viewBox="0 0 320 420" class="w-full h-auto block overflow-visible" aria-hidden="true">
    <defs>
      <linearGradient id="sil-fill-{character.id}-{character.position}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#172233" />
        <stop offset="55%" stop-color="#0c121d" />
        <stop offset="100%" stop-color="#06090f" />
      </linearGradient>
      <linearGradient id="sil-rim-{character.id}-{character.position}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color={accentColor} stop-opacity="0.95" />
        <stop offset="100%" stop-color={accentColor} stop-opacity="0.35" />
      </linearGradient>
    </defs>

    {#if character.id === "maren"}
      <ellipse cx="160" cy="148" rx="98" ry="112" fill={accentColor} opacity={character.speaking ? 0.16 : 0.06} />
      <path
        d="M104 166 C94 134, 96 76, 124 54 C146 38, 178 40, 200 56 C224 74, 228 134, 214 168 C206 184, 198 190, 192 184 L190 128 C188 102, 176 86, 160 86 C142 86, 128 102, 126 130 L124 184 C116 188, 108 180, 104 166 Z"
        fill="url(#sil-fill-maren-{character.position})"
        stroke="url(#sil-rim-maren-{character.position})"
        stroke-width="2.5"
      />
      <path
        d="M126 116 C126 86, 140 72, 160 72 C180 72, 194 86, 194 116 C194 150, 180 176, 160 178 C140 176, 126 150, 126 116 Z"
        fill="#0d1522"
        stroke={accentColor}
        stroke-width="2.2"
      />
      <rect x="147" y="176" width="26" height="28" rx="6" fill="#0c1320" stroke={accentColor} stroke-width="1.8" />
      <g stroke={accentColor} stroke-width="2.4" fill="rgba(52, 211, 153, 0.16)">
        <rect x="130" y="114" width="26" height="15" rx="3" />
        <rect x="164" y="114" width="26" height="15" rx="3" />
        <line x1="156" y1="121" x2="164" y2="121" />
      </g>
      {#if character.pose === "annoyed"}
        <path d="M132 106 L154 111 M188 106 L166 111" stroke="#f5b942" stroke-width="2.4" stroke-linecap="round" />
      {/if}
      <path
        d="M58 412 L78 258 C84 222, 114 202, 146 198 L174 198 C206 202, 236 222, 242 258 L262 412 Z"
        fill="url(#sil-fill-maren-{character.position})"
        stroke="url(#sil-rim-maren-{character.position})"
        stroke-width="2.5"
      />
      <path d="M132 200 L160 248 L188 200" fill="none" stroke={accentColor} stroke-width="2" opacity="0.8" />
      <path d="M118 206 C112 226, 120 240, 134 242 M202 206 C208 226, 200 240, 186 242" fill="none" stroke="#94a3b8" stroke-width="3" stroke-linecap="round" />
      <g transform="translate(206, 276)">
        <rect x="0" y="18" width="44" height="50" rx="5" fill="#0f172a" stroke="#f5b942" stroke-width="2.4" />
        <path d="M44 28 C58 28, 58 56, 44 56" fill="none" stroke="#f5b942" stroke-width="2.4" />
        <path d="M13 10 Q18 0 13 -9 M27 12 Q32 2 27 -7" fill="none" stroke="#f5b942" stroke-width="2" opacity="0.72" />
      </g>
    {:else if character.id === "trevor"}
      <ellipse cx="160" cy="148" rx="104" ry="118" fill={accentColor} opacity={character.speaking ? 0.16 : 0.06} />
      <path
        d="M118 102 C116 60, 142 40, 174 44 C202 48, 212 72, 202 104 C188 88, 144 86, 118 102 Z"
        fill="#0d1522"
        stroke={accentColor}
        stroke-width="2.4"
      />
      <path
        d="M124 110 C124 82, 138 68, 160 68 C182 68, 196 82, 196 110 C196 146, 182 174, 160 176 C138 174, 124 146, 124 110 Z"
        fill="#0d1522"
        stroke={accentColor}
        stroke-width="2.4"
      />
      <rect x="145" y="174" width="30" height="28" rx="6" fill="#0c1320" stroke={accentColor} stroke-width="1.8" />
      {#if character.pose === "panicked"}
        <path d="M136 112 L152 118 M184 112 L168 118" stroke="#fb7185" stroke-width="3" stroke-linecap="round" />
        <ellipse cx="160" cy="150" rx="10" ry="8" fill="none" stroke="#fb7185" stroke-width="2.2" />
      {:else}
        <path d="M140 148 Q160 160 180 148" fill="none" stroke={accentColor} stroke-width="2.5" stroke-linecap="round" />
      {/if}
      <path
        d="M44 412 L68 242 C76 206, 112 194, 144 192 L176 192 C208 194, 244 206, 252 242 L276 412 Z"
        fill="url(#sil-fill-trevor-{character.position})"
        stroke="url(#sil-rim-trevor-{character.position})"
        stroke-width="2.5"
      />
      <path d="M126 194 L150 256 L160 220 L170 256 L194 194" fill="none" stroke={accentColor} stroke-width="2" opacity="0.8" />
      <polygon points="151,202 169,202 174,316 160,338 146,316" fill="#132238" stroke="#f5b942" stroke-width="2.2" />
      <rect x="196" y="258" width="26" height="36" rx="3" fill="#0b1525" stroke="#38bdf8" stroke-width="1.5" />
      <line x1="238" y1="268" x2="294" y2="212" stroke="#fb7185" stroke-width="3" stroke-linecap="round" />
      <circle cx="296" cy="210" r="5" fill="#fb7185" class="vn-pulse" />
    {:else if character.id === "gavin"}
      <ellipse cx="160" cy="150" rx="100" ry="110" fill={accentColor} opacity={character.speaking ? 0.18 : 0.08} />
      <path
        d="M84 180 C84 74, 116 38, 160 38 C204 38, 236 74, 236 180 L258 412 L62 412 Z"
        fill="url(#sil-fill-gavin-{character.position})"
        stroke="url(#sil-rim-gavin-{character.position})"
        stroke-width="2.5"
      />
      <ellipse cx="160" cy="128" rx="40" ry="48" fill="#0a0c18" stroke={accentColor} stroke-width="2" />
      <circle cx="143" cy="124" r="14" fill="#1d1438" stroke={accentColor} stroke-width="2.5" />
      <circle cx="177" cy="124" r="14" fill="#1d1438" stroke={accentColor} stroke-width="2.5" />
      <line x1="157" y1="124" x2="163" y2="124" stroke={accentColor} stroke-width="2.5" />
      <rect x="64" y="100" width="18" height="44" rx="8" fill="#1b1433" stroke="#f5b942" stroke-width="2" />
      <rect x="238" y="100" width="18" height="44" rx="8" fill="#1b1433" stroke="#f5b942" stroke-width="2" />
      <line x1="138" y1="202" x2="138" y2="290" stroke={accentColor} stroke-width="2" opacity="0.6" />
      <line x1="182" y1="202" x2="182" y2="290" stroke={accentColor} stroke-width="2" opacity="0.6" />
      <rect x="92" y="246" width="136" height="6" fill={accentColor} opacity="0.45" />
      <rect x="118" y="274" width="84" height="4" fill="#38bdf8" opacity="0.45" />
    {:else if character.id === "gate"}
      <circle cx="160" cy="185" r="118" fill="none" stroke={accentColor} stroke-width="1.5" stroke-dasharray="10 8" opacity="0.55" />
      <circle cx="160" cy="185" r="88" fill="none" stroke={accentColor} stroke-width="2" opacity="0.7" />
      <polygon
        points="160,52 252,185 160,318 68,185"
        fill="#0d1320"
        stroke={accentColor}
        stroke-width="3"
      />
      <polygon
        points="160,92 218,185 160,278 102,185"
        fill="#141e30"
        stroke={accentColor}
        stroke-width="1.5"
        opacity="0.85"
      />
      <ellipse cx="160" cy="185" rx="44" ry="24" fill="#070a10" stroke={accentColor} stroke-width="2.5" />
      <circle cx="160" cy="185" r="12" fill={accentColor} class="vn-pulse" />
      <circle cx="160" cy="185" r="5" fill="#ffffff" />
    {:else}
      <ellipse cx="160" cy="145" rx="98" ry="110" fill={accentColor} opacity={character.speaking ? 0.16 : 0.06} />
      <ellipse cx="160" cy="112" rx="40" ry="48" fill="#10101a" stroke={accentColor} stroke-width="2.5" />
      <rect x="146" y="158" width="28" height="24" rx="5" fill="#10101a" stroke={accentColor} stroke-width="1.8" />
      <path
        d="M54 360 L78 228 C88 192, 122 184, 160 184 C198 184, 232 192, 242 228 L266 360 Z"
        fill="url(#sil-fill-senator-{character.position})"
        stroke="url(#sil-rim-senator-{character.position})"
        stroke-width="2.5"
      />
      <rect x="38" y="302" width="244" height="110" rx="6" fill="#18101c" stroke={accentColor} stroke-width="2.5" />
      <circle cx="160" cy="356" r="24" fill="none" stroke="#f5b942" stroke-width="2" />
      <line x1="120" y1="302" x2="136" y2="256" stroke="#cbd5e1" stroke-width="3" />
      <line x1="200" y1="302" x2="184" y2="256" stroke="#cbd5e1" stroke-width="3" />
    {/if}
  </svg>

  {#if showTag && !dimmed}
    <div class="flex justify-center -mt-2">
      <span
        class="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] px-2 py-0.5 rounded border"
        style="background: rgba(8, 12, 18, 0.85); border-color: {character.speaking ? accentColor : 'rgba(148,163,184,0.28)'}; color: {character.speaking ? accentColor : '#94a3b8'};"
      >
        {displayName}
      </span>
    </div>
  {/if}
</div>
