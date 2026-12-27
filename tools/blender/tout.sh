#!/bin/bash
# Refabrique les animaux. Il faut Python 3.13 avec le paquet « bpy » et la commande « gltf-transform ».
set -e
cd "$(dirname "$0")"; A=../../species/cochon/assets; T=$(mktemp -d); PY=${PYTHON:-python3}
$PY truie.py base/cochon-bojanbabic.glb "$T/truie.glb" ../../species/cochon/tetines.json &
for p in tete couche debout; do $PY porcelet.py base/cochon-bojanbabic.glb "$T/porcelet-$p.glb" $p ${TRIANGLES:-9000} & done; wait
for f in truie porcelet-tete porcelet-couche porcelet-debout; do ${GLTF_TRANSFORM:-gltf-transform} quantize "$T/$f.glb" "$A/$f.glb" --quantize-position 16 --quantize-color 8 > /dev/null; ls -la "$A/$f.glb"; done
