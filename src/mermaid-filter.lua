local io = require("io")
local os = require("os")

local tmpdir = os.getenv("JOPDOC_TMPDIR")
local is_windows = package.config:sub(1,1) == '\\'
local sep = is_windows and '\\' or '/'
local counter = 0

local function hasMermaidClass(el)
  for _, c in ipairs(el.classes) do
    if c == "mermaid" then return true end
  end
  return false
end

function CodeBlock(el)
  if not hasMermaidClass(el) then
    return nil
  end

  if not tmpdir then
    io.stderr:write("jopdoc: JOPDOC_TMPDIR is not set; skipping mermaid diagram\n")
    return nil
  end

  counter = counter + 1
  local basename = "mermaid_" .. counter
  local mmd_path = tmpdir .. sep .. basename .. ".mmd"
  local png_path = tmpdir .. sep .. basename .. ".png"

  local content = el.text:match("^%s*(.-)%s*$") or el.text
  local f, err = io.open(mmd_path, "wb")
  if not f then
    io.stderr:write("jopdoc: could not write mermaid source: " .. (err or "") .. "\n")
    return nil
  end
  f:write(content)
  f:close()

  local ok
  if is_windows then
    ok = os.execute('cmd /c mmdc -i "' .. mmd_path .. '" -o "' .. png_path .. '"')
  else
    ok = os.execute('mmdc -i "' .. mmd_path .. '" -o "' .. png_path .. '"')
  end

  if not ok then
    io.stderr:write("jopdoc: mmdc failed for diagram " .. counter .. "\n")
    return nil
  end

  return pandoc.Para({pandoc.Image({pandoc.Str("")}, basename .. ".png")})
end
