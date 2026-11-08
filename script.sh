#!/bin/bash

kitty --title "ticketflow-dev" --hold bash -c "pnpm run dev" 2>/dev/null &

if command -v codex >/dev/null 2>&1; then
  kitty --title "ticketflow-codex" --hold bash -c "codex" 2>/dev/null &
else
  echo "Codex CLI not found, skipping..."
fi

kitty --title "ticketflow-Project" --hold bash -c "nvim ." 2>/dev/null &
