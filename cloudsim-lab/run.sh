#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
commit="302707c0eb1948309a1c06a8b9bf6fa4c3f54146"
work_dir="${TMPDIR:-/tmp}/cloudsimplus-examples-$commit"
source_file="$work_dir/src/main/java/org/cloudsimplus/examples/BasicFirstExample.java"
repo_url="https://github.com/cloudsimplus/cloudsimplus-examples.git"

if [[ ! -d "$work_dir/.git" ]]; then
    if [[ -e "$work_dir" ]]; then
        printf 'Refusing to overwrite existing path: %s\n' "$work_dir" >&2
        exit 1
    fi
    git init "$work_dir"
    git -C "$work_dir" remote add origin "$repo_url"
    git -C "$work_dir" fetch --depth 1 origin "$commit"
    git -C "$work_dir" checkout --detach FETCH_HEAD
fi

if [[ "$(git -C "$work_dir" rev-parse HEAD)" != "$commit" ]]; then
    printf 'Expected CloudSim source revision %s in %s\n' "$commit" "$work_dir" >&2
    exit 1
fi

if ! grep -Fq 'cloudsim.spaceShared' "$source_file" ||
    ! grep -Fq 'cloudsim.vms' "$source_file" ||
    ! grep -Fq 'cloudsim.cloudlets' "$source_file"; then
    if [[ -n "$(git -C "$work_dir" status --porcelain)" ]]; then
        printf 'Refusing to patch a modified CloudSim checkout: %s\n' "$work_dir" >&2
        exit 1
    fi
    patch -d "$work_dir" -p1 < "$script_dir/BasicFirstExample.patch"
fi

cd "$work_dir"
mvn -q -DskipTests package

jar_path="$(find target -maxdepth 1 -name 'cloudsimplus-examples-*-with-dependencies.jar' -print -quit)"
if [[ -z "$jar_path" ]]; then
    echo 'CloudSim Plus executable JAR was not created.' >&2
    exit 1
fi

main_class="org.cloudsimplus.examples.BasicFirstExample"
run_case() {
    local title="$1"
    shift
    printf '\n===== %s =====\n' "$title"
    java "$@" -cp "$jar_path" "$main_class"
}

run_case '0. Baseline: 2 VMs, 4 Cloudlets, TimeShared'
run_case '1. Double VMs: 4 VMs, 4 Cloudlets, TimeShared' -Dcloudsim.vms=4
run_case '2. Double Cloudlets: 2 VMs, 8 Cloudlets, TimeShared' -Dcloudsim.cloudlets=8
run_case '3. SpaceShared: 2 VMs, 8 Cloudlets, SpaceShared' \
    -Dcloudsim.cloudlets=8 -Dcloudsim.spaceShared=true
