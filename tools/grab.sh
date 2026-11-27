#!/bin/sh
# grab.sh NAME: move the Flow batch download (~/Downloads/download.zip) into art/flow/raw/NAME/ with safe file names
D=~/Downloads/download.zip; R="$(dirname "$0")/../art/flow/raw/$1"
for i in $(seq 1 30); do [ -f "$D" ] && break; sleep 1; done
[ -f "$D" ] || { echo "no download"; exit 1; }
sleep 1; mkdir -p "$R"; mv "$D" "$R.zip"
python3 -c "
import zipfile,re,sys
z=zipfile.ZipFile(sys.argv[1])
for n in z.namelist():
    s=re.sub(r'[^A-Za-z0-9_.-]','_',n); open(sys.argv[2]+'/'+s,'wb').write(z.read(n)); print(s)
" "$R.zip" "$R" && rm "$R.zip"
