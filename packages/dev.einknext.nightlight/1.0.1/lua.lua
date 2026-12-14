-- permissions: usb_power
-- 小夜灯：给插在 Type-C 口上的 USB 小灯供电（用 OTG 转接头），可以调档位、退出后再亮一会儿。
-- 电从电池来：0.5 W 的小灯大约每小时用掉 150 mAh。插着电脑或充电器时不能打开，
-- 电量低于 15% 时系统会关掉。

app = {}

local LEVELS = {{"亮", 4880}, {"中", 4480}, {"暗", 4080}}           -- 电压越低越暗（有些灯不明显）；系统最高给 4.88 V
local TIMES = {{"退出后马上关", 0}, {"再亮 15 分钟", 15}, {"再亮 30 分钟", 30},
               {"再亮 1 小时", 60}, {"再亮 2 小时", 120}, {"再亮 8 小时", 480}}

local note = ""

local function level() return tonumber(enx.get("level") or "1") or 1 end
local function keep() return tonumber(enx.get("keep") or "3") or 3 end

local function status() return enx.usb_power_status() or {} end

local function apply()
  local ok, err = enx.usb_power(LEVELS[level()][2], TIMES[keep()][2])
  if ok then
    note = ""
    return
  end
  if err == "busy" then
    note = "插着电脑或充电器时不能打开：先拔掉，再插上小灯"
  elseif err == "low_battery" then
    note = "电量太低（低于 15%），先充电"
  elseif err == "permission" then
    note = "没有允许使用 USB 供电"
  else
    note = "没能打开（" .. tostring(err) .. "）"
  end
end

function app.render()
  local st = status()
  local on = st.mine
  local screen = {title = "小夜灯", {"big", on and "亮着" or "关着"}}
  if note ~= "" then
    screen[#screen + 1] = {"text", note, align = "center"}
  elseif not on and st.stopped and st.stopped ~= "" then
    screen[#screen + 1] = {"text", "上次关闭：" .. st.stopped, style = "caption", align = "center"}
  elseif st.on and not on then
    screen[#screen + 1] = {"text", "接口正被别的应用使用", style = "caption", align = "center"}
  end
  screen[#screen + 1] = {"button", on and "关灯" or "开灯", on = "toggle", primary = true}
  local row = {"row"}
  for i, l in ipairs(LEVELS) do row[#row + 1] = {"button", l[1], on = "level", value = tostring(i), primary = i == level()} end
  screen[#screen + 1] = {"text", "亮度", style = "caption"}
  screen[#screen + 1] = row
  local items = {}
  for i, t in ipairs(TIMES) do items[#items + 1] = {(i == keep() and "● " or "") .. t[1], value = tostring(i)} end
  screen[#screen + 1] = {"text", "离开这个应用后", style = "caption"}
  screen[#screen + 1] = {"list", items = items, on = "keep"}
  screen[#screen + 1] = {"text", "小灯插在 Type-C 口上（用 OTG 转接头）。待机时也会按设定继续亮，到时间自动关。亮着的时候不要往这个口插充电器。", style = "caption"}
  return screen
end

function app.on(e, v)
  if e == "toggle" then
    if status().mine then
      enx.usb_power(0)
      note = ""
    else
      apply()
    end
  elseif e == "level" then
    enx.set("level", v)
    if status().mine then apply() end
  elseif e == "keep" then
    enx.set("keep", v)
    if status().mine then apply() end
  elseif e == "start" then
    note = ""
  end
end
