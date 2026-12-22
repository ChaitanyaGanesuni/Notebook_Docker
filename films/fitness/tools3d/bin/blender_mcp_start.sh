#!/usr/bin/env bash
# Start Blender with its UI on a virtual display, so the MCP add-on can serve on 127.0.0.1:9876. Logs: /tmp/blender_mcp.log
(echo > /dev/tcp/127.0.0.1/9876) 2>/dev/null && { echo "Blender MCP already listening on 9876"; exit 0; }
nohup xvfb-run -a -s "-screen 0 1280x800x24" blender > /tmp/blender_mcp.log 2>&1 &
for i in $(seq 1 30); do sleep 2; (echo > /dev/tcp/127.0.0.1/9876) 2>/dev/null && { echo "Blender MCP ready on 9876"; exit 0; }; done
echo "Blender did not open port 9876; see /tmp/blender_mcp.log"; exit 1
