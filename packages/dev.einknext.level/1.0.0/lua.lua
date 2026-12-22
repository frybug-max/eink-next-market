-- permissions: acceleration
-- 水平仪：用加速度计看设备倾斜了多少度、怎么拿着。示例：ABI 1.14 的加速度计（enx.accel_start / enx.accel / enx.accel_stop）。
-- 省电：只在点「开始」后才打开加速度计，点「停止」或离开应用就关掉（离开时系统也会替你关）。

app = {}

local measuring = false
local x, y, z = 0, 0, 0
local note = ""

local function degrees(a, b)
  return math.floor(math.deg(math.atan(a, b)) + 0.5)
end

local function how_held()
  local ax, ay, az = math.abs(x), math.abs(y), math.abs(z)
  if az > 800 and az > ax and az > ay then return z < 0 and "平放（屏幕朝上）" or "平放（屏幕朝下）" end
  if ax >= ay then return x > 0 and "竖着拿" or "竖着拿（倒过来）" end
  return y > 0 and "横着拿（顶朝左）" or "横着拿（顶朝右）"
end

local function sample()
  local a, b, c = enx.accel()
  if a then
    x, y, z = a, b, c
    note = ""
  else
    note = "读不到加速度计（" .. tostring(b) .. "）"
  end
end

local function start()
  local ok, err = enx.accel_start(10)
  if not ok then
    note = err == "permission" and "没有允许使用加速度计" or err == "not found" and "这台设备没有加速度计"
           or ("没能打开（" .. tostring(err) .. "）")
    return
  end
  measuring = true
  enx.timer(1)
  sample()
end

local function stop()
  enx.accel_stop()
  enx.timer(0)
  measuring = false
end

function app.render()
  local screen = {title = "水平仪"}
  if measuring then
    screen[#screen + 1] = {"big", string.format("%d° / %d°", degrees(x, -z), degrees(y, -z))}
    screen[#screen + 1] = {"text", "前后 / 左右倾斜（平放在桌上时都接近 0°）", style = "caption", align = "center"}
    screen[#screen + 1] = {"text", how_held(), align = "center"}
    screen[#screen + 1] = {"text", string.format("x %d  y %d  z %d（毫 g）", x, y, z), style = "caption", align = "center"}
  else
    screen[#screen + 1] = {"big", "—"}
    screen[#screen + 1] = {"text", "点「开始」后才打开加速度计，每秒读一次。", style = "caption", align = "center"}
  end
  if note ~= "" then screen[#screen + 1] = {"text", note, align = "center"} end
  screen[#screen + 1] = {"button", measuring and "停止" or "开始", on = "toggle", primary = true}
  return screen
end

function app.on(e, v)
  if e == "toggle" then
    if measuring then stop() else start() end
  elseif e == "tick" and measuring then
    sample()
  elseif e == "permission" and v == "acceleration" and not measuring then
    note = ""
  end
end
