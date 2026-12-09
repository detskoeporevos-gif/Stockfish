#!/usr/bin/env bash
# Make a key for the release build of LiAnalysis.
#
# The key is a secret: it never goes into the repository. The script makes
# it from the secrets of the repository, or makes a new one when they are
# absent — a new key is useless for the published application, so it is
# marked as such.
set -euo pipefail
cd "$(dirname "$0")/.."

target=${1:-android/keystore.properties}
if [ -f "$target" ]; then
  echo "Ключ уже есть: $target"
  exit 0
fi

if [ -n "${LIANALYSIS_KEYSTORE_BASE64:-}" ]; then
  mkdir -p android
  printf '%s' "$LIANALYSIS_KEYSTORE_BASE64" | base64 -d > android/lianalysis-release.keystore
  cat > "$target" <<EOF
storeFile=lianalysis-release.keystore
storePassword=${LIANALYSIS_KEYSTORE_PASSWORD:-}
keyAlias=${LIANALYSIS_KEY_ALIAS:-lianalysis}
keyPassword=${LIANALYSIS_KEY_PASSWORD:-}
EOF
  echo "Ключ взят из секретов: $target"
  exit 0
fi

echo "Секретов нет — будет сделан новый ключ для проверки сборки." >&2
echo "Готовый к публикации ключ сделайте так:" >&2
echo "  keytool -genkeypair -v -keystore android/lianalysis-release.keystore \\" >&2
echo "    -alias lianalysis -keyalg RSA -keysize 2048 -validity 10000" >&2
echo "и положите его в секреты репозитория." >&2

keytool -genkeypair -v -keystore android/lianalysis-release.keystore \
  -storepass lianalysis -keypass lianalysis \
  -alias lianalysis -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=LiAnalysis, OU=LiAnalysis, O=LiAnalysis, L=-, ST=-, C=RU"

cat > "$target" <<EOF
storeFile=lianalysis-release.keystore
storePassword=lianalysis
keyAlias=lianalysis
keyPassword=lianalysis
EOF
echo "Сделан новый ключ для проверки: $target"
echo "### Внимание: сделан новый ключ подписи. Такой пакет нельзя ставить поверх" >&2
echo "### прежнего и нельзя публиковать — нужен постоянный ключ в секретах." >&2
