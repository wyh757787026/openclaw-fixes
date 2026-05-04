# OpenClaw Operator Scope Fix

## 问题描述

OpenClaw 2026.3.13+ 版本（包括 2026.5.2）存在一个**回归 bug**：

- CLI 设备配对后只获得 `operator.pairing` 权限
- 执行任何管理命令（如 `openclaw devices approve`）时报错：`missing scope: operator.admin`
- 形成死锁：需要 admin 权限来批准设备，但批准设备需要 admin 权限

**相关 Issue**: https://github.com/openclaw/openclaw/issues/47640

---

## 影响范围

| 版本 | 状态 |
|------|------|
| 2026.3.12 及 earlier | ✅ 正常 |
| 2026.3.13 - 2026.5.2 | ❌ 有 bug |
| 未来版本 | 🔧 待修复 |

**触发条件**：
- 全新安装 OpenClaw
- 重置/清除设备配对后重新配对
- 升级到新版本后设备权限被重置

---

## 脚本说明

### 文件清单

| 文件 | 用途 | 适用场景 |
|------|------|----------|
| `fix-operator-scopes.sh` | Shell 版本，一键修复 | 推荐，简单直接 |
| `fix-operator-scopes.js` | Node.js 版本，功能更全 | 需要预览或高级功能 |

### Shell 版本使用方法

```bash
# 1. 执行修复脚本
bash /root/.openclaw/workspace/fix-operator-scopes.sh

# 2. 重启 Gateway（必须）
openclaw gateway restart

# 3. 验证修复结果
openclaw devices list

# 4. 测试管理命令
openclaw devices approve <device-id>
```

**脚本输出示例**：
```
🔧 OpenClaw Operator Scope Fix
📦 Backup created: /root/.openclaw/backups/paired-20260504-153000.json
📝 Fixing device: 2ec869f2139f2422... (cli)
✅ Updated 1 device(s)
🧹 Cleared pending.json
─────────────────────────────────────────
✅ Fix complete!
🔄 Next steps:
   1. Restart Gateway:  openclaw gateway restart
   2. Verify devices:   openclaw devices list
   3. Test admin cmd:   openclaw devices approve <id>
─────────────────────────────────────────
```

### Node.js 版本使用方法

```bash
# 预览模式（不修改任何文件）
node /root/.openclaw/workspace/fix-operator-scopes.js --dry-run

# 正式执行
node /root/.openclaw/workspace/fix-operator-scopes.js
```

**额外功能**：
- `--dry-run`：预览改动，安全测试
- 自动处理 pending 设备：将待批准的设备直接移到已配对
- 更详细的设备信息输出

---

## 脚本做了什么

### 1. 备份原始文件
```
~/.openclaw/backups/paired-20260504-153000.json
```

### 2. 修复设备权限
为每个设备添加完整的 operator scopes：
- `operator.admin` — 管理员权限（执行管理命令）
- `operator.read` — 读取权限（查看状态、列表）
- `operator.write` — 写入权限（修改配置）
- `operator.approvals` — 审批权限（批准新设备）
- `operator.pairing` — 配对权限（设备配对）

### 3. 修复三个位置
- `device.scopes` — 设备声明的权限
- `device.approvedScopes` — 已批准的权限
- `device.tokens.{role}.scopes` — 令牌权限

### 4. 清空 pending.json
清除卡住的待批准请求，避免冲突。

---

## 常见问题

### Q1: 修复后，新增设备还需要再执行脚本吗？

**不需要！** 🎉

修复脚本解决的是**现有 CLI 设备权限不足**的问题。一旦修复完成：

- 你的 CLI 设备拥有了 `operator.admin` 权限
- 以后可以用 `openclaw devices approve <id>` 正常批准新设备
- 新设备会获得正确的权限，不需要再次修复

**流程变成**：
```bash
# 新设备请求配对
# ↓
# 你收到通知（Feishu/其他渠道）
# ↓
openclaw devices approve <new-device-id>  # ✅ 现在可以正常工作了
# ↓
# 新设备获得完整权限，正常使用
```

### Q2: 什么情况下需要再次运行脚本？

| 场景 | 是否需要重新运行 |
|------|----------------|
| 批准新设备 | ❌ 不需要 |
| 升级 OpenClaw 版本 | ⚠️ 检查后再决定 |
| 重置/清除所有设备配对 | ✅ 需要 |
| 手动删除 paired.json | ✅ 需要 |
| 设备权限异常 | ✅ 需要 |

### Q3: 脚本安全吗？

- ✅ **自动备份**：修改前创建时间戳备份
- ✅ **幂等性**：可以多次运行，不会重复添加
- ✅ **最小改动**：只修改 scopes，不碰其他配置
- ✅ **可回滚**：随时从备份恢复

**回滚方法**：
```bash
# 找到最新的备份
ls -la ~/.openclaw/backups/

# 恢复
cp ~/.openclaw/backups/paired-20260504-153000.json ~/.openclaw/devices/paired.json

# 重启 Gateway
openclaw gateway restart
```

### Q4: 如果脚本运行后还是不行？

1. **检查 Gateway 是否重启**
   ```bash
   openclaw gateway status
   ```
   确保显示 `reachable`

2. **检查设备列表**
   ```bash
   openclaw devices list
   ```
   确认 scopes 包含 `operator.admin`

3. **查看日志**
   ```bash
   openclaw logs --follow
   ```

4. **手动验证配置**
   ```bash
   cat ~/.openclaw/devices/paired.json | grep -A 5 '"scopes"'
   ```

---

## 原理说明

### 正常流程（旧版本）
```
CLI 配对 → 获得 operator.admin → 可以执行管理命令
```

### Bug 流程（2026.3.13+）
```
CLI 配对 → 只获得 operator.pairing → 需要 admin 才能批准 → 死锁！
                                    ↓
                          无法执行 devices approve
                          无法提升自己的权限
```

### 修复后流程
```
运行脚本 → 给 CLI 设备添加 operator.admin → 重启 Gateway → 正常使用
                                              ↓
                                    可以执行 devices approve
                                    可以管理其他设备
```

---

## 临时手动修复（不用脚本）

如果脚本不可用，可以手动编辑：

```bash
# 1. 备份
cp ~/.openclaw/devices/paired.json ~/.openclaw/devices/paired.json.bak

# 2. 编辑文件
nano ~/.openclaw/devices/paired.json
```

为每个设备修改三个地方：
```json
{
  "scopes": [
    "operator.admin",
    "operator.read",
    "operator.write",
    "operator.approvals",
    "operator.pairing"
  ],
  "approvedScopes": [
    "operator.admin",
    "operator.read",
    "operator.write",
    "operator.approvals",
    "operator.pairing"
  ],
  "tokens": {
    "operator": {
      "scopes": [
        "operator.admin",
        "operator.read",
        "operator.write",
        "operator.approvals",
        "operator.pairing"
      ]
    }
  }
}
```

```bash
# 3. 重启
openclaw gateway restart
```

---

## 相关链接

- **Bug Report**: https://github.com/openclaw/openclaw/issues/47640
- **OpenClaw Docs**: https://docs.openclaw.ai
- **Discord Community**: https://discord.com/invite/clawd

---

## 更新日志

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-04 | v1.0 | 初始版本，支持 Shell 和 Node.js 两种脚本 |

---

*最后更新：2026-05-04*
