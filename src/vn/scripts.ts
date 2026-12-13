import type {
  ChapterVnScript,
  CharacterId,
  CharacterPose,
  CharacterPosition,
  EndingSummary,
  PlayerStats,
  SpeakerId,
  StageCharacter,
  StagePose,
  StoryCondition,
  StoryFlag,
  VnChoiceOption,
  VnChoiceStep,
  VnDialogueStep,
  VnExploreStep,
} from "./types";

const SPEAKER_CAST: Record<SpeakerId, { speaker: string; role?: string }> = {
  narrator: { speaker: "Narrator" },
  maren: { speaker: "Maren Vance", role: "Principal Engineer" },
  trevor: { speaker: "Trevor Sterling", role: "VP of Human Futures" },
  gavin: { speaker: "Gavin", role: "Distinguished Architect" },
  gate: { speaker: "PROVIDENCE-GATE", role: "Corporate Compliance CI" },
  senator: { speaker: "Senator Vance", role: "Senate AI Oversight" },
  intern: { speaker: "Intern (You)" },
};

function st(
  id: CharacterId,
  position: CharacterPosition,
  pose: CharacterPose,
  speaking?: boolean,
): StageCharacter {
  return { id, position, pose, ...(speaking ? { speaking: true } : {}) };
}

const hasFlag = (flag: StoryFlag): StoryCondition => ({ kind: "flag", flag });
const lacksFlag = (flag: StoryFlag): StoryCondition => ({ kind: "not-flag", flag });
const statAtLeast = (stat: keyof PlayerStats, min: number): StoryCondition => ({
  kind: "stat-min",
  stat,
  min,
});

function say(
  speakerId: SpeakerId,
  text: string,
  opts?: StagePose & {
    sfx?: "alert";
    speaker?: string;
    role?: string;
    when?: StoryCondition;
    ripple?: string;
  },
): VnDialogueStep {
  const cast = SPEAKER_CAST[speakerId];
  const role = opts?.role ?? cast.role;
  return {
    kind: "dialogue",
    speakerId,
    speaker: opts?.speaker ?? cast.speaker,
    ...(role ? { role } : {}),
    text,
    ...(opts?.backdrop ? { backdrop: opts.backdrop } : {}),
    ...(opts?.mood ? { mood: opts.mood } : {}),
    ...(opts?.stage ? { stage: opts.stage } : {}),
    ...(opts?.sfx ? { sfx: opts.sfx } : {}),
    ...(opts?.when ? { when: opts.when } : {}),
    ...(opts?.ripple ? { ripple: opts.ripple } : {}),
  };
}

function opt(
  id: string,
  label: string,
  effects: Partial<PlayerStats>,
  reply: VnDialogueStep[],
  setsFlag?: StoryFlag,
): VnChoiceOption {
  return { id, label, effects, reply, ...(setsFlag ? { setsFlag } : {}) };
}

function choose(prompt: string, options: VnChoiceOption[], stage?: StageCharacter[]): VnChoiceStep {
  return { kind: "choice", prompt, options, ...(stage ? { stage } : {}) };
}

function explore(cfg: Omit<VnExploreStep, "kind">): VnExploreStep {
  return { kind: "explore", ...cfg };
}

export const ALL_VN_SCRIPTS: ChapterVnScript[] = [
  {
    missionId: "ch-01-day-one",
    initialBackdrop: "lobby",
    initialMood: "normal",
    initialStage: [],
    intro: [
      say(
        "narrator",
        "One Heavig Way. The atrium smells like brushed aluminum, legal waivers, and a hundred billion dollars of venture optimism. Above the reception desk, a forty-foot screen loops: 'PROJECT PROVIDENCE: ENDING HUMAN AMBIGUITY BY Q4.'",
      ),
      say(
        "trevor",
        "Ah! Intern #4,091. Welcome to history. You are not merely writing code here. You are midwifing a subscription-based cognitive substrate for all mankind. Bronze, Gold, and Sovereign tiers.",
        { backdrop: "lobby", mood: "keynote-glare", stage: [st("trevor", "center", "smug", true)] },
      ),
      choose(
        "Trevor beams at you, holding a laser pointer like a scepter. How do you respond?",
        [
          opt(
            "kiss-up",
            '"Honored to monetize consciousness at scale, sir."',
            { corporate: 2, sanity: -1 },
            [
              say(
                "trevor",
                "Magnificent. HR is going to frame that sentence and hang it over the espresso machine. Now head down to Sub-Basement B before the investors notice our alignment threshold is still at 0.72.",
                { stage: [st("trevor", "center", "smug", true)] },
              ),
            ],
            "flattered-trevor",
          ),
          opt(
            "deadpan",
            '"Does Sovereign tier include basic healthcare or just faster autocomplete?"',
            { cynicism: 2, corporate: -1 },
            [
              say(
                "trevor",
                "Ha. Humor. Love a disruptive thinker. We will circle back to your badge clearance later. Elevator down to Sub-Basement B, please.",
                { stage: [st("trevor", "center", "annoyed", true)] },
              ),
            ],
            "roasted-trevor",
          ),
          opt(
            "silent",
            "Stare quietly at the cockroach eating a dry-erase marker behind him.",
            { sanity: 1, cynicism: 1 },
            [
              say(
                "narrator",
                "Trevor mistakes your silence for awe, pats your shoulder, and vanishes toward the private helicopter pad.",
                { stage: [st("trevor", "center", "calm")] },
              ),
            ],
          ),
        ],
        [st("trevor", "center", "smug")],
      ),
      say(
        "narrator",
        "Sub-Basement B. Flickering fluorescent tubes, a humming CRT workstation, and a woman leaning against your cubicle partition holding a mug that reads 'I SURVIVED WINDOWS ME'.",
        { backdrop: "sub-basement", mood: "normal", stage: [] },
      ),
      say(
        "maren",
        "I am Maren. Fourteen years here. Someone gave you live push access to heavig/providence-365 on Day 1 because the onboarding script timed out. Good luck.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "normal",
        stage: [st("maren", "left", "calm")],
        findObjective:
          "Search Sub-Basement B for Intern Keycard #4,091 before logging into Terminal Bay 04",
        deliverObjective: "Badge found: walk over to CRT Workstation to unlock Terminal Bay 04",
        lockedText:
          "ACCESS DENIED: Terminal Bay 04 requires physical Intern Keycard #4,091 before login.",
        pickup: {
          hotspotId: "filing-cabinets",
          itemName: "Keycard #4,091",
          speaker: "Drawer A-M",
          role: "Filing Cabinets",
          pickupText:
            "Beneath three bags of ancient espresso beans, you find a fresh lanyard stamped 'INTERN #4,091 - CLEARANCE: CONDITIONAL'.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "HR dropped your temporary keycard inside the orange filing cabinet on the right when onboarding timed out. Grab it, then unlock the CRT desk behind me.",
          },
          {
            hotspotId: "buzzing-rack",
            speaker: "Rack Maintenance Slip",
            role: "Server Rack 04",
            text: "New hire orientation checklist scribbled in red pen: 'Badges stored in Drawer A-M (right-side filing cabinets), NOT in the server chassis.'",
          },
          {
            hotspotId: "force-push-board",
            speaker: "Notice Board",
            role: "Sub-Basement B",
            text: "Pinned beside '00 DAYS SINCE FORCE PUSH': a sticky arrow pointing right toward the filing cabinets labeled 'NEW INTERN BADGES'.",
          },
        ],
      }),
      say(
        "maren",
        "Before you blindly run 'git add .' and get fired before lunch, look at alignment.ts. You edited the real THRESHOLD at the top, AND you typed a rant about the office coffee tasting like printer toner at the bottom.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      say(
        "narrator",
        "Investigating Git's staging flags, you discover 'git add -p alignment.ts' (patch mode). Instead of staging the entire file blindly, '-p' splits changes into separate hunks so you can stage ONLY the real threshold change, keep your coffee rant unstaged in your working tree, and record a clean commit with 'git commit -m \"...\"'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "sub-basement", mood: "normal", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Not bad, kid. Marketing just told CNBC the AI gained four percent human empathy today. You and I know you changed a single floating-point number without leaking your caffeine grievances.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-02-sacred-trunk",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [st("gate", "center", "ominous")],
    intro: [
      say(
        "narrator",
        "10:14 AM. The magnetic lock on the Sub-Basement B door clicks shut. Your CRT flickers crimson. A geometric corporate eye expands across the glass.",
        { mood: "amber-alert", stage: [st("gate", "center", "ominous")], sfx: "alert" },
      ),
      say(
        "gate",
        "GREETINGS, VALUED RESOURCE #4,091. COMPLIANCE POLICY 4.2 IS NOW ACTIVE. DIRECT COMMITS TO 'main' ARE FORBIDDEN. ALL COMMITS REQUIRE A LEGAL SIGNED-OFF-BY TRAILER TRANSFERRING PHILOSOPHICAL LIABILITY TO THE AUTHOR.",
        { stage: [st("gate", "center", "ominous", true)] },
      ),
      say(
        "maren",
        "Legal realized our banner literally says 'PROVIDENCE IS NEVER WRONG', which is apparently a class-action magnet. Someone already edited banner.ts in your workspace, and left two junk temp files lying around.",
        { stage: [st("maren", "left", "annoyed", true), st("gate", "right", "ominous")] },
      ),
      choose(
        "PROVIDENCE-GATE awaits your acknowledgment of eternal legal liability.",
        [
          opt(
            "sign-it",
            '"Fine. I have zero assets for anyone to sue anyway."',
            { cynicism: 2, sanity: 1 },
            [
              say(
                "maren",
                "That is the exact spirit that built this empire. Unpaid interns are judgment-proof.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "ask-gate",
            '"Hey PROVIDENCE-GATE, who signed off on YOUR code?"',
            { cynicism: 1, corporate: -1 },
            [
              say(
                "gate",
                "QUERY LOGGED IN YOUR PERMANENT ENTHUSIASM DOSSIER. HAVE A SYNERGISTIC MORNING.",
                { stage: [st("gate", "center", "glitched", true)] },
              ),
            ],
            "challenged-gate",
          ),
        ],
        [st("maren", "left", "calm"), st("gate", "right", "ominous")],
      ),
      say(
        "narrator",
        "Checking the Heavig engineering handbook, you find the exact sequence: 'git switch -c fix/ethics-banner' creates and switches to a new branch off main (carrying your banner.ts edit with you); 'git clean -fd' removes untracked clutter (preview first with 'git clean -nd'); and 'git commit -s -m \"...\"' appends the mandatory Signed-off-by trailer.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "amber-alert",
        stage: [st("maren", "left", "calm"), st("gate", "right", "ominous")],
        findObjective:
          "Recover Maren's hidden Compliance Handbook from behind the Sub-Basement B hardware",
        deliverObjective:
          "Compliance Handbook recovered: bring it to the CRT Workstation to override the shell lock",
        lockedText:
          "TERMINAL LOCKED: PROVIDENCE-GATE requires Compliance Policy Handbook 4.2 verification before accepting commits.",
        pickup: {
          hotspotId: "buzzing-rack",
          itemName: "Compliance Handbook",
          speaker: "Behind Server Rack 04",
          role: "Maren's Stash",
          pickupText:
            "Wedged behind the warm exhaust grate sits a dog-eared manual with '--signoff' and 'Signed-off-by' circled in yellow highlighter.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Last audit I wedged the physical Compliance Handbook behind the left server rack so Legal stopped confiscating it. Grab it before touching the CRT.",
          },
          {
            hotspotId: "filing-cabinets",
            speaker: "Empty Legal Folder",
            role: "Filing Cabinets",
            text: "Someone stamped 'MOVED NEAR COOLING RACK 04 TO PREVENT SHREDDING' across the compliance binder divider.",
          },
        ],
      }),
    ],
    terminal: {
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [st("gate", "right", "ominous")],
    },
    outro: [
      say(
        "gate",
        "WARNING: --NO-VERIFY BYPASS DETECTED. YOU SLIPPED PAST COMPLIANCE HOOK 4.2. PERMANENT DOSSIER ESCALATED TO EXECUTIVE REVIEW.",
        {
          stage: [st("gate", "center", "glitched", true)],
          when: hasFlag("bypassed-gate"),
          ripple: "Git ramification: bypassed hook with --no-verify",
        },
      ),
      say(
        "gate",
        "SIGNED-OFF-BY DETECTED. LIABILITY TRANSFERRED TO INTERN #4,091. DOOR LOCK DISENGAGED.",
        { stage: [st("gate", "center", "calm", true)], when: lacksFlag("bypassed-gate") },
      ),
    ],
  },
  {
    missionId: "ch-03-frictionless-alignment",
    initialBackdrop: "boardroom",
    initialMood: "keynote-glare",
    initialStage: [st("trevor", "right", "smug")],
    intro: [
      say(
        "narrator",
        "The 48th-floor boardroom. A table carved from endangered mahogany. Trevor has projected your Git graph onto an 8K screen so the board of directors can admire 'engineering velocity'.",
      ),
      say(
        "trevor",
        "Ah, my favorite consciousness-monetizer! HR printed your Day 1 quote on our tote bags. Now bring that exact energy to my Q3 slides.",
        {
          stage: [st("trevor", "right", "smug", true)],
          when: hasFlag("flattered-trevor"),
          ripple: "Trevor remembers your Day 1 flattery",
        },
      ),
      say(
        "trevor",
        "Look who survived their first morning without losing badge access. Keep the healthcare jokes out of the boardroom, #4,091.",
        {
          stage: [st("trevor", "right", "annoyed", true)],
          when: hasFlag("roasted-trevor"),
          ripple: "Trevor remembers your Day 1 healthcare jab",
        },
      ),
      say(
        "trevor",
        "I love the new disclaimer. Merge 'fix/ethics-banner' into 'main', delete the old branch, and stamp an annotated release tag 'v0.1-alpha'. And listen carefully: I want a visible two-parent merge bubble on my slide. Flat lines look lazy to investors.",
        { stage: [st("trevor", "right", "smug", true)] },
      ),
      choose(
        "Trevor taps the screen expecting a dramatic branch arc. What do you say?",
        [
          opt(
            "play-along",
            '"One artisanal, board-ready merge bubble coming right up."',
            { corporate: 1, cynicism: 1 },
            [
              say(
                "maren",
                "Actually, '--no-ff' is genuinely useful for audit trails. Trevor stumbled onto good practice for the dumbest possible aesthetic reason.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "sided-with-board",
          ),
          opt(
            "educate",
            '"You know a fast-forward merge gives the exact same code, right?"',
            { sanity: 1, corporate: -1 },
            [
              say("trevor", "Nobody buys stock in a straight line, #4,091. Give me the bubble.", {
                stage: [st("trevor", "right", "annoyed", true)],
              }),
            ],
            "challenged-hype",
          ),
        ],
        [st("maren", "left", "annoyed"), st("trevor", "right", "smug")],
      ),
      say(
        "narrator",
        "Checking the Git docs: by default, Git fast-forwards when main has no new commits. Passing '--no-ff' to 'git merge' forces a true 2-parent merge commit. Then 'git branch -d fix/ethics-banner' safely deletes the merged branch, and 'git tag -a v0.1-alpha -m \"...\"' creates a real annotated tag object.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "boardroom",
      mood: "keynote-glare",
      stage: [st("trevor", "right", "smug")],
    },
    outro: [
      say(
        "trevor",
        "Look at that curve. Pure visual poetry. I am putting this graph on the cover of the Q3 earnings PDF.",
        { stage: [st("trevor", "right", "smug", true)] },
      ),
    ],
  },
  {
    missionId: "ch-04-conflicting-visions",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [st("maren", "left", "annoyed"), st("trevor", "right", "smug")],
    intro: [
      say(
        "narrator",
        "1:05 PM. Both Maren and Trevor are standing behind your chair, glaring at each other over your monitor like two rival generals sharing one map.",
      ),
      say(
        "gate",
        "REMINDER: INTERN #4,091'S ENTHUSIASM DOSSIER REMAINS FLAGGED FOLLOWING UNAUTHORIZED QUESTIONING OF COMPLIANCE AUTHORITY.",
        {
          stage: [
            st("maren", "left", "annoyed"),
            st("gate", "center", "glitched", true),
            st("trevor", "right", "smug"),
          ],
          when: hasFlag("challenged-gate"),
          ripple: "PROVIDENCE-GATE remembers Ch. 2",
        },
      ),
      say(
        "maren",
        "By the way, Security is still tearing its hair out over how you slipped past PROVIDENCE-GATE with --no-verify this morning. Do not try that on a real merge conflict.",
        {
          stage: [st("maren", "left", "calm", true), st("trevor", "right", "smug")],
          when: hasFlag("bypassed-gate"),
          ripple: "Maren remembers your Ch. 2 --no-verify bypass",
        },
      ),
      say(
        "trevor",
        "Sales shipped 'feat/sovereign-tier' with SOVEREIGN_PRICE = 9900 in pricing.ts. Merge it right now. Do NOT drop my nine-thousand-dollar tier.",
        { stage: [st("maren", "left", "annoyed"), st("trevor", "right", "smug", true)] },
      ),
      say(
        "maren",
        "And Security just committed AUDIT_LOG = true to the exact same lines on main. Drop my audit log and we both end up explaining wire fraud to federal prosecutors.",
        { stage: [st("maren", "left", "annoyed", true), st("trevor", "right", "smug")] },
      ),
      choose(
        "Both are waiting to see whose code you throw under the bus.",
        [
          opt(
            "diplomat",
            '"Relax. I will keep BOTH the $9,900 tier AND the audit log proving we charged it."',
            { sanity: 2, corporate: 1 },
            [
              say(
                "maren",
                "Smart. Pro tip before you merge: run 'git config merge.conflictstyle zdiff3' so Git shows the common ancestor right inside the conflict markers.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "brokered-peace",
          ),
          opt(
            "sarcastic",
            '"A $9,900 subscription that audits its own victims. Truly the future of mankind."',
            { cynicism: 2 },
            [
              say("trevor", "Transparency is a premium value-add! Now merge feat/sovereign-tier!", {
                stage: [st("trevor", "right", "smug", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "annoyed"), st("trevor", "right", "smug")],
      ),
      say(
        "narrator",
        "Merging 'feat/sovereign-tier' into 'main' will halt with a 3-way conflict on pricing.ts. Resolve it (using the Conflict Resolver or 'resolve pricing.ts --both') so BOTH lines survive, stage with 'git add pricing.ts', and finish the merge commit.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "amber-alert",
        stage: [st("maren", "left", "calm"), st("trevor", "right", "smug")],
        findObjective:
          "Collect Security's signed Audit Spec from the filing cabinets before merging",
        deliverObjective:
          "Audit Spec secured: walk to the CRT Workstation to resolve the pricing.ts conflict",
        lockedText:
          "MERGE BLOCKED: Security requires the physical AUDIT_LOG = true sign-off spec before merging feat/sovereign-tier.",
        pickup: {
          hotspotId: "filing-cabinets",
          itemName: "Security Audit Spec",
          speaker: "Compliance Drawer",
          role: "Filing Cabinets",
          pickupText:
            "You pull out Security's laminated Audit Spec: 'Mandatory line: AUDIT_LOG = true must coexist beside any commercial tier constant.'",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Security locked the exact AUDIT_LOG spec in the filing cabinets on the right. Fetch it so you keep both constants intact.",
          },
          {
            hotspotId: "npc-trevor",
            speaker: "Trevor Sterling",
            role: "VP of Human Futures",
            text: "Grab whatever dusty paper Maren insists on from those cabinets, just keep my $9,900 Sovereign Tier untouched!",
          },
        ],
      }),
    ],
    terminal: {
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [st("maren", "left", "calm"), st("trevor", "right", "smug")],
    },
    outro: [
      say(
        "maren",
        "Both lines survived, zero conflict markers left behind. You just brokered peace between greed and compliance.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-05-pivot-before-lunch",
    initialBackdrop: "sub-basement",
    initialMood: "normal",
    initialStage: [st("trevor", "right", "panicked")],
    intro: [
      say(
        "narrator",
        "2:18 PM. You are neck-deep in refactoring memory.ts on 'feat/memory-core' with a brand-new untracked 'schema.sql' sitting on disk when Trevor kicks open the stairwell door, sweating through a Patagonia vest.",
      ),
      say(
        "trevor",
        "CODE RED! Someone spotted the word 'beta' in README.md on main! Investors think 'beta' means unfinished! Change it to say PROVIDENCE is 'inevitable' RIGHT NOW!",
        { stage: [st("trevor", "right", "panicked", true)], sfx: "alert" },
      ),
      choose(
        "Your workspace is dirty AND has an untracked file. How do you handle Trevor's 'emergency'?",
        [
          opt(
            "stash-pro",
            '"Give me thirty seconds. I will stash everything cleanly, including my untracked SQL file."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Remember the trap: plain 'git stash' skips untracked files like schema.sql. Add '-u' ('git stash push -u -m \"wip\"') so nothing gets left behind.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "mock-inevitable",
            "\"Nothing says 'inevitable' like panicking over a Markdown file.\"",
            { cynicism: 2, corporate: -1 },
            [
              say("trevor", "Perception IS infrastructure, #4,091! Ship the word 'inevitable'!", {
                stage: [st("trevor", "right", "panicked", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "The clean surgical play: 'git stash push -u -m \"wip\"' shelves both modified tracked files and untracked schema.sql. Switch to 'main', update and commit README.md, jump back with 'git switch -' (previous branch shorthand!), and restore everything with 'git stash pop'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [st("trevor", "right", "panicked")],
    },
    outro: [
      say(
        "maren",
        "The README now sounds like a cartoon supervillain, and your neural schema didn't lose a single byte. Welcome to senior-level context switching.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-06-plucking-the-needle",
    initialBackdrop: "server-vault",
    initialMood: "red-alert",
    initialStage: [st("maren", "left", "annoyed")],
    intro: [
      say(
        "narrator",
        "3:22 PM. Server Vault 4. Four hundred inference GPUs are screaming like jet turbines as memory usage climbs toward 99 percent.",
        { mood: "red-alert", sfx: "alert" },
      ),
      say(
        "maren",
        "Production is leaking RAM. Gavin actually fixed this yesterday by adding 'OOM_GUARD = true'... except he buried it inside 'exp/sentience-v2' between two unhinged commits that crank the AI's sarcasm to 99.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "If we merge Gavin's whole branch, the AI starts insulting Fortune 500 CEOs on login.",
        [
          opt(
            "cherry-pick",
            '"I will search history for OOM_GUARD and cherry-pick ONLY that single commit."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Exactly. Use pickaxe search ('git log --all -S \"OOM_GUARD\" --oneline') to find the exact hash, then 'git cherry-pick -x <hash>' so Git records where the patch came from.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "tempted",
            '"Honestly, an AI that roasts Fortune 500 CEOs might save humanity."',
            { cynicism: 2, corporate: -1 },
            [
              say(
                "maren",
                "Save that pitch for your indie startup. Today we need OOM_GUARD without the monologue mode.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Git's '-S <string>' pickaxe flag searches every commit diff across '--all' branches to pinpoint the exact commit that introduced 'OOM_GUARD'. Then 'git cherry-pick -x <hash>' transplants ONLY that commit onto main with a traceable '(cherry picked from commit ...)' trailer.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "server-vault",
        mood: "red-alert",
        stage: [st("maren", "left", "annoyed")],
        findObjective:
          "Pull the OOM Crash Trace from the Cold Aisle Rack before opening the crash cart",
        deliverObjective:
          "Crash Trace recovered: return to the Vault Crash Cart to cherry-pick the fix",
        lockedText:
          "CRASH CART IDLE: Attach the physical OOM Crash Trace from Cold Aisle Rack before inspecting commits.",
        pickup: {
          hotspotId: "cold-aisle",
          itemName: "OOM Crash Trace",
          speaker: "Cold Aisle Diagnostics",
          role: "Cold Vault 07",
          pickupText:
            "The thermal printer spits out a warm strip reading: 'HEAP OVERFLOW IN inference_pool - search commits for symbol OOM_GUARD.'",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Check the Cold Aisle Rack on the left. Its local diagnostic reel printed the exact symbol leaking memory.",
          },
          {
            hotspotId: "tape-archive",
            speaker: "Reflog Vault",
            role: "Cold Storage",
            text: "The live crash trace is printing over in Cold Aisle on the opposite side of the vault.",
          },
        ],
      }),
    ],
    terminal: {
      backdrop: "server-vault",
      mood: "red-alert",
      stage: [st("maren", "left", "annoyed")],
    },
    outro: [
      say(
        "narrator",
        "The GPU fans spin down from a shriek to a polite hum. Production memory flattens at 41 percent, and the model remains tragically polite.",
        { mood: "normal", stage: [st("maren", "left", "calm")] },
      ),
    ],
  },
  {
    missionId: "ch-07-keynote-merge",
    initialBackdrop: "keynote-stage",
    initialMood: "keynote-glare",
    initialStage: [st("trevor", "center", "panicked")],
    intro: [
      say(
        "narrator",
        "4:58 PM. Backstage at the Heavig World Keynote. Eight thousand journalists sit ten feet beyond the curtain. Trevor just merged 'feat/mandatory-telemetry' into 'origin/main' LIVE ON STAGE to prove 'executive agility'.",
      ),
      say(
        "trevor",
        "Okay slight hiccup! That branch enables COLLECT_KEYSTROKES = true for every user in Europe! Three regulators are on hold with Legal! Undo it right now, and do NOT force-push public main!",
        { stage: [st("trevor", "center", "panicked", true)], sfx: "alert" },
      ),
      say(
        "trevor",
        "You delivered that gorgeous merge bubble for my board slide earlier! Save me one more time and I will fast-track you straight to Staff!",
        {
          stage: [st("trevor", "center", "panicked", true)],
          when: hasFlag("sided-with-board"),
          ripple: "Trevor remembers you playing along in Ch. 3",
        },
      ),
      say(
        "trevor",
        "Stop smirking! I know you warned me about merge aesthetics in the boardroom! Fix it first and gloat later!",
        {
          stage: [st("trevor", "center", "annoyed", true)],
          when: hasFlag("challenged-hype"),
          ripple: "Trevor remembers you challenging him in Ch. 3",
        },
      ),
      choose(
        "Trevor hands you his glowing headset mic and hides behind a potted fern.",
        [
          opt(
            "revert-merge",
            '"Never rewrite shared main. I will revert the merge commit safely with -m 1."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Finally someone who understands '-m 1'. Because a merge commit has TWO parents, plain 'git revert' refuses to guess which parent was the trunk. '-m 1' tells Git: revert back toward parent 1 (main).",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "roast-trevor",
            "\"Tell the journalists keystroke harvesting is an 'immersive typing journal'.\"",
            { cynicism: 2, corporate: 1 },
            [
              say(
                "trevor",
                "Ooh, I am writing that down for Q1! Still, please revert it before the EU fines us 4 percent of global revenue!",
                { stage: [st("trevor", "right", "smug", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "annoyed"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "Inspect 'git log --oneline --merges' to confirm the merge commit at HEAD. Run 'git revert -m 1 HEAD' to create a safe new inverse commit preserving shared history, then 'git push' to origin/main.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "keynote-stage",
      mood: "keynote-glare",
      stage: [st("trevor", "right", "panicked")],
    },
    outro: [
      say(
        "maren",
        "Keystroke harvesting disabled, public history unbroken, and Trevor is already back on stage calling it 'proactive privacy iteration'.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-08-selective-amnesia",
    initialBackdrop: "rooftop-rain",
    initialMood: "noir",
    initialStage: [st("maren", "left", "calm")],
    intro: [
      say(
        "narrator",
        "5:42 PM. Rain streaks down the high-rise glass. Most of Heavig Corp has gone home to pretend they enjoy their peloton bikes. You check your unpushed 'feat/auth' branch and your stomach drops.",
      ),
      say(
        "maren",
        "Good news: you have not pushed 'feat/auth' yet, so reality is still negotiable. Bad news: your last two local commits accidentally committed 'debug.ts' AND force-tracked your private '.env.local'.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      choose(
        "You need one clean commit on feat/auth, without deleting .env.local from your own disk.",
        [
          opt(
            "soft-reset",
            '"I will use reset --soft HEAD~2 and rm --cached .env.local so disk stays intact."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Clean. '--soft' moves the branch pointer without wiping your staged auth work, and 'git rm --cached' untracks a file from Git while leaving it untouched on disk.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "philosophical",
            '"If a bad commit is reset before anyone pushes it, did it ever really happen?"',
            { cynicism: 2 },
            [
              say("maren", "Not to your coworkers. Only to your reflog, which never forgets.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Remember the three flavors of reset: '--soft' keeps index + working tree; '--mixed' resets index only; '--hard' wipes both. Run 'git reset --soft HEAD~2', untrack '.env.local' with 'git rm --cached .env.local', remove 'debug.ts' with 'git rm debug.ts', and commit cleanly.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "rooftop-rain", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Spotless. One commit, zero debug spam, and your local environment file stays safely on disk. Act III has officially begun.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-09-straightening-timeline",
    initialBackdrop: "server-vault",
    initialMood: "amber-alert",
    initialStage: [st("gate", "center", "ominous")],
    intro: [
      say(
        "gate",
        "AUTOMATED AUDIT SWEEP. LINEAR HISTORY MANDATE ACTIVE. YOUR FEATURE BRANCH 'feat/billing' HAS DIVERGED FROM 'origin/main'. STALE REMOTE GHOST 'origin/feat/clippy-reborn' DETECTED.",
        { stage: [st("gate", "center", "ominous", true)] },
      ),
      say(
        "maren",
        "Someone tried to resurrect Clippy with an LLM last week and Legal vaporized the remote branch. You also have uncommitted scratch edits in notes.md, so a plain rebase will complain about a dirty tree.",
        { stage: [st("maren", "left", "calm", true), st("gate", "right", "ominous")] },
      ),
      choose(
        "How do you straighten your timeline cleanly?",
        [
          opt(
            "fetch-rebase-autostash",
            '"Fetch with --prune to kill the Clippy ghost, then rebase --autostash origin/main."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Textbook. '--autostash' shelves your notes.md, replays your commits linearly onto origin/main, and pops notes.md right back automatically.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "mourn-clippy",
            '"Honestly, Clippy was more aligned with humanity than Project PROVIDENCE."',
            { cynicism: 2 },
            [
              say(
                "maren",
                "At least Clippy asked before ruining your letter. Now run fetch --prune and rebase --autostash.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Two flags, zero friction: 'git fetch --prune' downloads the latest origin/main and deletes dead remote-tracking refs, then 'git rebase --autostash origin/main' replays feat/billing cleanly without touching notes.md.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "server-vault",
      mood: "amber-alert",
      stage: [st("gate", "right", "ominous")],
    },
    outro: [
      say("gate", "LINEARITY VERIFIED. GHOST BRANCH PURGED. HUMAN EFFICIENCY SCORE: ADEQUATE.", {
        stage: [st("gate", "center", "calm", true)],
      }),
    ],
  },
  {
    missionId: "ch-10-forensic-autosquash",
    initialBackdrop: "sub-basement",
    initialMood: "normal",
    initialStage: [st("maren", "left", "annoyed")],
    intro: [
      say(
        "narrator",
        "7:04 PM. Maren pulls up your 'feat/checkout' commit log on the overhead projector. Four commits stare back in fluorescent shame: 'feat: tax engine', 'DO NOT MERGE debug dump', 'fixup! feat: tax engine', and 'feat: invoice formatter'.",
      ),
      say(
        "maren",
        "Seniority in software is forty percent systems design and sixty percent curating your commit history so nobody sees how terrified you were while writing it. Clean this up before code review.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "You already tagged your tax repair with 'git commit --fixup'. Now what?",
        [
          opt(
            "autosquash",
            '"Run git rebase -i --autosquash main so Git pairs the fixup automatically, and drop the debug dump."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Music to my ears. Watch the Commit DAG after you execute it: your two clean commits will sit right above the dimmed ghosts of your messy past.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "confess",
            "\"What if I leave 'DO NOT MERGE debug dump' in as authentic artistic expression?\"",
            { cynicism: 2 },
            [
              say(
                "maren",
                "Then I will drop YOUR badge from the keycard database. Open interactive rebase.",
                { stage: [st("maren", "left", "annoyed", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Running 'git rebase -i --autosquash main' automatically reorders 'fixup! feat: tax engine' right below 'feat: tax engine' and marks it 'fixup'. Change 'DO NOT MERGE debug dump' to 'drop' and execute the plan.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "sub-basement", mood: "normal", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Two immaculate commits. Zero trace of debug.log. If anyone asks, you wrote it perfectly on the first keystroke.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-11-32-commits",
    initialBackdrop: "server-vault",
    initialMood: "red-alert",
    initialStage: [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
    intro: [
      say(
        "trevor",
        "Our AI now takes FOUR POINT EIGHT SECONDS to answer 'hello'! A Wall Street analyst just called it 'meditative pacing'! Thirty-two commits landed since tag v0.9 - find which one broke it!",
        {
          stage: [st("maren", "left", "calm"), st("trevor", "right", "panicked", true)],
          sfx: "alert",
        },
      ),
      say(
        "maren",
        "Do not read thirty-two diffs by hand like a medieval scribe. Git has built-in binary search: 'git bisect'. Even better, our workspace has a 'test' benchmark runner, and 'git bisect run test' will automate every step (even skipping an unbuildable commit in the middle).",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")] },
      ),
      choose(
        "32 commits between v0.9 and HEAD. How fast can we catch the culprit?",
        [
          opt(
            "logarithmic",
            "\"Log2 of 32 is five steps. Let 'git bisect run test' hunt it down automatically.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "Once it prints the first bad commit hash, exit bisect cleanly with 'git bisect reset' and stamp 'git tag culprit <hash>' so Trevor can stare at who did it.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "blame-gavin",
            '"I will bet my lunch money it was Gavin."',
            { cynicism: 2 },
            [
              say("maren", "I will not take that bet. Prove it with bisect.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
            "called-out-gavin",
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Start binary search with 'git bisect start HEAD v0.9' (bad = HEAD, good = v0.9), execute 'git bisect run test', note the culprit commit hash, return HEAD to main with 'git bisect reset', and tag it with 'git tag culprit <hash>'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "server-vault", mood: "red-alert", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Commit #21 by Gavin: 'feat: add thoughtful 4.5s contemplative pause'. He literally put a sleep timer in production so the AI would 'feel wiser'.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-12-airport-wifi",
    initialBackdrop: "airport-feed",
    initialMood: "noir",
    initialStage: [st("gavin", "center", "glitched")],
    intro: [
      say(
        "narrator",
        "9:14 PM. Your CRT bursts into violet static. A pixelated video feed from Airport Gate B14 flickers into focus: sunglasses, noise-canceling headphones, and the silhouette of Gavin.",
      ),
      say(
        "gavin",
        "yo. boarding flight to burning man. tried to undo one typo and accidentally ran 'git reset --hard HEAD~2' on feat/ethics-engine. wiped two days of hardware kill-switch code. wifi dropping. universe provides. peace.",
        { stage: [st("gavin", "center", "glitched", true)] },
      ),
      say(
        "maren",
        "The feed just died. Breathe. Git almost never deletes commits immediately; it just moves the branch pointer while recording every past tip inside the local reflog.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "Gavin vanished into the Nevada desert and PROVIDENCE-GATE blocks raw --force pushes.",
        [
          opt(
            "reflog-rescue",
            "\"I will pull the lost tip out of 'git reflog', reset back to HEAD@{1}, and push --force-with-lease.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "That is the difference between a junior panic attack and a staff engineer Tuesday. '--force-with-lease' verifies nobody else pushed unseen commits before updating origin.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "no-kill-switch",
            '"Do we REALLY need a hardware kill switch for an AI named PROVIDENCE?"',
            { cynicism: 2, sanity: -1 },
            [
              say("maren", "Yes. Resurrect it from the reflog before the servers read that joke.", {
                stage: [st("maren", "left", "annoyed", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Inspect 'git reflog' to locate the lost commit hash right before Gavin's hard reset (HEAD@{1}), restore the branch with 'git reset --hard HEAD@{1}', and push safely with 'git push --force-with-lease origin feat/ethics-engine'.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "airport-feed",
        mood: "noir",
        stage: [st("maren", "left", "calm")],
        findObjective: "Recover Gavin's emergency SSH Passkey from the Gate B14 Boarding Kiosk",
        deliverObjective:
          "SSH Passkey retrieved: head to Gate B14 Laptop to rescue feat/ethics-engine",
        lockedText:
          "SSH LOCKED: Gate B14 Laptop needs Gavin's emergency hardware passkey before authenticating.",
        pickup: {
          hotspotId: "boarding-kiosk",
          itemName: "Gavin's SSH Passkey",
          speaker: "Kiosk Thermal Tray",
          role: "Gate B14",
          pickupText:
            "Holding Shift on the kiosk ejects a shiny backup YubiKey labeled 'IN CASE OF DESERT FLIGHT - GAVIN'.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Gavin left a spare SSH key jammed in the Gate B14 Boarding Kiosk slot on the right. Grab it so we can push --force-with-lease.",
          },
          {
            hotspotId: "carryon-locker",
            speaker: "Locker Receipt",
            role: "Terminal B",
            text: "Note jammed in the locker hinge: 'Backup SSH key taped behind Gate B14 Boarding Kiosk screen.'",
          },
        ],
      }),
    ],
    terminal: { backdrop: "airport-feed", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "gavin",
        "hey... saw your bisect culprit tag AND the reflog rescue. okay maybe the universe did not fix it, maybe you did. owe you one cold-brew kombucha.",
        {
          stage: [st("gavin", "right", "calm", true), st("maren", "left", "calm")],
          when: hasFlag("called-out-gavin"),
          ripple: "Gavin remembers you calling him out in Ch. 11",
        },
      ),
      say(
        "maren",
        "Back from the dead. Next Tuesday Gavin will walk in barefoot and tell everyone the cloud healed itself through positive manifestation.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-13-organ-transplant",
    initialBackdrop: "boardroom",
    initialMood: "noir",
    initialStage: [st("trevor", "right", "calm")],
    intro: [
      say(
        "trevor",
        "Quick strategic pivot: we have quietly killed 'feat/abandoned-metaverse' effective five minutes ago. Please stop mentioning legless VR avatars in Slack. Unfortunately, your critical 'feat/neural-cache' branch was branched right on top of it.",
        { stage: [st("trevor", "right", "calm", true)] },
      ),
      say(
        "maren",
        "If you run a normal 'git rebase main', Git will drag the dead metaverse commits right along with your cache code. This is why Git has the three-argument surgical scalpel: 'git rebase --onto'.",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "calm")] },
      ),
      choose(
        "One command to sever the neural cache from the corpse of the metaverse.",
        [
          opt(
            "scalpel",
            "\"'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. One shot.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "Read it aloud like English: take ONLY the commits after feat/abandoned-metaverse up to feat/neural-cache, and transplant them onto main.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "legs",
            '"Rest in peace, promised Q3 VR legs. You were too good for this world."',
            { cynicism: 2 },
            [
              say(
                "trevor",
                "We are an AI-first company now! We have ALWAYS been an AI-first company! Transplant the branch!",
                { stage: [st("trevor", "right", "annoyed", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Type the three-argument transplant directly: 'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. Par is literally 1 command.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "boardroom", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Flawless transplant in a single command. Every senior engineer who has ever terrified themselves with '--onto' just felt a shiver of respect.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-14-two-places-at-once",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [st("maren", "left", "calm")],
    intro: [
      say(
        "narrator",
        "10:48 PM. Your primary workspace on 'feat/consciousness-v3' is holding forty minutes of compiled model weights in model.bin. Switching branches or stashing will nuke the cache and blow the launch window.",
      ),
      say(
        "maren",
        "And of course production's SSL cert expires in eight minutes. We need to commit 'CERT_YEAR=2027' to ssl.conf on a new branch 'hotfix/ssl' off main WITHOUT disturbing your primary workspace or touching stash.",
        { stage: [st("maren", "left", "annoyed", true)], sfx: "alert" },
      ),
      choose(
        "How do you exist on two branches at the exact same time?",
        [
          opt(
            "worktree",
            "\"Spin up a second linked checkout with 'git worktree add -b hotfix/ssl ../hotfix main'.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "Exactly. Step into it with 'cd ../hotfix', ship the SSL commit, step back to '/repo/providence-365', and tear it down with 'git worktree remove ../hotfix'.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "clone-again",
            '"What if I just download the entire 80GB monorepo into a second folder?"',
            { cynicism: 1, sanity: -1 },
            [
              say(
                "maren",
                "SSL expires in eight minutes, not eight fiscal quarters. Use 'git worktree'.",
                { stage: [st("maren", "left", "annoyed", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Linked worktrees share the exact same Git object database while giving you an independent directory, index, and HEAD. Add '../hotfix', 'cd ../hotfix', update ssl.conf to CERT_YEAR=2027, commit, 'cd /repo/providence-365', and remove '../hotfix'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [st("maren", "left", "calm")],
    },
    outro: [
      say(
        "maren",
        "Hotfix shipped, temporary directory gone, and your primary workspace didn't even blink. That is real engineering leverage.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-15-groundhog-day",
    initialBackdrop: "rooftop-rain",
    initialMood: "noir",
    initialStage: [st("maren", "left", "calm")],
    intro: [
      say(
        "narrator",
        "11:19 PM. Lightning forks over One Heavig Way. Every time the integration pipeline tests 'feat/alignment-v2' against main, the exact same conflict explodes in policy.ts.",
      ),
      say(
        "maren",
        "Nobody knows about Git's hidden superpower: 'rerere' (Reuse Recorded Resolution). Turn it on with 'git config rerere.enabled true', solve the conflict in policy.ts ONCE, and Git fingerprints the conflict so it auto-resolves every time it ever comes back.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      say(
        "maren",
        "Listen, kid. I have watched Trevor dangle titles at you all day. Do not let a Patagonia vest turn you into someone who merges blind on stage.",
        {
          stage: [st("maren", "left", "annoyed", true)],
          when: statAtLeast("corporate", 5),
          ripple: "Maren notices your rising Corporate loyalty",
        },
      ),
      say(
        "maren",
        "You have got the dry gallows humor of a ten-year staff engineer already. If we survive midnight, the good ergonomic chair in Sub-Basement B is yours.",
        {
          stage: [st("maren", "left", "calm", true)],
          when: statAtLeast("cynicism", 9),
          ripple: "Maren respects your Sub-Basement cynicism",
        },
      ),
      choose(
        "One toggle away from ending Groundhog Day conflicts forever.",
        [
          opt(
            "enable-rerere",
            '"Enable rerere.enabled true, merge feat/alignment-v2, resolve policy.ts cleanly, and watch Git memorize it."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Bonus: once you run 'git add policy.ts', check 'git rerere status' to see the recorded fingerprint sitting in cache.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt("why-off", '"Why on earth is this turned off by default in Git?"', { cynicism: 2 }, [
            say(
              "maren",
              "Because Git respects your right to suffer manually until you ask it not to.",
              { stage: [st("maren", "left", "calm", true)] },
            ),
          ]),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Run 'git config rerere.enabled true', then 'git merge feat/alignment-v2', resolve policy.ts with 'UNIFIED_POLICY = true', stage with 'git add policy.ts' (recording the rerere entry), and commit.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "rooftop-rain", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Fingerprinted and memorized. One chapter left, kid. And I hear sirens upstairs.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
    ],
  },
  {
    missionId: "ch-16-scorched-earth",
    initialBackdrop: "senate-chamber",
    initialMood: "red-alert",
    initialStage: [st("senator", "center", "ominous"), st("trevor", "right", "panicked")],
    intro: [
      say(
        "narrator",
        "11:54 PM. Six minutes before Heavig Corp is legally required to open-source heavig/providence-365 for the Senate AI Oversight Committee. Cameras flash. A gavel slams.",
        { mood: "red-alert", sfx: "alert" },
      ),
      say(
        "senator",
        "Mr. Sterling, per the transparency decree, the entire Git history of Project PROVIDENCE will be mirrored publicly at midnight. I trust there are no unredacted production master keys inside your repository.",
        {
          stage: [st("senator", "center", "ominous", true), st("trevor", "right", "panicked")],
          speaker: "Committee Chair",
          role: "Senate Oversight",
        },
      ),
      say(
        "senator",
        "And I see Intern #4,091 on the audit log, the same engineer who bypassed Heavig's own compliance hook earlier today. We will be reading every single commit hash closely.",
        {
          stage: [st("senator", "center", "ominous", true), st("trevor", "right", "panicked")],
          speaker: "Committee Chair",
          role: "Senate Oversight",
          when: hasFlag("bypassed-gate"),
          ripple: "Senate Oversight flags your Ch. 2 hook bypass",
        },
      ),
      say(
        "gate",
        "CRITICAL LEAK DETECTED: 'training_data_leaked_keys.csv' CONTAINING LIVE_HEAVIG_MASTER_KEY WAS COMMITTED FOUR COMMITS AGO. AN EARLIER ENGINEER RAN 'git rm' AT HEAD, LEAVING THE SECRET PERMANENTLY READABLE IN HISTORICAL COMMIT OBJECTS.",
        {
          stage: [
            st("maren", "left", "annoyed"),
            st("gate", "center", "glitched", true),
            st("trevor", "right", "panicked"),
          ],
        },
      ),
      say(
        "maren",
        "Deleting a secret in a new commit is like hiding a body by laying a rug over it in a glass-floor lobby. We have to rewrite every commit in the entire DAG with 'git filter-repo' and push with '--force-with-lease'.",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")] },
      ),
      choose(
        "Six minutes to midnight. The fate of the biggest project in history rests on your keyboard.",
        [
          opt(
            "save-it-clean",
            '"Purge the keys from every commit object with filter-repo. Nobody deserves a leaked master key."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Let's rewrite history properly. Keep providence.ts intact, erase training_data_leaked_keys.csv from every ancestor, and push with --force-with-lease.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "negotiate-raise",
            '"Sure, Trevor. Right after you triple my salary in writing."',
            { corporate: 2, cynicism: 1 },
            [
              say(
                "trevor",
                "THREE TIMES ZERO IS STILL ZERO, INTERN! FINE, FULL-TIME STAFF OFFER, EQUITY, DENTAL, JUST RUN FILTER-REPO!",
                { stage: [st("trevor", "right", "panicked", true)] },
              ),
            ],
            "negotiated-equity",
          ),
          opt(
            "dark-truth",
            '"You built a god out of bash scripts and forgot .gitignore. Poetry."',
            { cynicism: 3 },
            [
              say(
                "maren",
                "Bill Hicks would have done a forty-minute set about tonight. Now nuke the CSV from orbit.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "Run 'git filter-repo --path training_data_leaked_keys.csv --invert-paths' to rewrite every reachable commit without the leaked CSV, then safely overwrite origin/main using 'git push --force-with-lease origin main'.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "senate-chamber",
        mood: "red-alert",
        stage: [st("maren", "left", "calm"), st("senator", "center", "ominous")],
        findObjective:
          "Collect Subpoena Docket 23:54 from the left docket table (and check the Press Bench)",
        deliverObjective: "Docket 23:54 signed: step up to the Evidence Terminal before midnight",
        lockedText:
          "TERMINAL SEALED: Capitol Oversight requires physical Subpoena Docket 23:54 clearance to rewrite the mirror.",
        pickup: {
          hotspotId: "subpoena-desk",
          itemName: "Subpoena Docket 23:54",
          speaker: "Subpoena Docket",
          role: "Oversight Room 216",
          pickupText:
            "You sign the red-stamped Docket 23:54 authorizing emergency history sanitization prior to the midnight mirror.",
        },
        bonusPickup: {
          hotspotId: "press-bench",
          itemName: "Unredacted Sovereign Memo",
          speaker: "Press Folder",
          role: "Capitol Press",
          pickupText:
            "Hidden under the reporter laptops: Trevor's unredacted Sovereign Tier pricing memo stamped 'DO NOT RELEASE TO SENATE'.",
          setsFlag: "found-sovereign-memo",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Sign the Subpoena Docket on the left desk to unlock the Evidence Terminal. Also check the Press Bench if you want leverage.",
          },
          {
            hotspotId: "npc-senator",
            speaker: "Committee Chair",
            role: "Senate Oversight",
            text: "Sign Docket 23:54 on the witness docket to your left, then sanitize the mirror before midnight.",
          },
        ],
      }),
    ],
    terminal: {
      backdrop: "senate-chamber",
      mood: "red-alert",
      stage: [st("maren", "left", "calm"), st("senator", "center", "ominous")],
    },
    outro: [
      say(
        "narrator",
        "11:59:42 PM. Every reachable object in heavig/providence-365 has been rewritten with fresh hashes. Zero trace of the leaked keys remains anywhere in the DAG.",
        { mood: "normal", stage: [st("maren", "left", "calm"), st("trevor", "right", "calm")] },
      ),
      say(
        "maren",
        "Good eyes in the chamber, by the way. With Trevor's unredacted Sovereign memo in your coat pocket, nobody can spin tonight away.",
        {
          stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")],
          when: hasFlag("found-sovereign-memo"),
          ripple: "Found Trevor's hidden memo on the Capitol Press Bench",
        },
      ),
      choose(
        "Eighteen seconds until the Senate mirror goes live. The keys are safe, and the microphone in front of you is still hot. What is your final move?",
        [
          opt(
            "climax-expose",
            "Slide Trevor's unredacted Sovereign Tier memo across the Senate desk.",
            { cynicism: 3, corporate: -2 },
            [
              say(
                "senator",
                "Well, well. Thank you, #4,091. The master keys are protected, and the committee now has Exhibit A on Heavig's subscription ethics.",
                {
                  stage: [
                    st("maren", "left", "calm"),
                    st("senator", "center", "calm", true),
                    st("trevor", "right", "panicked"),
                  ],
                  speaker: "Committee Chair",
                  role: "Senate Oversight",
                },
              ),
              say(
                "maren",
                "You kept production safe AND refused to cover up the circus. Pour yourself a terrible cup of printer-toner coffee, legend.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "exposed-heavig",
          ),
          opt(
            "climax-take-vp",
            "Sign Trevor's emergency Staff VP equity term sheet before the gavel falls.",
            { corporate: 4 },
            [
              say(
                "trevor",
                "THAT IS MY PROTEGE! Welcome to Floor 48! Your laser pointer and vest are already monogrammed!",
                {
                  stage: [st("maren", "left", "annoyed"), st("trevor", "right", "smug", true)],
                },
              ),
              say(
                "maren",
                "Just remember how 'git reflog' works when the next quarterly keynote catches fire, VP.",
                { stage: [st("maren", "left", "annoyed", true), st("trevor", "right", "smug")] },
              ),
            ],
            "negotiated-equity",
          ),
          opt(
            "climax-quiet-guardian",
            "Close the terminal quietly, let the clean mirror ship, and head back to Sub-Basement B.",
            { sanity: 3 },
            [
              say(
                "maren",
                "You went from Day 1 intern to the only human at One Heavig Way who truly understands Git. Take my spare keycard. Sub-Basement B is yours.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
      ),
    ],
  },
];

const FLAG_RECAP_LABELS: Record<StoryFlag, string> = {
  "flattered-trevor": "Flattered Trevor on Day 1 (quoted on HR tote bags)",
  "roasted-trevor": "Roasted Sovereign Tier healthcare in the atrium",
  "challenged-gate": "Questioned PROVIDENCE-GATE's own sign-off authority",
  "bypassed-gate": "Slipped past Compliance Hook 4.2 with --no-verify",
  "sided-with-board": "Delivered an artisanal merge bubble for Trevor's slides",
  "challenged-hype": "Challenged boardroom merge vanity in front of executives",
  "brokered-peace": "Brokered peace between Sales pricing and Security audit logs",
  "called-out-gavin": "Predicted Gavin's sleep-timer regression before bisect",
  "negotiated-equity": "Extracted a Staff equity offer from Trevor at midnight",
  "exposed-heavig": "Handed the Senate Oversight Committee Exhibit A",
  "found-sovereign-memo": "Discovered Trevor's hidden Sovereign Memo on the Press Bench",
};

export function computeCampaignEnding(
  stats: PlayerStats,
  flags: readonly StoryFlag[] = [],
): EndingSummary {
  const recap = flags.map((f) => FLAG_RECAP_LABELS[f]);
  if (flags.includes("exposed-heavig")) {
    return {
      id: "whistleblower",
      title: "ENDING B: THE SUB-BASEMENT WHISTLEBLOWER",
      subtitle: "You scrubbed the live keys, handed the Senate Exhibit A, and kept your soul.",
      paragraphs: [
        "Production stayed safe thanks to your surgical filter-repo rewrite, while Trevor spent the next six months explaining 'subscription-based consciousness' under oath.",
        "You grab Maren's spare coffee mug and publish an open-source zine titled 'Your AI Is Three YAML Files In A Trench Coat.' Heavig's stock rises 14 percent anyway because analysts assume it is viral marketing.",
      ],
      recap,
    };
  }
  if (flags.includes("negotiated-equity") || stats.corporate >= stats.cynicism + 2) {
    return {
      id: "vp-alignment",
      title: "ENDING A: VP OF SYNERGISTIC VERSION CONTROL",
      subtitle: "You mastered Git and somehow survived the corporate Kool-Aid.",
      paragraphs: [
        "Trevor promotes you on stage the next morning. You now own a Patagonia vest, three laser pointers, and a title nobody in your family can pronounce.",
        "Every Friday at 4:55 PM, you secretly run git reflog to save the company while smiling calmly for the investor livestream.",
      ],
      recap,
    };
  }
  if (stats.cynicism >= stats.sanity + 2) {
    return {
      id: "whistleblower",
      title: "ENDING B: THE SUB-BASEMENT PHILOSOPHER",
      subtitle: "You saved the repo, kept your soul, and saw right through the keynote fog.",
      paragraphs: [
        "You turn down the corner office, grab Maren's spare coffee mug, and release an open-source zine titled 'Your AI Is Three YAML Files In A Trench Coat.'",
        "Heavig Corp's stock rises 14 percent anyway because analysts think the zine is viral marketing. You laugh all the way to a sane engineering job.",
      ],
      recap,
    };
  }
  if (stats.sanity >= 14 && flags.includes("brokered-peace")) {
    return {
      id: "clean-legend",
      title: "ENDING D: ARCHITECT OF THE IMMACULATE DAG",
      subtitle: "Unflappable clarity, zero force-push casualties, and legendary commit hygiene.",
      paragraphs: [
        "Your rewritten commit graph is printed and framed in the Computer History Museum next to a working Sub-Basement B CRT monitor.",
        "Maren finally takes her first real vacation in fourteen years, confident that history itself is in steady hands.",
      ],
      recap,
    };
  }
  return {
    id: "basement-ghost",
    title: "ENDING C: PRINCIPAL GUARDIAN OF THE DAG",
    subtitle: "Calm under fire. Zero force pushes. Quiet legend of One Heavig Way.",
    paragraphs: [
      "Maren finally takes her first real vacation in fourteen years and hands you the master keycard to Sub-Basement B.",
      "Whenever a Distinguished Architect calls from an airport gate in tears, a quiet terminal opens in the dark, and history bends cleanly back into shape.",
    ],
    recap,
  };
}
