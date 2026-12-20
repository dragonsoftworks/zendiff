#!/usr/bin/env bash
# seed-azure-devops.sh - Idempotent seed script for ZenDiff personal Azure DevOps test org.
#
# Creates synthetic pull-request test data matching PRD section 6:
#   - 3 repositories (zd-alpha, zd-beta, zd-gamma)
#   - Branches containing edits, adds, deletes, renames, a binary file, and a large file
#   - 20-50 pull requests (default: 24) with varied titles, branches, draft flags, and authors
#   - Line-anchored review threads covering unchanged, shifted, deleted, and multi-revision
#     scenarios, advancing the anchoring PR through revisions 1, 2, and 3
#   - Thread statuses (active, fixed, wontFix, pending, closed) and review votes (10, 5, -5, -10, 0)
#
# Usage:
#   scripts/seed-azure-devops.sh [--dry-run] [--help]
#
# Environment variables (required unless --dry-run is passed):
#   AZDO_ORG_URL        Organization or collection URL (e.g. https://dev.azure.com/my-test-org)
#   AZDO_PROJECT        Project name inside the organization
#   AZDO_PAT            Personal Access Token for the primary account (Code - Read & Write)
#
# Optional environment variables:
#   AZDO_SECONDARY_PAT  PAT for a second personal account (multi-author PRs and second votes)
#   ZD_PR_COUNT         Total number of PRs to seed, between 20 and 50 (default: 24)
#
# Safety & idempotency:
#   - Never hard-codes organizations, projects, or tokens; credentials are sent to curl via stdin.
#   - Re-running skips existing repos, branches, PRs, threads, statuses, and matching votes.
#   - Use only with a personal synthetic test org (never a work org or work PAT).
#
# Requirements: bash 4+, curl, jq, git, base64.

set -euo pipefail

API_VERSION="7.1"
DRY_RUN=0
PR_COUNT="${ZD_PR_COUNT:-24}"
ORG_URL="${AZDO_ORG_URL:-}"
PROJECT="${AZDO_PROJECT:-}"
PRIMARY_PAT="${AZDO_PAT:-}"
SECONDARY_PAT="${AZDO_SECONDARY_PAT:-}"
PRIMARY_ID=""
SECONDARY_ID=""
LAST_USER_ID=""
LAST_PR_ID=""
TMP_ROOT=""

REPOS=("zd-alpha" "zd-beta" "zd-gamma")
ANCHOR_REPO="zd-alpha"
ANCHOR_BRANCH="feat/anchoring-spike"

usage() {
  cat <<'EOF'
Usage: scripts/seed-azure-devops.sh [--dry-run] [--help]

Options:
  --dry-run   Print planned REST API and git operations without making network calls.
  --help      Show this help text and exit.

Environment:
  AZDO_ORG_URL        (required) e.g. https://dev.azure.com/my-personal-org
  AZDO_PROJECT        (required) Azure DevOps project name
  AZDO_PAT            (required) Primary PAT with Code (Read & Write) scope
  AZDO_SECONDARY_PAT  (optional) Secondary PAT for multi-author PRs and votes
  ZD_PR_COUNT         (optional) Number of PRs to ensure, 20..50 (default: 24)
EOF
}

die() {
  printf 'error: %s\n' "$1" >&2
  exit 1
}

log() {
  printf '%s\n' "$1"
}

cleanup() {
  if [[ -n "$TMP_ROOT" && -d "$TMP_ROOT" ]]; then
    rm -rf "$TMP_ROOT"
  fi
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --dry-run)
        DRY_RUN=1
        ;;
      --help|-h)
        usage
        exit 0
        ;;
      *)
        die "unknown argument: $1 (try --help)"
        ;;
    esac
    shift
  done
}

check_inputs() {
  if [[ ! "$PR_COUNT" =~ ^[0-9]+$ ]] || (( PR_COUNT < 20 || PR_COUNT > 50 )); then
    die "ZD_PR_COUNT must be an integer between 20 and 50 (got: $PR_COUNT)"
  fi

  if (( DRY_RUN == 1 )); then
    ORG_URL="${ORG_URL:-<AZDO_ORG_URL>}"
    PROJECT="${PROJECT:-<AZDO_PROJECT>}"
    PRIMARY_PAT="${PRIMARY_PAT:-<AZDO_PAT>}"
    return 0
  fi

  [[ -n "$ORG_URL" ]] || die "AZDO_ORG_URL is required"
  [[ -n "$PROJECT" ]] || die "AZDO_PROJECT is required"
  [[ -n "$PRIMARY_PAT" ]] || die "AZDO_PAT is required"
  ORG_URL="${ORG_URL%/}"

  local tool
  for tool in curl jq git base64; do
    command -v "$tool" >/dev/null 2>&1 || die "required tool not found: $tool"
  done
}

encode_basic_auth() {
  local pat="$1"
  printf ':%s' "$pat" | base64 | tr -d '\n'
}

urlencode() {
  local raw="$1"
  jq -rn --arg v "$raw" '$v|@uri'
}

# Performs an Azure DevOps REST call and prints "<http_status>\n<body>".
# Credentials are supplied through curl's stdin config so tokens stay out of argv.
azdo_request() {
  local method="$1"
  local url="$2"
  local pat="$3"
  local body="${4:-}"

  if (( DRY_RUN == 1 )); then
    local who="primary"
    if [[ -n "$SECONDARY_PAT" && "$pat" == "$SECONDARY_PAT" ]]; then
      who="secondary"
    fi
    if [[ -n "$body" ]]; then
      log "[dry-run] REST $method ($who) $url body=$body"
    else
      log "[dry-run] REST $method ($who) $url"
    fi
    printf '200\n{}\n'
    return 0
  fi

  local auth_b64
  auth_b64="$(encode_basic_auth "$pat")"
  local resp_file
  resp_file="$(mktemp "$TMP_ROOT/resp.XXXXXX")"
  local status

  if [[ -n "$body" ]]; then
    status="$(
      printf 'header = "Authorization: Basic %s"\nheader = "Content-Type: application/json"\n' "$auth_b64" |
        curl -sS --config - -o "$resp_file" -w '%{http_code}' -X "$method" --data-raw "$body" "$url"
    )"
  else
    status="$(
      printf 'header = "Authorization: Basic %s"\nheader = "Accept: application/json"\n' "$auth_b64" |
        curl -sS --config - -o "$resp_file" -w '%{http_code}' -X "$method" "$url"
    )"
  fi

  printf '%s\n' "$status"
  cat "$resp_file"
  rm -f "$resp_file"
}

split_status() {
  local response="$1"
  RESP_STATUS="${response%%$'\n'*}"
  RESP_BODY="${response#*$'\n'}"
}

project_api_base() {
  if (( DRY_RUN == 1 )); then
    printf '%s/%s/_apis' "${ORG_URL%/}" "$PROJECT"
    return 0
  fi
  local encoded_project
  encoded_project="$(urlencode "$PROJECT")"
  printf '%s/%s/_apis' "$ORG_URL" "$encoded_project"
}

resolve_connection_user_id() {
  local pat="$1"
  local label="$2"
  local url="${ORG_URL%/}/_apis/connectionData?api-version=${API_VERSION}-preview.1"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] REST GET ($label) $url"
    LAST_USER_ID="dry-run-${label}-user-id"
    return 0
  fi

  local res
  res="$(azdo_request GET "$url" "$pat")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" ]]; then
    die "failed to resolve $label user id (HTTP $RESP_STATUS)"
  fi
  LAST_USER_ID="$(jq -r '.authenticatedUser.id // empty' <<<"$RESP_BODY")"
}

ensure_repo() {
  local repo="$1"
  local base
  base="$(project_api_base)"
  local get_url="${base}/git/repositories/${repo}?api-version=${API_VERSION}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] CHECK repo $repo: GET $get_url"
    log "[dry-run] CREATE if missing: POST ${base}/git/repositories?api-version=${API_VERSION} name=$repo"
    return 0
  fi

  local res
  res="$(azdo_request GET "$get_url" "$PRIMARY_PAT")"
  split_status "$res"
  if [[ "$RESP_STATUS" == "200" ]]; then
    log "repo exists: $repo"
    return 0
  fi
  if [[ "$RESP_STATUS" != "404" ]]; then
    die "unexpected status checking repo $repo (HTTP $RESP_STATUS)"
  fi

  local payload
  payload="$(jq -nc --arg name "$repo" '{name: $name}')"
  res="$(azdo_request POST "${base}/git/repositories?api-version=${API_VERSION}" "$PRIMARY_PAT" "$payload")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" && "$RESP_STATUS" != "201" ]]; then
    die "failed creating repo $repo (HTTP $RESP_STATUS)"
  fi
  log "repo created: $repo"
}

repo_remote_url() {
  local repo="$1"
  local base
  if (( DRY_RUN == 1 )); then
    printf '%s/%s/_git/%s' "${ORG_URL%/}" "$PROJECT" "$repo"
    return 0
  fi
  base="$(urlencode "$PROJECT")"
  printf '%s/%s/_git/%s' "$ORG_URL" "$base" "$repo"
}

# Runs git with PAT supplied via a temporary http.extraHeader config, never embedded in URLs.
azdo_git() {
  local pat="$1"
  shift
  if (( DRY_RUN == 1 )); then
    log "[dry-run] git $*"
    return 0
  fi
  local auth_b64
  auth_b64="$(encode_basic_auth "$pat")"
  GIT_TERMINAL_PROMPT=0 git -c "http.extraHeader=Authorization: Basic ${auth_b64}" "$@"
}

remote_has_branch() {
  local remote="$1"
  local branch="$2"
  local pat="$3"
  if (( DRY_RUN == 1 )); then
    return 1
  fi
  local out
  out="$(azdo_git "$pat" ls-remote --heads "$remote" "refs/heads/${branch}")"
  [[ -n "$out" ]]
}

configure_git_identity() {
  local dir="$1"
  local name="$2"
  local email="$3"
  git -C "$dir" config user.name "$name"
  git -C "$dir" config user.email "$email"
}

write_base_files() {
  local dir="$1"
  local repo="$2"
  mkdir -p "$dir/src" "$dir/assets"
  cat >"$dir/README.md" <<EOF
# ${repo}

Synthetic repository seeded for ZenDiff local testing.
EOF
  cat >"$dir/src/service.txt" <<'EOF'
line 01: header
line 02: config load
line 03: validate input
line 04: normalize path
line 05: compute hash
line 06: unchanged anchor target
line 07: prepare payload
line 08: check cache
line 09: dispatch call
line 10: record metric
line 11: finalize response
line 12: footer
EOF
  cat >"$dir/src/legacy.txt" <<'EOF'
old helper line 1
old helper line 2
EOF
  cat >"$dir/src/rename-me.txt" <<'EOF'
rename target line 1
rename target line 2
EOF
}

write_large_file() {
  local path="$1"
  local i
  : >"$path"
  for (( i = 1; i <= 5000; i++ )); do
    printf 'record_%05d = value_%05d // synthetic large file line\n' "$i" "$i" >>"$path"
  done
}

write_binary_file() {
  local path="$1"
  # 64-byte deterministic PNG header + synthetic bytes (no external binary fixture needed).
  printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x00IEND\xaeB`\x82' >"$path"
}

seed_repo_branches() {
  local repo="$1"
  local remote
  remote="$(repo_remote_url "$repo")"
  local workdir="$TMP_ROOT/repo-${repo}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] SEED git main branch on $remote (README.md, src/service.txt, src/legacy.txt, src/rename-me.txt)"
    log "[dry-run] SEED branch feat/file-shapes on $remote (edit, add, delete, rename, binary assets/logo.bin, large src/large-data.txt)"
    if [[ "$repo" == "$ANCHOR_REPO" ]]; then
      log "[dry-run] SEED branch $ANCHOR_BRANCH rev1 on $remote (if missing)"
    fi
    return 0
  fi

  mkdir -p "$workdir"
  if remote_has_branch "$remote" "main" "$PRIMARY_PAT"; then
    azdo_git "$PRIMARY_PAT" clone --quiet --branch main "$remote" "$workdir"
  else
    git -C "$workdir" init --quiet -b main
    configure_git_identity "$workdir" "ZenDiff Seed Primary" "seed-primary@example.invalid"
    write_base_files "$workdir" "$repo"
    git -C "$workdir" add -A
    git -C "$workdir" commit --quiet -m "seed: initial base files"
    git -C "$workdir" remote add origin "$remote"
    azdo_git "$PRIMARY_PAT" push --quiet -u origin main
    log "main branch seeded: $repo"
  fi

  if ! remote_has_branch "$remote" "feat/file-shapes" "$PRIMARY_PAT"; then
    configure_git_identity "$workdir" "ZenDiff Seed Primary" "seed-primary@example.invalid"
    git -C "$workdir" checkout --quiet -B feat/file-shapes main
    printf 'line 13: added on feature branch\n' >>"$workdir/src/service.txt"
    printf 'new file content\n' >"$workdir/src/added.txt"
    git -C "$workdir" rm --quiet src/legacy.txt
    git -C "$workdir" mv src/rename-me.txt src/renamed.txt
    write_binary_file "$workdir/assets/logo.bin"
    write_large_file "$workdir/src/large-data.txt"
    git -C "$workdir" add -A
    git -C "$workdir" commit --quiet -m "seed: edit, add, delete, rename, binary, and large files"
    azdo_git "$PRIMARY_PAT" push --quiet -u origin feat/file-shapes
    log "branch seeded: $repo feat/file-shapes"
  else
    log "branch exists: $repo feat/file-shapes"
  fi
}

commit_anchor_revision() {
  local workdir="$1"
  local remote="$2"
  local marker="$3"
  local message="$4"
  local writer_fn="$5"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] ANCHOR $remote $ANCHOR_BRANCH [$marker]: $message"
    return 0
  fi

  if git -C "$workdir" log --format='%s' "origin/${ANCHOR_BRANCH}" 2>/dev/null | grep -Fq "[$marker]"; then
    log "anchoring revision already present: $marker"
    return 0
  fi

  "$writer_fn" "$workdir"
  git -C "$workdir" add -A
  git -C "$workdir" commit --quiet -m "$message [$marker]"
  azdo_git "$PRIMARY_PAT" push --quiet origin "$ANCHOR_BRANCH"
  log "pushed anchoring revision: $marker"
}

write_anchor_rev1() {
  local dir="$1"
  cat >"$dir/src/service.txt" <<'EOF'
line 01: header
line 02: unchanged anchor target
line 03: insert point marker
line 04: normalize path
line 05: compute hash
line 06: shifted anchor target
line 07: prepare payload
line 08: check cache
line 09: delete me in rev2
line 10: record metric
line 11: multi-revision edit target
line 12: footer
EOF
}

write_anchor_rev2() {
  local dir="$1"
  cat >"$dir/src/service.txt" <<'EOF'
line 01: header
line 02: unchanged anchor target
line 03: insert point marker
inserted rev2 line A
inserted rev2 line B
line 04: normalize path
line 05: compute hash
line 06: shifted anchor target
line 07: prepare payload
line 08: check cache
line 10: record metric
line 11: multi-revision edit target
line 12: footer
EOF
}

write_anchor_rev3() {
  local dir="$1"
  cat >"$dir/src/service.txt" <<'EOF'
line 01: header
line 02: unchanged anchor target
line 03: insert point marker
inserted rev2 line A
inserted rev2 line B
inserted rev3 line C
line 04: normalize path
line 05: compute hash
line 06: shifted anchor target
line 07: prepare payload
line 08: check cache
line 10: record metric
line 11: multi-revision edit target (edited in rev3)
line 12: footer
EOF
}

ensure_feature_branch() {
  local repo="$1"
  local branch="$2"
  local pat="$3"
  local index="$4"
  local remote
  remote="$(repo_remote_url "$repo")"
  local workdir="$TMP_ROOT/repo-${repo}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] BRANCH $repo $branch (from main, synthetic edit #$index)"
    return 0
  fi

  if remote_has_branch "$remote" "$branch" "$pat"; then
    return 0
  fi

  configure_git_identity "$workdir" "ZenDiff Seed User" "seed-user@example.invalid"
  git -C "$workdir" checkout --quiet -B "$branch" main
  printf 'synthetic change #%d on %s\n' "$index" "$branch" >>"$workdir/src/service.txt"
  git -C "$workdir" add src/service.txt
  git -C "$workdir" commit --quiet -m "seed: synthetic change for ${branch}"
  azdo_git "$pat" push --quiet -u origin "$branch"
}

find_existing_pr_id() {
  local repo="$1"
  local source_branch="$2"
  local target_branch="$3"
  local base
  base="$(project_api_base)"
  local src_ref="refs/heads/${source_branch}"
  local tgt_ref="refs/heads/${target_branch}"
  local url
  url="${base}/git/repositories/${repo}/pullrequests?searchCriteria.status=all&searchCriteria.sourceRefName=$(urlencode "$src_ref")&searchCriteria.targetRefName=$(urlencode "$tgt_ref")&api-version=${API_VERSION}"

  if (( DRY_RUN == 1 )); then
    printf '\n'
    return 0
  fi

  local res
  res="$(azdo_request GET "$url" "$PRIMARY_PAT")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" ]]; then
    die "failed querying PRs for ${repo}/${source_branch} (HTTP $RESP_STATUS)"
  fi
  jq -r '.value[0].pullRequestId // empty' <<<"$RESP_BODY"
}

ensure_pr() {
  local repo="$1"
  local source_branch="$2"
  local target_branch="$3"
  local title="$4"
  local description="$5"
  local is_draft="$6"
  local pat="$7"

  local base
  base="$(project_api_base)"
  local url="${base}/git/repositories/${repo}/pullrequests?api-version=${API_VERSION}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] ENSURE PR $repo $source_branch -> $target_branch draft=$is_draft title=\"$title\""
    LAST_PR_ID="0"
    return 0
  fi

  local existing
  existing="$(find_existing_pr_id "$repo" "$source_branch" "$target_branch")"
  if [[ -n "$existing" ]]; then
    LAST_PR_ID="$existing"
    return 0
  fi

  local payload
  payload="$(jq -nc \
    --arg src "refs/heads/${source_branch}" \
    --arg tgt "refs/heads/${target_branch}" \
    --arg title "$title" \
    --arg desc "$description" \
    --argjson draft "$is_draft" \
    '{sourceRefName: $src, targetRefName: $tgt, title: $title, description: $desc, isDraft: $draft}')"

  local res
  res="$(azdo_request POST "$url" "$pat" "$payload")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" && "$RESP_STATUS" != "201" ]]; then
    die "failed creating PR $repo/$source_branch (HTTP $RESP_STATUS)"
  fi
  LAST_PR_ID="$(jq -r '.pullRequestId' <<<"$RESP_BODY")"
}

ensure_thread() {
  local repo="$1"
  local pr_id="$2"
  local marker="$3"
  local file_path="$4"
  local start_line="$5"
  local end_line="$6"
  local status="$7"
  local body="$8"

  local base
  base="$(project_api_base)"
  local url="${base}/git/repositories/${repo}/pullRequests/${pr_id}/threads?api-version=${API_VERSION}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] ENSURE THREAD $repo PR#$pr_id [$marker] $file_path:${start_line}-${end_line} status=$status"
    return 0
  fi

  local res
  res="$(azdo_request GET "$url" "$PRIMARY_PAT")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" ]]; then
    die "failed listing threads on $repo PR#$pr_id (HTTP $RESP_STATUS)"
  fi

  local existing_id
  local existing_status
  existing_id="$(jq -r --arg m "$marker" '.value[] | select((.comments[0].content // "") | contains($m)) | .id' <<<"$RESP_BODY" | head -n 1)"
  if [[ -n "$existing_id" ]]; then
    existing_status="$(jq -r --argjson id "$existing_id" '.value[] | select(.id == $id) | .status // ""' <<<"$RESP_BODY")"
    if [[ "$existing_status" != "$status" ]]; then
      local patch_payload
      patch_payload="$(jq -nc --arg s "$status" '{status: $s}')"
      azdo_request PATCH "${base}/git/repositories/${repo}/pullRequests/${pr_id}/threads/${existing_id}?api-version=${API_VERSION}" "$PRIMARY_PAT" "$patch_payload" >/dev/null
      log "updated thread #$existing_id status -> $status"
    fi
    return 0
  fi

  local payload
  payload="$(jq -nc \
    --arg content "${body} [${marker}]" \
    --arg path "$file_path" \
    --argjson start "$start_line" \
    --argjson end "$end_line" \
    --arg status "$status" \
    '{
      status: $status,
      comments: [{parentCommentId: 0, commentType: "text", content: $content}],
      threadContext: {
        filePath: $path,
        rightFileStart: {line: $start, offset: 1},
        rightFileEnd: {line: $end, offset: 1}
      }
    }')"

  res="$(azdo_request POST "$url" "$PRIMARY_PAT" "$payload")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" && "$RESP_STATUS" != "201" ]]; then
    die "failed creating thread [$marker] on $repo PR#$pr_id (HTTP $RESP_STATUS)"
  fi
  log "created thread [$marker] on $repo PR#$pr_id"
}

ensure_vote() {
  local repo="$1"
  local pr_id="$2"
  local reviewer_id="$3"
  local vote="$4"
  local pat="$5"
  local label="$6"

  local base
  base="$(project_api_base)"
  local url="${base}/git/repositories/${repo}/pullRequests/${pr_id}/reviewers/${reviewer_id}?api-version=${API_VERSION}"

  if (( DRY_RUN == 1 )); then
    log "[dry-run] ENSURE VOTE $repo PR#$pr_id ($label) vote=$vote"
    return 0
  fi

  local list_res
  list_res="$(azdo_request GET "${base}/git/repositories/${repo}/pullRequests/${pr_id}/reviewers?api-version=${API_VERSION}" "$pat")"
  split_status "$list_res"
  if [[ "$RESP_STATUS" == "200" ]]; then
    local current
    current="$(jq -r --arg id "$reviewer_id" '.value[] | select(.id == $id) | .vote // ""' <<<"$RESP_BODY" | head -n 1)"
    if [[ "$current" == "$vote" ]]; then
      return 0
    fi
  fi

  local payload
  payload="$(jq -nc --argjson v "$vote" '{vote: $v}')"
  local res
  res="$(azdo_request PUT "$url" "$pat" "$payload")"
  split_status "$res"
  if [[ "$RESP_STATUS" != "200" && "$RESP_STATUS" != "201" ]]; then
    die "failed setting vote $vote on $repo PR#$pr_id (HTTP $RESP_STATUS)"
  fi
  log "set vote ($label) $vote on $repo PR#$pr_id"
}

seed_anchoring_pr() {
  local remote
  remote="$(repo_remote_url "$ANCHOR_REPO")"
  local workdir="$TMP_ROOT/repo-${ANCHOR_REPO}"

  if (( DRY_RUN == 0 )); then
    if ! remote_has_branch "$remote" "$ANCHOR_BRANCH" "$PRIMARY_PAT"; then
      configure_git_identity "$workdir" "ZenDiff Seed Primary" "seed-primary@example.invalid"
      git -C "$workdir" checkout --quiet -B "$ANCHOR_BRANCH" main
      write_anchor_rev1 "$workdir"
      git -C "$workdir" add src/service.txt
      git -C "$workdir" commit --quiet -m "seed: anchoring baseline [zd-rev1]"
      azdo_git "$PRIMARY_PAT" push --quiet -u origin "$ANCHOR_BRANCH"
    else
      azdo_git "$PRIMARY_PAT" fetch --quiet origin "$ANCHOR_BRANCH"
      git -C "$workdir" checkout --quiet -B "$ANCHOR_BRANCH" "origin/${ANCHOR_BRANCH}"
    fi
  else
    commit_anchor_revision "$workdir" "$remote" "zd-rev1" "seed: anchoring baseline" write_anchor_rev1
  fi

  local pr_id
  ensure_pr "$ANCHOR_REPO" "$ANCHOR_BRANCH" "main" \
    "feat: anchoring spike (multi-revision)" \
    "Synthetic PR exercising unchanged, shifted, deleted, and multi-revision comment anchors." \
    false "$PRIMARY_PAT"
  pr_id="$LAST_PR_ID"

  ensure_thread "$ANCHOR_REPO" "$pr_id" "zd-anchor-unchanged" "/src/service.txt" 2 2 "active" \
    "Unchanged anchor: stays on line 2 across revisions."
  ensure_thread "$ANCHOR_REPO" "$pr_id" "zd-anchor-shifted" "/src/service.txt" 6 6 "fixed" \
    "Shifted anchor: lines inserted above move this anchor down."
  ensure_thread "$ANCHOR_REPO" "$pr_id" "zd-anchor-deleted" "/src/service.txt" 9 9 "wontFix" \
    "Deleted anchor: target line removed in revision 2."
  ensure_thread "$ANCHOR_REPO" "$pr_id" "zd-anchor-multirev" "/src/service.txt" 11 11 "pending" \
    "Multi-revision anchor: shifted in revision 2, edited in revision 3 and flagged outdated."

  commit_anchor_revision "$workdir" "$remote" "zd-rev2" "seed: insert lines after line 3 and delete line 9" write_anchor_rev2
  commit_anchor_revision "$workdir" "$remote" "zd-rev3" "seed: insert line after line 3 and edit line 11" write_anchor_rev3

  ensure_vote "$ANCHOR_REPO" "$pr_id" "$PRIMARY_ID" 5 "$PRIMARY_PAT" "primary"
  if [[ -n "$SECONDARY_ID" ]]; then
    ensure_vote "$ANCHOR_REPO" "$pr_id" "$SECONDARY_ID" -5 "${SECONDARY_PAT:-$PRIMARY_PAT}" "secondary"
  fi
}

seed_bulk_prs() {
  local titles=(
    "refactor: tighten cache eviction"
    "fix: guard empty diff response"
    "feat: add fuzzy filter shortcut"
    "chore: update icon sprites"
    "docs: clarify PAT scopes"
    "perf: avoid redundant line split"
    "fix: handle renamed binary file"
    "feat: keyboard thread navigation"
  )
  local votes=(10 5 0 -5 -10)
  local i=1

  # PR #1 is the anchoring PR; PR #2 showcases file shapes on zd-alpha.
  local shapes_pr
  ensure_pr "zd-alpha" "feat/file-shapes" "main" \
    "feat: file shape showcase (add/delete/rename/binary/large)" \
    "Exercises FR-9a edge cases in the changed-files list and Monaco diff viewer." \
    false "$PRIMARY_PAT"
  shapes_pr="$LAST_PR_ID"
  ensure_vote "zd-alpha" "$shapes_pr" "$PRIMARY_ID" 10 "$PRIMARY_PAT" "primary"
  if [[ -n "$SECONDARY_ID" ]]; then
    ensure_vote "zd-alpha" "$shapes_pr" "$SECONDARY_ID" -10 "${SECONDARY_PAT:-$PRIMARY_PAT}" "secondary"
  fi

  local created=2
  while (( created < PR_COUNT )); do
    local repo="${REPOS[$((i % ${#REPOS[@]}))]}"
    local title="${titles[$((i % ${#titles[@]}))]} (#${i})"
    local branch
    printf -v branch 'feat/seed-%02d' "$i"
    local is_draft="false"
    if (( i % 5 == 0 )); then
      is_draft="true"
    fi

    local author_pat="$PRIMARY_PAT"
    local voter_pat="$PRIMARY_PAT"
    local voter_id="$PRIMARY_ID"
    local voter_label="primary"
    if [[ -n "$SECONDARY_PAT" && $((i % 2)) -eq 0 ]]; then
      author_pat="$SECONDARY_PAT"
    elif [[ -n "$SECONDARY_PAT" && -n "$SECONDARY_ID" ]]; then
      voter_pat="$SECONDARY_PAT"
      voter_id="$SECONDARY_ID"
      voter_label="secondary"
    fi

    ensure_feature_branch "$repo" "$branch" "$author_pat" "$i"
    local pr_id
    ensure_pr "$repo" "$branch" "main" "$title" \
      "Synthetic PR ${i} generated by seed-azure-devops.sh." "$is_draft" "$author_pat"
    pr_id="$LAST_PR_ID"

    if (( i % 3 == 0 )); then
      local vote="${votes[$((i % ${#votes[@]}))]}"
      ensure_vote "$repo" "$pr_id" "$voter_id" "$vote" "$voter_pat" "$voter_label"
    fi

    i=$((i + 1))
    created=$((created + 1))
  done
}

main() {
  parse_args "$@"
  check_inputs
  TMP_ROOT="$(mktemp -d)"
  trap cleanup EXIT

  log "ZenDiff Azure DevOps seed (dry_run=${DRY_RUN}, pr_count=${PR_COUNT}, project=${PROJECT})"

  resolve_connection_user_id "$PRIMARY_PAT" "primary"
  PRIMARY_ID="$LAST_USER_ID"
  if [[ -n "$SECONDARY_PAT" ]]; then
    resolve_connection_user_id "$SECONDARY_PAT" "secondary"
    SECONDARY_ID="$LAST_USER_ID"
  elif (( DRY_RUN == 1 )); then
    log "[dry-run] (AZDO_SECONDARY_PAT unset; skipping secondary-account calls)"
  fi

  local repo
  for repo in "${REPOS[@]}"; do
    ensure_repo "$repo"
    seed_repo_branches "$repo"
  done

  seed_anchoring_pr
  seed_bulk_prs

  log "seed complete."
}

main "$@"
