#!/bin/bash
cd "$(dirname "$0")"
echo "Abrindo o LeonidaExplore... Deixe esta janela aberta enquanto usa o app."
if command -v node >/dev/null; then (sleep 1; open http://localhost:8765) & node server.js
elif command -v python3 >/dev/null; then (sleep 1; open http://localhost:8765) & python3 -m http.server 8765 --bind 127.0.0.1
else echo "Instale o Node em https://nodejs.org e abra de novo."; open https://nodejs.org; read; fi
