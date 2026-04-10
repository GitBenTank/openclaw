#!/bin/bash

curl -X POST http://localhost:3000/api/ingress/openclaw \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "code.diff",
    "payload": {
      "title": "OpenClaw demo: add logging",
      "code": "console.log(\"hello from openclaw agent\");"
    },
    "traceId": "trace-'$(date +%s)'",
    "actor": "openclaw-agent"
  }'
