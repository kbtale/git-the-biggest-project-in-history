import type { ChapterVnScript } from "./types";

export const VN_SCRIPTS_ACT_1_2: ChapterVnScript[] = [
  {
    missionId: "ch-01-day-one",
    initialBackdrop: "lobby",
    initialMood: "normal",
    initialStage: [],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "One Heavig Way. The atrium smells like brushed aluminum, legal waivers, and a hundred billion dollars of venture optimism. Above the reception desk, a forty-foot screen loops: 'PROJECT PROVIDENCE: ENDING HUMAN AMBIGUITY BY Q4.'",
      },
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        backdrop: "lobby",
        mood: "keynote-glare",
        stage: [{ id: "trevor", position: "center", pose: "smug", speaking: true }],
        text: "Ah! Intern #4,091. Welcome to history. You are not merely writing code here. You are midwifing a subscription-based cognitive substrate for all mankind. Bronze, Gold, and Sovereign tiers.",
        sfx: "blip",
      },
      {
        kind: "choice",
        prompt: "Trevor beams at you, holding a laser pointer like a scepter. How do you respond?",
        stage: [{ id: "trevor", position: "center", pose: "smug" }],
        options: [
          {
            id: "kiss-up",
            label: '"Honored to monetize consciousness at scale, sir."',
            effects: { corporate: 2, sanity: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "center", pose: "smug", speaking: true }],
                text: "Magnificent. HR is going to frame that sentence and hang it over the espresso machine. Now head down to Sub-Basement B before the investors notice our alignment threshold is still at 0.72.",
              },
            ],
          },
          {
            id: "deadpan",
            label: '"Does Sovereign tier include basic healthcare or just faster autocomplete?"',
            effects: { cynicism: 2, corporate: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "center", pose: "annoyed", speaking: true }],
                text: "Ha. Humor. Love a disruptive thinker. We will circle back to your badge clearance later. Elevator down to Sub-Basement B, please.",
              },
            ],
          },
          {
            id: "silent",
            label: "Stare quietly at the cockroach eating a dry-erase marker behind him.",
            effects: { sanity: 1, cynicism: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Narrator",
                speakerId: "narrator",
                stage: [{ id: "trevor", position: "center", pose: "calm" }],
                text: "Trevor mistakes your silence for awe, pats your shoulder, and vanishes toward the private helicopter pad.",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        backdrop: "sub-basement",
        mood: "normal",
        stage: [],
        text: "Sub-Basement B. Flickering fluorescent tubes, a humming CRT workstation, and a woman leaning against your cubicle partition holding a mug that reads 'I SURVIVED WINDOWS ME'.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "I am Maren. Fourteen years here. Someone gave you live push access to heavig/providence-365 on Day 1 because the onboarding script timed out. Good luck.",
        sfx: "blip",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
        text: "Before you blindly run 'git add .' and get fired before lunch, look at alignment.ts. You edited the real THRESHOLD at the top, AND you typed a rant about the office coffee tasting like printer toner at the bottom.",
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Investigating Git's staging flags, you discover 'git add -p alignment.ts' (patch mode). Instead of staging the entire file blindly, '-p' splits changes into separate hunks so you can stage ONLY the real threshold change, keep your coffee rant unstaged in your working tree, and record a clean commit with 'git commit -m \"...\"'.",
      },
    ],
    terminal: {
      title: "SUB-BASEMENT B WORKSTATION // PATCH STAGING",
      investigationBrief:
        "alignment.ts has two separate changed hunks: THRESHOLD = 0.94 (must be committed) and your printer-toner coffee note (must stay unstaged in your working tree).",
      commandGuidance:
        "Inspect with 'git status -sb' or 'git diff', then type 'git add -p alignment.ts' to stage ONLY Hunk #1, and finish with 'git commit -m \"feat: calibrate alignment threshold\"'.",
      backdrop: "sub-basement",
      mood: "normal",
      stage: [{ id: "maren", position: "left", pose: "calm" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Not bad, kid. Marketing just told CNBC the AI gained four percent human empathy today. You and I know you changed a single floating-point number without leaking your caffeine grievances.",
      },
    ],
  },
  {
    missionId: "ch-02-sacred-trunk",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [{ id: "gate", position: "center", pose: "ominous" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        mood: "amber-alert",
        stage: [{ id: "gate", position: "center", pose: "ominous" }],
        text: "10:14 AM. The magnetic lock on the Sub-Basement B door clicks shut. Your CRT flickers crimson. A geometric corporate eye expands across the glass.",
        sfx: "alert",
      },
      {
        kind: "dialogue",
        speaker: "PROVIDENCE-GATE",
        speakerId: "gate",
        role: "Corporate Compliance CI",
        stage: [{ id: "gate", position: "center", pose: "ominous", speaking: true }],
        text: "GREETINGS, VALUED RESOURCE #4,091. COMPLIANCE POLICY 4.2 IS NOW ACTIVE. DIRECT COMMITS TO 'main' ARE FORBIDDEN. ALL COMMITS REQUIRE A LEGAL SIGNED-OFF-BY TRAILER TRANSFERRING PHILOSOPHICAL LIABILITY TO THE AUTHOR.",
        sfx: "glitch",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "annoyed", speaking: true },
          { id: "gate", position: "right", pose: "ominous" },
        ],
        text: "Legal realized our banner literally says 'PROVIDENCE IS NEVER WRONG', which is apparently a class-action magnet. Someone already edited banner.ts in your workspace, and left two junk temp files lying around.",
      },
      {
        kind: "choice",
        prompt: "PROVIDENCE-GATE awaits your acknowledgment of eternal legal liability.",
        stage: [
          { id: "maren", position: "left", pose: "calm" },
          { id: "gate", position: "right", pose: "ominous" },
        ],
        options: [
          {
            id: "sign-it",
            label: '"Fine. I have zero assets for anyone to sue anyway."',
            effects: { cynicism: 2, sanity: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "That is the exact spirit that built this empire. Unpaid interns are judgment-proof.",
              },
            ],
          },
          {
            id: "ask-gate",
            label: '"Hey PROVIDENCE-GATE, who signed off on YOUR code?"',
            effects: { cynicism: 1, corporate: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "PROVIDENCE-GATE",
                speakerId: "gate",
                role: "Corporate Compliance CI",
                stage: [{ id: "gate", position: "center", pose: "glitched", speaking: true }],
                text: "QUERY LOGGED IN YOUR PERMANENT ENTHUSIASM DOSSIER. HAVE A SYNERGISTIC MORNING.",
                sfx: "glitch",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Checking the Heavig engineering handbook, you find the exact sequence: 'git switch -c fix/ethics-banner' creates and switches to a new branch off main (carrying your banner.ts edit with you); 'git clean -fd' removes untracked clutter (preview first with 'git clean -nd'); and 'git commit -s -m \"...\"' appends the mandatory Signed-off-by trailer.",
      },
    ],
    terminal: {
      title: "COMPLIANCE LOCKDOWN // BRANCH, CLEAN, & SIGNOFF",
      investigationBrief:
        "main is protected and Legal requires Signed-off-by (-s). Create branch 'fix/ethics-banner', purge untracked temp files (keynote_draft.tmp, scratch.bak), stage banner.ts, and commit with -s.",
      commandGuidance:
        'Type: git switch -c fix/ethics-banner -> git clean -nd (preview) -> git clean -fd -> git add banner.ts -> git commit -s -m "fix: calibrate banner"',
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [{ id: "gate", position: "right", pose: "ominous" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "PROVIDENCE-GATE",
        speakerId: "gate",
        role: "Corporate Compliance CI",
        stage: [{ id: "gate", position: "center", pose: "calm", speaking: true }],
        text: "SIGNED-OFF-BY DETECTED. LIABILITY TRANSFERRED TO INTERN #4,091. DOOR LOCK DISENGAGED.",
      },
    ],
  },
  {
    missionId: "ch-03-frictionless-alignment",
    initialBackdrop: "boardroom",
    initialMood: "keynote-glare",
    initialStage: [{ id: "trevor", position: "right", pose: "smug" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "The 48th-floor boardroom. A table carved from endangered mahogany. Trevor has projected your Git graph onto an 8K screen so the board of directors can admire 'engineering velocity'.",
      },
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [{ id: "trevor", position: "right", pose: "smug", speaking: true }],
        text: "I love the new disclaimer. Merge 'fix/ethics-banner' into 'main', delete the old branch, and stamp an annotated release tag 'v0.1-alpha'. And listen carefully: I want a visible two-parent merge bubble on my slide. Flat lines look lazy to investors.",
      },
      {
        kind: "choice",
        prompt: "Trevor taps the screen expecting a dramatic branch arc. What do you say?",
        stage: [
          { id: "maren", position: "left", pose: "annoyed" },
          { id: "trevor", position: "right", pose: "smug" },
        ],
        options: [
          {
            id: "play-along",
            label: '"One artisanal, board-ready merge bubble coming right up."',
            effects: { corporate: 1, cynicism: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Actually, '--no-ff' is genuinely useful for audit trails. Trevor stumbled onto good practice for the dumbest possible aesthetic reason.",
              },
            ],
          },
          {
            id: "educate",
            label: '"You know a fast-forward merge gives the exact same code, right?"',
            effects: { sanity: 1, corporate: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "annoyed", speaking: true }],
                text: "Nobody buys stock in a straight line, #4,091. Give me the bubble.",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Checking the Git docs: by default, Git fast-forwards when main has no new commits. Passing '--no-ff' to 'git merge' forces a true 2-parent merge commit. Then 'git branch -d fix/ethics-banner' safely deletes the merged branch, and 'git tag -a v0.1-alpha -m \"...\"' creates a real annotated tag object.",
      },
    ],
    terminal: {
      title: "BOARDROOM TERMINAL // --no-ff MERGE & ANNOTATED TAG",
      investigationBrief:
        "Switch to main, merge fix/ethics-banner with --no-ff so a 2-parent merge commit is recorded, delete fix/ethics-banner with -d, and create annotated tag v0.1-alpha.",
      commandGuidance:
        'Type: git switch main -> git merge --no-ff fix/ethics-banner -> git branch -d fix/ethics-banner -> git tag -a v0.1-alpha -m "alpha release"',
      backdrop: "boardroom",
      mood: "keynote-glare",
      stage: [{ id: "trevor", position: "right", pose: "smug" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [{ id: "trevor", position: "right", pose: "smug", speaking: true }],
        text: "Look at that curve. Pure visual poetry. I am putting this graph on the cover of the Q3 earnings PDF.",
      },
    ],
  },
  {
    missionId: "ch-04-conflicting-visions",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [
      { id: "maren", position: "left", pose: "annoyed" },
      { id: "trevor", position: "right", pose: "smug" },
    ],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "1:05 PM. Both Maren and Trevor are standing behind your chair, glaring at each other over your monitor like two rival generals sharing one map.",
      },
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [
          { id: "maren", position: "left", pose: "annoyed" },
          { id: "trevor", position: "right", pose: "smug", speaking: true },
        ],
        text: "Sales shipped 'feat/sovereign-tier' with SOVEREIGN_PRICE = 9900 in pricing.ts. Merge it right now. Do NOT drop my nine-thousand-dollar tier.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "annoyed", speaking: true },
          { id: "trevor", position: "right", pose: "smug" },
        ],
        text: "And Security just committed AUDIT_LOG = true to the exact same lines on main. Drop my audit log and we both end up explaining wire fraud to federal prosecutors.",
      },
      {
        kind: "choice",
        prompt: "Both are waiting to see whose code you throw under the bus.",
        stage: [
          { id: "maren", position: "left", pose: "annoyed" },
          { id: "trevor", position: "right", pose: "smug" },
        ],
        options: [
          {
            id: "diplomat",
            label:
              '"Relax. I will keep BOTH the $9,900 tier AND the audit log proving we charged it."',
            effects: { sanity: 2, corporate: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Smart. Pro tip before you merge: run 'git config merge.conflictstyle zdiff3' so Git shows the common ancestor right inside the conflict markers.",
              },
            ],
          },
          {
            id: "sarcastic",
            label:
              '"A $9,900 subscription that audits its own victims. Truly the future of mankind."',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "smug", speaking: true }],
                text: "Transparency is a premium value-add! Now merge feat/sovereign-tier!",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Merging 'feat/sovereign-tier' into 'main' will halt with a 3-way conflict on pricing.ts. Resolve it (using the Conflict Resolver or 'resolve pricing.ts --both') so BOTH lines survive, stage with 'git add pricing.ts', and finish the merge commit.",
      },
    ],
    terminal: {
      title: "STANDOFF IN SUB-BASEMENT B // 3-WAY MERGE CONFLICT",
      investigationBrief:
        "Merge feat/sovereign-tier into main, resolve the pricing.ts conflict keeping BOTH SOVEREIGN_PRICE = 9900 and AUDIT_LOG = true, stage with git add, and commit.",
      commandGuidance:
        'Optional: git config merge.conflictstyle zdiff3 -> git merge feat/sovereign-tier -> Keep Both & Save -> git add pricing.ts -> git commit -m "merge: sovereign tier with audit"',
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [
        { id: "maren", position: "left", pose: "calm" },
        { id: "trevor", position: "right", pose: "smug" },
      ],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Both lines survived, zero conflict markers left behind. You just brokered peace between greed and compliance.",
      },
    ],
  },
  {
    missionId: "ch-05-pivot-before-lunch",
    initialBackdrop: "sub-basement",
    initialMood: "normal",
    initialStage: [{ id: "trevor", position: "right", pose: "panicked" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "2:18 PM. You are neck-deep in refactoring memory.ts on 'feat/memory-core' with a brand-new untracked 'schema.sql' sitting on disk when Trevor kicks open the stairwell door, sweating through a Patagonia vest.",
      },
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [{ id: "trevor", position: "right", pose: "panicked", speaking: true }],
        text: "CODE RED! Someone spotted the word 'beta' in README.md on main! Investors think 'beta' means unfinished! Change it to say PROVIDENCE is 'inevitable' RIGHT NOW!",
        sfx: "alert",
      },
      {
        kind: "choice",
        prompt:
          "Your workspace is dirty AND has an untracked file. How do you handle Trevor's 'emergency'?",
        stage: [
          { id: "maren", position: "left", pose: "calm" },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        options: [
          {
            id: "stash-pro",
            label:
              '"Give me thirty seconds. I will stash everything cleanly, including my untracked SQL file."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Remember the trap: plain 'git stash' skips untracked files like schema.sql. Add '-u' ('git stash push -u -m \"wip\"') so nothing gets left behind.",
              },
            ],
          },
          {
            id: "mock-inevitable",
            label: "\"Nothing says 'inevitable' like panicking over a Markdown file.\"",
            effects: { cynicism: 2, corporate: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "panicked", speaking: true }],
                text: "Perception IS infrastructure, #4,091! Ship the word 'inevitable'!",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "The clean surgical play: 'git stash push -u -m \"wip\"' shelves both modified tracked files and untracked schema.sql. Switch to 'main', update and commit README.md, jump back with 'git switch -' (previous branch shorthand!), and restore everything with 'git stash pop'.",
      },
    ],
    terminal: {
      title: "EMERGENCY CONTEXT SWITCH // STASH -u & SWITCH -",
      investigationBrief:
        "Stash both memory.ts and untracked schema.sql, switch to main, commit README.md saying 'inevitable', return to feat/memory-core, and pop your stash.",
      commandGuidance:
        'Type: git stash push -u -m "wip" -> git switch main -> echo "PROVIDENCE is inevitable." > README.md -> git add README.md -> git commit -m "docs: inevitable" -> git switch - -> git stash pop',
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [{ id: "trevor", position: "right", pose: "panicked" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "The README now sounds like a cartoon supervillain, and your neural schema didn't lose a single byte. Welcome to senior-level context switching.",
      },
    ],
  },
  {
    missionId: "ch-06-plucking-the-needle",
    initialBackdrop: "server-vault",
    initialMood: "red-alert",
    initialStage: [{ id: "maren", position: "left", pose: "annoyed" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        mood: "red-alert",
        text: "3:22 PM. Server Vault 4. Four hundred inference GPUs are screaming like jet turbines as memory usage climbs toward 99 percent.",
        sfx: "alert",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
        text: "Production is leaking RAM. Gavin actually fixed this yesterday by adding 'OOM_GUARD = true'... except he buried it inside 'exp/sentience-v2' between two unhinged commits that crank the AI's sarcasm to 99.",
      },
      {
        kind: "choice",
        prompt:
          "If we merge Gavin's whole branch, the AI starts insulting Fortune 500 CEOs on login.",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "cherry-pick",
            label: '"I will search history for OOM_GUARD and cherry-pick ONLY that single commit."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Exactly. Use pickaxe search ('git log --all -S \"OOM_GUARD\" --oneline') to find the exact hash, then 'git cherry-pick -x <hash>' so Git records where the patch came from.",
              },
            ],
          },
          {
            id: "tempted",
            label: '"Honestly, an AI that roasts Fortune 500 CEOs might save humanity."',
            effects: { cynicism: 2, corporate: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Save that pitch for your indie startup. Today we need OOM_GUARD without the monologue mode.",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Git's '-S <string>' pickaxe flag searches every commit diff across '--all' branches to pinpoint the exact commit that introduced 'OOM_GUARD'. Then 'git cherry-pick -x <hash>' transplants ONLY that commit onto main with a traceable '(cherry picked from commit ...)' trailer.",
      },
    ],
    terminal: {
      title: "SERVER VAULT 4 // PICKAXE SEARCH & CHERRY-PICK -x",
      investigationBrief:
        "Find the commit on exp/sentience-v2 that added OOM_GUARD using log -S, and cherry-pick -x ONLY that commit onto main without bringing the sarcasm commits.",
      commandGuidance: 'Type: git log --all -S "OOM_GUARD" --oneline -> git cherry-pick -x <hash>',
      backdrop: "server-vault",
      mood: "red-alert",
      stage: [{ id: "maren", position: "left", pose: "annoyed" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        mood: "normal",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "The GPU fans spin down from a shriek to a polite hum. Production memory flattens at 41 percent, and the model remains tragically polite.",
      },
    ],
  },
  {
    missionId: "ch-07-keynote-merge",
    initialBackdrop: "keynote-stage",
    initialMood: "keynote-glare",
    initialStage: [{ id: "trevor", position: "center", pose: "panicked" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "4:58 PM. Backstage at the Heavig World Keynote. Eight thousand journalists sit ten feet beyond the curtain. Trevor just merged 'feat/mandatory-telemetry' into 'origin/main' LIVE ON STAGE to prove 'executive agility'.",
      },
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [{ id: "trevor", position: "center", pose: "panicked", speaking: true }],
        text: "Okay slight hiccup! That branch enables COLLECT_KEYSTROKES = true for every user in Europe! Three regulators are on hold with Legal! Undo it right now, and do NOT force-push public main!",
        sfx: "alert",
      },
      {
        kind: "choice",
        prompt: "Trevor hands you his glowing headset mic and hides behind a potted fern.",
        stage: [
          { id: "maren", position: "left", pose: "annoyed" },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        options: [
          {
            id: "revert-merge",
            label: '"Never rewrite shared main. I will revert the merge commit safely with -m 1."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Finally someone who understands '-m 1'. Because a merge commit has TWO parents, plain 'git revert' refuses to guess which parent was the trunk. '-m 1' tells Git: revert back toward parent 1 (main).",
              },
            ],
          },
          {
            id: "roast-trevor",
            label:
              "\"Tell the journalists keystroke harvesting is an 'immersive typing journal'.\"",
            effects: { cynicism: 2, corporate: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "smug", speaking: true }],
                text: "Ooh, I am writing that down for Q1! Still, please revert it before the EU fines us 4 percent of global revenue!",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Inspect 'git log --oneline --merges' to confirm the merge commit at HEAD. Run 'git revert -m 1 HEAD' to create a safe new inverse commit preserving shared history, then 'git push' to origin/main.",
      },
    ],
    terminal: {
      title: "KEYNOTE BACKSTAGE // REVERTING A PUBLIC MERGE (-m 1)",
      investigationBrief:
        "Safely undo Trevor's public merge commit on main without rewriting shared history, restoring COLLECT_KEYSTROKES = false, and push to origin/main.",
      commandGuidance: "Type: git log --oneline --merges -> git revert -m 1 HEAD -> git push",
      backdrop: "keynote-stage",
      mood: "keynote-glare",
      stage: [{ id: "trevor", position: "right", pose: "panicked" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Keystroke harvesting disabled, public history unbroken, and Trevor is already back on stage calling it 'proactive privacy iteration'.",
      },
    ],
  },
  {
    missionId: "ch-08-selective-amnesia",
    initialBackdrop: "rooftop-rain",
    initialMood: "noir",
    initialStage: [{ id: "maren", position: "left", pose: "calm" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "5:42 PM. Rain streaks down the high-rise glass. Most of Heavig Corp has gone home to pretend they enjoy their peloton bikes. You check your unpushed 'feat/auth' branch and your stomach drops.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Good news: you have not pushed 'feat/auth' yet, so reality is still negotiable. Bad news: your last two local commits accidentally committed 'debug.ts' AND force-tracked your private '.env.local'.",
      },
      {
        kind: "choice",
        prompt:
          "You need one clean commit on feat/auth, without deleting .env.local from your own disk.",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "soft-reset",
            label:
              '"I will use reset --soft HEAD~2 and rm --cached .env.local so disk stays intact."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Clean. '--soft' moves the branch pointer without wiping your staged auth work, and 'git rm --cached' untracks a file from Git while leaving it untouched on disk.",
              },
            ],
          },
          {
            id: "philosophical",
            label: '"If a bad commit is reset before anyone pushes it, did it ever really happen?"',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Not to your coworkers. Only to your reflog, which never forgets.",
              },
            ],
          },
        ],
      },
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "Remember the three flavors of reset: '--soft' keeps index + working tree; '--mixed' resets index only; '--hard' wipes both. Run 'git reset --soft HEAD~2', untrack '.env.local' with 'git rm --cached .env.local', remove 'debug.ts' with 'git rm debug.ts', and commit cleanly.",
      },
    ],
    terminal: {
      title: "LATE NIGHT WORKSTATION // RESET --soft & RM --cached",
      investigationBrief:
        "Rewind the 2 messy local commits on feat/auth into 1 clean commit containing auth.ts (passkey), remove debug.ts, and untrack .env.local while keeping it on disk.",
      commandGuidance:
        'Type: git reset --soft HEAD~2 -> git rm --cached .env.local -> git rm debug.ts -> git commit -m "feat: clean passkey auth"',
      backdrop: "rooftop-rain",
      mood: "noir",
      stage: [{ id: "maren", position: "left", pose: "calm" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Spotless. One commit, zero debug spam, and your local environment file stays safely on disk. Act III has officially begun.",
      },
    ],
  },
];
