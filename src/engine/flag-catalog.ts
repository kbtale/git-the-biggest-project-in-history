export type GitArea = "working-tree" | "index" | "head" | "dag" | "remote" | "config";
export type CommandCategory =
  | "inspection"
  | "staging"
  | "branching"
  | "history"
  | "remotes"
  | "advanced";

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
  category: CommandCategory;
  summary: string;
  usage: string;
  areas: GitArea[];
  flags: FlagSpec[];
  examples: string[];
}

function parseFlags(blob: string): FlagSpec[] {
  if (!blob) return [];
  return blob.split("\n").map((row) => {
    const [canonical = "", aliasStr = "", description = "", hint = "", opt = ""] = row.split("\t");
    return {
      canonical,
      aliases: aliasStr.split("|"),
      description,
      ...(hint !== "" ? { takesValue: true, ...(hint !== "_" ? { valueHint: hint } : {}) } : {}),
      ...(opt === "1" ? { optionalValue: true } : {}),
    };
  });
}

function cmd(
  name: string,
  category: CommandCategory,
  areaStr: string,
  summary: string,
  usage: string,
  flagBlob: string,
  examples: string[],
): CommandSpec {
  return {
    name,
    category,
    areas: areaStr.split(",") as GitArea[],
    summary,
    usage,
    flags: parseFlags(flagBlob),
    examples,
  };
}

export const GIT_COMMAND_CATALOG: CommandSpec[] = [
  cmd(
    "status",
    "inspection",
    "working-tree,index,head",
    "Show working tree, staging index, and conflict status",
    "git status [-s | --short] [-b | --branch] [--ignored] [--porcelain] [-u<mode>]",
    `short	-s|--short	Give output in compact two-column format
branch	-b|--branch	Show branch and ahead/behind tracking info even in short format
ignored	--ignored	Show ignored files in addition to tracked and untracked files
porcelain	--porcelain	Machine-parseable stable short status output
untracked-files	-u|--untracked-files	Control how untracked files are displayed	no|normal|all	1`,
    ["git status", "git status -sb", "git status --ignored"],
  ),
  cmd(
    "add",
    "staging",
    "working-tree,index",
    "Add file contents or selected diff hunks to the staging index",
    "git add [-A | --all] [-u | --update] [-p | --patch] [-n | --dry-run] [-f | --force] [-N] <pathspec>...",
    `all	-A|--all	Stage all new, modified, and deleted files across the working tree
update	-u|--update	Stage modifications and deletions for already-tracked files only
patch	-p|--patch	Interactively choose individual diff hunks to stage
dry-run	-n|--dry-run	Show what would be staged without modifying the index
force	-f|--force	Allow adding files that match .gitignore rules
intent-to-add	-N|--intent-to-add	Record an empty path entry in the index without staging content yet`,
    ["git add intern.json", "git add -p src/ethics.ts", "git add -A", "git add -n ."],
  ),
  cmd(
    "commit",
    "staging",
    "index,head,dag",
    "Record staged index snapshot as a new commit in the DAG",
    "git commit [-m <msg>] [-a] [--amend] [--no-edit] [-s] [--allow-empty] [--fixup=<rev>] [--squash=<rev>]",
    `message	-m|--message	Use the given string as the commit message	<msg>
all	-a|--all	Automatically stage modified and deleted tracked files before committing
amend	--amend	Replace the tip commit of the current branch instead of adding a new commit
no-edit	--no-edit	Reuse the previous commit message without editing (commonly paired with --amend)
allow-empty	--allow-empty	Permit creating a commit with the exact same tree as its parent
signoff	-s|--signoff	Append a Signed-off-by trailer using configured user.name and user.email
fixup	--fixup	Create a fixup! commit targeting <commit> for rebase --autosquash	<commit>
squash	--squash	Create a squash! commit targeting <commit> for rebase --autosquash	<commit>
dry-run	--dry-run	Preview what would be committed without creating a commit
author	--author	Override the commit author metadata	<author>
date	--date	Override the commit timestamp	<date>
no-verify	-n|--no-verify	Bypass pre-commit and commit-msg hooks`,
    [
      'git commit -m "feat: init"',
      "git commit --amend --no-edit",
      'git commit -s -m "fix: policy"',
      "git commit --fixup=HEAD~2",
    ],
  ),
  cmd(
    "log",
    "inspection",
    "dag,head",
    "Show commit logs, graph topology, patches, and pickaxe searches",
    "git log [--oneline] [--graph] [--all] [--decorate] [--stat] [-p] [-n <num>] [-S <str>] [-G <regex>] [<range>]",
    `oneline	--oneline	Condense each commit to short hash and subject line
graph	--graph	Draw an ASCII parent/merge graph beside commit entries
all	--all	Include commits reachable from all branches, tags, and remotes
decorate	--decorate	Print branch, tag, and HEAD ref names beside commits	_	1
stat	--stat	Show per-file diffstat summary for each commit
patch	-p|--patch	Show full line-by-line patch diff for each commit
max-count	-n|--max-count	Limit the number of commits output	<number>
author	--author	Filter commits whose author matches pattern	<pattern>
grep	--grep	Filter commits whose commit message matches pattern	<pattern>
pickaxe-string	-S	Pickaxe search: find commits that added or removed occurrences of <string>	<string>
pickaxe-regex	-G	Find commits whose patch text matches <regex>	<regex>
first-parent	--first-parent	Follow only the first parent on merge commits
merges	--merges	Print only merge commits (2 or more parents)
no-merges	--no-merges	Exclude merge commits from output
follow	--follow	Continue listing history of a single file beyond renames
format	--format|--pretty	Format commit output using placeholders (%h, %s, %an, %d)	<fmt>`,
    [
      "git log --oneline --graph --all",
      'git log -S "STRIPE_KEY" --oneline',
      "git log main..feat/billing",
    ],
  ),
  cmd(
    "diff",
    "inspection",
    "working-tree,index,dag",
    "Show line changes between working tree, staging index, and commits",
    "git diff [--staged | --cached] [--stat] [--name-only] [--name-status] [--word-diff] [<rev>] [-- <path>...]",
    `staged	--staged|--cached	Compare the staging index against HEAD instead of the working tree
stat	--stat	Show condensed insertion/deletion bar chart per file
name-only	--name-only	Show only names of changed files
name-status	--name-status	Show names and status letters (A/M/D) of changed files
word-diff	--word-diff	Display inline word/token changes instead of full lines
check	--check	Warn if changes introduce conflict markers or trailing whitespace`,
    ["git diff", "git diff --staged", "git diff main..feat/pricing --stat"],
  ),
  cmd(
    "show",
    "inspection",
    "dag",
    "Inspect a commit, tag, or historical file blob (<rev>:<path>)",
    "git show [--stat] [--name-only] [<rev> | <rev>:<path>]",
    `stat	--stat	Show diffstat summary instead of full patch
name-only	--name-only	Show only names of files changed in the commit`,
    ["git show HEAD", "git show HEAD~3:secrets.env", "git show --stat v1.0"],
  ),
  cmd(
    "blame",
    "inspection",
    "dag,working-tree",
    "Annotate each line of a file with the commit and author that last touched it",
    "git blame [-L <start>,<end>] [-w] [-e] [<rev>] [--] <file>",
    `lines	-L	Annotate only the given line range	<start>,<end>
ignore-whitespace	-w	Ignore whitespace changes when attributing lines
show-email	-e|--show-email	Show author email address instead of display name`,
    ["git blame src/ethics.ts", "git blame -L 1,10 src/billing.ts"],
  ),
  cmd(
    "grep",
    "inspection",
    "working-tree,dag",
    "Search tracked files or historical trees for lines matching a pattern",
    "git grep [-n] [-i] [-c] [-l] <pattern> [<rev>]",
    `line-number	-n|--line-number	Prefix matching lines with their line numbers
ignore-case	-i|--ignore-case	Match pattern case-insensitively
count	-c|--count	Show count of matching lines per file
files-with-matches	-l|--files-with-matches	Show only names of files with matches`,
    ['git grep -n "STRIPE_KEY"', 'git grep -i "telemetry" HEAD~2'],
  ),
  cmd(
    "shortlog",
    "inspection",
    "dag",
    "Summarize commit history grouped by author",
    "git shortlog [-s] [-n] [-e] [<range>]",
    `summary	-s|--summary	Suppress commit descriptions and show commit count only
numbered	-n|--numbered	Sort authors by commit count descending
email	-e|--email	Include author email addresses`,
    ["git shortlog -sn"],
  ),
  cmd(
    "rev-parse",
    "inspection",
    "head,dag",
    "Resolve revision expressions and inspect repository metadata",
    "git rev-parse [--short] [--abbrev-ref] [--verify] [--show-toplevel] <rev>",
    `short	--short	Shorten output object hash to 7 characters
abbrev-ref	--abbrev-ref	Show symbolic ref name (branch) instead of commit hash
verify	--verify	Verify that exactly one valid revision argument was provided
show-toplevel	--show-toplevel	Show the path of the active worktree root`,
    ["git rev-parse --abbrev-ref HEAD", "git rev-parse HEAD~2"],
  ),
  cmd(
    "cat-file",
    "inspection",
    "dag",
    "Inspect low-level Git object type, size, or pretty-printed contents",
    "git cat-file (-t | -p | -s) <object>",
    `type	-t	Show object type (commit, tree, blob, tag)
pretty	-p	Pretty-print the object's raw contents
size	-s	Show object size in bytes`,
    ["git cat-file -p HEAD", "git cat-file -t main"],
  ),
  cmd(
    "rm",
    "staging",
    "working-tree,index",
    "Remove files from the staging index and optionally the working tree",
    "git rm [--cached] [-f] [-r] [-n] <file>...",
    `cached	--cached	Untrack the file from the index while keeping it intact on disk
force	-f|--force	Override up-to-date safety checks
recursive	-r	Allow recursive removal of directory prefixes
dry-run	-n|--dry-run	Show files that would be removed without touching anything`,
    ["git rm --cached .env.local", "git rm obsolete.ts"],
  ),
  cmd(
    "mv",
    "staging",
    "working-tree,index",
    "Move or rename a tracked file and stage the change",
    "git mv [-f] [-n] <source> <destination>",
    `force	-f|--force	Overwrite destination if it already exists
dry-run	-n|--dry-run	Show what would be moved without changing files`,
    ["git mv old.ts new.ts"],
  ),
  cmd(
    "restore",
    "staging",
    "working-tree,index",
    "Restore working tree files or unstage index entries cleanly",
    "git restore [-S | --staged] [-W | --worktree] [-s <rev>] [--ours | --theirs] <path>...",
    `staged	-S|--staged	Restore the staging index (unstage files without losing working tree edits)
worktree	-W|--worktree	Restore working tree files (default when --staged is not passed)
source	-s|--source	Restore content from a specific commit or branch instead of HEAD/index	<tree>
ours	--ours	Checkout our side (stage 2) for unmerged conflicted files
theirs	--theirs	Checkout their side (stage 3) for unmerged conflicted files`,
    [
      "git restore --staged draft.ts",
      "git restore --source=HEAD~2 src/config.ts",
      "git restore --theirs pricing.ts",
    ],
  ),
  cmd(
    "clean",
    "staging",
    "working-tree",
    "Remove untracked files from the working tree",
    "git clean [-n | --dry-run] [-f | --force] [-d] [-x] [-X]",
    `dry-run	-n|--dry-run	Preview untracked files that would be removed without deleting them
force	-f|--force	Required to actually delete untracked files
directories	-d	Include untracked directories in removal
include-ignored	-x	Remove ignored files too, not just standard untracked files
only-ignored	-X	Remove ONLY ignored files`,
    ["git clean -nd", "git clean -fd", "git clean -fX"],
  ),
  cmd(
    "branch",
    "branching",
    "head,dag,remote",
    "List, create, rename, inspect upstream tracking, or delete branches",
    "git branch [-a | -r] [-v | -vv] [-d | -D <name>] [-m | -M <old> <new>] [--merged | --no-merged] [-u <upstream>]",
    `all	-a|--all	List both local and remote-tracking branches
remotes	-r|--remotes	List remote-tracking branches only
verbose	-v|--verbose	Show commit hash and subject for each branch tip
very-verbose	-vv	Show commit hash, upstream tracking branch, ahead/behind, and subject
delete	-d|--delete	Delete a branch only if it has already been merged
force-delete	-D	Force-delete a branch regardless of merge status
move	-m|--move	Rename a branch
force-move	-M	Force-rename a branch, overwriting target if it exists
force	-f|--force	Reset an existing branch to a new start point
merged	--merged	List branches whose tips are reachable from HEAD
no-merged	--no-merged	List branches whose tips are not yet merged into HEAD
contains	--contains	List branches that contain the specified commit	<commit>
set-upstream-to	-u|--set-upstream-to	Set upstream tracking branch for the current branch	<upstream>
unset-upstream	--unset-upstream	Remove upstream tracking configuration for the current branch`,
    ["git branch -vv", "git branch -d fix/banner", "git branch -m old-name new-name"],
  ),
  cmd(
    "switch",
    "branching",
    "working-tree,index,head",
    "Switch branches, create new branches, or detach HEAD",
    "git switch [-c | -C <new-branch>] [-d | --detach <rev>] [--orphan <name>] [-t] (<branch> | -)",
    `create	-c|--create	Create a new branch and switch to it	<branch>
force-create	-C|--force-create	Create or reset a branch and switch to it	<branch>
detach	-d|--detach	Switch to a commit directly in detached HEAD mode
orphan	--orphan	Create a new unborn branch with no parent commits	<branch>
track	-t|--track	Set up upstream tracking when creating from a remote branch`,
    ["git switch main", "git switch -c feat/ethics", "git switch -", "git switch -d HEAD~2"],
  ),
  cmd(
    "checkout",
    "branching",
    "working-tree,index,head",
    "Switch branches, detach HEAD, or restore files from another revision",
    "git checkout [-b | -B <branch>] [--orphan <name>] [--ours | --theirs] [<rev>] [-- <path>...]",
    `branch	-b	Create a new branch and check it out	<branch>
force-branch	-B	Create or reset a branch and check it out	<branch>
orphan	--orphan	Create a new orphan branch with no parents	<branch>
ours	--ours	Check out our version of a conflicted file
theirs	--theirs	Check out their version of a conflicted file
force	-f|--force	Discard local changes when switching`,
    ["git checkout -b fix/auth", "git checkout -", "git checkout main -- src/config.ts"],
  ),
  cmd(
    "merge",
    "branching",
    "working-tree,index,head,dag",
    "Join another branch's history into the current branch",
    "git merge [--no-ff | --ff-only | --ff] [--squash] [--no-commit] [-X ours|theirs] [-m <msg>] [--abort | --continue] <rev>",
    `no-ff	--no-ff	Create a 2-parent merge commit even when fast-forward is possible
ff-only	--ff-only	Abort unless the merge can be resolved as a fast-forward
ff	--ff	Allow fast-forward when possible (default)
squash	--squash	Stage all merged changes as a single squashed diff without creating a merge commit
no-commit	--no-commit	Perform the merge into working tree and index but stop before committing
message	-m|--message	Custom commit message for the merge commit	<msg>
strategy	-s|--strategy	Select merge strategy (ort or ours)	ort|ours
strategy-option	-X|--strategy-option	Auto-resolve conflicting hunks favoring ours or theirs	ours|theirs
abort	--abort	Abort an in-progress conflicted merge and restore pre-merge state
continue	--continue	Finish an in-progress merge once all conflicts are resolved and staged
allow-unrelated-histories	--allow-unrelated-histories	Permit merging two branches that share no common ancestor`,
    [
      "git merge --no-ff feat/banner",
      "git merge --ff-only origin/main",
      "git merge -X theirs feat/pricing",
    ],
  ),
  cmd(
    "tag",
    "branching",
    "dag",
    "Create, list, inspect, or delete lightweight and annotated tags",
    "git tag [-a <name> -m <msg>] [-d <name>] [-f] [-l <pattern>] [-n] [--points-at <rev>] [--contains <rev>]",
    `annotate	-a|--annotate	Create a full annotated tag object with tagger and message
message	-m|--message	Tag message (implies annotated tag)	<msg>
delete	-d|--delete	Delete an existing tag
force	-f|--force	Replace an existing tag of the same name
list	-l|--list	List tags matching an optional pattern	_	1
lines	-n	Show tag annotation message alongside each tag name
points-at	--points-at	List only tags pointing directly to <rev>	<rev>
contains	--contains	List only tags whose history contains <rev>	<rev>`,
    ['git tag -a v1.0 -m "Release v1.0"', "git tag culprit abc1234", "git tag -d old-tag"],
  ),
  cmd(
    "stash",
    "staging",
    "working-tree,index",
    "Shelve dirty working tree and index changes onto a stack for later",
    "git stash [push [-m <msg>] [-u] [-a] [-k] | list | show [-p] | apply | pop | branch <name> | drop | clear]",
    `message	-m|--message	Attach a descriptive message to the stash entry	<msg>
include-untracked	-u|--include-untracked	Include untracked files in the stash
all	-a|--all	Include both untracked and ignored files in the stash
keep-index	-k|--keep-index	Leave already-staged changes intact in the index while stashing the rest
patch	-p|--patch	Show diff patch (for stash show) or stash interactively`,
    [
      'git stash push -u -m "wip schema"',
      "git stash list",
      "git stash pop",
      "git stash branch fix-wip",
    ],
  ),
  cmd(
    "cherry-pick",
    "history",
    "working-tree,index,head,dag",
    "Apply changes introduced by specific commits onto the current branch",
    "git cherry-pick [-n] [-x] [-m <parent>] [-X ours|theirs] [--continue | --abort | --skip] <rev>...",
    `no-commit	-n|--no-commit	Apply changes to working tree and index without creating a commit
record-origin	-x	Append '(cherry picked from commit <hash>)' to the commit message
mainline	-m|--mainline	Select parent number when cherry-picking a merge commit	<1|2>
strategy-option	-X|--strategy-option	Auto-resolve conflicts favoring ours or theirs	ours|theirs
continue	--continue	Continue cherry-pick after resolving conflicts
abort	--abort	Cancel cherry-pick and restore original state
skip	--skip	Skip the current conflicting commit and proceed with the queue`,
    ["git cherry-pick -x a1b2c3d", "git cherry-pick -n HEAD~2", "git cherry-pick base..tip"],
  ),
  cmd(
    "revert",
    "history",
    "working-tree,index,head,dag",
    "Create new inverse commits that safely undo past commits without rewriting history",
    "git revert [-n | --no-commit] [-m <parent>] [--continue | --abort | --skip] <rev>...",
    `no-commit	-n|--no-commit	Apply inverse diff to index and working tree without committing yet
mainline	-m|--mainline	Specify parent number (usually 1) when reverting a merge commit	<1|2>
continue	--continue	Finish revert after resolving conflicts
abort	--abort	Cancel revert and restore previous state
skip	--skip	Skip current commit in revert sequence`,
    ["git revert a1b2c3d", "git revert -m 1 merge12", "git revert --no-commit HEAD~1"],
  ),
  cmd(
    "reset",
    "history",
    "working-tree,index,head,dag",
    "Move current branch tip to another commit and optionally update index and working tree",
    "git reset [--soft | --mixed | --hard | --keep | --merge] [<rev>] [-- <path>...]",
    `soft	--soft	Move HEAD/branch only; keep staging index and working tree untouched
mixed	--mixed	Move HEAD/branch and reset staging index; preserve working tree changes (default)
hard	--hard	Move HEAD/branch and reset both staging index and working tree (discards local edits)
keep	--keep	Reset index and working tree for changed files while aborting if local edits collide
merge	--merge	Reset index and update differing files while preserving unstaged edits elsewhere`,
    ["git reset --soft HEAD~2", "git reset --hard HEAD@{1}", "git reset HEAD~1 -- config.ts"],
  ),
  cmd(
    "rebase",
    "history",
    "working-tree,index,head,dag",
    "Replay commits onto a new base commit, optionally editing history interactively",
    "git rebase [-i] [--onto <newbase>] [--autosquash] [--autostash] [--exec <cmd>] [--root] [--continue | --abort | --skip] [<upstream> [<branch>]]",
    `interactive	-i|--interactive	Open interactive rebase plan to pick, reword, squash, fixup, drop, or reorder commits
onto	--onto	Transplant commits onto <newbase> instead of <upstream>	<newbase>
autosquash	--autosquash	Automatically reorder and mark fixup! and squash! commits in interactive rebase
autostash	--autostash	Automatically stash dirty working tree before rebase and pop after finishing
exec	-x|--exec	Run a verification command after each replayed commit	<cmd>
root	--root	Rebase all commits reachable from HEAD including the root commit
strategy-option	-X|--strategy-option	Auto-resolve conflicts during replay favoring ours or theirs	ours|theirs
continue	--continue	Resume rebase after resolving conflicts and staging changes
abort	--abort	Abort rebase and restore the original branch tip
skip	--skip	Drop the conflicting commit and continue rebasing remaining commits`,
    [
      "git rebase origin/main",
      "git rebase -i --autosquash HEAD~5",
      "git rebase --onto main old-base feat/nav",
    ],
  ),
  cmd(
    "bisect",
    "advanced",
    "head,dag",
    "Binary search commit history to pinpoint the exact commit that introduced a bug",
    "git bisect (start [<bad> [<good>]] | bad [<rev>] | good [<rev>] | skip [<rev>] | run <cmd> | log | visualize | terms | reset)",
    `term-old	--term-old|--term-good	Custom label for the known-good state	<term>
term-new	--term-new|--term-bad	Custom label for the known-bad state	<term>`,
    ["git bisect start HEAD v0.9", "git bisect run test", "git bisect good", "git bisect reset"],
  ),
  cmd(
    "reflog",
    "advanced",
    "head,dag",
    "Inspect the local chronological log of every HEAD and branch tip movement",
    "git reflog [show [<ref>] | expire] [-n <num>]",
    "max-count\t-n|--max-count\tLimit the number of reflog entries shown\t<number>",
    ["git reflog", "git reflog -n 8", "git reflog show feat/payments"],
  ),
  cmd(
    "worktree",
    "advanced",
    "working-tree,head",
    "Manage multiple linked working trees attached to the same repository",
    "git worktree (add [-b <branch>] [-B <branch>] [--detach] <path> [<rev>] | list [--porcelain] | lock | unlock | move | remove [-f] <path> | prune)",
    `branch	-b	Create a new branch checked out in the added worktree	<branch>
force-branch	-B	Create or reset a branch in the added worktree	<branch>
detach	-d|--detach	Detach HEAD in the new worktree
force	-f|--force	Force checkout or removal even with dirty files or locks
porcelain	--porcelain	Machine-readable worktree list output
reason	--reason	Store an explanation when locking a worktree	<text>`,
    [
      "git worktree add -b hotfix/ssl ../hotfix main",
      "git worktree list",
      "git worktree remove ../hotfix",
    ],
  ),
  cmd(
    "rerere",
    "advanced",
    "working-tree,index,config",
    "Reuse Recorded Resolution of conflicted merges and rebases automatically",
    "git rerere [status | diff | remaining | forget <path> | gc]",
    "",
    [
      "git config rerere.enabled true",
      "git rerere status",
      "git rerere diff",
      "git rerere forget pricing.ts",
    ],
  ),
  cmd(
    "filter-repo",
    "advanced",
    "dag,working-tree,index",
    "Rewrite entire repository history to purge leaked files or replace sensitive text",
    "git filter-repo [--path <file>] [--invert-paths] [--path-rename <old>:<new>] [--replace-text <find==>replace>] [--force] [--dry-run]",
    `path	--path	Target path to keep (or remove when paired with --invert-paths)	<path>
invert-paths	--invert-paths	Invert path filter so matching paths are purged from every commit in history
path-rename	--path-rename	Rename a path across all rewritten commits	<old>:<new>
replace-text	--replace-text	Replace literal sensitive strings across every file in every commit	<old==>new>
force	--force	Proceed with history rewrite on a non-fresh clone
dry-run	--dry-run	Preview how many commits and blobs would be rewritten without altering the DAG`,
    [
      "git filter-repo --path secrets.env --invert-paths",
      "git filter-repo --replace-text LIVE_STRIPE_KEY==>REDACTED",
    ],
  ),
  cmd(
    "remote",
    "remotes",
    "remote,config",
    "Manage tracked remote repositories such as origin",
    "git remote [-v] | add <name> <url> | remove <name> | rename <old> <new> | set-url <name> <url> | show <name> | prune <name>",
    "verbose\t-v|--verbose\tShow fetch and push URLs alongside remote names",
    ["git remote -v", "git remote show origin", "git remote prune origin"],
  ),
  cmd(
    "fetch",
    "remotes",
    "dag,remote",
    "Download new commits and remote-tracking refs without altering local branches",
    "git fetch [--all] [-p | --prune] [--tags] [--dry-run] [<remote>]",
    `all	--all	Fetch from all configured remotes
prune	-p|--prune	Remove stale remote-tracking refs deleted on the remote
tags	--tags	Fetch all tags from the remote
dry-run	--dry-run	Show what would be fetched without updating refs`,
    ["git fetch origin", "git fetch --prune", "git fetch --all --tags"],
  ),
  cmd(
    "pull",
    "remotes",
    "working-tree,index,head,dag,remote",
    "Fetch from a remote and integrate remote changes into the current branch",
    "git pull [--rebase] [--ff-only] [--no-ff] [--autostash] [--prune] [<remote> [<branch>]]",
    `rebase	-r|--rebase	Rebase local commits on top of fetched upstream instead of merging
ff-only	--ff-only	Only update if a fast-forward is possible
no-ff	--no-ff	Always record a merge commit when integrating
autostash	--autostash	Automatically stash and restore local changes around pull --rebase
prune	-p|--prune	Prune deleted remote-tracking branches during fetch`,
    ["git pull --rebase", "git pull --ff-only origin main"],
  ),
  cmd(
    "push",
    "remotes",
    "dag,remote",
    "Publish local branch commits and tags to a remote repository",
    "git push [-u] [-f | --force] [--force-with-lease] [--force-if-includes] [-d | --delete] [--tags] [--all] [-n] [<remote> [<branch>]]",
    `set-upstream	-u|--set-upstream	Link the current local branch to the pushed remote branch as upstream
force	-f|--force	Overwrite remote branch unconditionally (blocked by strict repo policies)
force-with-lease	--force-with-lease	Safely force-push only if remote ref matches your last known remote-tracking ref	_	1
force-if-includes	--force-if-includes	Require remote tip to exist in your local reflog before allowing force-with-lease
delete	-d|--delete	Delete the specified branch on the remote
tags	--tags	Push all local tags to the remote
all	--all	Push all local branches to the remote
dry-run	-n|--dry-run	Simulate push and print ref updates without mutating remote`,
    [
      "git push -u origin feat/billing",
      "git push --force-with-lease --force-if-includes",
      "git push origin --delete old-branch",
    ],
  ),
  cmd(
    "config",
    "advanced",
    "config",
    "Read, set, or unset repository and global Git configuration options",
    "git config [-l | --list] [--get <key>] [--unset <key>] [--global | --local] [<key> <value>]",
    `list	-l|--list	List all active configuration key/value pairs
get	--get	Read the value for a single configuration key	<key>
unset	--unset	Remove a configuration key	<key>
global	--global	Target user-wide configuration scope
local	--local	Target repository-local configuration scope`,
    [
      "git config rerere.enabled true",
      "git config merge.conflictstyle zdiff3",
      "git config --list",
    ],
  ),
];

const CATALOG_BY_NAME = new Map<string, CommandSpec>(GIT_COMMAND_CATALOG.map((s) => [s.name, s]));

export function getCommandSpec(name: string): CommandSpec | undefined {
  return CATALOG_BY_NAME.get(name);
}

export function findFlagSpec(spec: CommandSpec, token: string): FlagSpec | undefined {
  return spec.flags.find((f) => f.aliases.includes(token) || `--${f.canonical}` === token);
}

export function formatCommandHelp(spec: CommandSpec): string[] {
  const lines = [
    `usage: ${spec.usage}`,
    "",
    `  ${spec.summary}`,
    `  Affects: ${spec.areas.join(", ")}`,
  ];
  if (spec.flags.length > 0) {
    lines.push("", "Options:");
    for (const f of spec.flags) {
      const aliasText = `${f.aliases.join(", ")}${f.valueHint ? ` ${f.valueHint}` : ""}`;
      lines.push(`  ${aliasText.padEnd(28)} ${f.description}`);
    }
  }
  if (spec.examples.length > 0) {
    lines.push("", "Examples:");
    for (const ex of spec.examples) lines.push(`  $ ${ex}`);
  }
  return lines;
}
