#!/usr/bin/env bash
# Provisions AWS resources for "Janki Ghat Seva" in Mumbai (ap-south-1).
#
#   1. Verifies CLI access (sts get-caller-identity).
#   2. Creates DynamoDB table JankiGhatBookings (PAY_PER_REQUEST) with GSI ArrivalDateIndex
#      (arrivalDate HASH + arrivalSlot RANGE, projection ALL) and waits until ACTIVE.
#   3. Creates least-privilege IAM user janki-ghat-seva-app-user (inline policy limited to the
#      table and its indexes), creates one access key, and creates the Amplify SSR service role
#      JankiGhatSevaAmplifySSRRole with the same DynamoDB policy.
#   4. Writes APP_AWS_* credentials, AWS_REGION, DYNAMODB_TABLE_NAME and USE_LOCAL_DB=false
#      into .env.local. Other keys in that file are preserved.
#
# The global AWS CLI default region is never changed: every call passes --region explicitly.
# The secret access key is never printed. Re-running is safe.
#
# Usage: bash scripts/setup-aws.sh
set -euo pipefail

REGION="ap-south-1"
TABLE_NAME="JankiGhatBookings"
APP_USER="janki-ghat-seva-app-user"
AMPLIFY_ROLE="JankiGhatSevaAmplifySSRRole"
POLICY_NAME="JankiGhatBookingsDynamoAccess"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$PROJECT_ROOT/.env.local"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

step() { printf '\n==> %s\n' "$1"; }
ok()   { printf '    [ok] %s\n' "$1"; }
warn() { printf '    [warn] %s\n' "$1"; }

# Every AWS call goes through here so --region is always explicit.
aws_r() { aws "$@" --region "$REGION"; }

get_env() {
  [ -f "$ENV_FILE" ] || return 0
  grep -E "^[[:space:]]*$1[[:space:]]*=" "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '[:space:]' || true
}

set_env() {
  local key="$1" value="$2"
  touch "$ENV_FILE"
  if grep -qE "^[[:space:]]*${key}[[:space:]]*=" "$ENV_FILE"; then
    awk -v k="$key" -v v="$value" '
      { line = $0; sub(/^[[:space:]]+/, "", line); split(line, parts, "="); if (parts[1] == k) { print k "=" v; next } print }
    ' "$ENV_FILE" > "$TMP_DIR/env.tmp" && mv "$TMP_DIR/env.tmp" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}

dynamo_policy() {
  cat <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "JankiGhatBookingsAccess",
      "Effect": "Allow",
      "Action": ["dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:Query", "dynamodb:Scan"],
      "Resource": [
        "arn:aws:dynamodb:${REGION}:${ACCOUNT_ID}:table/${TABLE_NAME}",
        "arn:aws:dynamodb:${REGION}:${ACCOUNT_ID}:table/${TABLE_NAME}/index/*"
      ]
    }
  ]
}
EOF
}

# ------------------------------------------------------------------ 1. CLI access
step "1/5 Verify AWS CLI access (admin profile)"
ACCOUNT_ID="$(aws_r sts get-caller-identity --query Account --output text)"
CALLER_ARN="$(aws_r sts get-caller-identity --query Arn --output text)"
ok "Account ${ACCOUNT_ID} | caller ${CALLER_ARN}"

# ------------------------------------------------------------------ 2. DynamoDB
step "2/5 DynamoDB table '${TABLE_NAME}' in ${REGION}"
EXISTING_TABLES="$(aws_r dynamodb list-tables --query 'TableNames' --output text)"
if [[ " ${EXISTING_TABLES} " == *" ${TABLE_NAME} "* ]]; then
  ok "Table already exists - reusing it."
else
  cat > "$TMP_DIR/gsi.json" <<'EOF'
[
  {
    "IndexName": "ArrivalDateIndex",
    "KeySchema": [
      {"AttributeName": "arrivalDate", "KeyType": "HASH"},
      {"AttributeName": "arrivalSlot", "KeyType": "RANGE"}
    ],
    "Projection": {"ProjectionType": "ALL"}
  }
]
EOF
  aws_r dynamodb create-table \
    --table-name "$TABLE_NAME" \
    --billing-mode PAY_PER_REQUEST \
    --attribute-definitions AttributeName=bookingId,AttributeType=S AttributeName=arrivalDate,AttributeType=S AttributeName=arrivalSlot,AttributeType=S \
    --key-schema AttributeName=bookingId,KeyType=HASH \
    --global-secondary-indexes "file://$TMP_DIR/gsi.json" \
    --output json > /dev/null
  ok "CreateTable submitted."
fi

aws_r dynamodb wait table-exists --table-name "$TABLE_NAME"
ok "Table is ACTIVE."

GSI_STATUS=""
for _ in $(seq 1 60); do
  GSI_STATUS="$(aws_r dynamodb describe-table --table-name "$TABLE_NAME" \
    --query "Table.GlobalSecondaryIndexes[?IndexName=='ArrivalDateIndex'].IndexStatus | [0]" --output text)"
  [ "$GSI_STATUS" = "ACTIVE" ] && break
  sleep 10
done
if [ "$GSI_STATUS" != "ACTIVE" ]; then
  echo "GSI ArrivalDateIndex is not ACTIVE yet (status: ${GSI_STATUS}). Re-run this script in a minute." >&2
  exit 1
fi
ok "GSI ArrivalDateIndex is ACTIVE."
TABLE_ARN="$(aws_r dynamodb describe-table --table-name "$TABLE_NAME" --query Table.TableArn --output text)"

# ------------------------------------------------------------------ 3. IAM
step "3/5 Least-privilege IAM user '${APP_USER}' (IAM is global; --region passed for consistency)"
dynamo_policy > "$TMP_DIR/app-policy.json"

if aws_r iam get-user --user-name "$APP_USER" > /dev/null 2>&1; then
  ok "User exists - reusing it."
else
  aws_r iam create-user --user-name "$APP_USER" --tags Key=project,Value=janki-ghat-seva > /dev/null
  sleep 5
  ok "User created."
fi

aws_r iam put-user-policy --user-name "$APP_USER" --policy-name "$POLICY_NAME" \
  --policy-document "file://$TMP_DIR/app-policy.json"
ok "Inline policy '${POLICY_NAME}' applied (table + indexes only)."

KEY_IDS="$(aws_r iam list-access-keys --user-name "$APP_USER" --query 'AccessKeyMetadata[].AccessKeyId' --output text)"
LOCAL_KEY_ID="$(get_env APP_AWS_ACCESS_KEY_ID)"

if [ -n "$LOCAL_KEY_ID" ] && [[ " ${KEY_IDS} " == *" ${LOCAL_KEY_ID} "* ]]; then
  ok "Access key ending in ...${LOCAL_KEY_ID: -4} already saved in .env.local - keeping it."
elif [ -z "$KEY_IDS" ]; then
  read -r NEW_KEY_ID NEW_SECRET <<< "$(aws_r iam create-access-key --user-name "$APP_USER" \
    --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text)"
  set_env APP_AWS_ACCESS_KEY_ID "$NEW_KEY_ID"
  set_env APP_AWS_SECRET_ACCESS_KEY "$NEW_SECRET"
  NEW_SECRET=""
  ok "New access key created and saved to .env.local (secret not printed)."
else
  warn "The app user already has an access key but its secret is not saved locally."
  warn "Delete one: aws iam delete-access-key --user-name ${APP_USER} --access-key-id <ID> --region ${REGION}"
  warn "Then re-run this script to create a fresh key."
fi

# Amplify Hosting SSR service role (trust: amplify.amazonaws.com)
cat > "$TMP_DIR/amplify-trust.json" <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {"Effect": "Allow", "Principal": {"Service": "amplify.amazonaws.com"}, "Action": "sts:AssumeRole"}
  ]
}
EOF
if aws_r iam get-role --role-name "$AMPLIFY_ROLE" > /dev/null 2>&1; then
  ok "Amplify SSR role exists - refreshing its policy."
else
  aws_r iam create-role --role-name "$AMPLIFY_ROLE" \
    --assume-role-policy-document "file://$TMP_DIR/amplify-trust.json" \
    --description "Janki Ghat Seva - Amplify Hosting SSR compute role (DynamoDB bookings access)" > /dev/null
  sleep 5
  ok "Amplify SSR role created."
fi
aws_r iam put-role-policy --role-name "$AMPLIFY_ROLE" --policy-name "$POLICY_NAME" \
  --policy-document "file://$TMP_DIR/app-policy.json"
AMPLIFY_ROLE_ARN="$(aws_r iam get-role --role-name "$AMPLIFY_ROLE" --query Role.Arn --output text)"
ok "Amplify role policy applied."

# ------------------------------------------------------------------ 4. .env.local
step "4/5 Updating .env.local"
touch "$ENV_FILE"
set_env AWS_REGION "$REGION"
set_env DYNAMODB_TABLE_NAME "$TABLE_NAME"
set_env USE_LOCAL_DB "false"
ok "AWS_REGION=${REGION}, DYNAMODB_TABLE_NAME=${TABLE_NAME}, USE_LOCAL_DB=false"

# ------------------------------------------------------------------ 5. Verify
step "5/5 Verification"
BILLING="$(aws_r dynamodb describe-table --table-name "$TABLE_NAME" \
  --query 'Table.BillingModeSummary.BillingMode' --output text)"
STATUS="$(aws_r dynamodb describe-table --table-name "$TABLE_NAME" --query 'Table.TableStatus' --output text)"
ok "describe-table: status=${STATUS}, billing=${BILLING}"

printf '\nDone.\n'
printf '  Account          : %s\n' "$ACCOUNT_ID"
printf '  Region           : %s (global CLI default untouched)\n' "$REGION"
printf '  Table ARN        : %s\n' "$TABLE_ARN"
printf '  App IAM user     : %s\n' "$APP_USER"
printf '  Amplify role ARN : %s\n' "$AMPLIFY_ROLE_ARN"
printf '  Credentials      : APP_AWS_* written to .env.local\n'
