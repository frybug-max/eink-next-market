-- permissions: usb_device
-- 遥控器：用 Type-C 口上的 USB 红外模块（Tiqiaa Tview 等）学习、发送遥控信号。
-- 每个遥控器有一组按键；按键可以从原遥控器学习，也可以直接输入码值（NEC、三星、索尼、RC5）。
-- 保存的数据（enx.set）：
--   remotes = "1|3"          遥控器编号
--   next    = "4"            下一个编号
--   r<id>.name / r<id>.keys  名字；按键名，用 | 分开
--   r<id>.k.<按键名>          码值："nec:4:8"、"samsung:7:2"、"sony12:1:21"、"rc5:0:12"，或 "raw:9000,4500,…"

app = {}

local KINDS = {"电视", "空调", "机顶盒", "投影仪", "风扇", "音响", "灯", "其他"}
local KEYS = {"电源", "音量+", "音量-", "静音", "频道+", "频道-", "上", "下", "左", "右", "确定",
              "返回", "主页", "菜单", "输入源", "制冷", "制热", "温度+", "温度-", "风速", "定时",
              "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"}
local PROTOS = {{"nec", "NEC"}, {"samsung", "三星"}, {"sony12", "索尼"}, {"rc5", "RC5"}}

local S = {view = "home", remote = nil, key = nil, note = "", edit = false,
           proto = "nec", addr = 0, cmd = 0, rc5_toggle = 0, pending = nil}

-- ---- 存储 ----------------------------------------------------------------------------

local function split(s)
  local t = {}
  for x in (s or ""):gmatch("[^|]+") do t[#t + 1] = x end
  return t
end

local function remotes() return split(enx.get("remotes")) end
local function rname(id) return enx.get("r" .. id .. ".name") or "遥控器" end
local function rkeys(id) return split(enx.get("r" .. id .. ".keys")) end

local function has(list, x)
  for _, v in ipairs(list) do if v == x then return true end end
  return false
end

local function new_remote(kind)
  local id = tonumber(enx.get("next") or "1") or 1
  enx.set("next", tostring(id + 1))
  local name, n = kind, 2
  local taken = {}
  for _, r in ipairs(remotes()) do taken[rname(r)] = true end
  while taken[name] do name = kind .. " " .. n; n = n + 1 end
  local list = remotes()
  list[#list + 1] = tostring(id)
  enx.set("remotes", table.concat(list, "|"))
  enx.set("r" .. id .. ".name", name)
  enx.set("r" .. id .. ".keys", "")
  return tostring(id)
end

local function save_key(id, key, code)
  local keys = rkeys(id)
  if not has(keys, key) then keys[#keys + 1] = key end
  enx.set("r" .. id .. ".keys", table.concat(keys, "|"))
  enx.set("r" .. id .. ".k." .. key, code)
end

local function delete_key(id, key)
  local keep = {}
  for _, k in ipairs(rkeys(id)) do if k ~= key then keep[#keep + 1] = k end end
  enx.set("r" .. id .. ".keys", table.concat(keep, "|"))
  enx.set("r" .. id .. ".k." .. key, "")
end

local function delete_remote(id)
  for _, k in ipairs(rkeys(id)) do enx.set("r" .. id .. ".k." .. k, "") end
  enx.set("r" .. id .. ".keys", "")
  enx.set("r" .. id .. ".name", "")
  local keep = {}
  for _, r in ipairs(remotes()) do if r ~= id then keep[#keep + 1] = r end end
  enx.set("remotes", table.concat(keep, "|"))
end

-- ---- 编码：码值 -> 亮灭时长（微秒，从亮开始） -------------------------------------------

local function pulse_distance(out, value, bits)  -- NEC / 三星：低位先发
  for i = 0, bits - 1 do
    out[#out + 1] = 560
    out[#out + 1] = ((value >> i) & 1) == 1 and 1690 or 560
  end
end

local function encode_nec(addr, cmd, leader)
  local out = {leader, 4500}
  if leader == 9000 and addr > 255 then          -- NEC 扩展：16 位地址
    pulse_distance(out, addr & 0xff, 8)
    pulse_distance(out, (addr >> 8) & 0xff, 8)
  elseif leader == 9000 then
    pulse_distance(out, addr, 8)
    pulse_distance(out, (~addr) & 0xff, 8)
  else                                           -- 三星：地址发两遍
    pulse_distance(out, addr, 8)
    pulse_distance(out, addr, 8)
  end
  pulse_distance(out, cmd, 8)
  pulse_distance(out, (~cmd) & 0xff, 8)
  out[#out + 1] = 560
  return out
end

local function encode_sony(addr, cmd, abits)      -- 命令 7 位 + 地址，低位先发，发三遍
  local out = {}
  for rep = 1, 3 do
    local frame = {2400, 600}
    local used = 3000
    local function bit(b)
      local mark = b == 1 and 1200 or 600
      frame[#frame + 1] = mark
      frame[#frame + 1] = 600
      used = used + mark + 600
    end
    for i = 0, 6 do bit((cmd >> i) & 1) end
    for i = 0, abits - 1 do bit((addr >> i) & 1) end
    if rep < 3 then
      frame[#frame] = 600 + (45000 - used)         -- 每帧 45 ms
    else
      frame[#frame] = nil                           -- 最后一帧以亮结束
    end
    for _, d in ipairs(frame) do out[#out + 1] = d end
  end
  return out
end

local function encode_rc5(addr, cmd)              -- 曼彻斯特编码，半位 889 us，高位先发
  local bits = {1, ((cmd >> 6) & 1) == 1 and 0 or 1, S.rc5_toggle}
  S.rc5_toggle = 1 - S.rc5_toggle
  for i = 4, 0, -1 do bits[#bits + 1] = (addr >> i) & 1 end
  for i = 5, 0, -1 do bits[#bits + 1] = (cmd >> i) & 1 end
  local levels = {}                                 -- 1 = 亮
  for _, b in ipairs(bits) do
    if b == 1 then levels[#levels + 1] = 0; levels[#levels + 1] = 1
    else levels[#levels + 1] = 1; levels[#levels + 1] = 0 end
  end
  local out, i = {}, 1
  while levels[i] == 0 do i = i + 1 end             -- 从第一个亮开始
  local cur, len = 1, 0
  for j = i, #levels do
    if levels[j] == cur then len = len + 889
    else out[#out + 1] = len; cur = levels[j]; len = 889 end
  end
  if cur == 1 then out[#out + 1] = len end
  return out
end

local durations, decode                        -- 互相引用：先声明
function durations(code)
  local kind, a, c = code:match("^(%w+):(%d+):(%d+)$")
  a, c = tonumber(a), tonumber(c)
  if kind == "nec" then return encode_nec(a, c, 9000) end
  if kind == "samsung" then return encode_nec(a, c, 4500) end
  if kind == "sony12" then return encode_sony(a, c, 5) end
  if kind == "sony15" then return encode_sony(a, c, 8) end
  if kind == "sony20" then return encode_sony(a, c, 13) end
  if kind == "rc5" then return encode_rc5(a, c) end
  local raw = code:match("^raw:(.+)$") or ""
  local again = decode(raw)                          -- 旧的碎信号：能认出就按码值重发
  if not again:match("^raw:") then return durations(again) end
  return again:sub(5)
end

-- ---- 解码：学到的时长 -> 码值（认不出就存原始时长） --------------------------------------

local function near(v, want) return v and v > want * 0.7 and v < want * 1.3 end

-- 学到的信号带着载波：亮段被 30 微秒左右的小间隙切碎。短于 200 微秒的间隙并进前后的亮段。
-- （固件 2026-12-14 之后学到的已经合并过；旧数据在这里再合并一次。）
local function envelope(d)
  local out, i = {}, 1
  while i <= #d do
    if i % 2 == 0 and d[i] < 200 and d[i + 1] and #out > 0 then
      out[#out] = out[#out] + d[i] + d[i + 1]
      i = i + 2
    else
      out[#out + 1] = d[i]
      i = i + 1
    end
  end
  return out
end

function decode(text)
  local d = {}
  for x in text:gmatch("%d+") do d[#d + 1] = tonumber(x) end
  d = envelope(d)
  text = table.concat(d, ",")
  if #d >= 67 and (near(d[1], 9000) or near(d[1], 4500)) and near(d[2], 4500) then
    local bytes = {0, 0, 0, 0}
    for i = 0, 31 do
      local space = d[4 + 2 * i]
      if not space then return "raw:" .. text end
      if space > 1100 then bytes[i // 8 + 1] = bytes[i // 8 + 1] | (1 << (i % 8)) end
    end
    if bytes[3] ~ bytes[4] == 0xff then
      if near(d[1], 9000) then
        local addr = (bytes[1] ~ bytes[2] == 0xff) and bytes[1] or (bytes[1] | (bytes[2] << 8))
        return "nec:" .. addr .. ":" .. bytes[3]
      elseif bytes[1] == bytes[2] then
        return "samsung:" .. bytes[1] .. ":" .. bytes[3]
      end
    end
  elseif #d >= 25 and near(d[1], 2400) and near(d[2], 600) then
    local value, n, i = 0, 0, 3
    while d[i] and n < 20 do
      if d[i] > 900 then value = value | (1 << n) end
      n = n + 1
      if not d[i + 1] or d[i + 1] > 2000 then break end
      i = i + 2
    end
    local abits = ({[12] = 5, [15] = 8, [20] = 13})[n]
    if abits then return "sony" .. n .. ":" .. (value >> 7) .. ":" .. (value & 0x7f) end
  end
  return "raw:" .. text
end

local function describe(code)
  local kind, a, c = (code or ""):match("^(%w+):(%d+):(%d+)$")
  if kind then
    local names = {nec = "NEC", samsung = "三星", sony12 = "索尼", sony15 = "索尼", sony20 = "索尼", rc5 = "RC5"}
    return (names[kind] or kind) .. " 地址 " .. a .. " 命令 " .. c
  end
  local n = select(2, (code or ""):gsub(",", "")) + 1
  return "原始信号（" .. n .. " 段）"
end

-- ---- 发送 ------------------------------------------------------------------------------

local function ir_ready()
  local st = enx.ir_status()
  if st == "none" or st == nil then
    enx.usb_host(true)                              -- 打开外接设备模式，模块插着就会连上
    return false
  end
  return true
end

local function send(code, label)
  if S.pending then return end
  if not ir_ready() then
    S.note = "没找到红外模块：把它插到 Type-C 口（用 OTG 转接头），稍等再按"
    return
  end
  local ok, err = enx.ir_send(durations(code))
  if ok then
    S.pending = label
    S.note = "发送「" .. label .. "」……"
  elseif err == "busy" then
    S.note = "正在学习另一个键，稍等一会儿再按"
  else
    S.note = "没能发送（" .. tostring(err) .. "）"
  end
end

-- ---- 画面 ------------------------------------------------------------------------------

local function status_line()
  local st = enx.ir_status()
  if st == nil then return "还没有允许使用 USB 设备" end
  if st == "none" then return "插上红外模块（Type-C 口，用 OTG 转接头）" end
  return st == "learn" and "红外模块已连接，能发也能学" or "红外模块已连接"
end

local function stepper(label, value, on)
  return {
    {"text", label .. "：" .. value, style = "title"},
    {"row", {"button", "−10", on = on, value = "-10"}, {"button", "−1", on = on, value = "-1"},
            {"button", "+1", on = on, value = "1"}, {"button", "+10", on = on, value = "10"}},
  }
end

function app.render()
  local v = S.view
  if v == "home" then
    local items = {}
    for _, id in ipairs(remotes()) do
      items[#items + 1] = {rname(id), #rkeys(id) .. " 个按键", value = id}
    end
    local screen = {title = "遥控器", {"text", S.note ~= "" and S.note or status_line(), style = "caption"}}
    if #items > 0 then
      screen[#screen + 1] = {"list", items = items, on = "open"}
    else
      screen[#screen + 1] = {"text", "还没有遥控器。新建一个，再学习原遥控器的按键。"}
    end
    screen[#screen + 1] = {"button", "新建遥控器", on = "new", primary = true}
    return screen
  elseif v == "new" then
    return {title = "新建遥控器", {"text", "要控制什么？", style = "caption"},
            {"list", items = KINDS, on = "kind"}, {"button", "返回", on = "home"}}
  elseif v == "remote" then
    local keys = rkeys(S.remote)
    local screen = {title = rname(S.remote)}
    screen[#screen + 1] = {"text", S.note ~= "" and S.note or (S.edit and "点一个按键来修改或删除" or status_line()),
                           style = "caption"}
    if #keys == 0 then
      screen[#screen + 1] = {"text", "还没有按键：学习原遥控器的键，或者输入码值。"}
    end
    for i = 1, #keys, 3 do
      local row = {"row"}
      for j = i, math.min(i + 2, #keys) do
        row[#row + 1] = {"button", keys[j], on = S.edit and "keymenu" or "key", value = keys[j]}
      end
      screen[#screen + 1] = row
    end
    screen[#screen + 1] = {"divider"}
    screen[#screen + 1] = {"row", {"button", "学习按键", on = "learnpick", primary = not S.edit},
                                  {"button", "输入码值", on = "codepick"}}
    screen[#screen + 1] = {"row", {"button", S.edit and "完成" or "编辑", on = "edit"},
                                  {"button", "返回", on = "home"}}
    if S.edit then screen[#screen + 1] = {"button", "删除这个遥控器", on = "delremote"} end
    return screen
  elseif v == "pickname" then
    local items, have = {}, rkeys(S.remote)
    for _, k in ipairs(KEYS) do if not has(have, k) then items[#items + 1] = k end end
    items[#items + 1] = "按键 " .. (#have + 1)
    return {title = S.next == "learn" and "学习哪个键？" or "给哪个键输码值？",
            {"list", items = items, on = "name"}, {"button", "返回", on = "back"}}
  elseif v == "learn" then
    return {title = "学习「" .. S.key .. "」",
            {"big", S.learning and "请按键" or "没收到"},
            {"text", S.learning and "把原遥控器对准红外模块（一两拳远），按一下「" .. S.key .. "」。" or
                                    "20 秒内没有收到信号。靠近一点再试一次。", align = "center"},
            {"row", {"button", "再试一次", on = "relearn", primary = not S.learning}, {"button", "取消", on = "back"}}}
  elseif v == "code" then
    local screen = {title = "输入码值：「" .. S.key .. "」"}
    local row = {"row"}
    for _, p in ipairs(PROTOS) do
      row[#row + 1] = {"button", p[2], on = "proto", value = p[1], primary = S.proto == p[1]}
    end
    screen[#screen + 1] = row
    for _, e in ipairs(stepper("地址", S.addr, "addr")) do screen[#screen + 1] = e end
    for _, e in ipairs(stepper("命令", S.cmd, "cmd")) do screen[#screen + 1] = e end
    screen[#screen + 1] = {"text", S.note, style = "caption"}
    screen[#screen + 1] = {"row", {"button", "试一下", on = "try"}, {"button", "保存", on = "savecode", primary = true},
                                  {"button", "取消", on = "back"}}
    return screen
  elseif v == "keymenu" then
    return {title = "「" .. S.key .. "」", {"text", describe(enx.get("r" .. S.remote .. ".k." .. S.key)), style = "caption"},
            {"button", "试一下", on = "key", value = S.key},
            {"button", "重新学习", on = "relearnkey"},
            {"button", "删除这个键", on = "delkey"},
            {"button", "返回", on = "back"}}
  end
  return {title = "遥控器"}
end

-- ---- 事件 ------------------------------------------------------------------------------

local LIMITS = {nec = 65535, samsung = 255, sony12 = 31, rc5 = 31}

local function start_learn()
  if not ir_ready() then
    S.note = "没找到红外模块：把它插到 Type-C 口，稍等再试"
    S.view = "remote"
    return
  end
  local ok, err = enx.ir_learn(20)
  if ok then
    S.learning = true
    S.view = "learn"
  else
    S.note = "没能开始学习（" .. tostring(err) .. "）"
    S.view = "remote"
  end
end

function app.on(e, v)
  if e == "start" or e == "permission" then
    ir_ready()
  elseif e == "home" then
    S.view, S.note, S.edit = "home", "", false
  elseif e == "new" then
    S.view = "new"
  elseif e == "kind" then
    S.remote = new_remote(KINDS[tonumber(v)] or "遥控器")
    S.view, S.note, S.edit = "remote", "", false
  elseif e == "open" then
    S.remote, S.view, S.note, S.edit = v, "remote", "", false
  elseif e == "key" then
    local code = enx.get("r" .. S.remote .. ".k." .. v)
    if code and code ~= "" then send(code, v) end
  elseif e == "ir_sent" then
    S.note = v == "ok" and ("已发送「" .. (S.pending or "") .. "」") or "发送失败，再按一次试试"
    S.pending = nil
    if v == "ok" then enx.vibrate(30) end
  elseif e == "edit" then
    S.edit, S.note = not S.edit, ""
  elseif e == "keymenu" then
    S.key, S.view = v, "keymenu"
  elseif e == "delkey" then
    delete_key(S.remote, S.key)
    S.view, S.note = "remote", "已删除「" .. S.key .. "」"
  elseif e == "delremote" then
    delete_remote(S.remote)
    S.view, S.note, S.edit = "home", "已删除遥控器", false
  elseif e == "learnpick" then
    S.next, S.view, S.note = "learn", "pickname", ""
  elseif e == "codepick" then
    S.next, S.view, S.note = "code", "pickname", ""
  elseif e == "name" then
    local have, items = rkeys(S.remote), {}
    for _, k in ipairs(KEYS) do if not has(have, k) then items[#items + 1] = k end end
    items[#items + 1] = "按键 " .. (#have + 1)
    S.key = items[tonumber(v)] or v
    if S.next == "learn" then
      start_learn()
    else
      S.view, S.note = "code", ""
    end
  elseif e == "relearn" or e == "relearnkey" then
    start_learn()
  elseif e == "ir_learned" then
    S.learning = false
    if S.view ~= "learn" then return end
    if v == "" then return end                    -- 画面显示“没收到”
    local code = decode(v)
    save_key(S.remote, S.key, code)
    enx.vibrate(40)
    S.view, S.note = "remote", "已学到「" .. S.key .. "」：" .. describe(code)
  elseif e == "proto" then
    S.proto = v
    S.addr = math.min(S.addr, LIMITS[v])
    S.cmd = math.min(S.cmd, v == "sony12" and 127 or v == "rc5" and 127 or 255)
  elseif e == "addr" then
    S.addr = math.max(0, math.min(LIMITS[S.proto], S.addr + tonumber(v)))
  elseif e == "cmd" then
    local top = (S.proto == "sony12" or S.proto == "rc5") and 127 or 255
    S.cmd = math.max(0, math.min(top, S.cmd + tonumber(v)))
  elseif e == "try" then
    send(S.proto .. ":" .. S.addr .. ":" .. S.cmd, S.key)
  elseif e == "savecode" then
    save_key(S.remote, S.key, S.proto .. ":" .. S.addr .. ":" .. S.cmd)
    S.view, S.note = "remote", "已保存「" .. S.key .. "」：" .. describe(S.proto .. ":" .. S.addr .. ":" .. S.cmd)
  elseif e == "back" then
    S.learning = false
    S.view = S.remote and "remote" or "home"
  end
end
