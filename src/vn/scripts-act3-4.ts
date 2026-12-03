import type { ChapterVnScript, EndingSummary, PlayerStats } from "./types";

export const VN_SCRIPTS_ACT_3_4: ChapterVnScript[] = [
  {
    missionId: "ch-09-straightening-timeline",
    initialBackdrop: "server-vault",
    initialMood: "amber-alert",
    initialStage: [{ id: "gate", position: "center", pose: "ominous" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "PROVIDENCE-GATE",
        speakerId: "gate",
        role: "Corporate Compliance CI",
        stage: [{ id: "gate", position: "center", pose: "ominous", speaking: true }],
        text: "AUTOMATED AUDIT SWEEP. LINEAR HISTORY MANDATE ACTIVE. YOUR FEATURE BRANCH 'feat/billing' HAS DIVERGED FROM 'origin/main'. STALE REMOTE GHOST 'origin/feat/clippy-reborn' DETECTED.",
        sfx: "glitch",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "calm", speaking: true },
          { id: "gate", position: "right", pose: "ominous" },
        ],
        text: "Someone tried to resurrect Clippy with an LLM last week and Legal vaporized the remote branch. You also have uncommitted scratch edits in notes.md, so a plain rebase will complain about a dirty tree.",
      },
      {
        kind: "choice",
        prompt: "How do you straighten your timeline cleanly?",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "fetch-rebase-autostash",
            label:
              '"Fetch with --prune to kill the Clippy ghost, then rebase --autostash origin/main."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Textbook. '--autostash' shelves your notes.md, replays your commits linearly onto origin/main, and pops notes.md right back automatically.",
              },
            ],
          },
          {
            id: "mourn-clippy",
            label: '"Honestly, Clippy was more aligned with humanity than Project PROVIDENCE."',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "At least Clippy asked before ruining your letter. Now run fetch --prune and rebase --autostash.",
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
        text: "Two flags, zero friction: 'git fetch --prune' downloads the latest origin/main and deletes dead remote-tracking refs, then 'git rebase --autostash origin/main' replays feat/billing cleanly without touching notes.md.",
      },
    ],
    terminal: {
      title: "AUDIT SWEEP // FETCH --prune & REBASE --autostash",
      investigationBrief:
        "Fetch latest origin/main while pruning stale origin/feat/clippy-reborn, and rebase feat/billing linearly onto origin/main while preserving uncommitted notes.md.",
      commandGuidance: "Type: git fetch --prune -> git rebase --autostash origin/main",
      backdrop: "server-vault",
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
        text: "LINEARITY VERIFIED. GHOST BRANCH PURGED. HUMAN EFFICIENCY SCORE: ADEQUATE.",
      },
    ],
  },
  {
    missionId: "ch-10-forensic-autosquash",
    initialBackdrop: "sub-basement",
    initialMood: "normal",
    initialStage: [{ id: "maren", position: "left", pose: "annoyed" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "7:04 PM. Maren pulls up your 'feat/checkout' commit log on the overhead projector. Four commits stare back in fluorescent shame: 'feat: tax engine', 'DO NOT MERGE debug dump', 'fixup! feat: tax engine', and 'feat: invoice formatter'.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
        text: "Seniority in software is forty percent systems design and sixty percent curating your commit history so nobody sees how terrified you were while writing it. Clean this up before code review.",
      },
      {
        kind: "choice",
        prompt: "You already tagged your tax repair with 'git commit --fixup'. Now what?",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "autosquash",
            label:
              '"Run git rebase -i --autosquash main so Git pairs the fixup automatically, and drop the debug dump."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Music to my ears. Watch the Commit DAG after you execute it: your two clean commits will sit right above the dimmed ghosts of your messy past.",
              },
            ],
          },
          {
            id: "confess",
            label:
              "\"What if I leave 'DO NOT MERGE debug dump' in as authentic artistic expression?\"",
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
                text: "Then I will drop YOUR badge from the keycard database. Open interactive rebase.",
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
        text: "Running 'git rebase -i --autosquash main' automatically reorders 'fixup! feat: tax engine' right below 'feat: tax engine' and marks it 'fixup'. Change 'DO NOT MERGE debug dump' to 'drop' and execute the plan.",
      },
    ],
    terminal: {
      title: "PRE-REVIEW CONFESSIONAL // REBASE -i --autosquash",
      investigationBrief:
        "Distill feat/checkout into exactly 2 clean commits ahead of main: fold the tax fixup commit into feat: tax engine, keep invoice formatter, and drop the DO NOT MERGE debug commit.",
      commandGuidance:
        "Type: git rebase -i --autosquash main -> set 'DO NOT MERGE debug dump' to 'drop' -> click Execute Rebase Plan",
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
        text: "Two immaculate commits. Zero trace of debug.log. If anyone asks, you wrote it perfectly on the first keystroke.",
      },
    ],
  },
  {
    missionId: "ch-11-32-commits",
    initialBackdrop: "server-vault",
    initialMood: "red-alert",
    initialStage: [
      { id: "maren", position: "left", pose: "calm" },
      { id: "trevor", position: "right", pose: "panicked" },
    ],
    intro: [
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [
          { id: "maren", position: "left", pose: "calm" },
          { id: "trevor", position: "right", pose: "panicked", speaking: true },
        ],
        text: "Our AI now takes FOUR POINT EIGHT SECONDS to answer 'hello'! A Wall Street analyst just called it 'meditative pacing'! Thirty-two commits landed since tag v0.9 - find which one broke it!",
        sfx: "alert",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "calm", speaking: true },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        text: "Do not read thirty-two diffs by hand like a medieval scribe. Git has built-in binary search: 'git bisect'. Even better, our workspace has a 'test' benchmark runner, and 'git bisect run test' will automate every step (even skipping an unbuildable commit in the middle).",
      },
      {
        kind: "choice",
        prompt: "32 commits between v0.9 and HEAD. How fast can we catch the culprit?",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "logarithmic",
            label:
              "\"Log2 of 32 is five steps. Let 'git bisect run test' hunt it down automatically.\"",
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Once it prints the first bad commit hash, exit bisect cleanly with 'git bisect reset' and stamp 'git tag culprit <hash>' so Trevor can stare at who did it.",
              },
            ],
          },
          {
            id: "blame-gavin",
            label: '"I will bet my lunch money it was Gavin."',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "I will not take that bet. Prove it with bisect.",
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
        text: "Start binary search with 'git bisect start HEAD v0.9' (bad = HEAD, good = v0.9), execute 'git bisect run test', note the culprit commit hash, return HEAD to main with 'git bisect reset', and tag it with 'git tag culprit <hash>'.",
      },
    ],
    terminal: {
      title: "32-COMMIT LATENCY MYSTERY // GIT BISECT RUN",
      investigationBrief:
        "Pinpoint the exact first bad commit between v0.9 and HEAD using git bisect, reset cleanly back to main, and tag that culprit commit as 'culprit'.",
      commandGuidance:
        "Type: git bisect start HEAD v0.9 -> git bisect run test -> git bisect reset -> git tag culprit <hash>",
      backdrop: "server-vault",
      mood: "red-alert",
      stage: [{ id: "maren", position: "left", pose: "calm" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Commit #21 by Gavin: 'feat: add thoughtful 4.5s contemplative pause'. He literally put a sleep timer in production so the AI would 'feel wiser'.",
      },
    ],
  },
  {
    missionId: "ch-12-airport-wifi",
    initialBackdrop: "airport-feed",
    initialMood: "noir",
    initialStage: [{ id: "gavin", position: "center", pose: "glitched" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "9:14 PM. Your CRT bursts into violet static. A pixelated video feed from Airport Gate B14 flickers into focus: sunglasses, noise-canceling headphones, and the silhouette of Gavin.",
        sfx: "glitch",
      },
      {
        kind: "dialogue",
        speaker: "Gavin",
        speakerId: "gavin",
        role: "Distinguished Architect",
        stage: [{ id: "gavin", position: "center", pose: "glitched", speaking: true }],
        text: "yo. boarding flight to burning man. tried to undo one typo and accidentally ran 'git reset --hard HEAD~2' on feat/ethics-engine. wiped two days of hardware kill-switch code. wifi dropping. universe provides. peace.",
        sfx: "glitch",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
        text: "The feed just died. Breathe. Git almost never deletes commits immediately; it just moves the branch pointer while recording every past tip inside the local reflog.",
      },
      {
        kind: "choice",
        prompt:
          "Gavin vanished into the Nevada desert and PROVIDENCE-GATE blocks raw --force pushes.",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "reflog-rescue",
            label:
              "\"I will pull the lost tip out of 'git reflog', reset back to HEAD@{1}, and push --force-with-lease.\"",
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "That is the difference between a junior panic attack and a staff engineer Tuesday. '--force-with-lease' verifies nobody else pushed unseen commits before updating origin.",
              },
            ],
          },
          {
            id: "no-kill-switch",
            label: '"Do we REALLY need a hardware kill switch for an AI named PROVIDENCE?"',
            effects: { cynicism: 2, sanity: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
                text: "Yes. Resurrect it from the reflog before the servers read that joke.",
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
        text: "Inspect 'git reflog' to locate the lost commit hash right before Gavin's hard reset (HEAD@{1}), restore the branch with 'git reset --hard HEAD@{1}', and push safely with 'git push --force-with-lease origin feat/ethics-engine'.",
      },
    ],
    terminal: {
      title: "DISASTER RECOVERY // REFLOG & --force-with-lease",
      investigationBrief:
        "Recover Gavin's hard-reset kill-switch commits from git reflog onto feat/ethics-engine, then push safely to origin using --force-with-lease.",
      commandGuidance:
        "Type: git reflog -> git reset --hard HEAD@{1} -> git push --force-with-lease origin feat/ethics-engine",
      backdrop: "airport-feed",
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
        text: "Back from the dead. Next Tuesday Gavin will walk in barefoot and tell everyone the cloud healed itself through positive manifestation.",
      },
    ],
  },
  {
    missionId: "ch-13-organ-transplant",
    initialBackdrop: "boardroom",
    initialMood: "noir",
    initialStage: [{ id: "trevor", position: "right", pose: "calm" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Trevor Sterling",
        speakerId: "trevor",
        role: "VP of Human Futures",
        stage: [{ id: "trevor", position: "right", pose: "calm", speaking: true }],
        text: "Quick strategic pivot: we have quietly killed 'feat/abandoned-metaverse' effective five minutes ago. Please stop mentioning legless VR avatars in Slack. Unfortunately, your critical 'feat/neural-cache' branch was branched right on top of it.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "calm", speaking: true },
          { id: "trevor", position: "right", pose: "calm" },
        ],
        text: "If you run a normal 'git rebase main', Git will drag the dead metaverse commits right along with your cache code. This is why Git has the three-argument surgical scalpel: 'git rebase --onto'.",
      },
      {
        kind: "choice",
        prompt: "One command to sever the neural cache from the corpse of the metaverse.",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "scalpel",
            label:
              "\"'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. One shot.\"",
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Read it aloud like English: take ONLY the commits after feat/abandoned-metaverse up to feat/neural-cache, and transplant them onto main.",
              },
            ],
          },
          {
            id: "legs",
            label: '"Rest in peace, promised Q3 VR legs. You were too good for this world."',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "annoyed", speaking: true }],
                text: "We are an AI-first company now! We have ALWAYS been an AI-first company! Transplant the branch!",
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
        text: "Type the three-argument transplant directly: 'git rebase --onto main feat/abandoned-metaverse feat/neural-cache'. Par is literally 1 command.",
      },
    ],
    terminal: {
      title: "THE METAVERSE FUNERAL // REBASE --onto",
      investigationBrief:
        "Transplant ONLY feat/neural-cache's 2 commits directly onto main, leaving all feat/abandoned-metaverse commits and vr_avatars.ts behind.",
      commandGuidance: "Type: git rebase --onto main feat/abandoned-metaverse feat/neural-cache",
      backdrop: "boardroom",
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
        text: "Flawless transplant in a single command. Every senior engineer who has ever terrified themselves with '--onto' just felt a shiver of respect.",
      },
    ],
  },
  {
    missionId: "ch-14-two-places-at-once",
    initialBackdrop: "sub-basement",
    initialMood: "amber-alert",
    initialStage: [{ id: "maren", position: "left", pose: "calm" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "10:48 PM. Your primary workspace on 'feat/consciousness-v3' is holding forty minutes of compiled model weights in model.bin. Switching branches or stashing will nuke the cache and blow the launch window.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
        text: "And of course production's SSL cert expires in eight minutes. We need to commit 'CERT_YEAR=2027' to ssl.conf on a new branch 'hotfix/ssl' off main WITHOUT disturbing your primary workspace or touching stash.",
        sfx: "alert",
      },
      {
        kind: "choice",
        prompt: "How do you exist on two branches at the exact same time?",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "worktree",
            label:
              "\"Spin up a second linked checkout with 'git worktree add -b hotfix/ssl ../hotfix main'.\"",
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Exactly. Step into it with 'cd ../hotfix', ship the SSL commit, step back to '/repo/providence-365', and tear it down with 'git worktree remove ../hotfix'.",
              },
            ],
          },
          {
            id: "clone-again",
            label: '"What if I just download the entire 80GB monorepo into a second folder?"',
            effects: { cynicism: 1, sanity: -1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "annoyed", speaking: true }],
                text: "SSL expires in eight minutes, not eight fiscal quarters. Use 'git worktree'.",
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
        text: "Linked worktrees share the exact same Git object database while giving you an independent directory, index, and HEAD. Add '../hotfix', 'cd ../hotfix', update ssl.conf to CERT_YEAR=2027, commit, 'cd /repo/providence-365', and remove '../hotfix'.",
      },
    ],
    terminal: {
      title: "PARALLEL CHECKOUT // GIT WORKTREE",
      investigationBrief:
        "Create a linked worktree at ../hotfix on new branch hotfix/ssl off main, commit CERT_YEAR=2027 in ssl.conf, return to /repo/providence-365, and remove ../hotfix without stashing or touching model.bin.",
      commandGuidance:
        'Type: git worktree add -b hotfix/ssl ../hotfix main -> cd ../hotfix -> echo "CERT_YEAR=2027" > ssl.conf -> git add ssl.conf -> git commit -m "fix: rotate ssl" -> cd /repo/providence-365 -> git worktree remove ../hotfix',
      backdrop: "sub-basement",
      mood: "amber-alert",
      stage: [{ id: "maren", position: "left", pose: "calm" }],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Hotfix shipped, temporary directory gone, and your primary workspace didn't even blink. That is real engineering leverage.",
      },
    ],
  },
  {
    missionId: "ch-15-groundhog-day",
    initialBackdrop: "rooftop-rain",
    initialMood: "noir",
    initialStage: [{ id: "maren", position: "left", pose: "calm" }],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        text: "11:19 PM. Lightning forks over One Heavig Way. Every time the integration pipeline tests 'feat/alignment-v2' against main, the exact same conflict explodes in policy.ts.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "Nobody knows about Git's hidden superpower: 'rerere' (Reuse Recorded Resolution). Turn it on with 'git config rerere.enabled true', solve the conflict in policy.ts ONCE, and Git fingerprints the conflict so it auto-resolves every time it ever comes back.",
      },
      {
        kind: "choice",
        prompt: "One toggle away from ending Groundhog Day conflicts forever.",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        options: [
          {
            id: "enable-rerere",
            label:
              '"Enable rerere.enabled true, merge feat/alignment-v2, resolve policy.ts cleanly, and watch Git memorize it."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Bonus: once you run 'git add policy.ts', check 'git rerere status' to see the recorded fingerprint sitting in cache.",
              },
            ],
          },
          {
            id: "why-off",
            label: '"Why on earth is this turned off by default in Git?"',
            effects: { cynicism: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Because Git respects your right to suffer manually until you ask it not to.",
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
        text: "Run 'git config rerere.enabled true', then 'git merge feat/alignment-v2', resolve policy.ts with 'UNIFIED_POLICY = true', stage with 'git add policy.ts' (recording the rerere entry), and commit.",
      },
    ],
    terminal: {
      title: "MIDNIGHT INTEGRATION // GIT RERERE",
      investigationBrief:
        "Enable rerere.enabled = true, merge feat/alignment-v2 into main, resolve policy.ts cleanly, stage it so rerere records the resolution, and complete the merge commit.",
      commandGuidance:
        'Type: git config rerere.enabled true -> git merge feat/alignment-v2 -> resolve policy.ts -> git add policy.ts -> git commit -m "merge: unified policy"',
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
        text: "Fingerprinted and memorized. One chapter left, kid. And I hear sirens upstairs.",
      },
    ],
  },
  {
    missionId: "ch-16-scorched-earth",
    initialBackdrop: "senate-chamber",
    initialMood: "red-alert",
    initialStage: [
      { id: "senator", position: "center", pose: "ominous" },
      { id: "trevor", position: "right", pose: "panicked" },
    ],
    intro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        mood: "red-alert",
        text: "11:54 PM. Six minutes before Heavig Corp is legally required to open-source heavig/providence-365 for the Senate AI Oversight Committee. Cameras flash. A gavel slams.",
        sfx: "alert",
      },
      {
        kind: "dialogue",
        speaker: "Committee Chair",
        speakerId: "senator",
        role: "Senate Oversight",
        stage: [
          { id: "senator", position: "center", pose: "ominous", speaking: true },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        text: "Mr. Sterling, per the transparency decree, the entire Git history of Project PROVIDENCE will be mirrored publicly at midnight. I trust there are no unredacted production master keys inside your repository.",
      },
      {
        kind: "dialogue",
        speaker: "PROVIDENCE-GATE",
        speakerId: "gate",
        role: "Corporate Compliance CI",
        stage: [
          { id: "maren", position: "left", pose: "annoyed" },
          { id: "gate", position: "center", pose: "glitched", speaking: true },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        text: "CRITICAL LEAK DETECTED: 'training_data_leaked_keys.csv' CONTAINING LIVE_HEAVIG_MASTER_KEY WAS COMMITTED FOUR COMMITS AGO. AN EARLIER ENGINEER RAN 'git rm' AT HEAD, LEAVING THE SECRET PERMANENTLY READABLE IN HISTORICAL COMMIT OBJECTS.",
        sfx: "glitch",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [
          { id: "maren", position: "left", pose: "calm", speaking: true },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        text: "Deleting a secret in a new commit is like hiding a body by laying a rug over it in a glass-floor lobby. We have to rewrite every commit in the entire DAG with 'git filter-repo' and push with '--force-with-lease'.",
      },
      {
        kind: "choice",
        prompt:
          "Six minutes to midnight. The fate of the biggest project in history rests on your keyboard.",
        stage: [
          { id: "maren", position: "left", pose: "calm" },
          { id: "trevor", position: "right", pose: "panicked" },
        ],
        options: [
          {
            id: "save-it-clean",
            label:
              '"Purge the keys from every commit object with filter-repo. Nobody deserves a leaked master key."',
            effects: { sanity: 2 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Let's rewrite history properly. Keep providence.ts intact, erase training_data_leaked_keys.csv from every ancestor, and push with --force-with-lease.",
              },
            ],
          },
          {
            id: "negotiate-raise",
            label: '"Sure, Trevor. Right after you triple my salary in writing."',
            effects: { corporate: 2, cynicism: 1 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Trevor Sterling",
                speakerId: "trevor",
                role: "VP of Human Futures",
                stage: [{ id: "trevor", position: "right", pose: "panicked", speaking: true }],
                text: "THREE TIMES ZERO IS STILL ZERO, INTERN! FINE, FULL-TIME STAFF OFFER, EQUITY, DENTAL, JUST RUN FILTER-REPO!",
              },
            ],
          },
          {
            id: "dark-truth",
            label: '"You built a god out of bash scripts and forgot .gitignore. Poetry."',
            effects: { cynicism: 3 },
            reply: [
              {
                kind: "dialogue",
                speaker: "Maren Vance",
                speakerId: "maren",
                role: "Principal Engineer",
                stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
                text: "Bill Hicks would have done a forty-minute set about tonight. Now nuke the CSV from orbit.",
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
        text: "Run 'git filter-repo --path training_data_leaked_keys.csv --invert-paths' to rewrite every reachable commit without the leaked CSV, then safely overwrite origin/main using 'git push --force-with-lease origin main'.",
      },
    ],
    terminal: {
      title: "FINAL BOSS // SCORCHED EARTH (GIT FILTER-REPO)",
      investigationBrief:
        "Purge training_data_leaked_keys.csv and LIVE_HEAVIG_MASTER_KEY from every commit in history using git filter-repo, keep providence.ts intact, and push rewritten main with --force-with-lease.",
      commandGuidance:
        "Type: git filter-repo --path training_data_leaked_keys.csv --invert-paths -> git push --force-with-lease origin main",
      backdrop: "senate-chamber",
      mood: "red-alert",
      stage: [
        { id: "maren", position: "left", pose: "calm" },
        { id: "senator", position: "center", pose: "ominous" },
      ],
    },
    outro: [
      {
        kind: "dialogue",
        speaker: "Narrator",
        speakerId: "narrator",
        mood: "normal",
        stage: [{ id: "maren", position: "left", pose: "calm" }],
        text: "11:59:42 PM. Every reachable object in heavig/providence-365 has been rewritten with fresh hashes. Zero trace of the leaked keys remains anywhere in the DAG.",
      },
      {
        kind: "dialogue",
        speaker: "Maren Vance",
        speakerId: "maren",
        role: "Principal Engineer",
        stage: [{ id: "maren", position: "left", pose: "calm", speaking: true }],
        text: "You just went from Day 1 intern to the only human at One Heavig Way who truly understands Git. Pour yourself a terrible cup of printer-toner coffee. You earned it.",
      },
    ],
  },
];

export function computeCampaignEnding(stats: PlayerStats): EndingSummary {
  if (stats.corporate >= stats.cynicism + 2) {
    return {
      id: "vp-alignment",
      title: "ENDING A: VP OF SYNERGISTIC VERSION CONTROL",
      subtitle: "You mastered Git and somehow survived the corporate Kool-Aid.",
      paragraphs: [
        "Trevor promotes you on stage the next morning. You now own a Patagonia vest, three laser pointers, and a title nobody in your family can pronounce.",
        "Every Friday at 4:55 PM, you secretly run git reflog to save the company while smiling calmly for the investor livestream.",
      ],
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
  };
}
