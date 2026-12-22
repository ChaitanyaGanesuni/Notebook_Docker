import bpy, addon_utils
addon_utils.enable("mcp_for_blender", default_set=True, persistent=True)
bpy.ops.wm.save_userpref()
print("MCP_ADDON_ENABLED", addon_utils.check("mcp_for_blender"))
