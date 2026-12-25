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
        "Heavig Corp spent ninety million dollars on an atrium lobby with a screen that says: 'PROJECT PROVIDENCE: ENDING HUMAN AMBIGUITY BY Q4.' The receptionist chair is empty.",
      ),
      say(
        "trevor",
        "Intern #4,091. You are right on time. Today you are shipping a subscription tier for human thought. Bronze, Gold, and Sovereign.",
        { backdrop: "lobby", mood: "keynote-glare", stage: [st("trevor", "center", "smug", true)] },
      ),
      choose(
        "Trevor is holding a laser pointer with both hands and waiting for you to say something.",
        [
          opt(
            "kiss-up",
            '"Excited to sell cognitive tiers at scale, sir."',
            { corporate: 2, sanity: -1 },
            [
              say(
                "trevor",
                "Good line. HR is putting that on a mug. Go down to Sub-Basement B before the board sees the alignment number sitting at 0.72.",
                { stage: [st("trevor", "center", "smug", true)] },
              ),
            ],
            "flattered-trevor",
          ),
          opt(
            "deadpan",
            '"Does Sovereign tier include basic healthcare, or just faster autocomplete?"',
            { cynicism: 2, corporate: -1 },
            [
              say(
                "trevor",
                "Cute. We will review your badge access later. Take the stairs to Sub-Basement B.",
                { stage: [st("trevor", "center", "annoyed", true)] },
              ),
            ],
            "roasted-trevor",
          ),
          opt(
            "silent",
            "Watch the beetle walking across the wall behind him.",
            { sanity: 1, cynicism: 1 },
            [
              say(
                "narrator",
                "Trevor takes your silence for deep respect, pats your arm, and leaves toward the roof.",
                { stage: [st("trevor", "center", "calm")] },
              ),
            ],
          ),
        ],
        [st("trevor", "center", "smug")],
      ),
      say(
        "narrator",
        "Sub-Basement B has no windows, one working monitor, and a woman staring at a coffee mug that says 'I SURVIVED WINDOWS ME'.",
        { backdrop: "sub-basement", mood: "normal", stage: [] },
      ),
      say(
        "maren",
        "I am Maren. Onboarding timed out this morning, so instead of disabling your account it gave you live push access to heavig/providence-365. Have fun.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "normal",
        stage: [st("maren", "left", "calm")],
        findObjective: "Find Intern Keycard #4,091 in Sub-Basement B to unlock Terminal Bay 04",
        deliverObjective: "Keycard #4,091 found: walk to CRT Workstation to unlock the terminal",
        lockedText: "ACCESS DENIED: Terminal Bay 04 requires Keycard #4,091 before login.",
        pickup: {
          hotspotId: "filing-cabinets",
          itemName: "Keycard #4,091",
          speaker: "Drawer A-M",
          role: "Filing Cabinets",
          pickupText:
            "Behind three old bags of coffee beans sits a lanyard stamped 'INTERN #4,091 - CLEARANCE: CONDITIONAL'.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "HR tossed your badge in the orange filing cabinet on the right when onboarding froze. Grab it, then unlock the desk behind me.",
          },
          {
            hotspotId: "buzzing-rack",
            speaker: "Rack Maintenance Slip",
            role: "Server Rack 04",
            text: "Note taped to the rack: 'New badges go in Drawer A-M on the right. Do not store plastic near the exhaust vents.'",
          },
          {
            hotspotId: "force-push-board",
            speaker: "Notice Board",
            role: "Sub-Basement B",
            text: "Under '00 DAYS SINCE FORCE PUSH', someone drew an arrow pointing at the filing cabinets: 'INTERN BADGES HERE'.",
          },
        ],
      }),
      say(
        "maren",
        "Before you run 'git add .' and embarrass both of us, look inside alignment.ts. You raised THRESHOLD to 0.94 at the top, and you wrote a paragraph about the coffee tasting like toner at the bottom.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      say(
        "narrator",
        "Running 'git add -p alignment.ts' splits one file into separate hunks. Stage only the THRESHOLD change, leave the coffee complaint unstaged on disk, and record the commit with 'git commit -m \"...\"'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "sub-basement", mood: "normal", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Marketing just told a financial cable channel the AI gained four percent human empathy today. All you did was save one float without leaking your coffee complaints.",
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
        "The magnetic door lock shuts on its own. Your monitor turns amber, and a compliance bot opens on full screen.",
        { mood: "amber-alert", stage: [st("gate", "center", "ominous")], sfx: "alert" },
      ),
      say(
        "gate",
        "POLICY 4.2 ACTIVE. DIRECT COMMITS TO MAIN ARE BLOCKED. EVERY COMMIT REQUIRES A SIGNED-OFF-BY LINE TRANSFERRING LEGAL LIABILITY TO THE AUTHOR.",
        { stage: [st("gate", "center", "ominous", true)] },
      ),
      say(
        "maren",
        "Someone wrote 'PROVIDENCE IS NEVER WRONG' in banner.ts, which Legal considers an unforced admission. Fix it on a branch, clean the two temp files lying around, and sign off the commit.",
        { stage: [st("maren", "left", "annoyed", true), st("gate", "right", "ominous")] },
      ),
      choose(
        "PROVIDENCE-GATE is waiting for you to accept eternal corporate liability.",
        [
          opt(
            "sign-it",
            '"Fine. Nobody sues an unpaid intern with negative net worth."',
            { cynicism: 2, sanity: 1 },
            [
              say("maren", "That is the only real asset protection plan in this building.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
          ),
          opt(
            "ask-gate",
            '"Hey gatekeeper, who signed off on your code?"',
            { cynicism: 1, corporate: -1 },
            [
              say("gate", "QUESTION RECORDED IN ENTHUSIASM FILE. RESUME OUTPUT.", {
                stage: [st("gate", "center", "glitched", true)],
              }),
            ],
            "challenged-gate",
          ),
        ],
        [st("maren", "left", "calm"), st("gate", "right", "ominous")],
      ),
      say(
        "narrator",
        "'git switch -c fix/ethics-banner' makes a branch off main and keeps your edit to banner.ts. 'git clean -fd' removes untracked files (check first with 'git clean -nd'), and 'git commit -s -m \"...\"' adds the Signed-off-by line.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "amber-alert",
        stage: [st("maren", "left", "calm"), st("gate", "right", "ominous")],
        findObjective: "Find Maren's Compliance Handbook behind the server hardware",
        deliverObjective: "Handbook recovered: carry it over to the CRT Workstation",
        lockedText: "TERMINAL LOCKED: PROVIDENCE-GATE demands physical Handbook 4.2 verification.",
        pickup: {
          hotspotId: "buzzing-rack",
          itemName: "Compliance Handbook",
          speaker: "Behind Server Rack 04",
          role: "Maren's Stash",
          pickupText:
            "Wedged behind the fan grate sits a bent binder. '--signoff' and 'Signed-off-by' are underlined twice in yellow.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Legal kept shredding copies of the Compliance Handbook, so I stuffed one behind the server rack on the left.",
          },
          {
            hotspotId: "filing-cabinets",
            speaker: "Empty Folder",
            role: "Filing Cabinets",
            text: "Sticky note inside the binder divider: 'Moved behind Rack 04 so Legal stops throwing it out.'",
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
        "WARNING: --NO-VERIFY BYPASS DETECTED. COMPLIANCE HOOK 4.2 SKIPPED. FILE FORWARDED TO EXECUTIVES.",
        {
          stage: [st("gate", "center", "glitched", true)],
          when: hasFlag("bypassed-gate"),
          ripple: "Git ramification: bypassed hook with --no-verify",
        },
      ),
      say("gate", "SIGNED-OFF-BY FOUND. LIABILITY ASSIGNED TO INTERN #4,091. DOOR UNLOCKED.", {
        stage: [st("gate", "center", "calm", true)],
        when: lacksFlag("bypassed-gate"),
      }),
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
        "Trevor dragged your terminal output onto a wall-sized boardroom screen so directors can look at lines and pretend they measure progress.",
      ),
      say(
        "trevor",
        "HR already ordered tote bags with your quote from this morning. Bring that same focus to my Q3 deck.",
        {
          stage: [st("trevor", "right", "smug", true)],
          when: hasFlag("flattered-trevor"),
          ripple: "Trevor remembers your Day 1 flattery",
        },
      ),
      say("trevor", "Try to skip the healthcare jokes in front of the board.", {
        stage: [st("trevor", "right", "annoyed", true)],
        when: hasFlag("roasted-trevor"),
        ripple: "Trevor remembers your Day 1 healthcare jab",
      }),
      say(
        "trevor",
        "Merge fix/ethics-banner into main, delete the branch, and create an annotated tag named v0.1-alpha. I need a visible branch loop in the commit graph. Straight lines make us look idle.",
        { stage: [st("trevor", "right", "smug", true)] },
      ),
      choose(
        "Trevor is waiting for you to promise him a curved line on a chart.",
        [
          opt(
            "play-along",
            '"One artisanal merge bubble coming right up."',
            { corporate: 1, cynicism: 1 },
            [
              say(
                "maren",
                "A '--no-ff' merge commit actually helps audit trails. He landed on a decent practice for the dumbest possible reason.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "sided-with-board",
          ),
          opt(
            "educate",
            '"A fast-forward merge produces the exact same files."',
            { sanity: 1, corporate: -1 },
            [
              say("trevor", "Investors do not buy stock in straight lines. Give me the loop.", {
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
        "Git fast-forwards by default when main has no new commits. '--no-ff' forces a two-parent merge commit. After that, 'git branch -d fix/ethics-banner' removes the branch and 'git tag -a v0.1-alpha -m \"...\"' adds the annotated tag.",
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
        "There it is. Put a screenshot of that loop on page one of the quarterly letter.",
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
        "Sales and Security edited the same four lines of pricing.ts on different branches, so Trevor and Maren are now breathing down the same chair.",
      ),
      say("gate", "NOTE: THIS INTERN ALREADY CHALLENGED COMPLIANCE AUTHORITY EARLIER.", {
        stage: [
          st("maren", "left", "annoyed"),
          st("gate", "center", "glitched", true),
          st("trevor", "right", "smug"),
        ],
        when: hasFlag("challenged-gate"),
        ripple: "PROVIDENCE-GATE remembers Ch. 2",
      }),
      say(
        "maren",
        "Security saw that '--no-verify' trick you pulled this morning. Please do not improvise on an active merge conflict.",
        {
          stage: [st("maren", "left", "calm", true), st("trevor", "right", "smug")],
          when: hasFlag("bypassed-gate"),
          ripple: "Maren remembers your Ch. 2 --no-verify bypass",
        },
      ),
      say(
        "trevor",
        "Sales added SOVEREIGN_PRICE = 9900 on feat/sovereign-tier. Merge it. Keep my nine-thousand-dollar tier.",
        { stage: [st("maren", "left", "annoyed"), st("trevor", "right", "smug", true)] },
      ),
      say(
        "maren",
        "Security added AUDIT_LOG = true on the exact same lines of main. Delete that and we both spend next year in deposition rooms.",
        { stage: [st("maren", "left", "annoyed", true), st("trevor", "right", "smug")] },
      ),
      choose(
        "Both of them are waiting to see whose code gets overwritten.",
        [
          opt(
            "diplomat",
            '"I will keep the $9,900 price tag AND the log proving we charged it."',
            { sanity: 2, corporate: 1 },
            [
              say(
                "maren",
                "If you run 'git config merge.conflictstyle zdiff3' first, Git shows the original base section right inside the conflict markers.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "brokered-peace",
          ),
          opt(
            "sarcastic",
            '"A nine-thousand-dollar subscription that logs its own damage. Bold product."',
            { cynicism: 2 },
            [
              say("trevor", "Transparency is a paid feature. Merge feat/sovereign-tier.", {
                stage: [st("trevor", "right", "smug", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "annoyed"), st("trevor", "right", "smug")],
      ),
      say(
        "narrator",
        "Merging feat/sovereign-tier into main stops on a conflict in pricing.ts. Resolve it with both constants kept intact, stage with 'git add pricing.ts', and commit.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "sub-basement",
        mood: "amber-alert",
        stage: [st("maren", "left", "calm"), st("trevor", "right", "smug")],
        findObjective: "Get Security's Audit Spec from the filing cabinets before merging",
        deliverObjective: "Audit Spec found: go to the CRT Workstation to resolve pricing.ts",
        lockedText:
          "MERGE BLOCKED: Security requires the physical AUDIT_LOG = true spec before touching feat/sovereign-tier.",
        pickup: {
          hotspotId: "filing-cabinets",
          itemName: "Security Audit Spec",
          speaker: "Compliance Drawer",
          role: "Filing Cabinets",
          pickupText:
            "The laminated sheet says one thing: 'AUDIT_LOG = true must remain in pricing.ts alongside any commercial tier.'",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Security put the AUDIT_LOG sign-off sheet in the filing cabinets on the right. Go grab it.",
          },
          {
            hotspotId: "npc-trevor",
            speaker: "Trevor Sterling",
            role: "VP of Human Futures",
            text: "Fetch Maren's paper from the cabinets if it stops Legal from crying, just keep SOVEREIGN_PRICE = 9900.",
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
        "Both lines survived and no conflict markers landed in production. Both halves of management think they won.",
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
        "Half your database refactor is sitting modified on feat/memory-core next to an untracked schema.sql file when Trevor kicks the door open.",
      ),
      say(
        "trevor",
        "A reporter read the word 'beta' in README.md on main! Change it to say PROVIDENCE is 'inevitable' right now!",
        { stage: [st("trevor", "right", "panicked", true)], sfx: "alert" },
      ),
      choose(
        "Switching branches now either blocks or drags uncommitted work across main.",
        [
          opt(
            "stash-pro",
            '"I will stash both my modified work and the untracked SQL file cleanly."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Watch the trap: plain 'git stash' ignores untracked files like schema.sql. Pass '-u' ('git stash push -u -m \"wip\"').",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "mock-inevitable",
            "\"Nothing says 'inevitable' like panicking over six letters in a README.\"",
            { cynicism: 2, corporate: -1 },
            [
              say("trevor", "Adjectives are half our valuation. Ship the word 'inevitable'.", {
                stage: [st("trevor", "right", "panicked", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "'git stash push -u -m \"wip\"' hides modified tracked files and untracked schema.sql. Switch to main, fix README.md, commit it, switch back with 'git switch -', and restore your stash with 'git stash pop'.",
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
        "The README reads like a bond villain manifesto now, and your SQL draft didn't lose a byte.",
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
        "Production memory usage is sitting at 99 percent and four hundred inference GPUs sound like an airport runway.",
        { mood: "red-alert", sfx: "alert" },
      ),
      say(
        "maren",
        "Gavin already fixed this leak with 'OOM_GUARD = true'. The problem is he put it inside exp/sentience-v2 right next to two commits that set the model's sarcasm level to 99.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "Merging his whole branch makes the product insult paying customers.",
        [
          opt(
            "cherry-pick",
            '"I will find the OOM_GUARD commit across history and cherry-pick just that hash."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Run 'git log --all -S \"OOM_GUARD\" --oneline' to locate it, then 'git cherry-pick -x <hash>' so Git records where it came from.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "tempted",
            '"A product that insults executives to their face might actually sell."',
            { cynicism: 2, corporate: -1 },
            [
              say("maren", "Build that on your own AWS bill. Grab only the memory fix.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "'-S <string>' searches every commit diff across '--all' branches for the commit that added OOM_GUARD. 'git cherry-pick -x <hash>' copies only that commit onto main.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "server-vault",
        mood: "red-alert",
        stage: [st("maren", "left", "annoyed")],
        findObjective:
          "Pull the OOM Crash Trace from Cold Aisle Rack before opening the crash cart",
        deliverObjective: "Crash Trace recovered: head to Vault Crash Cart to cherry-pick the fix",
        lockedText: "CRASH CART IDLE: Attach the OOM Crash Trace from Cold Aisle Rack first.",
        pickup: {
          hotspotId: "cold-aisle",
          itemName: "OOM Crash Trace",
          speaker: "Cold Aisle Diagnostics",
          role: "Cold Vault 07",
          pickupText:
            "The paper strip reads: 'HEAP OVERFLOW IN inference_pool - missing guard symbol: OOM_GUARD.'",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Check the Cold Aisle Rack on the left. Its diagnostic tape printed the exact symbol that fixed the leak.",
          },
          {
            hotspotId: "tape-archive",
            speaker: "Reflog Vault",
            role: "Cold Storage",
            text: "The live crash printout is sitting on the Cold Aisle Rack across the room.",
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
        "Memory usage drops to 41 percent. The servers quiet down, and the chatbot goes back to apologizing before every sentence.",
        { mood: "normal", stage: [st("maren", "left", "calm")] },
      ),
      choose(
        "Both phones buzz at the same second. Trevor wants you upstairs in Auditorium Alpha. Maren wants you down in Cold Vault 07.",
        [
          opt(
            "route-keynote",
            "Take the elevator to Auditorium Alpha for Trevor's live keynote damage control.",
            { corporate: 2 },
            [
              say(
                "trevor",
                "Bring a lanyard that says VIP and do not blink near the press cameras.",
                { stage: [st("trevor", "right", "panicked", true)] },
              ),
            ],
            "route-corporate-fix",
          ),
          opt(
            "route-vault",
            "Stay in Cold Vault 07 with Maren to cut the telemetry commit before Legal calls.",
            { sanity: 2, cynicism: 1 },
            [
              say("maren", "Good call. Up there you fix slides. Down here we actually fix main.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
            "route-vault-audit",
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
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
        "Trevor wanted to show eight thousand journalists how fast the team ships, so he hit merge on feat/mandatory-telemetry live on stage.",
        {
          backdrop: "keynote-stage",
          mood: "keynote-glare",
          stage: [st("trevor", "center", "panicked")],
          when: lacksFlag("route-vault-audit"),
        },
      ),
      say(
        "narrator",
        "In Cold Vault 07, a ceiling speaker spits out Trevor's keynote voice at full volume. He merged feat/mandatory-telemetry live in front of eight thousand journalists.",
        {
          backdrop: "server-vault",
          mood: "red-alert",
          stage: [st("maren", "left", "annoyed"), st("gate", "right", "ominous")],
          when: hasFlag("route-vault-audit"),
          ripple: "Cold Vault route from Ch. 6",
        },
      ),
      say(
        "maren",
        "Do not walk upstairs. We cut the telemetry commit straight from the vault while Trevor stalls behind the plastic plant.",
        {
          backdrop: "server-vault",
          mood: "red-alert",
          stage: [st("maren", "left", "calm", true), st("gate", "right", "ominous")],
          when: hasFlag("route-vault-audit"),
        },
      ),
      say(
        "trevor",
        "Small snag. That branch enables COLLECT_KEYSTROKES = true for every browser in Europe. Regulators are already calling Legal. Undo it without force-pushing main!",
        { stage: [st("trevor", "center", "panicked", true)], sfx: "alert" },
      ),
      say(
        "trevor",
        "You pulled off that merge loop for my slides earlier. Save this too and I am putting you on the Staff track.",
        {
          stage: [st("trevor", "center", "panicked", true)],
          when: hasFlag("sided-with-board"),
          ripple: "Trevor remembers you playing along in Ch. 3",
        },
      ),
      say("trevor", "Keep the lecture about merge graphs to yourself and undo it.", {
        stage: [st("trevor", "center", "annoyed", true)],
        when: hasFlag("challenged-hype"),
        ripple: "Trevor remembers you challenging him in Ch. 3",
      }),
      choose(
        "Trevor dropped his microphone behind a plastic plant and is staring at you.",
        [
          opt(
            "revert-merge",
            '"I will revert the merge commit cleanly with -m 1 so shared history stays intact."',
            { sanity: 2 },
            [
              say(
                "maren",
                "A merge commit has two parents, so plain 'git revert' stops and asks which parent was the trunk. '-m 1' tells it to keep parent 1, which is main.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "roast-trevor",
            "\"Tell the press keystroke logging is an 'always-on typing diary'.\"",
            { cynicism: 2, corporate: 1 },
            [
              say(
                "trevor",
                "Not bad for Q1. Still revert it before Brussels sends an invoice for four percent of revenue.",
                { stage: [st("trevor", "right", "smug", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "annoyed"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "Check 'git log --oneline --merges', run 'git revert -m 1 HEAD' to create an inverse commit on top of main, then push to origin.",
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
        "Keystroke collection is off, main history is unbroken, and Trevor is already back on stage calling it a privacy announcement.",
        { stage: [st("maren", "left", "calm", true)], when: lacksFlag("route-vault-audit") },
      ),
      say(
        "maren",
        "Keystroke collection is off, and the vault logs prove we reverted it cleanly from downstairs before Legal even picked up.",
        {
          backdrop: "server-vault",
          mood: "normal",
          stage: [st("maren", "left", "calm", true)],
          when: hasFlag("route-vault-audit"),
          ripple: "Saved main from Cold Vault 07",
        },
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
        "Your unpushed feat/auth branch has two commits sitting on top of it that include debug.ts and your real .env.local file.",
      ),
      say(
        "maren",
        "That -m 1 revert in the keynote saved us a lawsuit. Same discipline here: keep what belongs, drop what doesn't.",
        {
          stage: [st("maren", "left", "calm", true)],
          when: hasFlag("clean-revert-hero"),
          ripple: "Maren remembers your clean -m 1 revert",
        },
      ),
      say(
        "maren",
        "Using --no-ff back in Ch. 3 kept the graph readable. Good habit. Don't drop it now.",
        {
          stage: [st("maren", "left", "calm", true)],
          when: hasFlag("clean-merge-purist"),
          ripple: "Maren noted your --no-ff merge commit",
        },
      ),
      say(
        "maren",
        "Since you never pushed it, nobody outside this laptop knows yet. Fold those two commits back cleanly and untrack .env.local without deleting it from your own disk.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      choose(
        "One wrong reset flag deletes your local environment file too.",
        [
          opt(
            "soft-reset",
            '"Use reset --soft HEAD~2 and rm --cached .env.local so the file stays on disk."',
            { sanity: 2 },
            [
              say(
                "maren",
                "'--soft' moves the branch pointer while keeping staged work, and 'git rm --cached' stops tracking a file without deleting it locally.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "philosophical",
            '"If an accident gets reset before a push, did anyone actually commit a crime?"',
            { cynicism: 2 },
            [
              say("maren", "Legal never finds it. Only your local reflog keeps score.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Run 'git reset --soft HEAD~2', untrack '.env.local' with 'git rm --cached .env.local', delete 'debug.ts' with 'git rm debug.ts', and commit once cleanly.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "rooftop-rain", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "One clean commit, zero debug output, and your local secrets file is still on disk.",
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
        "AUDIT ACTIVE. FEATURE BRANCH feat/billing HAS DIVERGED FROM origin/main. STALE REMOTE POINTER origin/feat/clippy-reborn FOUND.",
        { stage: [st("gate", "center", "ominous", true)] },
      ),
      say(
        "maren",
        "Someone tried to ship an LLM version of Clippy last week and Legal deleted the remote branch. You also have edits sitting in notes.md, so a bare rebase will refuse to run.",
        { stage: [st("maren", "left", "calm", true), st("gate", "right", "ominous")] },
      ),
      choose(
        "You have to clean up the dead remote tracking branch and rebase with dirty files on disk.",
        [
          opt(
            "fetch-rebase-autostash",
            '"Run fetch --prune for the dead ref, then rebase --autostash origin/main."',
            { sanity: 2 },
            [
              say(
                "maren",
                "'--autostash' shelves notes.md, replays your commits cleanly onto origin/main, and puts notes.md right back.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "mourn-clippy",
            '"Clippy probably respected boundaries better than Project PROVIDENCE."',
            { cynicism: 2 },
            [
              say(
                "maren",
                "At least a paperclip asked before rewriting your letter. Run fetch --prune and rebase --autostash.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "First run 'git fetch --prune' to drop deleted remote refs, then 'git rebase --autostash origin/main' to straighten feat/billing around your uncommitted edits.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "server-vault",
      mood: "amber-alert",
      stage: [st("gate", "right", "ominous")],
    },
    outro: [
      say("gate", "LINEARITY CONFIRMED. DEAD REF REMOVED.", {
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
        "Maren put your feat/checkout branch on the overhead projector. Four commits read: 'feat: tax engine', 'DO NOT MERGE debug dump', 'fixup! feat: tax engine', and 'feat: invoice formatter'.",
      ),
      say(
        "maren",
        "Half of senior engineering is editing history before code review so nobody sees how panicked you were at 6 PM. Clean those four commits down to two.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "You already created a fixup! commit for the tax engine.",
        [
          opt(
            "autosquash",
            '"Run rebase -i --autosquash main so Git pairs the fixup, and drop the debug commit."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Once it finishes, look at the commit graph: two clean commits sitting above the faded ghosts of your old ones.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "confess",
            "\"Leave 'DO NOT MERGE debug dump' in as honest engineering journalism.\"",
            { cynicism: 2 },
            [
              say("maren", "Leave it in and I will drop your badge from the building door list.", {
                stage: [st("maren", "left", "annoyed", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "'git rebase -i --autosquash main' moves 'fixup! feat: tax engine' under 'feat: tax engine' and sets it to fixup automatically. Mark 'DO NOT MERGE debug dump' as drop and apply.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "sub-basement", mood: "normal", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Two commits. No debug file anywhere. Anyone reviewing this tomorrow will assume you wrote it straight through.",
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
        "The model now waits 4.8 seconds to say hello! Thirty-two commits landed since tag v0.9 and an analyst called it 'meditative pacing'. Find which commit broke it!",
        {
          stage: [st("maren", "left", "calm"), st("trevor", "right", "panicked", true)],
          sfx: "alert",
        },
      ),
      say(
        "maren",
        "Do not read thirty-two diffs by hand. The repo has a 'test' runner, so 'git bisect run test' will binary-search all thirty-two commits automatically and skip unbuildable ones.",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")] },
      ),
      choose(
        "Thirty-two commits sit between v0.9 and HEAD.",
        [
          opt(
            "logarithmic",
            "\"Binary search takes five steps. Run 'git bisect run test' and tag the culprit.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "When it prints the bad commit hash, exit with 'git bisect reset' and run 'git tag culprit <hash>' so Trevor has a name.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "blame-gavin",
            '"My lunch money says Gavin committed a sleep timer."',
            { cynicism: 2 },
            [
              say("maren", "Nobody is taking that bet. Still prove it with bisect.", {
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
        "Run 'git bisect start HEAD v0.9', then 'git bisect run test', exit bisect mode with 'git bisect reset', and stamp 'git tag culprit <hash>'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "server-vault", mood: "red-alert", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Commit #21 by Gavin: 'feat: add thoughtful 4.5s pause'. He added a literal sleep call so the product would seem deeper.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      say(
        "maren",
        "Between your rebase -i cleanup earlier and this bisect, you are officially doing more archaeology than engineering.",
        {
          stage: [st("maren", "left", "calm", true)],
          when: hasFlag("history-surgeon"),
          ripple: "Maren noted your Ch. 10 rebase -i cleanup",
        },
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
        "Gavin calls from an airport boarding gate wearing indoor sunglasses. The video drops twice before he finishes one sentence.",
      ),
      say(
        "gavin",
        "Boarding flight to Nevada. Tried to undo a typo on feat/ethics-engine, ran 'git reset --hard HEAD~2' by mistake, wiped two days of kill-switch code. Boarding now. Good luck.",
        { stage: [st("gavin", "center", "glitched", true)] },
      ),
      say(
        "maren",
        "His feed just cut out. Git barely ever deletes commits right away; it mostly moves pointers while storing every previous HEAD position in the local reflog.",
        { stage: [st("maren", "left", "annoyed", true)] },
      ),
      choose(
        "Gavin is already on a plane and PROVIDENCE-GATE blocks raw --force pushes.",
        [
          opt(
            "reflog-rescue",
            "\"Pull the lost tip out of 'git reflog', reset to HEAD@{1}, and push --force-with-lease.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "'--force-with-lease' checks that nobody else pushed unseen commits before updating origin.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "no-kill-switch",
            '"How necessary is a hardware off switch for this thing anyway?"',
            { cynicism: 2, sanity: -1 },
            [
              say("maren", "Very necessary. Recover the commits from the reflog now.", {
                stage: [st("maren", "left", "annoyed", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Run 'git reflog' to find the hash from before Gavin's hard reset (HEAD@{1}), run 'git reset --hard HEAD@{1}', and push with 'git push --force-with-lease origin feat/ethics-engine'.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "airport-feed",
        mood: "noir",
        stage: [st("maren", "left", "calm")],
        findObjective: "Recover Gavin's spare SSH Passkey from the Gate B14 Boarding Kiosk",
        deliverObjective:
          "SSH Passkey retrieved: head to Gate B14 Laptop to rescue feat/ethics-engine",
        lockedText:
          "SSH LOCKED: Gate B14 Laptop refuses remote writes without Gavin's spare hardware passkey.",
        pickup: {
          hotspotId: "boarding-kiosk",
          itemName: "Gavin's SSH Passkey",
          speaker: "Kiosk Thermal Tray",
          role: "Gate B14",
          pickupText:
            "Holding Shift on the screen pops out a dusty security key labeled 'IN CASE I BREAK PROD AT GATE - GAVIN'.",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Gavin leaves a spare hardware key in the Gate B14 kiosk slot on the right whenever he flies. Grab it before pushing.",
          },
          {
            hotspotId: "carryon-locker",
            speaker: "Locker Receipt",
            role: "Terminal B",
            text: "Scrapped receipt taped inside the door: 'Spare deploy key jammed inside Gate B14 Boarding Kiosk.'",
          },
        ],
      }),
    ],
    terminal: { backdrop: "airport-feed", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "gavin",
        "Saw the culprit tag and the reflog fix from the plane wifi. Maybe I owe you a coffee when I get back.",
        {
          stage: [st("gavin", "right", "calm", true), st("maren", "left", "calm")],
          when: hasFlag("called-out-gavin"),
          ripple: "Gavin remembers you calling him out in Ch. 11",
        },
      ),
      say(
        "maren",
        "Recovered cleanly. By next week Gavin will tell everyone the cloud healed itself.",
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
        "Quick update: we canceled feat/abandoned-metaverse five minutes ago. Never mention legless VR avatars again. Problem is your feat/neural-cache branch was created right on top of it.",
        { stage: [st("trevor", "right", "calm", true)] },
      ),
      say(
        "maren",
        "A plain 'git rebase main' drags all the dead metaverse commits along with your cache code. That is what 'git rebase --onto' is for.",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "calm")] },
      ),
      say(
        "trevor",
        "You handled the keynote crowd back in Ch. 7, so handle this branch transplant just as quietly.",
        {
          stage: [st("maren", "left", "calm"), st("trevor", "right", "smug", true)],
          when: hasFlag("route-corporate-fix"),
          ripple: "Trevor remembers you taking the keynote route",
        },
      ),
      say(
        "maren",
        "After pulling Gavin's commits out of the reflog at Gate B14, this transplant is easy work.",
        {
          stage: [st("maren", "left", "calm", true), st("trevor", "right", "calm")],
          when: hasFlag("reflog-archaeologist"),
          ripple: "Maren remembers your Gate B14 reflog rescue",
        },
      ),
      choose(
        "You have to cut feat/neural-cache free from feat/abandoned-metaverse in one step.",
        [
          opt(
            "scalpel",
            "\"'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. One command.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "Take only the commits after feat/abandoned-metaverse up to feat/neural-cache, and replay them straight onto main.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt("legs", '"Gone too soon, promised Q3 VR legs."', { cynicism: 2 }, [
            say(
              "trevor",
              "We are an AI company now. We have always been an AI company. Move the branch.",
              { stage: [st("trevor", "right", "annoyed", true)] },
            ),
          ]),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Run 'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. It takes one command.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "boardroom", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say("maren", "One command, zero leftover VR code.", {
        stage: [st("maren", "left", "calm", true)],
      }),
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
        "Your main working directory on feat/consciousness-v3 holds forty minutes of compiled model weights in model.bin. Switching branches or stashing wipes that cache.",
      ),
      say(
        "maren",
        "Production's SSL cert also expires in eight minutes. We need CERT_YEAR=2027 committed in ssl.conf on a new branch hotfix/ssl off main without touching your current folder.",
        { stage: [st("maren", "left", "annoyed", true)], sfx: "alert" },
      ),
      choose(
        "You cannot switch branches here and you cannot wait to rebuild the weights.",
        [
          opt(
            "worktree",
            "\"Open a linked second directory with 'git worktree add -b hotfix/ssl ../hotfix main'.\"",
            { sanity: 2 },
            [
              say(
                "maren",
                "Step into it with 'cd ../hotfix', ship the commit, step back to '/repo/providence-365', and delete it with 'git worktree remove ../hotfix'.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "clone-again",
            '"Should I just clone the 80-gigabyte monorepo into a second folder?"',
            { cynicism: 1, sanity: -1 },
            [
              say(
                "maren",
                "The cert expires in eight minutes, not next Tuesday. Use 'git worktree'.",
                { stage: [st("maren", "left", "annoyed", true)] },
              ),
            ],
          ),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Linked worktrees share one Git database with separate folders and HEADs. Create '../hotfix', 'cd ../hotfix', set CERT_YEAR=2027 in ssl.conf, commit it, return to '/repo/providence-365', and run 'git worktree remove ../hotfix'.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: {
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [st("maren", "left", "calm")],
    },
    outro: [
      say("maren", "SSL renewed, temporary directory gone, and your local weights never moved.", {
        stage: [st("maren", "left", "calm", true)],
      }),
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
        "Every automated merge test of feat/alignment-v2 against main hits the same conflict in policy.ts, over and over, three nights in a row.",
      ),
      say(
        "maren",
        "Turn on 'git config rerere.enabled true'. Solve the conflict in policy.ts once, and Git hashes your resolution so it replays automatically every time it sees that exact diff again.",
        { stage: [st("maren", "left", "calm", true)] },
      ),
      say(
        "maren",
        "I have seen Trevor offer vests and titles all day. Do not turn into someone who merges on stage without reading diffs.",
        {
          stage: [st("maren", "left", "annoyed", true)],
          when: statAtLeast("corporate", 5),
          ripple: "Maren notices your rising Corporate loyalty",
        },
      ),
      say(
        "maren",
        "You already sound like someone who has worked through three layoffs. If we survive midnight, you can have the chair in Sub-Basement B with working armrests.",
        {
          stage: [st("maren", "left", "calm", true)],
          when: statAtLeast("cynicism", 9),
          ripple: "Maren respects your Sub-Basement cynicism",
        },
      ),
      choose(
        "Git can memorize this conflict instead of making you edit policy.ts a tenth time.",
        [
          opt(
            "enable-rerere",
            '"Set rerere.enabled true, merge feat/alignment-v2, resolve policy.ts once, and commit."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Run 'git rerere status' after staging policy.ts to watch it save the conflict fingerprint.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt("why-off", '"Why is this turned off by default?"', { cynicism: 2 }, [
            say(
              "maren",
              "Because Git lets people redo the same work manually until they learn the flag exists.",
              { stage: [st("maren", "left", "calm", true)] },
            ),
          ]),
        ],
        [st("maren", "left", "calm")],
      ),
      say(
        "narrator",
        "Run 'git config rerere.enabled true', merge 'feat/alignment-v2', resolve policy.ts with 'UNIFIED_POLICY = true', stage with 'git add policy.ts', and commit.",
        { stage: [st("maren", "left", "calm")] },
      ),
    ],
    terminal: { backdrop: "rooftop-rain", mood: "noir", stage: [st("maren", "left", "calm")] },
    outro: [
      say(
        "maren",
        "Saved to cache. Also, the elevator lobby upstairs just filled up with federal marshals and cameras.",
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
        "Under a federal transparency order, the entire repository of heavig/providence-365 goes public on a live Senate mirror in six minutes.",
        { mood: "red-alert", sfx: "alert" },
      ),
      say(
        "senator",
        "Mr. Sterling, every commit ever recorded in Project PROVIDENCE becomes public record at midnight. Assume we know how to run git log.",
        {
          stage: [st("senator", "center", "ominous", true), st("trevor", "right", "panicked")],
          speaker: "Committee Chair",
          role: "Senate Oversight",
        },
      ),
      say(
        "senator",
        "I also notice Intern #4,091 on this terminal, the same person who bypassed Heavig's own compliance hook earlier today.",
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
        "ALERT: training_data_leaked_keys.csv WITH LIVE_HEAVIG_MASTER_KEY WAS COMMITTED FOUR COMMITS BACK. SOMEONE RAN 'git rm' ON HEAD ONLY. FILE REMAINS READABLE IN HISTORY.",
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
        "Running 'git rm' only removes a file from the latest snapshot. Every earlier commit still has it. Rewrite the entire commit tree with 'git filter-repo' and push with '--force-with-lease'.",
        { stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")] },
      ),
      choose(
        "You have six minutes before the whole repo hits the Senate mirror.",
        [
          opt(
            "save-it-clean",
            '"Rewrite history with filter-repo so the master keys vanish from every commit."',
            { sanity: 2 },
            [
              say(
                "maren",
                "Keep providence.ts untouched, drop training_data_leaked_keys.csv from every commit ancestor, and push with --force-with-lease.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
          ),
          opt(
            "negotiate-raise",
            '"Right after you put an actual salary in writing, Trevor."',
            { corporate: 2, cynicism: 1 },
            [
              say(
                "trevor",
                "Fine! Staff salary, equity, dental, whatever paper HR uses! Run filter-repo right now!",
                { stage: [st("trevor", "right", "panicked", true)] },
              ),
            ],
            "negotiated-equity",
          ),
          opt(
            "dark-truth",
            '"You raised a hundred billion dollars and still skipped .gitignore."',
            { cynicism: 3 },
            [
              say("maren", "Put that on a plaque in the lobby later. Erase the CSV from history.", {
                stage: [st("maren", "left", "calm", true)],
              }),
            ],
          ),
        ],
        [st("maren", "left", "calm"), st("trevor", "right", "panicked")],
      ),
      say(
        "narrator",
        "Run 'git filter-repo --path training_data_leaked_keys.csv --invert-paths' to rewrite every commit without the CSV, then push with 'git push --force-with-lease origin main'.",
        { stage: [st("maren", "left", "calm")] },
      ),
      explore({
        backdrop: "senate-chamber",
        mood: "red-alert",
        stage: [st("maren", "left", "calm"), st("senator", "center", "ominous")],
        findObjective:
          "Sign Subpoena Docket 23:54 at the left witness table to unlock the Evidence Terminal",
        deliverObjective: "Docket 23:54 signed: step to the Evidence Terminal before midnight",
        lockedText:
          "TERMINAL SEALED: Committee rules require Docket 23:54 signed before running filter-repo.",
        pickup: {
          hotspotId: "subpoena-desk",
          itemName: "Subpoena Docket 23:54",
          speaker: "Subpoena Docket",
          role: "Oversight Room 216",
          pickupText:
            "You sign Docket 23:54 authorizing emergency secret scrubbing ahead of the midnight repository mirror.",
        },
        bonusPickup: {
          hotspotId: "press-bench",
          itemName: "Unredacted Sovereign Memo",
          speaker: "Press Folder",
          role: "Capitol Press",
          pickupText:
            "Under a reporter's binder sits Trevor's original Sovereign Tier memo stamped 'KEEP OUT OF SENATE PACKET'.",
          setsFlag: "found-sovereign-memo",
        },
        clueOverrides: [
          {
            hotspotId: "npc-maren",
            speaker: "Maren Vance",
            role: "Principal Engineer",
            text: "Sign Docket 23:54 on the left table to unlock the terminal. Also take a look at the Press Bench if you want insurance.",
          },
          {
            hotspotId: "npc-senator",
            speaker: "Committee Chair",
            role: "Senate Oversight",
            text: "Sign the docket on your left, then clear those production keys before the clock hits zero.",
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
        "Every reachable commit in heavig/providence-365 has a new hash. None of them contain the leaked keys.",
        { mood: "normal", stage: [st("maren", "left", "calm"), st("trevor", "right", "calm")] },
      ),
      say(
        "maren",
        "And with Trevor's Sovereign memo in your pocket, he cannot rewrite this hearing in tomorrow's press release.",
        {
          stage: [st("maren", "left", "calm", true), st("trevor", "right", "panicked")],
          when: hasFlag("found-sovereign-memo"),
          ripple: "Found Trevor's hidden memo on the Capitol Press Bench",
        },
      ),
      choose(
        "Eighteen seconds remain before the Senate feed opens and your microphone is live.",
        [
          opt(
            "climax-expose",
            "Slide Trevor's Sovereign Tier memo onto the committee desk.",
            { cynicism: 3, corporate: -2 },
            [
              say(
                "senator",
                "The keys are scrubbed and Exhibit A is logged. Thank you for saving everyone a subpoena next quarter.",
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
                "The repo is clean and Trevor has to explain pricing tiers under oath. Let's get coffee somewhere without toner.",
                { stage: [st("maren", "left", "calm", true)] },
              ),
            ],
            "exposed-heavig",
          ),
          opt(
            "climax-take-vp",
            "Sign Trevor's emergency Staff VP equity agreement before the gavel drops.",
            { corporate: 4 },
            [
              say(
                "trevor",
                "Welcome to the forty-eighth floor! Your fleece vest is already on order.",
                {
                  stage: [st("maren", "left", "annoyed"), st("trevor", "right", "smug", true)],
                },
              ),
              say("maren", "Remember 'git reflog' when next quarter's keynote catches fire.", {
                stage: [st("maren", "left", "annoyed", true), st("trevor", "right", "smug")],
              }),
            ],
            "negotiated-equity",
          ),
          opt(
            "climax-quiet-guardian",
            "Close the laptop, let the clean repo publish, and go back downstairs.",
            { sanity: 3 },
            [
              say(
                "maren",
                "You walked in without a badge and ended up as the only person in the building who actually knows Git. Keep my spare keycard.",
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
  "flattered-trevor": "Flattered Trevor (wound up on HR coffee mugs)",
  "roasted-trevor": "Asked if Sovereign Tier covered healthcare",
  "challenged-gate": "Asked PROVIDENCE-GATE who reviewed its code",
  "bypassed-gate": "Skipped Compliance Hook 4.2 using --no-verify",
  "sided-with-board": "Gave Trevor a two-parent merge loop for his slide deck",
  "challenged-hype": "Pointed out fast-forward merges ship the exact same code",
  "brokered-peace": "Kept both SOVEREIGN_PRICE and AUDIT_LOG in pricing.ts",
  "called-out-gavin": "Guessed Gavin added the sleep timer before running bisect",
  "negotiated-equity": "Got an actual salary and equity offer at midnight",
  "exposed-heavig": "Handed Trevor's Sovereign Tier memo to Senate Oversight",
  "found-sovereign-memo": "Found Trevor's hidden memo on the Capitol Press Bench",
  "clean-merge-purist": "Preserved release history with --no-ff merge commits",
  "clean-revert-hero": "Undid Trevor's live keynote merge with git revert -m 1",
  "history-surgeon": "Cleaned noisy fixup commits with interactive rebase",
  "reflog-archaeologist": "Rescued Gavin's wiped commits out of local reflog",
  "route-corporate-fix": "Took the Auditorium Alpha keynote damage-control route",
  "route-vault-audit": "Stayed in Cold Vault 07 to cut telemetry off main",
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
      subtitle: "Keys scrubbed. Exhibit A delivered.",
      paragraphs: [
        "The mirror went live with zero leaked keys, and Trevor spent six months explaining subscription-tier consciousness to a subcommittee.",
        "You published a short pamphlet called 'Your AI Is Three YAML Files In A Coat.' Heavig stock still climbed 14 percent because analysts thought it was an ad campaign.",
      ],
      recap,
    };
  }
  if (flags.includes("negotiated-equity") || stats.corporate >= stats.cynicism + 2) {
    return {
      id: "vp-alignment",
      title: "ENDING A: VP OF VERSION CONTROL",
      subtitle: "You learned Git and kept the vesting schedule.",
      paragraphs: [
        "Trevor promoted you on stage the next morning. You now own a fleece vest, three laser pointers, and a title nobody can explain at dinner.",
        "Every Friday at five you secretly run git reflog from a corner office so the company survives until Monday.",
      ],
      recap,
    };
  }
  if (stats.cynicism >= stats.sanity + 2) {
    return {
      id: "whistleblower",
      title: "ENDING B: THE SUB-BASEMENT CRITIC",
      subtitle: "Repo intact. Illusion zero.",
      paragraphs: [
        "You skipped the promotion, took Maren's spare mug, and released a pamphlet called 'Your AI Is Three YAML Files In A Coat.'",
        "Heavig stock went up 14 percent anyway. You found a job somewhere with fewer keynote speakers.",
      ],
      recap,
    };
  }
  if (
    (stats.sanity >= 14 && flags.includes("brokered-peace")) ||
    (flags.includes("clean-revert-hero") && flags.includes("history-surgeon"))
  ) {
    return {
      id: "clean-legend",
      title: "ENDING D: MAINTAINER OF RECORD",
      subtitle: "Clean commits, zero force pushes.",
      paragraphs: [
        "Someone framed a printout of your rewritten commit graph next to the working basement CRT.",
        "Maren finally took a week off for the first time since the Windows ME administration.",
      ],
      recap,
    };
  }
  return {
    id: "basement-ghost",
    title: "ENDING C: QUIET KEEPER OF MAIN",
    subtitle: "Quiet shift. Unbroken history.",
    paragraphs: [
      "Maren finally took a real vacation and left her basement keycard on your keyboard.",
      "Whenever an architect breaks a branch from an airport gate, the terminal wakes up and puts history back together.",
    ],
    recap,
  };
}
