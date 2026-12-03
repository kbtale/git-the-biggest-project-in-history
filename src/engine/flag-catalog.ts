export type GitArea = "working-tree" | "index" | "head" | "dag" | "remote" | "config";

export interface FlagSpec {
  canonical: string;
  aliases: string[];
  takesValue?: boolean;
  optionalValue?: boolean;
  valueHint?: string;
  description: string;
}

export interface CommandSpec {
  name: string;
  category: "inspection" | "staging" | "branching" | "history" | "remotes" | "advanced";
  summary: string;
  usage: string;
  areas: GitArea[];
  flags: FlagSpec[];
  examples: string[];
}

export const GIT_COMMAND_CATALOG: CommandSpec[] = [
  {
    name: "status",
    category: "inspection",
    summary: "Show working tree, staging index, and conflict status",
    usage: "git status [-s | --short] [-b | --branch] [--ignored] [--porcelain] [-u<mode>]",
    areas: ["working-tree", "index", "head"],
    flags: [
      {
        canonical: "short",
        aliases: ["-s", "--short"],
        description: "Give output in compact two-column format",
      },
      {
        canonical: "branch",
        aliases: ["-b", "--branch"],
        description: "Show branch and ahead/behind tracking info even in short format",
      },
      {
        canonical: "ignored",
        aliases: ["--ignored"],
        description: "Show ignored files in addition to tracked and untracked files",
      },
      {
        canonical: "porcelain",
        aliases: ["--porcelain"],
        description: "Machine-parseable stable short status output",
      },
      {
        canonical: "untracked-files",
        aliases: ["-u", "--untracked-files"],
        takesValue: true,
        optionalValue: true,
        valueHint: "no|normal|all",
        description: "Control how untracked files are displayed",
      },
    ],
    examples: ["git status", "git status -sb", "git status --ignored"],
  },
  {
    name: "add",
    category: "staging",
    summary: "Add file contents or selected diff hunks to the staging index",
    usage:
      "git add [-A | --all] [-u | --update] [-p | --patch] [-n | --dry-run] [-f | --force] [-N] <pathspec>...",
    areas: ["working-tree", "index"],
    flags: [
      {
        canonical: "all",
        aliases: ["-A", "--all"],
        description: "Stage all new, modified, and deleted files across the working tree",
      },
      {
        canonical: "update",
        aliases: ["-u", "--update"],
        description: "Stage modifications and deletions for already-tracked files only",
      },
      {
        canonical: "patch",
        aliases: ["-p", "--patch"],
        description: "Interactively choose individual diff hunks to stage",
      },
      {
        canonical: "dry-run",
        aliases: ["-n", "--dry-run"],
        description: "Show what would be staged without modifying the index",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Allow adding files that match .gitignore rules",
      },
      {
        canonical: "intent-to-add",
        aliases: ["-N", "--intent-to-add"],
        description: "Record an empty path entry in the index without staging content yet",
      },
    ],
    examples: ["git add intern.json", "git add -p src/ethics.ts", "git add -A", "git add -n ."],
  },
  {
    name: "commit",
    category: "staging",
    summary: "Record staged index snapshot as a new commit in the DAG",
    usage:
      "git commit [-m <msg>] [-a] [--amend] [--no-edit] [-s] [--allow-empty] [--fixup=<rev>] [--squash=<rev>]",
    areas: ["index", "head", "dag"],
    flags: [
      {
        canonical: "message",
        aliases: ["-m", "--message"],
        takesValue: true,
        valueHint: "<msg>",
        description: "Use the given string as the commit message",
      },
      {
        canonical: "all",
        aliases: ["-a", "--all"],
        description: "Automatically stage modified and deleted tracked files before committing",
      },
      {
        canonical: "amend",
        aliases: ["--amend"],
        description: "Replace the tip commit of the current branch instead of adding a new commit",
      },
      {
        canonical: "no-edit",
        aliases: ["--no-edit"],
        description:
          "Reuse the previous commit message without editing (commonly paired with --amend)",
      },
      {
        canonical: "allow-empty",
        aliases: ["--allow-empty"],
        description: "Permit creating a commit with the exact same tree as its parent",
      },
      {
        canonical: "signoff",
        aliases: ["-s", "--signoff"],
        description: "Append a Signed-off-by trailer using configured user.name and user.email",
      },
      {
        canonical: "fixup",
        aliases: ["--fixup"],
        takesValue: true,
        valueHint: "<commit>",
        description: "Create a fixup! commit targeting <commit> for rebase --autosquash",
      },
      {
        canonical: "squash",
        aliases: ["--squash"],
        takesValue: true,
        valueHint: "<commit>",
        description: "Create a squash! commit targeting <commit> for rebase --autosquash",
      },
      {
        canonical: "dry-run",
        aliases: ["--dry-run"],
        description: "Preview what would be committed without creating a commit",
      },
      {
        canonical: "author",
        aliases: ["--author"],
        takesValue: true,
        valueHint: "<author>",
        description: "Override the commit author metadata",
      },
      {
        canonical: "date",
        aliases: ["--date"],
        takesValue: true,
        valueHint: "<date>",
        description: "Override the commit timestamp",
      },
      {
        canonical: "no-verify",
        aliases: ["-n", "--no-verify"],
        description: "Bypass pre-commit and commit-msg hooks",
      },
    ],
    examples: [
      'git commit -m "feat: init"',
      "git commit --amend --no-edit",
      'git commit -s -m "fix: policy"',
      "git commit --fixup=HEAD~2",
    ],
  },
  {
    name: "log",
    category: "inspection",
    summary: "Show commit logs, graph topology, patches, and pickaxe searches",
    usage:
      "git log [--oneline] [--graph] [--all] [--decorate] [--stat] [-p] [-n <num>] [-S <str>] [-G <regex>] [<range>]",
    areas: ["dag", "head"],
    flags: [
      {
        canonical: "oneline",
        aliases: ["--oneline"],
        description: "Condense each commit to short hash and subject line",
      },
      {
        canonical: "graph",
        aliases: ["--graph"],
        description: "Draw an ASCII parent/merge graph beside commit entries",
      },
      {
        canonical: "all",
        aliases: ["--all"],
        description: "Include commits reachable from all branches, tags, and remotes",
      },
      {
        canonical: "decorate",
        aliases: ["--decorate"],
        optionalValue: true,
        takesValue: true,
        description: "Print branch, tag, and HEAD ref names beside commits",
      },
      {
        canonical: "stat",
        aliases: ["--stat"],
        description: "Show per-file diffstat summary for each commit",
      },
      {
        canonical: "patch",
        aliases: ["-p", "--patch"],
        description: "Show full line-by-line patch diff for each commit",
      },
      {
        canonical: "max-count",
        aliases: ["-n", "--max-count"],
        takesValue: true,
        valueHint: "<number>",
        description: "Limit the number of commits output",
      },
      {
        canonical: "author",
        aliases: ["--author"],
        takesValue: true,
        valueHint: "<pattern>",
        description: "Filter commits whose author matches pattern",
      },
      {
        canonical: "grep",
        aliases: ["--grep"],
        takesValue: true,
        valueHint: "<pattern>",
        description: "Filter commits whose commit message matches pattern",
      },
      {
        canonical: "pickaxe-string",
        aliases: ["-S"],
        takesValue: true,
        valueHint: "<string>",
        description: "Pickaxe search: find commits that added or removed occurrences of <string>",
      },
      {
        canonical: "pickaxe-regex",
        aliases: ["-G"],
        takesValue: true,
        valueHint: "<regex>",
        description: "Find commits whose patch text matches <regex>",
      },
      {
        canonical: "first-parent",
        aliases: ["--first-parent"],
        description: "Follow only the first parent on merge commits",
      },
      {
        canonical: "merges",
        aliases: ["--merges"],
        description: "Print only merge commits (2 or more parents)",
      },
      {
        canonical: "no-merges",
        aliases: ["--no-merges"],
        description: "Exclude merge commits from output",
      },
      {
        canonical: "follow",
        aliases: ["--follow"],
        description: "Continue listing history of a single file beyond renames",
      },
      {
        canonical: "format",
        aliases: ["--format", "--pretty"],
        takesValue: true,
        valueHint: "<fmt>",
        description: "Format commit output using placeholders (%h, %s, %an, %d)",
      },
    ],
    examples: [
      "git log --oneline --graph --all",
      'git log -S "STRIPE_KEY" --oneline',
      "git log main..feat/billing",
    ],
  },
  {
    name: "diff",
    category: "inspection",
    summary: "Show line changes between working tree, staging index, and commits",
    usage:
      "git diff [--staged | --cached] [--stat] [--name-only] [--name-status] [--word-diff] [<rev>] [-- <path>...]",
    areas: ["working-tree", "index", "dag"],
    flags: [
      {
        canonical: "staged",
        aliases: ["--staged", "--cached"],
        description: "Compare the staging index against HEAD instead of the working tree",
      },
      {
        canonical: "stat",
        aliases: ["--stat"],
        description: "Show condensed insertion/deletion bar chart per file",
      },
      {
        canonical: "name-only",
        aliases: ["--name-only"],
        description: "Show only names of changed files",
      },
      {
        canonical: "name-status",
        aliases: ["--name-status"],
        description: "Show names and status letters (A/M/D) of changed files",
      },
      {
        canonical: "word-diff",
        aliases: ["--word-diff"],
        description: "Display inline word/token changes instead of full lines",
      },
      {
        canonical: "check",
        aliases: ["--check"],
        description: "Warn if changes introduce conflict markers or trailing whitespace",
      },
    ],
    examples: ["git diff", "git diff --staged", "git diff main..feat/pricing --stat"],
  },
  {
    name: "show",
    category: "inspection",
    summary: "Inspect a commit, tag, or historical file blob (<rev>:<path>)",
    usage: "git show [--stat] [--name-only] [<rev> | <rev>:<path>]",
    areas: ["dag"],
    flags: [
      {
        canonical: "stat",
        aliases: ["--stat"],
        description: "Show diffstat summary instead of full patch",
      },
      {
        canonical: "name-only",
        aliases: ["--name-only"],
        description: "Show only names of files changed in the commit",
      },
    ],
    examples: ["git show HEAD", "git show HEAD~3:secrets.env", "git show --stat v1.0"],
  },
  {
    name: "blame",
    category: "inspection",
    summary: "Annotate each line of a file with the commit and author that last touched it",
    usage: "git blame [-L <start>,<end>] [-w] [-e] [<rev>] [--] <file>",
    areas: ["dag", "working-tree"],
    flags: [
      {
        canonical: "lines",
        aliases: ["-L"],
        takesValue: true,
        valueHint: "<start>,<end>",
        description: "Annotate only the given line range",
      },
      {
        canonical: "ignore-whitespace",
        aliases: ["-w"],
        description: "Ignore whitespace changes when attributing lines",
      },
      {
        canonical: "show-email",
        aliases: ["-e", "--show-email"],
        description: "Show author email address instead of display name",
      },
    ],
    examples: ["git blame src/ethics.ts", "git blame -L 1,10 src/billing.ts"],
  },
  {
    name: "grep",
    category: "inspection",
    summary: "Search tracked files or historical trees for lines matching a pattern",
    usage: "git grep [-n] [-i] [-c] [-l] <pattern> [<rev>]",
    areas: ["working-tree", "dag"],
    flags: [
      {
        canonical: "line-number",
        aliases: ["-n", "--line-number"],
        description: "Prefix matching lines with their line numbers",
      },
      {
        canonical: "ignore-case",
        aliases: ["-i", "--ignore-case"],
        description: "Match pattern case-insensitively",
      },
      {
        canonical: "count",
        aliases: ["-c", "--count"],
        description: "Show count of matching lines per file",
      },
      {
        canonical: "files-with-matches",
        aliases: ["-l", "--files-with-matches"],
        description: "Show only names of files with matches",
      },
    ],
    examples: ['git grep -n "STRIPE_KEY"', 'git grep -i "telemetry" HEAD~2'],
  },
  {
    name: "shortlog",
    category: "inspection",
    summary: "Summarize commit history grouped by author",
    usage: "git shortlog [-s] [-n] [-e] [<range>]",
    areas: ["dag"],
    flags: [
      {
        canonical: "summary",
        aliases: ["-s", "--summary"],
        description: "Suppress commit descriptions and show commit count only",
      },
      {
        canonical: "numbered",
        aliases: ["-n", "--numbered"],
        description: "Sort authors by commit count descending",
      },
      {
        canonical: "email",
        aliases: ["-e", "--email"],
        description: "Include author email addresses",
      },
    ],
    examples: ["git shortlog -sn"],
  },
  {
    name: "rev-parse",
    category: "inspection",
    summary: "Resolve revision expressions and inspect repository metadata",
    usage: "git rev-parse [--short] [--abbrev-ref] [--verify] [--show-toplevel] <rev>",
    areas: ["head", "dag"],
    flags: [
      {
        canonical: "short",
        aliases: ["--short"],
        description: "Shorten output object hash to 7 characters",
      },
      {
        canonical: "abbrev-ref",
        aliases: ["--abbrev-ref"],
        description: "Show symbolic ref name (branch) instead of commit hash",
      },
      {
        canonical: "verify",
        aliases: ["--verify"],
        description: "Verify that exactly one valid revision argument was provided",
      },
      {
        canonical: "show-toplevel",
        aliases: ["--show-toplevel"],
        description: "Show the path of the active worktree root",
      },
    ],
    examples: ["git rev-parse --abbrev-ref HEAD", "git rev-parse HEAD~2"],
  },
  {
    name: "cat-file",
    category: "inspection",
    summary: "Inspect low-level Git object type, size, or pretty-printed contents",
    usage: "git cat-file (-t | -p | -s) <object>",
    areas: ["dag"],
    flags: [
      {
        canonical: "type",
        aliases: ["-t"],
        description: "Show object type (commit, tree, blob, tag)",
      },
      {
        canonical: "pretty",
        aliases: ["-p"],
        description: "Pretty-print the object's raw contents",
      },
      { canonical: "size", aliases: ["-s"], description: "Show object size in bytes" },
    ],
    examples: ["git cat-file -p HEAD", "git cat-file -t main"],
  },
  {
    name: "rm",
    category: "staging",
    summary: "Remove files from the staging index and optionally the working tree",
    usage: "git rm [--cached] [-f] [-r] [-n] <file>...",
    areas: ["working-tree", "index"],
    flags: [
      {
        canonical: "cached",
        aliases: ["--cached"],
        description: "Untrack the file from the index while keeping it intact on disk",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Override up-to-date safety checks",
      },
      {
        canonical: "recursive",
        aliases: ["-r"],
        description: "Allow recursive removal of directory prefixes",
      },
      {
        canonical: "dry-run",
        aliases: ["-n", "--dry-run"],
        description: "Show files that would be removed without touching anything",
      },
    ],
    examples: ["git rm --cached .env.local", "git rm obsolete.ts"],
  },
  {
    name: "mv",
    category: "staging",
    summary: "Move or rename a tracked file and stage the change",
    usage: "git mv [-f] [-n] <source> <destination>",
    areas: ["working-tree", "index"],
    flags: [
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Overwrite destination if it already exists",
      },
      {
        canonical: "dry-run",
        aliases: ["-n", "--dry-run"],
        description: "Show what would be moved without changing files",
      },
    ],
    examples: ["git mv old.ts new.ts"],
  },
  {
    name: "restore",
    category: "staging",
    summary: "Restore working tree files or unstage index entries cleanly",
    usage: "git restore [-S | --staged] [-W | --worktree] [-s <rev>] [--ours | --theirs] <path>...",
    areas: ["working-tree", "index"],
    flags: [
      {
        canonical: "staged",
        aliases: ["-S", "--staged"],
        description: "Restore the staging index (unstage files without losing working tree edits)",
      },
      {
        canonical: "worktree",
        aliases: ["-W", "--worktree"],
        description: "Restore working tree files (default when --staged is not passed)",
      },
      {
        canonical: "source",
        aliases: ["-s", "--source"],
        takesValue: true,
        valueHint: "<tree>",
        description: "Restore content from a specific commit or branch instead of HEAD/index",
      },
      {
        canonical: "ours",
        aliases: ["--ours"],
        description: "Checkout our side (stage 2) for unmerged conflicted files",
      },
      {
        canonical: "theirs",
        aliases: ["--theirs"],
        description: "Checkout their side (stage 3) for unmerged conflicted files",
      },
    ],
    examples: [
      "git restore --staged draft.ts",
      "git restore --source=HEAD~2 src/config.ts",
      "git restore --theirs pricing.ts",
    ],
  },
  {
    name: "clean",
    category: "staging",
    summary: "Remove untracked files from the working tree",
    usage: "git clean [-n | --dry-run] [-f | --force] [-d] [-x] [-X]",
    areas: ["working-tree"],
    flags: [
      {
        canonical: "dry-run",
        aliases: ["-n", "--dry-run"],
        description: "Preview untracked files that would be removed without deleting them",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Required to actually delete untracked files",
      },
      {
        canonical: "directories",
        aliases: ["-d"],
        description: "Include untracked directories in removal",
      },
      {
        canonical: "include-ignored",
        aliases: ["-x"],
        description: "Remove ignored files too, not just standard untracked files",
      },
      { canonical: "only-ignored", aliases: ["-X"], description: "Remove ONLY ignored files" },
    ],
    examples: ["git clean -nd", "git clean -fd", "git clean -fX"],
  },
  {
    name: "branch",
    category: "branching",
    summary: "List, create, rename, inspect upstream tracking, or delete branches",
    usage:
      "git branch [-a | -r] [-v | -vv] [-d | -D <name>] [-m | -M <old> <new>] [--merged | --no-merged] [-u <upstream>]",
    areas: ["head", "dag", "remote"],
    flags: [
      {
        canonical: "all",
        aliases: ["-a", "--all"],
        description: "List both local and remote-tracking branches",
      },
      {
        canonical: "remotes",
        aliases: ["-r", "--remotes"],
        description: "List remote-tracking branches only",
      },
      {
        canonical: "verbose",
        aliases: ["-v", "--verbose"],
        description: "Show commit hash and subject for each branch tip",
      },
      {
        canonical: "very-verbose",
        aliases: ["-vv"],
        description: "Show commit hash, upstream tracking branch, ahead/behind, and subject",
      },
      {
        canonical: "delete",
        aliases: ["-d", "--delete"],
        description: "Delete a branch only if it has already been merged",
      },
      {
        canonical: "force-delete",
        aliases: ["-D"],
        description: "Force-delete a branch regardless of merge status",
      },
      { canonical: "move", aliases: ["-m", "--move"], description: "Rename a branch" },
      {
        canonical: "force-move",
        aliases: ["-M"],
        description: "Force-rename a branch, overwriting target if it exists",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Reset an existing branch to a new start point",
      },
      {
        canonical: "merged",
        aliases: ["--merged"],
        description: "List branches whose tips are reachable from HEAD",
      },
      {
        canonical: "no-merged",
        aliases: ["--no-merged"],
        description: "List branches whose tips are not yet merged into HEAD",
      },
      {
        canonical: "contains",
        aliases: ["--contains"],
        takesValue: true,
        valueHint: "<commit>",
        description: "List branches that contain the specified commit",
      },
      {
        canonical: "set-upstream-to",
        aliases: ["-u", "--set-upstream-to"],
        takesValue: true,
        valueHint: "<upstream>",
        description: "Set upstream tracking branch for the current branch",
      },
      {
        canonical: "unset-upstream",
        aliases: ["--unset-upstream"],
        description: "Remove upstream tracking configuration for the current branch",
      },
    ],
    examples: ["git branch -vv", "git branch -d fix/banner", "git branch -m old-name new-name"],
  },
  {
    name: "switch",
    category: "branching",
    summary: "Switch branches, create new branches, or detach HEAD",
    usage:
      "git switch [-c | -C <new-branch>] [-d | --detach <rev>] [--orphan <name>] [-t] (<branch> | -)",
    areas: ["working-tree", "index", "head"],
    flags: [
      {
        canonical: "create",
        aliases: ["-c", "--create"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create a new branch and switch to it",
      },
      {
        canonical: "force-create",
        aliases: ["-C", "--force-create"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create or reset a branch and switch to it",
      },
      {
        canonical: "detach",
        aliases: ["-d", "--detach"],
        description: "Switch to a commit directly in detached HEAD mode",
      },
      {
        canonical: "orphan",
        aliases: ["--orphan"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create a new unborn branch with no parent commits",
      },
      {
        canonical: "track",
        aliases: ["-t", "--track"],
        description: "Set up upstream tracking when creating from a remote branch",
      },
    ],
    examples: [
      "git switch main",
      "git switch -c feat/ethics",
      "git switch -",
      "git switch -d HEAD~2",
    ],
  },
  {
    name: "checkout",
    category: "branching",
    summary: "Switch branches, detach HEAD, or restore files from another revision",
    usage:
      "git checkout [-b | -B <branch>] [--orphan <name>] [--ours | --theirs] [<rev>] [-- <path>...]",
    areas: ["working-tree", "index", "head"],
    flags: [
      {
        canonical: "branch",
        aliases: ["-b"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create a new branch and check it out",
      },
      {
        canonical: "force-branch",
        aliases: ["-B"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create or reset a branch and check it out",
      },
      {
        canonical: "orphan",
        aliases: ["--orphan"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create a new orphan branch with no parents",
      },
      {
        canonical: "ours",
        aliases: ["--ours"],
        description: "Check out our version of a conflicted file",
      },
      {
        canonical: "theirs",
        aliases: ["--theirs"],
        description: "Check out their version of a conflicted file",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Discard local changes when switching",
      },
    ],
    examples: ["git checkout -b fix/auth", "git checkout -", "git checkout main -- src/config.ts"],
  },
  {
    name: "merge",
    category: "branching",
    summary: "Join another branch's history into the current branch",
    usage:
      "git merge [--no-ff | --ff-only | --ff] [--squash] [--no-commit] [-X ours|theirs] [-m <msg>] [--abort | --continue] <rev>",
    areas: ["working-tree", "index", "head", "dag"],
    flags: [
      {
        canonical: "no-ff",
        aliases: ["--no-ff"],
        description: "Create a 2-parent merge commit even when fast-forward is possible",
      },
      {
        canonical: "ff-only",
        aliases: ["--ff-only"],
        description: "Abort unless the merge can be resolved as a fast-forward",
      },
      {
        canonical: "ff",
        aliases: ["--ff"],
        description: "Allow fast-forward when possible (default)",
      },
      {
        canonical: "squash",
        aliases: ["--squash"],
        description:
          "Stage all merged changes as a single squashed diff without creating a merge commit",
      },
      {
        canonical: "no-commit",
        aliases: ["--no-commit"],
        description: "Perform the merge into working tree and index but stop before committing",
      },
      {
        canonical: "message",
        aliases: ["-m", "--message"],
        takesValue: true,
        valueHint: "<msg>",
        description: "Custom commit message for the merge commit",
      },
      {
        canonical: "strategy",
        aliases: ["-s", "--strategy"],
        takesValue: true,
        valueHint: "ort|ours",
        description: "Select merge strategy (ort or ours)",
      },
      {
        canonical: "strategy-option",
        aliases: ["-X", "--strategy-option"],
        takesValue: true,
        valueHint: "ours|theirs",
        description: "Auto-resolve conflicting hunks favoring ours or theirs",
      },
      {
        canonical: "abort",
        aliases: ["--abort"],
        description: "Abort an in-progress conflicted merge and restore pre-merge state",
      },
      {
        canonical: "continue",
        aliases: ["--continue"],
        description: "Finish an in-progress merge once all conflicts are resolved and staged",
      },
      {
        canonical: "allow-unrelated-histories",
        aliases: ["--allow-unrelated-histories"],
        description: "Permit merging two branches that share no common ancestor",
      },
    ],
    examples: [
      "git merge --no-ff feat/banner",
      "git merge --ff-only origin/main",
      "git merge -X theirs feat/pricing",
    ],
  },
  {
    name: "tag",
    category: "branching",
    summary: "Create, list, inspect, or delete lightweight and annotated tags",
    usage:
      "git tag [-a <name> -m <msg>] [-d <name>] [-f] [-l <pattern>] [-n] [--points-at <rev>] [--contains <rev>]",
    areas: ["dag"],
    flags: [
      {
        canonical: "annotate",
        aliases: ["-a", "--annotate"],
        description: "Create a full annotated tag object with tagger and message",
      },
      {
        canonical: "message",
        aliases: ["-m", "--message"],
        takesValue: true,
        valueHint: "<msg>",
        description: "Tag message (implies annotated tag)",
      },
      { canonical: "delete", aliases: ["-d", "--delete"], description: "Delete an existing tag" },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Replace an existing tag of the same name",
      },
      {
        canonical: "list",
        aliases: ["-l", "--list"],
        optionalValue: true,
        takesValue: true,
        description: "List tags matching an optional pattern",
      },
      {
        canonical: "lines",
        aliases: ["-n"],
        description: "Show tag annotation message alongside each tag name",
      },
      {
        canonical: "points-at",
        aliases: ["--points-at"],
        takesValue: true,
        valueHint: "<rev>",
        description: "List only tags pointing directly to <rev>",
      },
      {
        canonical: "contains",
        aliases: ["--contains"],
        takesValue: true,
        valueHint: "<rev>",
        description: "List only tags whose history contains <rev>",
      },
    ],
    examples: [
      'git tag -a v1.0 -m "Release v1.0"',
      "git tag culprit abc1234",
      "git tag -d old-tag",
    ],
  },
  {
    name: "stash",
    category: "staging",
    summary: "Shelve dirty working tree and index changes onto a stack for later",
    usage:
      "git stash [push [-m <msg>] [-u] [-a] [-k] | list | show [-p] | apply | pop | branch <name> | drop | clear]",
    areas: ["working-tree", "index"],
    flags: [
      {
        canonical: "message",
        aliases: ["-m", "--message"],
        takesValue: true,
        valueHint: "<msg>",
        description: "Attach a descriptive message to the stash entry",
      },
      {
        canonical: "include-untracked",
        aliases: ["-u", "--include-untracked"],
        description: "Include untracked files in the stash",
      },
      {
        canonical: "all",
        aliases: ["-a", "--all"],
        description: "Include both untracked and ignored files in the stash",
      },
      {
        canonical: "keep-index",
        aliases: ["-k", "--keep-index"],
        description: "Leave already-staged changes intact in the index while stashing the rest",
      },
      {
        canonical: "patch",
        aliases: ["-p", "--patch"],
        description: "Show diff patch (for stash show) or stash interactively",
      },
    ],
    examples: [
      'git stash push -u -m "wip schema"',
      "git stash list",
      "git stash pop",
      "git stash branch fix-wip",
    ],
  },
  {
    name: "cherry-pick",
    category: "history",
    summary: "Apply changes introduced by specific commits onto the current branch",
    usage:
      "git cherry-pick [-n] [-x] [-m <parent>] [-X ours|theirs] [--continue | --abort | --skip] <rev>...",
    areas: ["working-tree", "index", "head", "dag"],
    flags: [
      {
        canonical: "no-commit",
        aliases: ["-n", "--no-commit"],
        description: "Apply changes to working tree and index without creating a commit",
      },
      {
        canonical: "record-origin",
        aliases: ["-x"],
        description: "Append '(cherry picked from commit <hash>)' to the commit message",
      },
      {
        canonical: "mainline",
        aliases: ["-m", "--mainline"],
        takesValue: true,
        valueHint: "<1|2>",
        description: "Select parent number when cherry-picking a merge commit",
      },
      {
        canonical: "strategy-option",
        aliases: ["-X", "--strategy-option"],
        takesValue: true,
        valueHint: "ours|theirs",
        description: "Auto-resolve conflicts favoring ours or theirs",
      },
      {
        canonical: "continue",
        aliases: ["--continue"],
        description: "Continue cherry-pick after resolving conflicts",
      },
      {
        canonical: "abort",
        aliases: ["--abort"],
        description: "Cancel cherry-pick and restore original state",
      },
      {
        canonical: "skip",
        aliases: ["--skip"],
        description: "Skip the current conflicting commit and proceed with the queue",
      },
    ],
    examples: [
      "git cherry-pick -x a1b2c3d",
      "git cherry-pick -n HEAD~2",
      "git cherry-pick base..tip",
    ],
  },
  {
    name: "revert",
    category: "history",
    summary: "Create new inverse commits that safely undo past commits without rewriting history",
    usage: "git revert [-n | --no-commit] [-m <parent>] [--continue | --abort | --skip] <rev>...",
    areas: ["working-tree", "index", "head", "dag"],
    flags: [
      {
        canonical: "no-commit",
        aliases: ["-n", "--no-commit"],
        description: "Apply inverse diff to index and working tree without committing yet",
      },
      {
        canonical: "mainline",
        aliases: ["-m", "--mainline"],
        takesValue: true,
        valueHint: "<1|2>",
        description: "Specify parent number (usually 1) when reverting a merge commit",
      },
      {
        canonical: "continue",
        aliases: ["--continue"],
        description: "Finish revert after resolving conflicts",
      },
      {
        canonical: "abort",
        aliases: ["--abort"],
        description: "Cancel revert and restore previous state",
      },
      {
        canonical: "skip",
        aliases: ["--skip"],
        description: "Skip current commit in revert sequence",
      },
    ],
    examples: ["git revert a1b2c3d", "git revert -m 1 merge12", "git revert --no-commit HEAD~1"],
  },
  {
    name: "reset",
    category: "history",
    summary:
      "Move current branch tip to another commit and optionally update index and working tree",
    usage: "git reset [--soft | --mixed | --hard | --keep | --merge] [<rev>] [-- <path>...]",
    areas: ["working-tree", "index", "head", "dag"],
    flags: [
      {
        canonical: "soft",
        aliases: ["--soft"],
        description: "Move HEAD/branch only; keep staging index and working tree untouched",
      },
      {
        canonical: "mixed",
        aliases: ["--mixed"],
        description:
          "Move HEAD/branch and reset staging index; preserve working tree changes (default)",
      },
      {
        canonical: "hard",
        aliases: ["--hard"],
        description:
          "Move HEAD/branch and reset both staging index and working tree (discards local edits)",
      },
      {
        canonical: "keep",
        aliases: ["--keep"],
        description:
          "Reset index and working tree for changed files while aborting if local edits collide",
      },
      {
        canonical: "merge",
        aliases: ["--merge"],
        description:
          "Reset index and update differing files while preserving unstaged edits elsewhere",
      },
    ],
    examples: [
      "git reset --soft HEAD~2",
      "git reset --hard HEAD@{1}",
      "git reset HEAD~1 -- config.ts",
    ],
  },
  {
    name: "rebase",
    category: "history",
    summary: "Replay commits onto a new base commit, optionally editing history interactively",
    usage:
      "git rebase [-i] [--onto <newbase>] [--autosquash] [--autostash] [--exec <cmd>] [--root] [--continue | --abort | --skip] [<upstream> [<branch>]]",
    areas: ["working-tree", "index", "head", "dag"],
    flags: [
      {
        canonical: "interactive",
        aliases: ["-i", "--interactive"],
        description:
          "Open interactive rebase plan to pick, reword, squash, fixup, drop, or reorder commits",
      },
      {
        canonical: "onto",
        aliases: ["--onto"],
        takesValue: true,
        valueHint: "<newbase>",
        description: "Transplant commits onto <newbase> instead of <upstream>",
      },
      {
        canonical: "autosquash",
        aliases: ["--autosquash"],
        description:
          "Automatically reorder and mark fixup! and squash! commits in interactive rebase",
      },
      {
        canonical: "autostash",
        aliases: ["--autostash"],
        description: "Automatically stash dirty working tree before rebase and pop after finishing",
      },
      {
        canonical: "exec",
        aliases: ["-x", "--exec"],
        takesValue: true,
        valueHint: "<cmd>",
        description: "Run a verification command after each replayed commit",
      },
      {
        canonical: "root",
        aliases: ["--root"],
        description: "Rebase all commits reachable from HEAD including the root commit",
      },
      {
        canonical: "strategy-option",
        aliases: ["-X", "--strategy-option"],
        takesValue: true,
        valueHint: "ours|theirs",
        description: "Auto-resolve conflicts during replay favoring ours or theirs",
      },
      {
        canonical: "continue",
        aliases: ["--continue"],
        description: "Resume rebase after resolving conflicts and staging changes",
      },
      {
        canonical: "abort",
        aliases: ["--abort"],
        description: "Abort rebase and restore the original branch tip",
      },
      {
        canonical: "skip",
        aliases: ["--skip"],
        description: "Drop the conflicting commit and continue rebasing remaining commits",
      },
    ],
    examples: [
      "git rebase origin/main",
      "git rebase -i --autosquash HEAD~5",
      "git rebase --onto main old-base feat/nav",
    ],
  },
  {
    name: "bisect",
    category: "advanced",
    summary: "Binary search commit history to pinpoint the exact commit that introduced a bug",
    usage:
      "git bisect (start [<bad> [<good>]] | bad [<rev>] | good [<rev>] | skip [<rev>] | run <cmd> | log | visualize | terms | reset)",
    areas: ["head", "dag"],
    flags: [
      {
        canonical: "term-old",
        aliases: ["--term-old", "--term-good"],
        takesValue: true,
        valueHint: "<term>",
        description: "Custom label for the known-good state",
      },
      {
        canonical: "term-new",
        aliases: ["--term-new", "--term-bad"],
        takesValue: true,
        valueHint: "<term>",
        description: "Custom label for the known-bad state",
      },
    ],
    examples: [
      "git bisect start HEAD v0.9",
      "git bisect run test",
      "git bisect good",
      "git bisect reset",
    ],
  },
  {
    name: "reflog",
    category: "advanced",
    summary: "Inspect the local chronological log of every HEAD and branch tip movement",
    usage: "git reflog [show [<ref>] | expire] [-n <num>]",
    areas: ["head", "dag"],
    flags: [
      {
        canonical: "max-count",
        aliases: ["-n", "--max-count"],
        takesValue: true,
        valueHint: "<number>",
        description: "Limit the number of reflog entries shown",
      },
    ],
    examples: ["git reflog", "git reflog -n 8", "git reflog show feat/payments"],
  },
  {
    name: "worktree",
    category: "advanced",
    summary: "Manage multiple linked working trees attached to the same repository",
    usage:
      "git worktree (add [-b <branch>] [-B <branch>] [--detach] <path> [<rev>] | list [--porcelain] | lock | unlock | move | remove [-f] <path> | prune)",
    areas: ["working-tree", "head"],
    flags: [
      {
        canonical: "branch",
        aliases: ["-b"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create a new branch checked out in the added worktree",
      },
      {
        canonical: "force-branch",
        aliases: ["-B"],
        takesValue: true,
        valueHint: "<branch>",
        description: "Create or reset a branch in the added worktree",
      },
      {
        canonical: "detach",
        aliases: ["-d", "--detach"],
        description: "Detach HEAD in the new worktree",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Force checkout or removal even with dirty files or locks",
      },
      {
        canonical: "porcelain",
        aliases: ["--porcelain"],
        description: "Machine-readable worktree list output",
      },
      {
        canonical: "reason",
        aliases: ["--reason"],
        takesValue: true,
        valueHint: "<text>",
        description: "Store an explanation when locking a worktree",
      },
    ],
    examples: [
      "git worktree add -b hotfix/ssl ../hotfix main",
      "git worktree list",
      "git worktree remove ../hotfix",
    ],
  },
  {
    name: "rerere",
    category: "advanced",
    summary: "Reuse Recorded Resolution of conflicted merges and rebases automatically",
    usage: "git rerere [status | diff | remaining | forget <path> | gc]",
    areas: ["working-tree", "index", "config"],
    flags: [],
    examples: [
      "git config rerere.enabled true",
      "git rerere status",
      "git rerere diff",
      "git rerere forget pricing.ts",
    ],
  },
  {
    name: "filter-repo",
    category: "advanced",
    summary: "Rewrite entire repository history to purge leaked files or replace sensitive text",
    usage:
      "git filter-repo [--path <file>] [--invert-paths] [--path-rename <old>:<new>] [--replace-text <find==>replace>] [--force] [--dry-run]",
    areas: ["dag", "working-tree", "index"],
    flags: [
      {
        canonical: "path",
        aliases: ["--path"],
        takesValue: true,
        valueHint: "<path>",
        description: "Target path to keep (or remove when paired with --invert-paths)",
      },
      {
        canonical: "invert-paths",
        aliases: ["--invert-paths"],
        description: "Invert path filter so matching paths are purged from every commit in history",
      },
      {
        canonical: "path-rename",
        aliases: ["--path-rename"],
        takesValue: true,
        valueHint: "<old>:<new>",
        description: "Rename a path across all rewritten commits",
      },
      {
        canonical: "replace-text",
        aliases: ["--replace-text"],
        takesValue: true,
        valueHint: "<old==>new>",
        description: "Replace literal sensitive strings across every file in every commit",
      },
      {
        canonical: "force",
        aliases: ["--force"],
        description: "Proceed with history rewrite on a non-fresh clone",
      },
      {
        canonical: "dry-run",
        aliases: ["--dry-run"],
        description:
          "Preview how many commits and blobs would be rewritten without altering the DAG",
      },
    ],
    examples: [
      "git filter-repo --path secrets.env --invert-paths",
      "git filter-repo --replace-text LIVE_STRIPE_KEY==>REDACTED",
    ],
  },
  {
    name: "remote",
    category: "remotes",
    summary: "Manage tracked remote repositories such as origin",
    usage:
      "git remote [-v] | add <name> <url> | remove <name> | rename <old> <new> | set-url <name> <url> | show <name> | prune <name>",
    areas: ["remote", "config"],
    flags: [
      {
        canonical: "verbose",
        aliases: ["-v", "--verbose"],
        description: "Show fetch and push URLs alongside remote names",
      },
    ],
    examples: ["git remote -v", "git remote show origin", "git remote prune origin"],
  },
  {
    name: "fetch",
    category: "remotes",
    summary: "Download new commits and remote-tracking refs without altering local branches",
    usage: "git fetch [--all] [-p | --prune] [--tags] [--dry-run] [<remote>]",
    areas: ["dag", "remote"],
    flags: [
      { canonical: "all", aliases: ["--all"], description: "Fetch from all configured remotes" },
      {
        canonical: "prune",
        aliases: ["-p", "--prune"],
        description: "Remove stale remote-tracking refs deleted on the remote",
      },
      { canonical: "tags", aliases: ["--tags"], description: "Fetch all tags from the remote" },
      {
        canonical: "dry-run",
        aliases: ["--dry-run"],
        description: "Show what would be fetched without updating refs",
      },
    ],
    examples: ["git fetch origin", "git fetch --prune", "git fetch --all --tags"],
  },
  {
    name: "pull",
    category: "remotes",
    summary: "Fetch from a remote and integrate remote changes into the current branch",
    usage:
      "git pull [--rebase] [--ff-only] [--no-ff] [--autostash] [--prune] [<remote> [<branch>]]",
    areas: ["working-tree", "index", "head", "dag", "remote"],
    flags: [
      {
        canonical: "rebase",
        aliases: ["-r", "--rebase"],
        description: "Rebase local commits on top of fetched upstream instead of merging",
      },
      {
        canonical: "ff-only",
        aliases: ["--ff-only"],
        description: "Only update if a fast-forward is possible",
      },
      {
        canonical: "no-ff",
        aliases: ["--no-ff"],
        description: "Always record a merge commit when integrating",
      },
      {
        canonical: "autostash",
        aliases: ["--autostash"],
        description: "Automatically stash and restore local changes around pull --rebase",
      },
      {
        canonical: "prune",
        aliases: ["-p", "--prune"],
        description: "Prune deleted remote-tracking branches during fetch",
      },
    ],
    examples: ["git pull --rebase", "git pull --ff-only origin main"],
  },
  {
    name: "push",
    category: "remotes",
    summary: "Publish local branch commits and tags to a remote repository",
    usage:
      "git push [-u] [-f | --force] [--force-with-lease] [--force-if-includes] [-d | --delete] [--tags] [--all] [-n] [<remote> [<branch>]]",
    areas: ["dag", "remote"],
    flags: [
      {
        canonical: "set-upstream",
        aliases: ["-u", "--set-upstream"],
        description: "Link the current local branch to the pushed remote branch as upstream",
      },
      {
        canonical: "force",
        aliases: ["-f", "--force"],
        description: "Overwrite remote branch unconditionally (blocked by strict repo policies)",
      },
      {
        canonical: "force-with-lease",
        aliases: ["--force-with-lease"],
        optionalValue: true,
        takesValue: true,
        description:
          "Safely force-push only if remote ref matches your last known remote-tracking ref",
      },
      {
        canonical: "force-if-includes",
        aliases: ["--force-if-includes"],
        description:
          "Require remote tip to exist in your local reflog before allowing force-with-lease",
      },
      {
        canonical: "delete",
        aliases: ["-d", "--delete"],
        description: "Delete the specified branch on the remote",
      },
      { canonical: "tags", aliases: ["--tags"], description: "Push all local tags to the remote" },
      {
        canonical: "all",
        aliases: ["--all"],
        description: "Push all local branches to the remote",
      },
      {
        canonical: "dry-run",
        aliases: ["-n", "--dry-run"],
        description: "Simulate push and print ref updates without mutating remote",
      },
    ],
    examples: [
      "git push -u origin feat/billing",
      "git push --force-with-lease --force-if-includes",
      "git push origin --delete old-branch",
    ],
  },
  {
    name: "config",
    category: "advanced",
    summary: "Read, set, or unset repository and global Git configuration options",
    usage:
      "git config [-l | --list] [--get <key>] [--unset <key>] [--global | --local] [<key> <value>]",
    areas: ["config"],
    flags: [
      {
        canonical: "list",
        aliases: ["-l", "--list"],
        description: "List all active configuration key/value pairs",
      },
      {
        canonical: "get",
        aliases: ["--get"],
        takesValue: true,
        valueHint: "<key>",
        description: "Read the value for a single configuration key",
      },
      {
        canonical: "unset",
        aliases: ["--unset"],
        takesValue: true,
        valueHint: "<key>",
        description: "Remove a configuration key",
      },
      {
        canonical: "global",
        aliases: ["--global"],
        description: "Target user-wide configuration scope",
      },
      {
        canonical: "local",
        aliases: ["--local"],
        description: "Target repository-local configuration scope",
      },
    ],
    examples: [
      "git config rerere.enabled true",
      "git config merge.conflictstyle zdiff3",
      "git config --list",
    ],
  },
];

const CATALOG_BY_NAME = new Map<string, CommandSpec>(
  GIT_COMMAND_CATALOG.map((spec) => [spec.name, spec]),
);

export function getCommandSpec(name: string): CommandSpec | undefined {
  return CATALOG_BY_NAME.get(name);
}

export function findFlagSpec(cmd: CommandSpec, token: string): FlagSpec | undefined {
  for (const flag of cmd.flags) {
    if (flag.aliases.includes(token) || `--${flag.canonical}` === token) {
      return flag;
    }
  }
  return undefined;
}

export function formatCommandHelp(spec: CommandSpec): string[] {
  const lines: string[] = [
    `usage: ${spec.usage}`,
    "",
    `  ${spec.summary}`,
    `  Affects: ${spec.areas.join(", ")}`,
  ];
  if (spec.flags.length > 0) {
    lines.push("", "Options:");
    for (const flag of spec.flags) {
      const aliasText = flag.aliases.join(", ") + (flag.valueHint ? ` ${flag.valueHint}` : "");
      lines.push(`  ${aliasText.padEnd(28)} ${flag.description}`);
    }
  }
  if (spec.examples.length > 0) {
    lines.push("", "Examples:");
    for (const example of spec.examples) {
      lines.push(`  $ ${example}`);
    }
  }
  return lines;
}
