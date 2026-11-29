#!/bin/bash
if [ ! -d "node_modules" ]; then
  echo "Installo dipendenze..."
  npm install
fi
node index.js
