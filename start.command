#!/bin/zsh
cd "${0:A:h}"
runtime=$(command -v node || echo /Applications/ChatGPT.app/Contents/Resources/node)
exec "$runtime" --env-file-if-exists=.env server.mjs
