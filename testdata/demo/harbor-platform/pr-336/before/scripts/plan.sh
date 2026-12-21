#!/usr/bin/env bash
set -euo pipefail

: "${ENVIRONMENT:?set ENVIRONMENT}"

terraform -chdir="envs/${ENVIRONMENT}" init -input=false
terraform -chdir="envs/${ENVIRONMENT}" plan -input=false -out=plan.tfplan
