#!/usr/bin/env bash
# Option B "one-touch delivery" without branch protection (GitHub Free, private repo).
# Called by .github/workflows/automerge.yml after a successful CI run, with:
#   REPO=owner/name  SHA=<CI head sha>  BRANCH=<CI head branch>  GH_TOKEN=<GitHub App token: merge, PR create/edit>
#   GH_READ_TOKEN=<optional read-only GITHUB_TOKEN for check-runs / commit statuses, which the App lacks>
#
# 1. Open PRs into `staging` whose head is SHA are merged through the API, but only when EVERY check run
#    and commit status on SHA is green. Dependabot PRs whose move is major or 0.x -> 0.y are left for a human:
#    from "from X to Y" in the title, or, for a group title (no "from X to Y"), from the version table of the PR
#    body; a group title without "with N update(s)" or anything unreadable is left for a human too. The merge is made with
#    the GitHub App token, so it is a normal push to staging: ci.yml, security.yml and codeql.yml run on it by
#    themselves (no workflow_dispatch any more; tests/automerge-script.spec.ts).
# 2. After a merge into staging (or green CI on a staging push), make sure a "staging -> main" release PR exists. Merging it is the
#    owner's one click (GO); nothing here ever merges into main. Its body carries release notes grouped from the
#    conventional-commit subjects in main...staging, refreshed whenever staging moves.
set -euo pipefail

read_gh() {  # reads of check-runs / commit statuses: the App has neither permission, so use the read token if given
  GH_TOKEN="${GH_READ_TOKEN:-$GH_TOKEN}" gh "$@"
}

all_green() {
  local sha=$1 bad state total
  # check runs (all workflows/jobs): completed and success/skipped/neutral
  bad=$(read_gh api "repos/$REPO/commits/$sha/check-runs?per_page=100" --paginate \
    --jq '.check_runs[] | select(.status != "completed" or (.conclusion | IN("success","skipped","neutral") | not)) | .name')
  if [[ -n "$bad" ]]; then
    echo "not green on ${sha:0:7}: ${bad//$'\n'/, }"
    return 1
  fi
  # commit statuses (e.g. app-gate posted by infra): success, or none at all
  read -r state total < <(read_gh api "repos/$REPO/commits/$sha/status" --jq '"\(.state) \(.total_count)"')
  if [[ "$total" != "0" && "$state" != "success" ]]; then
    echo "commit status on ${sha:0:7} is $state"
    return 1
  fi
}

FROM_TO='from[[:space:]]+v?([0-9][^[:space:]]*)[[:space:]]+to[[:space:]]+v?([0-9][^[:space:]]*)'

is_major_bump() {  # "bump foo from 1.2.3 to 2.0.0" -> major; "from 0.56.0 to 0.58.0" too (0.x rule, Chat 1 2026-12-30)
  local title=$1
  [[ $title =~ $FROM_TO ]] || return 1
  version_is_major "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
}

version_is_major() {  # FROM TO -> 0 when the move needs a human: major, 0.x -> 0.y, or not readable
  local from=${1#v} to=${2#v} f1 f2 t1 t2
  [[ $from =~ ^([0-9]+)(\.([0-9]+))? ]] || return 0
  f1=${BASH_REMATCH[1]} f2=${BASH_REMATCH[3]}
  [[ $to =~ ^([0-9]+)(\.([0-9]+))? ]] || return 0
  t1=${BASH_REMATCH[1]} t2=${BASH_REMATCH[3]}
  [[ "$f1" != "$t1" ]] && return 0
  # 0.x: the minor number is the breaking one (OpenTelemetry contrib 0.67 -> 0.68); 0.67b1 -> 0.67b2 is not
  [[ "$f1" == 0 && ( -z "$f2" || -z "$t2" || "$f2" != "$t2" ) ]] && return 0
  return 1
}

group_needs_review() {  # NUMBER TITLE -> 0 (leave for a human) unless every move in the PR body reads as non-major
  # A Dependabot title without "from X to Y" (a group: "bump the python-deps group with 3 updates") says nothing
  # about the versions, so the table in the PR body is read. Fail closed: a title without "with N update(s)", a
  # body that cannot be read, no table, a row count that differs from N (a row the table pattern does not read is
  # missing from the count), or any major move keeps the PR for review.
  local number=$1 title=$2 body line name from to re expected
  local -A seen=()
  if [[ ! $title =~ with[[:space:]]+([0-9]+)[[:space:]]+updates?([^[:alnum:]]|$) ]]; then
    echo "#$number: title names no update count"
    return 0
  fi
  expected=${BASH_REMATCH[1]}
  body=$(gh pr view "$number" -R "$REPO" --json body --jq .body) || {
    echo "#$number: PR body not read"
    return 0
  }
  re='^\|[[:space:]]*\[?([^]|]+)\]?(\([^)]*\))?[[:space:]]*\|[[:space:]]*`([^`]+)`[[:space:]]*\|[[:space:]]*`([^`]+)`[[:space:]]*\|[[:space:]]*$'
  while IFS= read -r line; do
    line=${line%$'\r'}
    [[ $line =~ $re ]] || continue
    name=${BASH_REMATCH[1]%"${BASH_REMATCH[1]##*[![:space:]]}"} from=${BASH_REMATCH[3]} to=${BASH_REMATCH[4]}
    if version_is_major "$from" "$to"; then
      echo "#$number: $name $from -> $to needs review"
      return 0
    fi
    seen[$name]=1
  done <<< "$body"
  if [[ ${#seen[@]} == 0 ]]; then
    echo "#$number: no version table in the PR body"
    return 0
  fi
  if [[ "$expected" != "${#seen[@]}" ]]; then
    echo "#$number: title names $expected updates, body lists ${#seen[@]}"
    return 0
  fi
  return 1
}

release_notes() {  # changelog section from the conventional-commit subjects in main...staging (merge commits skipped)
  local subjects line feat="" fix="" other=""
  subjects=$(gh api "repos/$REPO/compare/main...staging" --jq '.commits[].commit.message | split("\n")[0]') || {
    echo "_Release notes unavailable (compare API failed)._"
    return 0
  }
  while IFS= read -r line; do
    [[ -z "$line" || "$line" == "Merge "* ]] && continue
    if [[ $line =~ ^feat(\(.*\))?!?: ]]; then
      feat+="- $line"$'\n'
    elif [[ $line =~ ^fix(\(.*\))?!?: ]]; then
      fix+="- $line"$'\n'
    else
      other+="- $line"$'\n'
    fi
  done <<< "$subjects"
  echo "## Changes (main...staging)"
  [[ -n "$feat" ]] && printf '\n### Features\n%s' "$feat"
  [[ -n "$fix" ]] && printf '\n### Fixes\n%s' "$fix"
  [[ -n "$other" ]] && printf '\n### Other\n%s' "$other"
  [[ -n "$feat$fix$other" ]] || echo "_No commits besides merges._"
}

ensure_release_pr() {
  local number body
  body="New changes on staging. Merge after the owner's GO, once this PR's checks (CI on staging) are green and VM staging is verified; prod auto-deploys main."$'\n\n'"$(release_notes)"
  number=$(gh pr list -R "$REPO" --base main --head staging --state open --json number --jq '.[].number')
  if [[ -z "$number" ]]; then
    gh pr create -R "$REPO" --base main --head staging --title "Release: staging → main" --body "$body" \
      || echo "::warning::release PR not opened (repo setting 'Allow GitHub Actions to create and approve pull requests' is off?): open staging → main by hand"
  else
    # staging moved on: refresh the changelog section of the open release PR
    gh pr edit "$number" -R "$REPO" --body "$body" || echo "::warning::release notes of #$number not refreshed"
    echo "release PR staging → main already open (#$number), notes refreshed"
  fi
}

main() {
  : "${REPO:?}" "${SHA:?}" "${BRANCH:?}"
  merged=0
  while IFS=$'\t' read -r number author title; do
    [[ -z "$number" ]] && continue
    if [[ "$author" == "app/dependabot" ]]; then
      if [[ $title =~ $FROM_TO ]]; then
        if is_major_bump "$title"; then
          echo "#$number: dependabot major bump, left for review"
          continue
        fi
      elif group_needs_review "$number" "$title"; then
        echo "#$number: dependabot PR without one version pair in its title, left for review"
        continue
      fi
    fi
    if all_green "$SHA"; then
      # sha= makes GitHub refuse the merge if the PR head moved after the checks ran
      gh api -X PUT "repos/$REPO/pulls/$number/merge" -f merge_method=merge -f sha="$SHA" --jq .message
      merged=1
    fi
  done < <(gh pr list -R "$REPO" --base staging --state open --json number,headRefOid,isDraft,author,title \
    --jq ".[] | select(.headRefOid == \"$SHA\" and (.isDraft | not)) | [.number, .author.login, .title] | @tsv")

  if [[ $merged == 1 ]]; then
    # The App-token merge is a normal push to staging: ci.yml, security.yml and codeql.yml start by themselves.
    ensure_release_pr
  elif [[ "$BRANCH" == "staging" ]] && all_green "$SHA"; then
    ensure_release_pr
  fi
}

# sourced by tests -> only the functions; executed -> run
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
