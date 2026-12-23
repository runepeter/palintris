#!/bin/bash
# Kjøres av eieren av nøkkelen. Verktøyene spør om passordet selv; det lagres aldri.
set -euo pipefail
key="${PALINTRIS_KEYSTORE:-$HOME/palintris-nokkel/android.keystore}"
here="$(cd "$(dirname "$0")" && pwd)"
export JAVA_HOME="${JAVA17_HOME:-$HOME/.bubblewrap/jdk/jdk-17.0.11+9/Contents/Home}"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

if [ ! -f "$key" ]; then
  echo "Lager signeringsnøkkelen i $key. Velg et passord på minst seks tegn."
  # Nøkkelen skal aldri være lesbar for andre, heller ikke mens den lages.
  umask 077
  mkdir -p "$(dirname "$key")"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$key" -alias android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Palintris"
  echo "Ta sikkerhetskopi av $key og passordet."
fi

echo "Signerer appen. Skriv passordet til nøkkelen."
"$sdk/build-tools/35.0.0/apksigner" sign --ks "$key" --ks-key-alias android --out "$here/build/palintris.apk" "$here/build/palintris-usignert.apk"
echo "Ferdig: $here/build/palintris.apk"
