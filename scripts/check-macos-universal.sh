#!/usr/bin/env bash
set -eu

architectures=$(lipo -archs "$1")
for required in x86_64 arm64; do
  if [[ " $architectures " != *" $required "* ]]; then
    echo "Missing $required in $1 (found $architectures)" >&2
    exit 1
  fi
done
